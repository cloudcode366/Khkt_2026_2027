import { STATUS_ICONS, STATUS_LABELS } from '../domain/labels';
import type { StatusColor } from '../domain/types';

const STATUS_STYLES: Record<StatusColor, string> = {
  RED: 'bg-red-50 text-red-800 ring-red-200',
  YELLOW: 'bg-amber-50 text-amber-800 ring-amber-200',
  GREEN: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  NO_DATA: 'bg-slate-100 text-slate-600 ring-slate-200',
};

/** Màu luôn đi kèm biểu tượng và chữ, không chỉ dựa vào màu. */
export function StatusBadge({ color, size = 'md' }: { color: StatusColor; size?: 'sm' | 'md' }) {
  const pad = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-sm';
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-medium ring-1 ring-inset ${pad} ${STATUS_STYLES[color]}`}
    >
      <span aria-hidden>{STATUS_ICONS[color]}</span>
      {STATUS_LABELS[color]}
    </span>
  );
}
