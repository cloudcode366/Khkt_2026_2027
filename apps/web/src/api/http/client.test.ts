import { describe, expect, it, vi } from 'vitest';
import { createHttpClient, type Session, type SessionStore } from './client';

function memoryStore(initial: Session | null): SessionStore {
  let s = initial;
  return {
    get: () => s,
    set: (next) => {
      s = next;
    },
  };
}

describe('createHttpClient', () => {
  it('báo hết phiên khi token đã quá hạn trên máy (không đợi tới 401)', async () => {
    const store = memoryStore({ token: 't', expiresAt: new Date(Date.now() - 1000).toISOString() });
    const fetchMock = vi.fn(async () => new Response(null, { status: 401 }));
    const client = createHttpClient({ baseUrl: 'http://x', store, fetch: fetchMock as unknown as typeof fetch });
    const onExpired = vi.fn();
    client.onSessionExpired(onExpired);

    await expect(client.json('GET', '/api/classes')).rejects.toMatchObject({ status: 401 });
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(store.get()).toBeNull();
  });

  it('báo hết phiên khi server trả 401', async () => {
    const store = memoryStore({ token: 't', expiresAt: new Date(Date.now() + 60_000).toISOString() });
    const fetchMock = vi.fn(async () => new Response(null, { status: 401 }));
    const client = createHttpClient({ baseUrl: 'http://x', store, fetch: fetchMock as unknown as typeof fetch });
    const onExpired = vi.fn();
    client.onSessionExpired(onExpired);

    await expect(client.json('GET', '/api/classes')).rejects.toMatchObject({ status: 401 });
    expect(onExpired).toHaveBeenCalledTimes(1);
  });

  it('401 của token cũ (đã thay bằng token mới sau đổi mật khẩu) không đăng xuất phiên mới', async () => {
    const store = memoryStore({ token: 'cu', expiresAt: new Date(Date.now() + 60_000).toISOString() });
    const fresh: Session = { token: 'moi', expiresAt: new Date(Date.now() + 60_000).toISOString() };
    const fetchMock = vi.fn(async () => {
      store.set(fresh); // đổi mật khẩu xong trong lúc request bằng token cũ đang chạy
      return new Response(null, { status: 401 });
    });
    const client = createHttpClient({ baseUrl: 'http://x', store, fetch: fetchMock as unknown as typeof fetch });
    const onExpired = vi.fn();
    client.onSessionExpired(onExpired);

    await expect(client.json('GET', '/api/classes')).rejects.toMatchObject({ status: 401 });
    expect(onExpired).not.toHaveBeenCalled();
    expect(store.get()).toEqual(fresh);
  });

  it('429 / 403 hiện câu báo tiếng Việt của server (detail)', async () => {
    const store = memoryStore({ token: 't', expiresAt: new Date(Date.now() + 60_000).toISOString() });
    const problem = (status: number, detail: string) =>
      new Response(JSON.stringify({ status, detail }), { status, headers: { 'Content-Type': 'application/problem+json' } });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(problem(429, 'Sai mật khẩu nhiều lần. Em thử lại sau 5 phút nhé.'))
      .mockResolvedValueOnce(problem(403, 'Bạn cần đổi mật khẩu lần đầu trước khi tiếp tục sử dụng.'))
      .mockResolvedValueOnce(new Response(null, { status: 429 }));
    const client = createHttpClient({ baseUrl: 'http://x', store, fetch: fetchMock as unknown as typeof fetch });

    await expect(client.json('POST', '/api/auth/login', {}, { auth: false })).rejects.toMatchObject({
      status: 429,
      message: 'Sai mật khẩu nhiều lần. Em thử lại sau 5 phút nhé.',
    });
    await expect(client.json('GET', '/api/classes')).rejects.toMatchObject({
      status: 403,
      message: 'Bạn cần đổi mật khẩu lần đầu trước khi tiếp tục sử dụng.',
    });
    await expect(client.json('GET', '/api/classes')).rejects.toMatchObject({
      status: 429,
      message: 'Thao tác quá nhiều lần, vui lòng đợi một lát rồi thử lại.',
    });
    expect(store.get()).not.toBeNull();
  });
});
