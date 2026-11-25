// Kiểm tra bản http với backend thật. Chỉ chạy khi có API_E2E_URL, ví dụ:
//   API_E2E_URL=http://localhost:5102 npx vitest run src/api/http
// Backend: DB trong bộ nhớ + dữ liệu demo + bộ chấm Fake (xem backend/README.md).
// Lưu ý: test sửa dữ liệu (duyệt đề xuất, sửa điểm) → khởi động lại backend trước khi chạy lại.
import { describe, expect, it } from 'vitest';
import type { AttemptGradedEvent } from '../types';
import { ApiError, createHttpApi } from '.';

// tsconfig app không có kiểu node → đọc process qua globalThis.
const URL_ = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.API_E2E_URL;
const PASSWORD = '123456';

interface AuthBody {
  token: string;
  user: { id: string; mustChangePassword: boolean };
}

async function postJson(path: string, body: unknown, token?: string): Promise<AuthBody> {
  const res = await fetch(`${URL_}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  expect(res.status).toBe(200);
  return (await res.json()) as AuthBody;
}

/**
 * Học sinh seed bị bắt đổi mật khẩu lần đầu (K13): server trả 403 cho mọi API khác tới khi đổi. Đổi một lần rồi giữ
 * token mới cho cả lượt chạy (đổi mật khẩu thu hồi token cũ, và mật khẩu 123456 không còn dùng được).
 */
const studentSessions = new Map<string, Promise<{ token: string; id: string }>>();
function studentToken(username: string): Promise<{ token: string; id: string }> {
  let session = studentSessions.get(username);
  if (!session) {
    session = (async () => {
      let auth = await postJson('/api/auth/login', { username, password: PASSWORD, app: 'MOBILE' });
      if (auth.user.mustChangePassword) {
        auth = await postJson(
          '/api/auth/change-password',
          { oldPassword: PASSWORD, newPassword: `e2e-${Date.now()}` },
          auth.token,
        );
      }
      return { token: auth.token, id: auth.user.id };
    })();
    studentSessions.set(username, session);
  }
  return session;
}

async function submitAsStudent(username: string, questionId: string, answer: Record<string, string>) {
  const { token, id: studentId } = await studentToken(username);
  const id = `e2e-${questionId}-${Date.now()}`;
  const now = new Date().toISOString();
  const res = await fetch(`${URL_}/api/attempts/batch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      attempts: [
        {
          id, studentId, questionId, answer, startedAt: now, submittedAt: now,
          durationMs: 60000, errorCodes: [], gradingStatus: 'LOCAL', synced: false,
        },
      ],
    }),
  });
  expect(res.status).toBe(200);
  return { id, token };
}

function waitFor<T>(register: (resolve: (v: T) => void) => () => void, ms = 15000): Promise<T> {
  return new Promise((resolve, reject) => {
    let off = () => {};
    const timer = setTimeout(() => {
      off();
      reject(new Error('Hết thời gian chờ sự kiện SignalR.'));
    }, ms);
    off = register((v) => {
      clearTimeout(timer);
      off();
      resolve(v);
    });
  });
}

