// Bản cài đặt mock: dữ liệu giữ trong bộ nhớ (tải lại trang là về dữ liệu gốc).
import { buildRubric, resultFromTotal } from '../../domain/rubric';
import { compareStatus, computeStudentStatus, skillTrends, sortHistoryDesc } from '../../domain/status';
import { weightedRatioScorer } from '../../domain/skillScorer';
import type { ClassRoom, Proposal, Question, StudentStatus, User } from '../../domain/types';
import { WEEKLY_RULES, countErrors, inWeek } from '../../domain/weekly';
import type {
  Api,
  AttemptView,
  ClassDashboard,
  CreatedAccount,
  ImportError,
  QuestionBankItem,
  ReevaluateResult,
  ReviewItem,
  PrincipalAccount,
  StudentAccount,
  StudentDetail,
  TeacherAccount,
} from '../types';
import {
  MAX_CLASS_NAME_LENGTH,
  MAX_FULL_NAME_LENGTH,
  MAX_PLAN_COUNT,
  MAX_STUDENTS_PER_BATCH,
  MIN_FULL_NAME_LENGTH,
  MIN_PASSWORD_LENGTH,
} from '../../domain/limits';
import { baseUsername, generateTempPassword, uniqueUsername } from '../../lib/accounts';
import { daysSince } from '../../lib/format';
import { MAX_IMPORT } from '../../lib/questionExcel';
import { compactQuestion, normalizeQuestion, validateQuestion } from '../../lib/questionRules';
import * as seed from './seed';

const LATENCY_MS = 150;
const delay = <T>(value: T): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), LATENCY_MS));

function createStore() {
  return {
    users: structuredClone(seed.USERS),
    classes: structuredClone(seed.CLASSES),
    snapshots: structuredClone(seed.SNAPSHOTS),
    progress: structuredClone(seed.WEEK_PROGRESS),
    overrides: structuredClone(seed.OVERRIDES),
    questions: structuredClone(seed.QUESTIONS),
    attempts: structuredClone(seed.ATTEMPTS),
    proposals: structuredClone(seed.PROPOSALS),
  };
}

function assertTeacher(actor: User) {
  if (actor.role !== 'TEACHER') throw new Error('Chỉ giáo viên được thực hiện thao tác này.');
}

