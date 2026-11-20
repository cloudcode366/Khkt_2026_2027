// Bản cài đặt mock: dữ liệu giữ trong bộ nhớ (tải lại trang là về dữ liệu gốc).
import { buildRubric, resultFromTotal } from '../../domain/rubric';
import { compareStatus, computeStudentStatus, skillTrends, sortHistoryDesc } from '../../domain/status';
import { weightedRatioScorer } from '../../domain/skillScorer';
import type { Proposal, Question, StudentStatus, User } from '../../domain/types';
import { WEEKLY_RULES, countErrors, inWeek } from '../../domain/weekly';
import type { Api, AttemptView, ClassDashboard, ReevaluateResult, ReviewItem, StudentDetail } from '../types';
import { MAX_PLAN_COUNT, MIN_PASSWORD_LENGTH } from '../../domain/limits';
import { daysSince } from '../../lib/format';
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
  let currentUserId: string | null = null;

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
