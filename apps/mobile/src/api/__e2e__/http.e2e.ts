/**
 * Kiểm thử tích hợp bản http với backend thật. Mặc định bỏ qua; chạy khi có biến KHKT_E2E_API_URL, ví dụ:
 *   cd backend/src/Khkt.Api && ASPNETCORE_URLS=http://localhost:5101 dotnet run
 *   cd apps/mobile && KHKT_E2E_API_URL=http://localhost:5101 npm run test:e2e   (config: jest.e2e.config.js)
 * Backend phải chạy DB trong bộ nhớ + dữ liệu demo + bộ chấm Fake (mặc định ở Development).
 */
import { buildAttempt } from '../../domain/grading';
import type { Attempt } from '../../domain/types';
import { createHttpApi, TokenStore } from '../http';
import { ApiError, GradingUpdate, RealtimeConnection } from '../types';

const BASE_URL = process.env.KHKT_E2E_API_URL;
const run = BASE_URL ? describe : describe.skip;

function memoryTokenStore(): TokenStore {
  let t: string | null = null;
  return { get: async () => t, set: async (v) => void (t = v) };
}

function waitFor<T>(check: () => T | undefined, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      const v = check();
      if (v !== undefined) return resolve(v);
      if (Date.now() - started > timeoutMs) return reject(new Error('Hết thời gian chờ'));
      setTimeout(tick, 200);
    };
    tick();
  });
}

