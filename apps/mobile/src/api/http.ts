import { HubConnection, HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr';
import type { User, WeeklySnapshot } from '../domain/types';
import { Api, ApiError, Assessment, GradingUpdate, PracticeSession, RealtimeConnection, RealtimeHandlers, SubmitResult } from './types';

/**
 * Bản cài đặt gọi backend ASP.NET Core (REST + SignalR). Hợp đồng: backend/README.md.
 * Không import module native (AsyncStorage, NetInfo) để chạy được cả trong Node (test tích hợp);
 * các phụ thuộc đó được truyền vào qua HttpApiOptions (xem ./index.ts).
 */

/** Nơi giữ JWT. App: AsyncStorage; test: bộ nhớ. */
export interface TokenStore {
  get(): Promise<string | null>;
  set(token: string | null): Promise<void>;
}

/** Phần file trong multipart. React Native nhận object { uri, name, type }; Node nhận Blob. */
export type AudioPart = Blob | { uri: string; name: string; type: string };

export interface HttpApiOptions {
  /** Ví dụ http://192.168.1.10:5047 (không có dấu / ở cuối). */
  baseUrl: string;
  tokenStore: TokenStore;
  /** Công tắc "giả lập mất mạng" của app: đang offline thì không gọi server. */
  isOnline?: () => boolean;
  /** Mặc định dùng kiểu React Native { uri, name, type }. Web: ./audioPart.web.ts đọc blob URL thành File. */
  makeAudioPart?: (fileUri: string, name: string, type: string) => Promise<AudioPart>;
  timeoutMs?: number;
}

interface AuthResponse {
  token: string;
  expiresAt: string;
  user: User;
}

const AUDIO_TYPES: Record<string, string> = {
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  aac: 'audio/aac',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  webm: 'audio/webm',
  ogg: 'audio/ogg',
  '3gp': 'audio/3gpp',
  caf: 'audio/x-caf',
};

/** Giới hạn số bài mỗi lần gửi của server (AttemptService.MaxBatch). */
export const MAX_BATCH = 200;

const DEFAULT_MESSAGES: Record<number, string> = {
  401: 'Phiên đăng nhập đã hết, em đăng nhập lại nhé.',
  403: 'Tài khoản không có quyền làm việc này.',
  404: 'Không tìm thấy dữ liệu.',
  409: 'Dữ liệu đang được gửi từ nơi khác, em thử lại nhé.',
  429: 'Em thao tác nhanh quá, đợi một lát rồi thử lại nhé.',
};

function kindOf(status: number): ApiError['kind'] {
  if (status === 401 || status === 403) return 'AUTH';
  // 429: tạm thời (bị giới hạn lượt), không phải dữ liệu sai → coi như lỗi server để lần sau thử lại.
  if (status >= 500 || status === 429) return 'SERVER';
  return 'VALIDATION';
}

export function createHttpApi(options: HttpApiOptions): Api {
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  const { tokenStore } = options;
  const timeoutMs = options.timeoutMs ?? 20_000;
  const unauthorizedListeners = new Set<() => void>();

  async function handleUnauthorized() {
    await tokenStore.set(null);
    unauthorizedListeners.forEach((l) => l());
  }

  async function request<T>(
    method: string,
    path: string,
    opts: { json?: unknown; form?: FormData; anonymous?: boolean } = {},
  ): Promise<T> {
    if (options.isOnline && !options.isOnline()) throw new ApiError('NETWORK', 'Không có kết nối mạng');
    const headers: Record<string, string> = { Accept: 'application/json' };
    let sentToken: string | null = null;
    if (!opts.anonymous) {
      sentToken = await tokenStore.get();
      if (sentToken) headers.Authorization = `Bearer ${sentToken}`;
    }
    let body: string | FormData | undefined;
    if (opts.form) body = opts.form;
    else if (opts.json !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(opts.json);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetch(`${baseUrl}${path}`, { method, headers, body, signal: controller.signal });
    } catch (err) {
      console.warn('[http] fetch lỗi', method, path, String(err));
      throw new ApiError('NETWORK', 'Không kết nối được máy chủ');
    } finally {
      clearTimeout(timer);
    }

    const text = await res.text().catch(() => '');
    if (!res.ok) {
      // Lỗi dạng application/problem+json: câu báo tiếng Việt ở `detail`
      let message: string | undefined;
      try {
        const problem = JSON.parse(text) as { detail?: string; title?: string };
        message = problem.detail || undefined;
      } catch {
        // không phải JSON
      }
      // Chỉ đăng xuất khi token bị từ chối vẫn là token hiện tại: request gửi bằng token cũ ngay trước lúc đổi mật khẩu
      // (server thu hồi token cũ) trả 401 muộn không được xoá mất token mới.
      if (res.status === 401 && !opts.anonymous && (await tokenStore.get()) === sentToken) await handleUnauthorized();
      throw new ApiError(kindOf(res.status), message ?? DEFAULT_MESSAGES[res.status] ?? 'Có lỗi xảy ra, em thử lại sau nhé.', res.status);
    }
    if (res.status === 204 || text === '') return undefined as T;
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new ApiError('SERVER', 'Máy chủ trả dữ liệu không đúng định dạng', res.status);
    }
  }

  const makeAudioPart =
    options.makeAudioPart ?? (async (uri: string, name: string, type: string): Promise<AudioPart> => ({ uri, name, type }));

  const api: Api = {
    auth: {
      async login(username, password) {
        const r = await request<AuthResponse>('POST', '/api/auth/login', {
          json: { username: username.trim(), password, app: 'MOBILE' },
          anonymous: true,
        });
        await tokenStore.set(r.token);
        return r.user;
      },
      async changePassword(_userId, oldPassword, newPassword) {
        // Server thu hồi mọi token cũ khi đổi mật khẩu → dùng ngay token mới trả về (kể cả cho SignalR khi kết nối lại).
        const r = await request<AuthResponse>('POST', '/api/auth/change-password', { json: { oldPassword, newPassword } });
        await tokenStore.set(r.token);
        return r.user;
      },
      async logout() {
        await tokenStore.set(null);
      },
      onUnauthorized(listener) {
        unauthorizedListeners.add(listener);
        return () => {
          unauthorizedListeners.delete(listener);
        };
      },
    },

    assessment: {
      getPlacementAssessment: () => request<Assessment>('GET', '/api/assessments/placement'),
    },

    attempts: {
      async submitAttempt(attempt) {
        await request('POST', '/api/attempts', { json: attempt });
      },
      async submitBatch(attempts) {
        const results: SubmitResult[] = [];
        for (let i = 0; i < attempts.length; i += MAX_BATCH) {
          const chunk = attempts.slice(i, i + MAX_BATCH);
          const r = await request<{ results: SubmitResult[] }>('POST', '/api/attempts/batch', { json: { attempts: chunk } });
          results.push(...r.results);
        }
        return results;
      },
      async uploadAudio(attemptId, fileUri) {
        const name = decodeURIComponent(fileUri.split(/[\\/]/).pop() || 'audio.m4a');
        const ext = (name.split('.').pop() ?? '').toLowerCase();
        const type = AUDIO_TYPES[ext] ?? 'audio/mp4';
        const form = new FormData();
        // React Native fetch đọc file từ { uri, name, type }; kiểu FormData của TS chỉ biết Blob.
        // Web: phần trả về là File có tên riêng (đuôi theo blob.type, vì blob URL không có đuôi) → ưu tiên tên đó.
        const part = await makeAudioPart(fileUri, name, type);
        const partName = (part as { name?: unknown }).name;
        form.append('file', part as Blob, typeof partName === 'string' && partName ? partName : name);
        await request('POST', `/api/attempts/${encodeURIComponent(attemptId)}/audio`, { form });
      },
      async getGradingUpdates(attemptIds) {
        if (attemptIds.length === 0) return [];
        const out: GradingUpdate[] = [];
        for (let i = 0; i < attemptIds.length; i += MAX_BATCH) {
          const ids = attemptIds.slice(i, i + MAX_BATCH).map(encodeURIComponent).join(',');
          out.push(...(await request<GradingUpdate[]>('GET', `/api/attempts/grading-updates?ids=${ids}`)));
        }
        return out;
      },
    },

    practice: {
      getSession: () => request<PracticeSession>('GET', '/api/practice/session'),
    },

    profile: {
      async getLatestSnapshot(studentId) {
        return (await request<WeeklySnapshot | null>('GET', `/api/students/${encodeURIComponent(studentId)}/snapshots/latest`)) ?? null;
      },
    },

    realtime: {
      connect(handlers) {
        return connectGradingHub(baseUrl, tokenStore, handlers);
      },
    },
  };
  return api;
}

