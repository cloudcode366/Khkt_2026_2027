import { useEffect, useState } from 'react';
import { api } from '../api';

/** Phát ghi âm câu nói: tải file kèm token rồi phát bằng object URL. */
export function AudioPlayer({ attemptId, hasAudio }: { attemptId: string; hasAudio: boolean }) {
  const [state, setState] = useState<{ url?: string; message?: string; busy?: boolean }>({});

  // Giải phóng object URL khi rời trang.
  useEffect(() => {
    const url = state.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [state.url]);

  if (!hasAudio) return <p className="mt-1 text-xs text-slate-500">🔊 Ghi âm: không có</p>;
  if (state.url) return <audio className="mt-2 w-full" controls autoPlay src={state.url} />;

  async function load() {
    setState({ busy: true });
    try {
      const blob = await api.reviews.getAudio(attemptId);
      if (blob) setState({ url: URL.createObjectURL(blob) });
      else setState({ message: 'Không còn file ghi âm (đã quá 30 ngày, chưa gửi lên hoặc dữ liệu giả lập).' });
    } catch (e) {
      setState({ message: e instanceof Error ? e.message : String(e) });
    }
  }

  return (
    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
      <button
        type="button"
        className="rounded border border-slate-300 px-2 py-0.5 text-sky-700 hover:bg-sky-50 disabled:opacity-50"
        onClick={() => void load()}
        disabled={state.busy}
      >
        {state.busy ? 'Đang tải…' : '🔊 Nghe ghi âm'}
      </button>
      {state.message && <span>{state.message}</span>}
    </p>
  );
}
