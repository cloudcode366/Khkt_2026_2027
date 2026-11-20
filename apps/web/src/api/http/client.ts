// Lớp gọi REST tối thiểu: gắn JWT, đọc ProblemDetails, báo hết phiên khi 401.

/** Lỗi từ API. `message` là câu tiếng Việt hiển thị được cho người dùng (lấy từ `detail`). */
export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export interface Session {
  token: string;
  expiresAt: string;
}

/** Nơi lưu token: sessionStorage trên trình duyệt, bộ nhớ khi chạy test bằng node. */
export interface SessionStore {
  get(): Session | null;
  set(session: Session | null): void;
}

const SESSION_KEY = 'teacher-web.session';

export function createSessionStore(): SessionStore {
  let memory: Session | null = null;
  const storage = typeof sessionStorage === 'undefined' ? null : sessionStorage;
  return {
    get() {
      if (!storage) return memory;
      const raw = storage.getItem(SESSION_KEY);
      if (!raw) return null;
      try {
        return JSON.parse(raw) as Session;
      } catch {
        return null;
      }
    },
    set(session) {
      memory = session;
      if (!storage) return;
      if (session) storage.setItem(SESSION_KEY, JSON.stringify(session));
      else storage.removeItem(SESSION_KEY);
    },
  };
}

const FALLBACK_MESSAGE: Record<number, string> = {
  400: 'Dữ liệu chưa hợp lệ.',
  401: 'Phiên đăng nhập đã hết, vui lòng đăng nhập lại.',
  403: 'Bạn không có quyền thực hiện thao tác này.',
  404: 'Không tìm thấy dữ liệu.',
  409: 'Dữ liệu đã thay đổi, vui lòng tải lại trang.',
  429: 'Thao tác quá nhiều lần, vui lòng đợi một lát rồi thử lại.',
};

async function toApiError(res: Response): Promise<ApiError> {
  let detail: string | undefined;
  try {
    const body = (await res.json()) as { detail?: unknown; title?: unknown };
    if (typeof body.detail === 'string' && body.detail) detail = body.detail;
    else if (typeof body.title === 'string' && body.title && res.status < 500) detail = body.title;
  } catch {
    // Không có body JSON (ví dụ 401 từ JwtBearer).
  }
  const fallback = FALLBACK_MESSAGE[res.status] ?? `Máy chủ gặp lỗi (${res.status}), vui lòng thử lại sau.`;
  return new ApiError(res.status, detail ?? fallback);
}

export interface HttpClientOptions {
  baseUrl: string;
  store?: SessionStore;
  fetch?: typeof fetch;
}

export function createHttpClient({ baseUrl, store = createSessionStore(), fetch: f = fetch }: HttpClientOptions) {
  const root = baseUrl.replace(/\/+$/, '');
  const expiredListeners = new Set<() => void>();

  /** Token còn hạn, hoặc null. */
  function token(): string | null {
    const s = store.get();
    if (!s) return null;
    if (Date.parse(s.expiresAt) <= Date.now()) {
      // Báo hết phiên luôn: nếu chỉ xoá token thì request sau bị 401 nhưng expire() thấy store rỗng
      // nên không báo ai → giao diện vẫn như đang đăng nhập mà mọi thao tác đều lỗi.
      expire();
      return null;
    }
    return s.token;
  }

  /**
   * Server từ chối token `rejected` (401). Chỉ đăng xuất khi đó vẫn là token đang dùng: request gửi bằng token cũ ngay
   * trước lúc đổi mật khẩu (server thu hồi token cũ) trả 401 muộn không được xoá mất phiên mới.
   */
  function rejectToken(rejected: string | null) {
    if (store.get()?.token === rejected) expire();
  }

  function expire() {
    if (!store.get()) return;
    store.set(null);
    expiredListeners.forEach((l) => l());
  }

  async function send(method: string, path: string, body?: unknown, opts: { auth?: boolean } = {}): Promise<Response> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const t = token();
    if (t && opts.auth !== false) headers.Authorization = `Bearer ${t}`;
    let res: Response;
    try {
      res = await f(`${root}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new ApiError(0, 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng rồi thử lại.');
    }
    if (res.status === 401 && opts.auth !== false) rejectToken(t);
    if (!res.ok) throw await toApiError(res);
    return res;
  }

  return {
    baseUrl: root,
    store,
    token,
    send,
    async json<T>(method: string, path: string, body?: unknown, opts?: { auth?: boolean }): Promise<T> {
      const res = await send(method, path, body, opts);
      return (await res.json()) as T;
    },
    async noContent(method: string, path: string, body?: unknown): Promise<void> {
      await send(method, path, body);
    },
    /** Tải file nhị phân kèm token (dùng cho ghi âm). */
    async blob(path: string): Promise<Blob> {
      const t = token();
      let res: Response;
      try {
        res = await f(`${root}${path}`, { headers: t ? { Authorization: `Bearer ${t}` } : {} });
      } catch {
        throw new ApiError(0, 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng rồi thử lại.');
      }
      if (res.status === 401) rejectToken(t);
      if (!res.ok) throw await toApiError(res);
      return res.blob();
    },
    onSessionExpired(listener: () => void) {
      expiredListeners.add(listener);
      return () => {
        expiredListeners.delete(listener);
      };
    },
  };
}

export type HttpClient = ReturnType<typeof createHttpClient>;