/** Thử kết nối lại khi lần kết nối đầu thất bại hoặc kết nối bị đóng hẳn. */
const RESTART_DELAY_MS = 10_000;

/**
 * Hub /hubs/grading: server đẩy `gradingUpdated` cho bài của học sinh đang đăng nhập.
 * Tự kết nối lại mãi (giãn dần tới 30 giây); mỗi lần kết nối (lại) gọi onConnected để app hỏi bù các bài còn PENDING.
 */
function connectGradingHub(baseUrl: string, tokenStore: TokenStore, handlers: RealtimeHandlers): RealtimeConnection {
  let stopped = false;
  let restartTimer: ReturnType<typeof setTimeout> | null = null;

  const conn: HubConnection = new HubConnectionBuilder()
    .withUrl(`${baseUrl}/hubs/grading`, { accessTokenFactory: async () => (await tokenStore.get()) ?? '' })
    .withAutomaticReconnect({ nextRetryDelayInMilliseconds: (ctx) => Math.min(30_000, 2_000 * (ctx.previousRetryCount + 1)) })
    // Không in log ra console (tránh bảng lỗi đỏ của Expo khi mất mạng)
    .configureLogging(LogLevel.None)
    .build();

  conn.on('gradingUpdated', (u: GradingUpdate) => handlers.onGradingUpdated(u));
  conn.onreconnected(() => handlers.onConnected?.());
  conn.onclose(() => scheduleRestart());

  function scheduleRestart() {
    if (stopped || restartTimer) return;
    restartTimer = setTimeout(() => {
      restartTimer = null;
      void start();
    }, RESTART_DELAY_MS);
  }

  async function start() {
    if (stopped) return;
    try {
      await conn.start();
      if (stopped) {
        await conn.stop();
        return;
      }
      handlers.onConnected?.();
    } catch {
      scheduleRestart();
    }
  }

  void start();

  return {
    isConnected: () => conn.state === HubConnectionState.Connected,
    async stop() {
      stopped = true;
      if (restartTimer) clearTimeout(restartTimer);
      restartTimer = null;
      await conn.stop().catch(() => undefined);
    },
  };
}

