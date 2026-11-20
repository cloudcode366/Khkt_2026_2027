import type { Attempt, User } from '../domain/types';
import { isOnline } from '../net/network';
import { loadJson, saveJson, StorageKeys } from '../storage/storage';
import {
  DEFAULT_PASSWORD,
  PLACEMENT_ASSESSMENT_ID,
  PLACEMENT_ASSESSMENT_TITLE,
  PLACEMENT_QUESTIONS,
  USERS,
  WEEKLY_SNAPSHOTS,
} from '../mock/seed';
import { mockGrade } from '../mock/mockGrader';
import { Api, ApiError, GradingUpdate, SubmitResult } from './types';

/** Thời gian giả lập AI chấm một câu viết/nói (sau này kết quả đến qua SignalR). */
export const MOCK_GRADING_DELAY_MS = 6000;
const LATENCY_MS = 400;

/** "Server" giả, lưu trên máy để mở lại app vẫn nhớ mật khẩu đã đổi. */
interface MockServerState {
  passwords: Record<string, string>; // userId → mật khẩu
  passwordChanged: string[]; // userId đã đổi mật khẩu lần đầu
  received: Record<string, { attempt: Attempt; receivedAt: number }>;
}

let cache: MockServerState | null = null;
async function state(): Promise<MockServerState> {
  if (!cache) {
    cache = (await loadJson<MockServerState>(StorageKeys.mockServer)) ?? { passwords: {}, passwordChanged: [], received: {} };
  }
  return cache;
}
async function persist(): Promise<void> {
  if (cache) await saveJson(StorageKeys.mockServer, cache);
}

/** Giả lập một lần gọi mạng: trễ một chút, và lỗi nếu đang mất mạng. */
async function network(): Promise<void> {
  if (!isOnline()) throw new ApiError('NETWORK', 'Không có kết nối mạng');
  await new Promise((r) => setTimeout(r, LATENCY_MS));
  if (!isOnline()) throw new ApiError('NETWORK', 'Mất kết nối mạng');
}

function withServerFlags(user: User, s: MockServerState): User {
  return { ...user, mustChangePassword: user.mustChangePassword && !s.passwordChanged.includes(user.id) };
}

export const mockApi: Api = {
  auth: {
    async login(username, password) {
      await network();
      const s = await state();
      const user = USERS.find((u) => u.username === username.trim().toLowerCase());
      const expected = user ? (s.passwords[user.id] ?? DEFAULT_PASSWORD) : undefined;
      if (!user || expected !== password) throw new ApiError('AUTH', 'Tên đăng nhập hoặc mật khẩu chưa đúng');
      if (user.role !== 'STUDENT') throw new ApiError('AUTH', 'Tài khoản này dành cho thầy cô, vui lòng dùng trang web.');
      return withServerFlags(user, s);
    },
    async changePassword(userId, oldPassword, newPassword) {
      await network();
      const s = await state();
      const user = USERS.find((u) => u.id === userId);
      if (!user) throw new ApiError('AUTH', 'Không tìm thấy tài khoản');
      if ((s.passwords[userId] ?? DEFAULT_PASSWORD) !== oldPassword) throw new ApiError('AUTH', 'Mật khẩu hiện tại chưa đúng');
      s.passwords[userId] = newPassword;
      if (!s.passwordChanged.includes(userId)) s.passwordChanged.push(userId);
      await persist();
      return withServerFlags(user, s);
    },
    async logout() {
      // mock không có token
    },
    onUnauthorized() {
      return () => undefined;
    },
  },

  assessment: {
    async getPlacementAssessment() {
      await network();
      return { id: PLACEMENT_ASSESSMENT_ID, title: PLACEMENT_ASSESSMENT_TITLE, questions: PLACEMENT_QUESTIONS };
    },
  },

  attempts: {
    async submitAttempt(attempt) {
      await network();
      const s = await state();
      if (!s.received[attempt.id]) {
        s.received[attempt.id] = { attempt: { ...attempt, synced: true }, receivedAt: Date.now() };
        await persist();
      }
    },
    async submitBatch(attempts) {
      const results: SubmitResult[] = [];
      for (const a of attempts) {
        const dup = Boolean((await state()).received[a.id]);
        await mockApi.attempts.submitAttempt(a);
        results.push({ id: a.id, status: dup ? 'DUPLICATE' : 'ACCEPTED', gradingStatus: a.gradingStatus });
      }
      return results;
    },
    async uploadAudio() {
      // mock: chấm giả không cần file, coi như gửi thành công
      await network();
    },
    async getGradingUpdates(attemptIds) {
      await network();
      const s = await state();
      const now = Date.now();
      const updates: GradingUpdate[] = [];
      for (const id of attemptIds) {
        const rec = s.received[id];
        if (!rec || now - rec.receivedAt < MOCK_GRADING_DELAY_MS) continue;
        const q = PLACEMENT_QUESTIONS.find((x) => x.id === rec.attempt.questionId);
        if (q) updates.push(mockGrade(rec.attempt, q));
      }
      return updates;
    },
  },

  profile: {
    async getLatestSnapshot(studentId) {
      await network();
      const list = WEEKLY_SNAPSHOTS.filter((x) => x.studentId === studentId).sort((a, b) => b.weekStart.localeCompare(a.weekStart));
      return list[0] ?? null;
    },
  },
  realtime: {
    // mock không có SignalR: app tự hỏi kết quả chấm định kỳ
    connect() {
      return { isConnected: () => false, stop: async () => undefined };
    },
  },
};
