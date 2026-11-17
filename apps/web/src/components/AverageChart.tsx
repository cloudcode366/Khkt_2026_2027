import type { WeeklySnapshot } from '../domain/types';
import { formatDate } from '../lib/format';

const W = 480;
const H = 200;
const PAD = { l: 36, r: 24, t: 20, b: 32 };

/** Biểu đồ đường điểm trung bình theo tuần (SVG thuần, không cần thư viện). */
export function AverageChart({ history }: { history: WeeklySnapshot[] }) {
  const points = history.flatMap((h) => (h.average === null ? [] : [{ week: h.weekStart, value: h.average }]));
  if (points.length === 0) return <p className="text-sm text-slate-500">Chưa có dữ liệu.</p>;

  const innerW = W - PAD.l - PAD.r;
  const x = (i: number) => PAD.l + (points.length === 1 ? innerW / 2 : (i * innerW) / (points.length - 1));
  const y = (v: number) => PAD.t + ((100 - v) * (H - PAD.t - PAD.b)) / 100;
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(p.value)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-xl" role="img" aria-label="Điểm trung bình theo tuần">
      {[0, 50, 100].map((v) => (
        <g key={v}>
          <line
            x1={PAD.l}
            x2={W - PAD.r}
            y1={y(v)}
            y2={y(v)}
            className={v === 50 ? 'stroke-red-300' : 'stroke-slate-200'}
            strokeDasharray={v === 50 ? '4 4' : undefined}
          />
          <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" className="fill-slate-400 text-[11px]">
            {v}
          </text>
        </g>
      ))}
      <path d={path} fill="none" className="stroke-sky-600" strokeWidth={2.5} />
      {points.map((p, i) => (
        <g key={p.week}>
          <circle cx={x(i)} cy={y(p.value)} r={4} className="fill-sky-600" />
          <text x={x(i)} y={y(p.value) - 10} textAnchor="middle" className="fill-slate-700 text-[12px] font-semibold">
            {p.value}
          </text>
          <text x={x(i)} y={H - 10} textAnchor="middle" className="fill-slate-500 text-[11px]">
            Tuần {formatDate(p.week)}
          </text>
        </g>
      ))}
    </svg>
  );
}
