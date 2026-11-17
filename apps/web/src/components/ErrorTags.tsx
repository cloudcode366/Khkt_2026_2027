import { ERROR_LABELS } from '../domain/labels';
import type { ErrorCode } from '../domain/types';

/** Mã và tên loại lỗi — chỉ dùng ở web giáo viên / ban giám hiệu. */
export function ErrorTags({ codes }: { codes: ErrorCode[] }) {
  if (codes.length === 0) return <span className="text-slate-400">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {codes.map((c) => (
        <span
          key={c}
          className="rounded bg-violet-50 px-1.5 py-0.5 text-xs text-violet-800 ring-1 ring-inset ring-violet-200"
        >
          {c === 'OTHER' ? (
            <b>Khác</b>
          ) : (
            <>
              <b>{c}</b> · {ERROR_LABELS[c]}
            </>
          )}
        </span>
      ))}
    </span>
  );
}