run('http api ↔ backend thật', () => {
  jest.setTimeout(60_000);
  const store = memoryTokenStore();
  const api = createHttpApi({
    baseUrl: BASE_URL ?? '',
    tokenStore: store,
    // Node không có kiểu { uri } của React Native → gửi Blob
    // Server kiểm magic bytes: giả file m4a (hộp "ftyp" ở byte 4–7)
    makeAudioPart: async (_uri, _name, type) => {
      const bytes = new Uint8Array(2048).fill(7);
      bytes.set([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20]);
      return new Blob([bytes], { type });
    },
  });
  const received: GradingUpdate[] = [];
  let conn: RealtimeConnection | null = null;
  let connectedCount = 0;

  afterAll(async () => {
    await conn?.stop();
  });

  it('đăng nhập sai → lỗi AUTH với câu báo tiếng Việt, không phát sự kiện 401', async () => {
    let fired = false;
    const off = api.auth.onUnauthorized(() => (fired = true));
    await expect(api.auth.login('an.150313', 'sai-mat-khau')).rejects.toMatchObject({ kind: 'AUTH', message: 'Tên đăng nhập hoặc mật khẩu chưa đúng.' });
    off();
    expect(fired).toBe(false);
  });

  it('giáo viên không đăng nhập được trên app (app=MOBILE → 403)', async () => {
    await expect(api.auth.login('gv.lan', '123456')).rejects.toMatchObject({ kind: 'AUTH', status: 403 });
  });

  let studentId = '';
  it('đăng nhập học sinh, đổi mật khẩu lần đầu', async () => {
    const u = await api.auth.login('an.150313', '123456');
    expect(u.role).toBe('STUDENT');
    studentId = u.id;
    if (u.mustChangePassword) {
      const changed = await api.auth.changePassword(u.id, '123456', '654321');
      expect(changed.mustChangePassword).toBe(false);
      // đổi lại để chạy test lần sau trên cùng server vẫn được
      await api.auth.changePassword(u.id, '654321', '123456');
    }
    expect(await store.get()).toBeTruthy();
  });

  it('mở SignalR', async () => {
    conn = api.realtime.connect({ onGradingUpdated: (u) => received.push(u), onConnected: () => (connectedCount += 1) });
    await waitFor(() => (conn?.isConnected() ? true : undefined), 15_000);
    expect(connectedCount).toBeGreaterThanOrEqual(1);
  });

  let attempts: Attempt[] = [];
  it('tải đề, gửi lô (MCQ + WRITE + SPEAK), gửi lại thì DUPLICATE', async () => {
    const a = await api.assessment.getPlacementAssessment();
    expect(a.questions.length).toBeGreaterThan(0);
    const mcq = a.questions.find((q) => q.type === 'MCQ')!;
    const write = a.questions.find((q) => q.type === 'WRITE')!;
    const speak = a.questions.find((q) => q.type === 'SPEAK')!;
    const startedAt = new Date(Date.now() - 60_000).toISOString();
    const submittedAt = new Date().toISOString();
    const id = (k: string) => `e2e-${k}-${Date.now().toString(36)}`;
    attempts = [
      buildAttempt({ id: id('mcq'), studentId, question: mcq, answer: { optionId: mcq.correctOptionId }, startedAt, submittedAt }),
      buildAttempt({
        id: id('write'),
        studentId,
        question: write,
        answer: { text: 'Nhà Trần đánh thắng quân Mông Nguyên nhờ đoàn kết toàn dân và cách đánh tài giỏi của Trần Hưng Đạo.' },
        startedAt,
        submittedAt,
      }),
      // SPEAK gửi kèm audioUri trên máy → server giữ PENDING chờ file
      buildAttempt({ id: id('speak'), studentId, question: speak, answer: { audioUri: 'file:///data/recordings/rec-1.m4a' }, startedAt, submittedAt }),
    ];
    expect(attempts.map((x) => x.gradingStatus)).toEqual(['LOCAL', 'PENDING', 'PENDING']);

    const r1 = await api.attempts.submitBatch(attempts);
    expect(r1.map((r) => r.status)).toEqual(['ACCEPTED', 'ACCEPTED', 'ACCEPTED']);
    expect(r1.map((r) => r.gradingStatus)).toEqual(['LOCAL', 'PENDING', 'PENDING']);
    const r2 = await api.attempts.submitBatch(attempts);
    expect(r2.map((r) => r.status)).toEqual(['DUPLICATE', 'DUPLICATE', 'DUPLICATE']);
    await api.attempts.submitAttempt(attempts[0]); // gửi lẻ cũng idempotent
  });

  it('câu WRITE: nhận kết quả chấm qua SignalR', async () => {
    const u = await waitFor(() => received.find((x) => x.id === attempts[1].id), 30_000);
    expect(['GRADED', 'NEEDS_REVIEW']).toContain(u.gradingStatus);
    if (u.gradingStatus === 'GRADED') expect(u.rubric?.total).toBeGreaterThanOrEqual(0);
  });

  it('câu SPEAK: chưa có file thì vẫn PENDING; gửi file → có kết quả qua SignalR', async () => {
    const before = await api.attempts.getGradingUpdates([attempts[2].id]);
    expect(before).toEqual([]);
    await api.attempts.uploadAudio(attempts[2].id, 'file:///data/recordings/rec-1.m4a');
    await api.attempts.uploadAudio(attempts[2].id, 'file:///data/recordings/rec-1.m4a'); // gửi lại: bỏ qua
    const u = await waitFor(() => received.find((x) => x.id === attempts[2].id), 30_000);
    expect(['GRADED', 'NEEDS_REVIEW']).toContain(u.gradingStatus);
  });

  it('hỏi lại grading-updates (đường dự phòng) và lấy hồ sơ tuần', async () => {
    const ups = await api.attempts.getGradingUpdates(attempts.map((x) => x.id));
    expect(ups.map((x) => x.id).sort()).toEqual(attempts.map((x) => x.id).sort());
    const snap = await api.profile.getLatestSnapshot(studentId);
    expect(snap === null || snap.studentId === studentId).toBe(true);
  });

  it('token sai → 401 → báo đăng xuất và xoá token', async () => {
    await store.set('token-sai');
    let fired = false;
    const off = api.auth.onUnauthorized(() => (fired = true));
    const err = await api.assessment.getPlacementAssessment().catch((e: unknown) => e);
    off();
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).kind).toBe('AUTH');
    expect(fired).toBe(true);
    expect(await store.get()).toBeNull();
  });
});
