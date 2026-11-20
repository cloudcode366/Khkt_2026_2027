import { useEffect, useRef } from 'react';
import { api } from '../api';
import type { AttemptGradedEvent } from '../api/types';

/**
 * Gọi `onChange` khi server báo một bài của lớp vừa được chấm / sửa điểm (SignalR `attemptGraded`),
 * hoặc khi vừa kết nối lại (`event = null`). Bản mock không phát sự kiện.
 */
export function useAttemptGraded(onChange: (event: AttemptGradedEvent | null) => void) {
  const ref = useRef(onChange);
  useEffect(() => {
    ref.current = onChange;
  });
  useEffect(() => api.realtime.onAttemptGraded((e) => ref.current(e)), []);
}
