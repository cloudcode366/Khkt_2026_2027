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
});
