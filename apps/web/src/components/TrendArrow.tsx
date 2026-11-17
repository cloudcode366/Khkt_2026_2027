import type { Trend } from '../domain/types';

const TREND_VIEW: Record<Exclude<Trend, null>, { icon: string; label: string; cls: string }> = {
  UP: { icon: '↑', label: 'Tăng', cls: 'text-emerald-700' },
  FLAT: { icon: '→', label: 'Đi ngang', cls: 'text-slate-500' },
  DOWN: { icon: '↓', label: 'Giảm', cls: 'text-red-700' },
};

export function TrendArrow({ trend }: { trend: Trend }) {
  if (trend === null) {
    return (
      <span className="text-slate-400" title="Tuần đầu, chưa có tuần trước để so">
        –
      </span>
    );
  }
  const v = TREND_VIEW[trend];
  return (
    <span className={`font-semibold ${v.cls}`} title={v.label} aria-label={v.label}>
      {v.icon}
    </span>
  );
}