export function createMockApi(): Api {
  const db = createStore();

  const findUser = (id: string) => {
    const u = db.users.find((x) => x.id === id);
    if (!u) throw new Error('Không tìm thấy người dùng.');
    return u;
  };
  const findQuestion = (id: string) => {
    const q = db.questions.find((x) => x.id === id);
    if (!q) throw new Error(`Không tìm thấy câu hỏi ${id}.`);
    return q;
  };
  const historyOf = (studentId: string) =>
    db.snapshots.filter((s) => s.studentId === studentId && s.weekStart <= seed.CURRENT_WEEK);

  const statusOf = (studentId: string): StudentStatus => {
    const status = computeStudentStatus({ studentId, history: historyOf(studentId), ...db.progress[studentId] });
    const o = db.overrides[studentId];
    // Màu GV đổi chỉ giữ tới lần đánh giá lại tuần sau.
    if (o && o.weekStart === seed.CURRENT_WEEK) status.overriddenByTeacher = { color: o.color, reason: o.reason };
    return status;
  };

  const isApproved = (p: Proposal) => p.decision === 'ACCEPTED' || p.decision === 'EDITED';
  const questionMap = () => Object.fromEntries(db.questions.map((q) => [q.id, q])) as Record<string, Question>;
  const weekAttempts = (studentId: string) =>
    db.attempts.filter((a) => a.studentId === studentId && inWeek(a.submittedAt, seed.CURRENT_WEEK));

  // Mật khẩu đã đổi trong phiên mock (mặc định ai cũng là DEFAULT_PASSWORD).
  const passwords = new Map<string, string>();
  /** Học sinh bị gỡ khỏi lớp (tài khoản bị khoá). */
  const disabled = new Set<string>();
  let currentUserId: string | null = null;

  const FORBIDDEN = 'Bạn không có quyền thực hiện thao tác này.';
  const actor = () => {
    const u = db.users.find((x) => x.id === currentUserId);
    if (!u) throw new Error('Phiên đăng nhập đã hết, vui lòng đăng nhập lại.');
    return u;
  };
  /** Giống AccessService.RequireClass: GV/BGH có lớp trong classIds. */
  const requireClass = (classId: string): ClassRoom => {
    const a = actor();
    if (a.role === 'STUDENT' || !a.classIds.includes(classId)) throw new Error(FORBIDDEN);
    const c = db.classes.find((x) => x.id === classId);
    if (!c) throw new Error('Không tìm thấy lớp.');
    return c;
  };
  const requirePrincipal = () => {
    if (actor().role !== 'PRINCIPAL') throw new Error(FORBIDDEN);
  };
  const cleanName = (raw: string) => {
    const name = raw.replace(/\s+/g, ' ').trim();
    if (name.length < MIN_FULL_NAME_LENGTH || name.length > MAX_FULL_NAME_LENGTH)
      throw new Error(`Họ và tên cần dài ${MIN_FULL_NAME_LENGTH}–${MAX_FULL_NAME_LENGTH} ký tự.`);
    return name;
  };
  const cleanClassName = (raw: string, selfId?: string) => {
    const name = raw.replace(/\s+/g, ' ').trim();
    if (!name || name.length > MAX_CLASS_NAME_LENGTH) throw new Error(`Tên lớp cần dài 1–${MAX_CLASS_NAME_LENGTH} ký tự.`);
    if (db.classes.some((c) => c.id !== selfId && c.name.toLowerCase() === name.toLowerCase()))
      throw new Error('Đã có lớp trùng tên.');
    return name;
  };
  const findTeacher = (id: string) => {
    const t = db.users.find((u) => u.id === id && u.role === 'TEACHER');
    if (!t) throw new Error('Không tìm thấy giáo viên.');
    return t;
  };
  /**
   * Ngân hàng câu hỏi (giống server): `hiddenQuestions` = BGH ẩn toàn trường (cột Hidden), `teacherHides` = giáo viên ẩn
   * cho lớp mình (bảng question_hides), `questionMeta` = người nhập + giáo viên sở hữu (CreatedBy / OwnerTeacherId).
   */
  const hiddenQuestions = new Set<string>();
  const teacherHides = new Set<string>();
  const hideKey = (teacherId: string, questionId: string) => `${teacherId}|${questionId}`;
  const questionMeta = new Map<string, { createdBy: string; createdAt: string; ownerId?: string }>();
  const requireStaff = () => {
    if (actor().role === 'STUDENT') throw new Error(FORBIDDEN);
  };
  const ownerOf = (q: Question) => questionMeta.get(q.id)?.ownerId;
  /** Giáo viên chỉ thấy câu chung + câu riêng của mình. */
  const visibleTo = (u: User, q: Question) => u.role !== 'TEACHER' || !ownerOf(q) || ownerOf(q) === u.id;
  const hiddenFor = (u: User, q: Question) =>
    hiddenQuestions.has(q.id) || (u.role === 'TEACHER' && teacherHides.has(hideKey(u.id, q.id)));
  const bankItem = (q: Question): QuestionBankItem => {
    const meta = questionMeta.get(q.id);
    const ownerId = meta?.ownerId;
    return {
      question: q,
      hidden: hiddenFor(actor(), q),
      hiddenBySchool: hiddenQuestions.has(q.id),
      attemptCount: db.attempts.filter((a) => a.questionId === q.id).length,
      ...(meta && { createdBy: meta.createdBy, createdAt: meta.createdAt }),
      ...(ownerId && { ownerId, ownerName: db.users.find((u) => u.id === ownerId)?.fullName }),
    };
  };
  const newId = (prefix: string) => `${prefix}-${crypto.randomUUID().replace(/-/g, '')}`;
  const lastWord = (fullName: string) => fullName.split(' ').at(-1) ?? fullName;
  /** Tạo tài khoản giáo viên / BGH (giống AccountService.CreateStaffAsync). */
  const createStaff = (
    role: 'TEACHER' | 'PRINCIPAL',
    prefix: string,
    fullName: string,
    username: string | undefined,
    classIds: string[],
  ): CreatedAccount => {
    const name = cleanName(fullName);
    const taken = new Set(db.users.map((u) => u.username));
    const requested = username?.trim().toLowerCase();
    if (requested) {
      if (!/^[a-z0-9._-]{3,32}$/.test(requested))
        throw new Error('Tên đăng nhập dài 3–32 ký tự, chỉ gồm chữ không dấu, số, dấu chấm, gạch dưới, gạch ngang.');
      if (taken.has(requested)) throw new Error('Tên đăng nhập này đã có người dùng.');
    }
    const user: User = {
      id: newId(prefix),
      role,
      fullName: name,
      username: requested || uniqueUsername(baseUsername(name), taken),
      mustChangePassword: true,
      classIds,
    };
    const tempPassword = generateTempPassword();
    db.users.push(user);
    passwords.set(user.id, tempPassword);
    return { id: user.id, fullName: user.fullName, username: user.username, tempPassword };
  };

  return {
    auth: {
      async login(username, password) {
        const user = db.users.find((u) => u.username === username.trim().toLowerCase());
        if (!user || password !== (passwords.get(user.id) ?? seed.DEFAULT_PASSWORD)) throw new Error('Sai tên đăng nhập hoặc mật khẩu.');
        if (user.role === 'STUDENT') throw new Error('Tài khoản học sinh vui lòng đăng nhập trên ứng dụng điện thoại.');
        currentUserId = user.id;
        return delay(user);
      },
      async getUser(id) {
        const user = db.users.find((u) => u.id === id) ?? null;
        if (user) currentUserId = user.id;
        return delay(user);
      },
      async changePassword(oldPassword, newPassword) {
        const user = db.users.find((u) => u.id === currentUserId);
        if (!user) throw new Error('Phiên đăng nhập đã hết, vui lòng đăng nhập lại.');
        if (oldPassword !== (passwords.get(user.id) ?? seed.DEFAULT_PASSWORD)) throw new Error('Mật khẩu hiện tại chưa đúng.');
        if (newPassword.length < MIN_PASSWORD_LENGTH) throw new Error(`Mật khẩu mới cần ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`);
        if (newPassword === oldPassword) throw new Error('Mật khẩu mới phải khác mật khẩu cũ.');
        passwords.set(user.id, newPassword);
        user.mustChangePassword = false;
        return delay(user);
      },
      logout() {
        currentUserId = null;
      },
      onSessionExpired() {
        return () => {};
      },
    },

    accounts: {
      async listStudents(classId) {
        const c = requireClass(classId);
        const rows: StudentAccount[] = c.studentIds.map(findUser).map((u) => ({
          id: u.id,
          fullName: u.fullName,
          username: u.username,
          dateOfBirth: u.dateOfBirth,
          mustChangePassword: u.mustChangePassword,
        }));
        rows.sort((a, b) => lastWord(a.fullName).localeCompare(lastWord(b.fullName), 'vi') || a.fullName.localeCompare(b.fullName, 'vi'));
        return delay(rows);
      },
      async addStudents(classId, students) {
        const c = requireClass(classId);
        if (students.length === 0) throw new Error('Danh sách học sinh đang trống.');
        if (students.length > MAX_STUDENTS_PER_BATCH) throw new Error(`Mỗi lần thêm tối đa ${MAX_STUDENTS_PER_BATCH} học sinh.`);
        const names = students.map((s) => cleanName(s.fullName));
        const taken = new Set(db.users.map((u) => u.username));
        const created: CreatedAccount[] = students.map((s, i) => {
          const user: User = {
            id: newId('hs'),
            role: 'STUDENT',
            fullName: names[i],
            username: uniqueUsername(baseUsername(names[i]), taken),
            mustChangePassword: true,
            classIds: [classId],
            dateOfBirth: s.dateOfBirth,
          };
          const tempPassword = generateTempPassword();
          db.users.push(user);
          c.studentIds.push(user.id);
          passwords.set(user.id, tempPassword);
          return { id: user.id, fullName: user.fullName, username: user.username, tempPassword };
        });
        return delay(created);
      },
      async removeStudent(classId, studentId) {
        const c = requireClass(classId);
        if (!c.studentIds.includes(studentId)) throw new Error('Không tìm thấy học sinh trong lớp.');
        c.studentIds = c.studentIds.filter((id) => id !== studentId);
        const u = findUser(studentId);
        u.classIds = u.classIds.filter((id) => id !== classId);
        disabled.add(studentId);
        return delay(undefined);
      },
      async resetPassword(userId) {
        const a = actor();
        const target = findUser(userId);
        const allowed =
          target.role === 'STUDENT'
            ? a.role === 'PRINCIPAL' ||
              (a.role === 'TEACHER' && db.classes.some((c) => a.classIds.includes(c.id) && c.studentIds.includes(userId)))
            : a.role === 'PRINCIPAL' && (target.role === 'TEACHER' || (target.role === 'PRINCIPAL' && target.id !== a.id));
        if (!allowed) throw new Error(FORBIDDEN);
        if (disabled.has(userId)) throw new Error('Tài khoản này đã bị khoá.');
        const tempPassword = generateTempPassword();
        passwords.set(userId, tempPassword);
        target.mustChangePassword = true;
        return delay({ username: target.username, tempPassword });
      },
      async listTeachers() {
        requirePrincipal();
        const rows: TeacherAccount[] = db.users
          .filter((u) => u.role === 'TEACHER')
          .map((u) => ({
            id: u.id,
            fullName: u.fullName,
            username: u.username,
            mustChangePassword: u.mustChangePassword,
            classIds: u.classIds,
          }));
        return delay(rows);
      },
      async createTeacher(fullName, username) {
        requirePrincipal();
        return delay(createStaff('TEACHER', 'gv', fullName, username, []));
      },
      async listPrincipals() {
        requirePrincipal();
        const rows: PrincipalAccount[] = db.users
          .filter((u) => u.role === 'PRINCIPAL' && !disabled.has(u.id))
          .map((u) => ({ id: u.id, fullName: u.fullName, username: u.username, mustChangePassword: u.mustChangePassword }));
        return delay(rows);
      },
      async createPrincipal(fullName, username) {
        requirePrincipal();
        return delay(createStaff('PRINCIPAL', 'bgh', fullName, username, db.classes.map((c) => c.id)));
      },
      async createClass(name, teacherId) {
        requirePrincipal();
        const clean = cleanClassName(name);
        const teacher = findTeacher(teacherId);
        const c: ClassRoom = { id: newId('class'), name: clean, teacherId, studentIds: [] };
        db.classes.push(c);
        teacher.classIds.push(c.id);
        db.users.filter((u) => u.role === 'PRINCIPAL').forEach((u) => u.classIds.push(c.id));
        return delay(c);
      },
      async updateClass(classId, changes) {
        requirePrincipal();
        const c = db.classes.find((x) => x.id === classId);
        if (!c) throw new Error('Không tìm thấy lớp.');
        if (changes.name !== undefined) c.name = cleanClassName(changes.name, c.id);
        if (changes.teacherId && changes.teacherId !== c.teacherId) {
          const next = findTeacher(changes.teacherId);
          const prev = db.users.find((u) => u.id === c.teacherId);
          if (prev) prev.classIds = prev.classIds.filter((id) => id !== c.id);
          if (!next.classIds.includes(c.id)) next.classIds.push(c.id);
          c.teacherId = next.id;
        }
        return delay(c);
      },
    },

    questions: {
      async list(filter = {}) {
        requireStaff();
        const me = actor();
        const topic = filter.topic?.trim().toLowerCase();
        const rows = db.questions
          .filter((q) => visibleTo(me, q))
          .filter((q) =>
            filter.scope === 'shared' ? !ownerOf(q) : filter.scope === 'mine' ? questionMeta.get(q.id)?.createdBy === me.id : true,
          )
          .filter((q) => !filter.ownerId || ownerOf(q) === filter.ownerId)
          .filter((q) => filter.includeHidden || !hiddenFor(me, q))
          .filter((q) => !topic || q.topic?.toLowerCase() === topic)
          .filter((q) => !filter.skill || q.skill === filter.skill)
          .filter((q) => !filter.level || q.level === filter.level)
          .filter((q) => !filter.type || q.type === filter.type)
          .map(bankItem);
        return delay(rows);
      },
      async topics() {
        requireStaff();
        const me = actor();
        const set = new Set(
          db.questions.filter((q) => visibleTo(me, q)).map((q) => q.topic).filter((t): t is string => !!t),
        );
        return delay([...set].sort((a, b) => a.localeCompare(b, 'vi')));
      },
      async import(questions, dryRun) {
        requireStaff();
        if (questions.length === 0) throw new Error('Chưa có câu hỏi nào để nhập.');
        if (questions.length > MAX_IMPORT) throw new Error(`Mỗi lần nhập tối đa ${MAX_IMPORT} câu.`);
        const taken = new Set(db.questions.map((q) => q.id));
        const inFile = new Set<string>();
        const errors: ImportError[] = [];
        const valid = questions.flatMap((raw, i) => {
          let q = normalizeQuestion(raw);
          const rowErrors: string[] = [];
          if (!q.id) q = { ...q, id: newId('gv').slice(0, 11) };
          else if (taken.has(q.id)) rowErrors.push(`Mã câu "${q.id}" đã có trong ngân hàng.`);
          else if (inFile.has(q.id)) rowErrors.push(`Mã câu "${q.id}" bị trùng trong file.`);
          inFile.add(q.id);
          rowErrors.push(...validateQuestion(q));
          errors.push(...rowErrors.map((message) => ({ row: i + 1, message })));
          return rowErrors.length ? [] : [compactQuestion(q)];
        });
        if (errors.length) return delay({ created: 0, errors, questions: valid });
        if (!dryRun) {
          const createdAt = new Date().toISOString();
          for (const q of valid) {
            db.questions.push(q);
            // Giáo viên nhập = câu riêng của giáo viên đó; BGH nhập = câu chung.
            const me = actor();
            questionMeta.set(q.id, { createdBy: me.id, createdAt, ...(me.role === 'TEACHER' && { ownerId: me.id }) });
          }
        }
        return delay({ created: valid.length, errors, questions: valid });
      },
      async setHidden(questionId, hidden) {
        requireStaff();
        const me = actor();
        const q = findQuestion(questionId);
        if (!visibleTo(me, q)) throw new Error(`Không tìm thấy câu hỏi ${questionId}.`);
        if (me.role === 'TEACHER') {
          if (!hidden && hiddenQuestions.has(q.id)) throw new Error('Câu này đã được ban giám hiệu ẩn toàn trường.');
          if (hidden) teacherHides.add(hideKey(me.id, q.id));
          else teacherHides.delete(hideKey(me.id, q.id));
        } else if (hidden) hiddenQuestions.add(q.id);
        else hiddenQuestions.delete(q.id);
        return delay(bankItem(q));
      },
    },

    classes: {
      async listClasses(actor) {
        return delay(db.classes.filter((c) => actor.classIds.includes(c.id)));
      },
      async getDashboard(classId) {
        const classRoom = db.classes.find((c) => c.id === classId);
        if (!classRoom) throw new Error('Không tìm thấy lớp.');
        const rows = classRoom.studentIds
          .map((id) => ({ student: findUser(id), status: statusOf(id) }))
          .sort((a, b) => compareStatus(a.status, b.status));
        const ids = new Set(classRoom.studentIds);
        const isTeacher = db.users.find((u) => u.id === currentUserId)?.role === 'TEACHER';
        const result: ClassDashboard = {
          classRoom,
          weekStart: seed.CURRENT_WEEK,
          weekNumber: seed.WEEKS.indexOf(seed.CURRENT_WEEK) + 1,
          rows,
          // Nhắc đề xuất quá hạn chỉ dành cho giáo viên.
          overdueProposals: isTeacher
            ? db.proposals.filter(
                (p) =>
                  p.decision === 'PENDING' &&
                  p.studentIds.some((id) => ids.has(id)) &&
                  daysSince(p.createdAt) >= WEEKLY_RULES.remindAfterDays,
              ).length
            : undefined,
        };
        return delay(result);
      },
      async getStudentDetail(studentId) {
        const student = findUser(studentId);
        const history = sortHistoryDesc(historyOf(studentId)).reverse();
        const attempts: AttemptView[] = db.attempts
          .filter((a) => a.studentId === studentId)
          .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
          .map((attempt) => ({ attempt, question: findQuestion(attempt.questionId) }));
        const progress = db.progress[studentId] ?? { assigned: 0, completed: 0 };
        const detail: StudentDetail = {
          student,
          status: statusOf(studentId),
          history,
          skillTrends: skillTrends(history),
          assigned: progress.assigned,
          completed: progress.completed,
          attempts,
          approvedComments: db.proposals.filter(
            (p) => p.kind === 'AI_COMMENT' && isApproved(p) && p.studentIds.includes(studentId),
          ),
          errorCounts: countErrors(weekAttempts(studentId), questionMap()),
          currentWeek: (() => {
            const graded = weekAttempts(studentId).filter((a) => a.result);
            return {
              weekStart: seed.CURRENT_WEEK,
              scores: weightedRatioScorer.score(graded, questionMap()),
              attemptCount: graded.length,
            };
          })(),
        };
        return delay(detail);
      },
      async overrideStatus(actor, studentId, color, reason) {
        assertTeacher(actor);
        if (!reason.trim()) throw new Error('Cần nhập lý do đổi màu.');
        db.overrides[studentId] = { color, reason: reason.trim(), weekStart: seed.CURRENT_WEEK };
        return delay(undefined);
      },
      async clearOverride(actor, studentId) {
        assertTeacher(actor);
        delete db.overrides[studentId];
        return delay(undefined);
      },
      async reevaluate(actor, classId) {
        assertTeacher(actor);
        if (!actor.classIds.includes(classId)) throw new Error('Bạn không có quyền thực hiện thao tác này.');
        // Bản mock không tính lại điểm tuần; chỉ thêm (một lần) vài đề xuất mẫu cố định như server sinh theo luật.
        const now = new Date().toISOString();
        const fresh = seed.REEVALUATE_PROPOSALS.filter((p) => !db.proposals.some((x) => x.id === p.id)).map((p) => ({
          ...structuredClone(p),
          createdAt: now,
          weekStart: seed.CURRENT_WEEK,
        }));
        db.proposals.push(...fresh);
        const dashboard = await this.getDashboard(classId);
        const result: ReevaluateResult = { dashboard, updatedStudents: 0, createdProposals: fresh.length };
        return delay(result);
      },
    },

    reviews: {
      async listPending(classId) {
        const classRoom = db.classes.find((c) => c.id === classId);
        const ids = new Set(classRoom?.studentIds ?? []);
        const items: ReviewItem[] = db.attempts
          .filter((a) => ids.has(a.studentId))
          .filter((a) => a.gradingStatus === 'GRADED' || a.gradingStatus === 'NEEDS_REVIEW')
          .map((attempt) => ({ attempt, question: findQuestion(attempt.questionId), student: findUser(attempt.studentId) }))
          .filter((x) => x.question.type === 'WRITE' || x.question.type === 'SPEAK')
          // Máy nghe không rõ lên đầu, sau đó bài cũ trước.
          .sort((a, b) => {
            const na = a.attempt.gradingStatus === 'NEEDS_REVIEW' ? 0 : 1;
            const nb = b.attempt.gradingStatus === 'NEEDS_REVIEW' ? 0 : 1;
            return na - nb || a.attempt.submittedAt.localeCompare(b.attempt.submittedAt);
          });
        return delay(items);
      },
      async saveReview(actor, attemptId, rubric, errorCodes) {
        assertTeacher(actor);
        const a = db.attempts.find((x) => x.id === attemptId);
        if (!a) throw new Error('Không tìm thấy bài làm.');
        const type = findQuestion(a.questionId).type;
        if (type !== 'WRITE' && type !== 'SPEAK') throw new Error('Chỉ chấm lại câu viết hoặc câu nói.');
        // Chuẩn hoá lại theo thang 7/2/1 (ném lỗi nếu focus/expression ngoài giá trị cho phép).
        const checked = buildRubric(rubric.content, rubric.focus, rubric.expression);
        a.rubric = checked;
        a.result = resultFromTotal(checked.total);
        a.errorCodes = errorCodes;
        a.gradingStatus = 'TEACHER_EDITED';
        // Bộ đếm lỗi và hồ sơ trong tuần tính lại từ bài làm mỗi lần mở chi tiết học sinh.
        return delay(a);
      },
      async getAudio() {
        // Dữ liệu giả lập không có file ghi âm thật.
        return null;
      },
    },

    proposals: {
      async list(actor, classId) {
        const classRoom = db.classes.find((c) => c.id === classId);
        const ids = new Set(classRoom?.studentIds ?? []);
        const visible = db.proposals
          .filter((p) => p.studentIds.some((id) => ids.has(id)))
          // Ban giám hiệu chỉ thấy những gì giáo viên đã duyệt.
          .filter((p) => actor.role === 'TEACHER' || isApproved(p))
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        return delay(visible);
      },
      async decide(actor, proposalId, action) {
        assertTeacher(actor);
        const p = db.proposals.find((x) => x.id === proposalId);
        if (!p) throw new Error('Không tìm thấy đề xuất.');
        if (p.decision !== 'PENDING') throw new Error('Đề xuất này đã được xử lý.');
        // Kiểm tra trước khi ghi để không để lại trạng thái nửa vời khi lỗi.
        if (action.decision === 'EDITED' && !action.editedBody.trim()) {
          throw new Error('Nội dung chỉnh sửa không được để trống.');
        }
        const plan = action.decision === 'EDITED' ? action.editedPlan : undefined;
        if (plan) {
          if (p.kind !== 'WEEKLY_PLAN') throw new Error('Chỉ kế hoạch tuần mới chỉnh được số bài.');
          if (!Number.isInteger(plan.count) || plan.count < 1 || plan.count > MAX_PLAN_COUNT) {
            throw new Error(`Số bài phải từ 1 đến ${MAX_PLAN_COUNT}.`);
          }
        }
        p.decision = action.decision;
        if (action.decision === 'EDITED') p.editedBody = action.editedBody.trim();
        if (plan) p.data = { ...p.data, edited: plan };
        if (action.decision === 'REJECTED') p.rejectReason = action.rejectReason?.trim() || undefined;
        return delay(p);
      },
    },

    realtime: {
      // Mock không có server đẩy sự kiện.
      onAttemptGraded() {
        return () => {};
      },
    },
  };
}
