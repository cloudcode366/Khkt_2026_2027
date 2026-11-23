import { createHttpApi, type TokenStore } from '../http';
import { ApiError } from '../types';

function memoryStore(initial: string | null): TokenStore & { value: string | null } {
  const s = {
    value: initial,
    async get() {
      return s.value;
    },
    async set(t: string | null) {
      s.value = t;
    },
  };
  return s;
}

const problem = (status: number, detail?: string) =>
  new Response(detail ? JSON.stringify({ status, detail }) : '', {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });

const user = { id: 'hs-an', role: 'STUDENT', fullName: 'An', username: 'an', mustChangePassword: false, classIds: [] };

describe('createHttpApi', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it('đổi mật khẩu → lưu ngay token mới server trả về', async () => {
    const store = memoryStore('cu');
    globalThis.fetch = jest.fn(async () => new Response(JSON.stringify({ token: 'moi', expiresAt: '2026-12-01T00:00:00Z', user }), { status: 200 }));
    const api = createHttpApi({ baseUrl: 'http://x', tokenStore: store });
    const u = await api.auth.changePassword('hs-an', '123456', '654321');
    expect(u.mustChangePassword).toBe(false);
    expect(store.value).toBe('moi');
  });

  it('401 của request gửi bằng token cũ (đã đổi mật khẩu) không xoá token mới', async () => {
    const store = memoryStore('cu');
    globalThis.fetch = jest.fn(async () => {
      store.value = 'moi'; // đổi mật khẩu xong trong lúc request này đang chạy
      return problem(401);
    });
    const api = createHttpApi({ baseUrl: 'http://x', tokenStore: store });
    const fired = jest.fn();
    api.auth.onUnauthorized(fired);
    await expect(api.assessment.getPlacementAssessment()).rejects.toMatchObject({ kind: 'AUTH', status: 401 });
    expect(fired).not.toHaveBeenCalled();
    expect(store.value).toBe('moi');
  });

  it('401 của token hiện tại → xoá token, báo đăng xuất', async () => {
    const store = memoryStore('cu');
    globalThis.fetch = jest.fn(async () => problem(401));
    const api = createHttpApi({ baseUrl: 'http://x', tokenStore: store });
    const fired = jest.fn();
    api.auth.onUnauthorized(fired);
    await expect(api.assessment.getPlacementAssessment()).rejects.toBeInstanceOf(ApiError);
    expect(fired).toHaveBeenCalledTimes(1);
    expect(store.value).toBeNull();
  });

  it('429 / 403 hiện câu báo tiếng Việt của server', async () => {
    const store = memoryStore(null);
    globalThis.fetch = jest
      .fn()
      .mockResolvedValueOnce(problem(429, 'Sai mật khẩu nhiều lần. Em thử lại sau 5 phút nhé.'))
      .mockResolvedValueOnce(problem(403, 'Bạn cần đổi mật khẩu lần đầu trước khi tiếp tục sử dụng.'));
    const api = createHttpApi({ baseUrl: 'http://x', tokenStore: store });
    await expect(api.auth.login('an', 'sai')).rejects.toMatchObject({
      kind: 'SERVER',
      status: 429,
      message: 'Sai mật khẩu nhiều lần. Em thử lại sau 5 phút nhé.',
    });
    await expect(api.assessment.getPlacementAssessment()).rejects.toMatchObject({
      kind: 'AUTH',
      status: 403,
      message: 'Bạn cần đổi mật khẩu lần đầu trước khi tiếp tục sử dụng.',
    });
  });

  it('phiên luyện tập: GET /api/practice/session kèm token', async () => {
    const store = memoryStore('tk');
    const session = { weekStart: '2026-11-16', assigned: 8, completed: 2, plan: null, focusSkill: 'NN', startLevel: 1, questions: [] };
    const fetchMock = jest.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(session), { status: 200 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const api = createHttpApi({ baseUrl: 'http://x/', tokenStore: store });
    await expect(api.practice.getSession()).resolves.toEqual(session);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://x/api/practice/session');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer tk');
  });
});
