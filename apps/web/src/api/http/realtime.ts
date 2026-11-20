// SignalR hub /hubs/grading: giáo viên / BGH nhận `attemptGraded` của các lớp mình.
import { HubConnectionBuilder, HubConnectionState, LogLevel, type HubConnection } from '@microsoft/signalr';
import type { AttemptGradedEvent, RealtimeApi } from '../types';
import type { HttpClient } from './client';

type Listener = (event: AttemptGradedEvent | null) => void;

const RETRY_START_MS = 5000;

/**
 * Kết nối mở khi có người nghe và đang đăng nhập, đóng khi không còn ai nghe hoặc khi đăng xuất.
 * Sau khi kết nối lại, báo `null` để trang tải lại (có thể đã sót sự kiện lúc mất kết nối).
 */
export function createRealtime(client: HttpClient): RealtimeApi & { stop(): Promise<void>; restart(): Promise<void> } {
  const listeners = new Set<Listener>();
  let conn: HubConnection | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  const emit = (e: AttemptGradedEvent | null) => listeners.forEach((l) => l(e));

  async function ensureStarted() {
    clearTimeout(retryTimer);
    if (conn || listeners.size === 0 || !client.token()) return;
    const c = new HubConnectionBuilder()
      .withUrl(`${client.baseUrl}/hubs/grading`, { accessTokenFactory: () => client.token() ?? '' })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build();
    c.on('attemptGraded', (e: AttemptGradedEvent) => emit(e));
    c.onreconnected(() => emit(null));
    c.onclose(() => {
      // Hết lượt tự kết nối lại → thử mở lại sau một lúc nếu vẫn còn người nghe.
      if (conn !== c) return;
      conn = null;
      retryTimer = setTimeout(() => void ensureStarted(), RETRY_START_MS);
    });
    conn = c;
    try {
      await c.start();
    } catch {
      if (conn === c) {
        conn = null;
        retryTimer = setTimeout(() => void ensureStarted(), RETRY_START_MS);
      }
    }
  }

  async function stop() {
    clearTimeout(retryTimer);
    const c = conn;
    conn = null;
    if (c && c.state !== HubConnectionState.Disconnected) await c.stop().catch(() => {});
  }

  client.onSessionExpired(() => void stop());

  return {
    onAttemptGraded(listener) {
      listeners.add(listener);
      void ensureStarted();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) void stop();
      };
    },
    stop,
    /** Kết nối lại bằng token mới (sau khi đổi mật khẩu, token cũ bị server thu hồi). */
    async restart() {
      await stop();
      await ensureStarted();
    },
  };
}