describe.skipIf(!URL_)('http api (backend thật)', () => {
  it('giáo viên: đăng nhập, bảng theo dõi, chấm bài qua SignalR, sửa điểm, ghi âm, đề xuất', async () => {
    const api = createHttpApi({ baseUrl: URL_! });
    await expect(api.auth.login('gv.lan', 'sai')).rejects.toThrow('Tên đăng nhập hoặc mật khẩu chưa đúng.');
    await expect(api.auth.login('an.150313', PASSWORD)).rejects.toThrow(/học sinh/);

    const gv = await api.auth.login('gv.lan', PASSWORD);
    expect(gv.role).toBe('TEACHER');
    expect(await api.auth.getUser(gv.id)).toMatchObject({ username: 'gv.lan' });
    const classes = await api.classes.listClasses(gv);
    const classId = classes[0].id;

    const dash = await api.classes.getDashboard(classId);
    expect(dash.classRoom.name).toBe('7A');
    expect(dash.rows.length).toBe(dash.classRoom.studentIds.length);
    const cuong = dash.rows.find((r) => r.student.username === 'cuong.090113')!;
    expect(cuong.status.color).toBe('RED');

    const detail = await api.classes.getStudentDetail(cuong.student.id);
    expect(detail.history.length).toBeGreaterThan(0);
    expect(detail.attempts.length).toBeGreaterThan(0);

    await api.classes.overrideStatus(gv, cuong.student.id, 'YELLOW', 'Em tiến bộ trên lớp');
    expect((await api.classes.getDashboard(classId)).rows.find((r) => r.student.id === cuong.student.id)!.status
      .overriddenByTeacher).toEqual({ color: 'YELLOW', reason: 'Em tiến bộ trên lớp' });
    await expect(api.classes.overrideStatus(gv, cuong.student.id, 'GREEN', ' ')).rejects.toThrow('Cần nhập lý do đổi màu.');
    await api.classes.clearOverride(gv, cuong.student.id);

    // SignalR: học sinh gửi câu viết → bộ chấm Fake chấm → giáo viên nhận attemptGraded.
    const events: (AttemptGradedEvent | null)[] = [];
    const offAll = api.realtime.onAttemptGraded((e) => events.push(e));
    await new Promise((r) => setTimeout(r, 1500)); // chờ kết nối hub
    const graded = waitFor<AttemptGradedEvent | null>((res) => api.realtime.onAttemptGraded(res));
    const write = await submitAsStudent('binh.220713', 'write-1', {
      text: 'Năm 1288 Trần Hưng Đạo cho cắm cọc dưới sông Bạch Đằng, quân ta đánh tan giặc.',
    });
    const ev = await graded;
    expect(ev).toMatchObject({ attemptId: write.id, gradingStatus: 'GRADED' });

    const pending = await api.reviews.listPending(classId);
    const item = pending.find((p) => p.attempt.id === write.id)!;
    expect(item.question.type).toBe('WRITE');
    expect(item.attempt.rubric).toBeDefined();

    const saved = await api.reviews.saveReview(gv, write.id, { content: 5, focus: 2, expression: 0.5, total: 7.5 }, ['C2']);
    expect(saved).toMatchObject({ gradingStatus: 'TEACHER_EDITED', rubric: { total: 7.5 }, result: 'PARTIAL', errorCodes: ['C2'] });
    expect((await api.reviews.listPending(classId)).some((p) => p.attempt.id === write.id)).toBe(false);
    await expect(
      api.reviews.saveReview(gv, write.id, { content: 5, focus: 3, expression: 0.5, total: 8.5 }, []),
    ).rejects.toBeInstanceOf(ApiError);

    // Ghi âm: học sinh gửi câu nói + file → giáo viên tải được file kèm token.
    const speakGraded = waitFor<AttemptGradedEvent | null>((res) =>
      api.realtime.onAttemptGraded((e) => e?.questionId === 'speak-1' && res(e)),
    );
    const speak = await submitAsStudent('binh.220713', 'speak-1', { audioUri: 'file:///data/rec.m4a' });
    const form = new FormData();
    // Server kiểm magic bytes: file "m4a" giả phải có hộp ftyp ở byte 4–7.
    const m4a = new Uint8Array(2048);
    m4a.set([0, 0, 0, 0x18, ...new TextEncoder().encode('ftypM4A ')]);
    form.append('file', new Blob([m4a], { type: 'audio/mp4' }), 'rec.m4a');
    const up = await fetch(`${URL_}/api/attempts/${speak.id}/audio`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${speak.token}` },
      body: form,
    });
    expect(up.status).toBe(200);
    await speakGraded;
    const speakItem = (await api.reviews.listPending(classId)).find((p) => p.attempt.id === speak.id)!;
    expect(speakItem.attempt.answer.audioUri).toBe(`/api/attempts/${speak.id}/audio`);
    const blob = await api.reviews.getAudio(speak.id);
    expect(blob?.size).toBe(2048);
    expect(await api.reviews.getAudio(write.id)).toBeNull(); // câu viết không có ghi âm → 404 → null

    offAll();
    expect(events.length).toBeGreaterThan(0);

    // Đề xuất
    const proposals = await api.proposals.list(gv, classId);
    const p = proposals.find((x) => x.decision === 'PENDING')!;
    const decided = await api.proposals.decide(gv, p.id, { decision: 'EDITED', editedBody: 'Nội dung cô sửa' });
    expect(decided).toMatchObject({ decision: 'EDITED', editedBody: 'Nội dung cô sửa' });
    await expect(api.proposals.decide(gv, p.id, { decision: 'ACCEPTED' })).rejects.toThrow('Đề xuất này đã được xử lý.');

    api.auth.logout();
    expect(await api.auth.getUser(gv.id)).toBeNull();
  }, 60000);

  it('đánh giá lại tuần, bộ đếm lỗi, nhắc quá hạn; ban giám hiệu không bấm được', async () => {
    const api = createHttpApi({ baseUrl: URL_! });
    const gv = await api.auth.login('gv.lan', PASSWORD);
    const r = await api.classes.reevaluate(gv, gv.classIds[0]);
    expect(r.dashboard.rows.length).toBeGreaterThan(0);
    expect(typeof r.dashboard.overdueProposals).toBe('number');
    expect((await api.classes.reevaluate(gv, gv.classIds[0])).createdProposals).toBe(0);
    const detail = await api.classes.getStudentDetail('hs-cuong');
    expect(Array.isArray(detail.errorCounts)).toBe(true);
    expect(detail.currentWeek?.scores).toBeDefined();

    const bghApi = createHttpApi({ baseUrl: URL_! });
    const bgh = await bghApi.auth.login('bgh.hung', PASSWORD);
    await expect(bghApi.classes.reevaluate(bgh, bgh.classIds[0])).rejects.toMatchObject({ status: 403 });
    expect((await bghApi.classes.getDashboard(bgh.classIds[0])).overdueProposals).toBeUndefined();
  });

  it('token hỏng → 401 → báo hết phiên', async () => {
    const api = createHttpApi({
      baseUrl: URL_!,
      store: (() => {
        let s: { token: string; expiresAt: string } | null = { token: 'hong', expiresAt: '2999-01-01T00:00:00Z' };
        return { get: () => s, set: (v) => (s = v) };
      })(),
    });
    let expired = 0;
    api.auth.onSessionExpired(() => expired++);
    await expect(api.classes.getDashboard('7a')).rejects.toMatchObject({ status: 401 });
    expect(expired).toBe(1);
  });

  it('ban giám hiệu chỉ xem', async () => {
    const api = createHttpApi({ baseUrl: URL_! });
    const bgh = await api.auth.login('bgh.hung', PASSWORD);
    expect(bgh.role).toBe('PRINCIPAL');
    const classId = (await api.classes.listClasses(bgh))[0].id;
    expect((await api.classes.getDashboard(classId)).rows.length).toBeGreaterThan(0);
    const proposals = await api.proposals.list(bgh, classId);
    expect(proposals.length).toBeGreaterThan(0);
    expect(proposals.every((p) => p.decision === 'ACCEPTED' || p.decision === 'EDITED')).toBe(true);
    await expect(api.reviews.listPending(classId)).rejects.toMatchObject({ status: 403 });
    await expect(api.proposals.decide(bgh, proposals[0].id, { decision: 'ACCEPTED' })).rejects.toMatchObject({
      status: 403,
    });
    const studentId = (await api.classes.getDashboard(classId)).rows[0].student.id;
    await expect(api.classes.overrideStatus(bgh, studentId, 'RED', 'x')).rejects.toMatchObject({ status: 403 });
  });

  it('quản lý tài khoản: thêm học sinh, cấp lại mật khẩu, gỡ khỏi lớp; BGH tạo giáo viên + lớp', async () => {
    const api = createHttpApi({ baseUrl: URL_! });
    const gv = await api.auth.login('gv.lan', PASSWORD);
    const classId = gv.classIds[0];
    const before = await api.accounts.listStudents(classId);
    const [created] = await api.accounts.addStudents(classId, [{ fullName: 'Học Sinh Thử E2E', dateOfBirth: '2013-04-05' }]);
    expect(created.username).toMatch(/^eehst\d*$/); // chữ số bị bỏ khi sinh tên đăng nhập
    expect(created.tempPassword).toHaveLength(8);
    expect(await api.accounts.listStudents(classId)).toHaveLength(before.length + 1);
    const login = await postJson('/api/auth/login', { username: created.username, password: created.tempPassword, app: 'MOBILE' });
    expect(login.user.mustChangePassword).toBe(true);

    const reset = await api.accounts.resetPassword(created.id);
    expect(reset.username).toBe(created.username);
    await api.accounts.removeStudent(classId, created.id);
    expect((await api.accounts.listStudents(classId)).some((s) => s.id === created.id)).toBe(false);
    await expect(api.accounts.listTeachers()).rejects.toMatchObject({ status: 403 });

    const bghApi = createHttpApi({ baseUrl: URL_! });
    await bghApi.auth.login('bgh.hung', PASSWORD);
    expect((await bghApi.accounts.listPrincipals()).some((p) => p.username === 'bgh.hung')).toBe(true);
    const teacher = await bghApi.accounts.createTeacher('Giáo Viên Thử E2E');
    const cls = await bghApi.accounts.createClass(`E2E-${Date.now()}`, teacher.id);
    expect((await bghApi.accounts.listTeachers()).find((t) => t.id === teacher.id)?.classIds).toEqual([cls.id]);
    await expect(api.accounts.listStudents(cls.id)).rejects.toMatchObject({ status: 403 });
  });
});
