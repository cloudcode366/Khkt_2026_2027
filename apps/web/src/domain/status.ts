// Xếp màu và xu hướng học sinh — docs/de-xuat-xep-mau-hoc-sinh.md (đã chốt 17/11/2026).
import { SKILL_CODES } from './labels';
import { SKILL_LABELS } from './types';
import type { SkillCode, SkillScores, StatusColor, StudentStatus, Trend, WeeklySnapshot } from './types';

/** Các ngưỡng đã chốt. Đổi ở đây là đủ. */
export const STATUS_RULES = {
  /** Kỹ năng yếu khi điểm < 50 (đúng 50 thì không yếu). */
  weakSkillBelow: 50,
  /** Mũi tên ↑/↓ khi thay đổi từ 5 điểm trở lên. */
  trendDelta: 5,
  /** Giảm mạnh (🔴) khi điểm trung bình giảm từ 10 điểm trở lên. */
  strongDrop: 10,
  /** 🟡 khi làm chưa được tỷ lệ này số bài được giao. */
  minCompletionRatio: 0.5,
} as const;

/** Điểm trung bình các kỹ năng đã có điểm, làm tròn số nguyên (như bảng ví dụ). */
export function averageScore(scores: SkillScores): number | null {
  const values = SKILL_CODES.map((s) => scores[s]).filter((v): v is number => v !== null);
  if (values.length === 0) return null;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

/** Mũi tên xu hướng: ↑ tăng ≥ 5, ↓ giảm ≥ 5, còn lại → ; null khi chưa có tuần trước. */
export function trendOf(current: number | null | undefined, previous: number | null | undefined): Trend {
  if (current == null || previous == null) return null;
  const delta = current - previous;
  if (delta >= STATUS_RULES.trendDelta) return 'UP';
  if (delta <= -STATUS_RULES.trendDelta) return 'DOWN';
  return 'FLAT';
}

function snapshotAverage(s: WeeklySnapshot | undefined): number | null {
  if (!s) return null;
  return s.average ?? averageScore(s.scores);
}

/** Lịch sử sắp từ mới nhất đến cũ nhất. */
export function sortHistoryDesc(history: WeeklySnapshot[]): WeeklySnapshot[] {
  return [...history].sort((a, b) => b.weekStart.localeCompare(a.weekStart));
}

export function weakSkills(scores: SkillScores): { skill: SkillCode; score: number }[] {
  return SKILL_CODES.flatMap((skill) => {
    const score = scores[skill];
    return score !== null && score < STATUS_RULES.weakSkillBelow ? [{ skill, score }] : [];
  });
}

/** Xu hướng từng kỹ năng (tuần này so với tuần trước). */
export function skillTrends(history: WeeklySnapshot[]): Record<SkillCode, Trend> {
  const [cur, prev] = sortHistoryDesc(history);
  const result = {} as Record<SkillCode, Trend>;
  for (const s of SKILL_CODES) result[s] = trendOf(cur?.scores[s], prev?.scores[s]);
  return result;
}

/**
 * "Kỹ năng yếu không tăng 2 tuần liền": kỹ năng đã yếu từ tuần trước, và cả 2 lần so sánh gần nhất
 * (tuần trước so với 2 tuần trước, tuần này so với tuần trước) đều không có mũi tên ↑.
 * Thiếu dữ liệu 3 tuần thì chưa kết luận được → không tính là 🔴 theo điều kiện này.
 */
function weakSkillStuck(skill: SkillCode, desc: WeeklySnapshot[]): boolean {
  const [cur, prev, prev2] = desc;
  const c = cur?.scores[skill];
  const p = prev?.scores[skill];
  const p2 = prev2?.scores[skill];
  if (c == null || p == null || p2 == null) return false;
  if (p >= STATUS_RULES.weakSkillBelow) return false; // mới yếu tuần này
  return trendOf(c, p) !== 'UP' && trendOf(p, p2) !== 'UP';
}

export interface StatusInput {
  studentId: string;
  /** Điểm kỹ năng theo tuần (thứ tự bất kỳ). Rỗng = chưa làm bài đánh giá đầu vào. */
  history: WeeklySnapshot[];
  /** Số bài được giao / đã làm trong tuần này (bỏ qua nếu không có). */
  assigned?: number;
  completed?: number;
}

/** Xếp màu theo quy tắc mục 2, xét từ trên xuống: ⚪ → 🔴 → 🟡 → 🟢. Luôn trả về 1 dòng lý do. */
export function computeStudentStatus(input: StatusInput): StudentStatus {
  const desc = sortHistoryDesc(input.history);
  const [cur, prev] = desc;
  const average = snapshotAverage(cur);
  const base = { studentId: input.studentId, average, trend: trendOf(average, snapshotAverage(prev)) };

  if (!cur || average === null) {
    return { ...base, trend: null, color: 'NO_DATA', reason: 'Chưa làm bài đánh giá đầu vào' };
  }

  const weak = weakSkills(cur.scores);
  const prevAverage = snapshotAverage(prev);
  const delta = prevAverage === null ? null : average - prevAverage;
  const make = (color: StatusColor, reason: string): StudentStatus => ({ ...base, color, reason });

  // 🔴 Cần hỗ trợ
  if (weak.length >= 2) return make('RED', `${weak.length} kỹ năng dưới ${STATUS_RULES.weakSkillBelow}`);
  if (weak.length === 1 && weakSkillStuck(weak[0].skill, desc)) {
    return make('RED', `${SKILL_LABELS[weak[0].skill]} ${weak[0].score}, không tăng 2 tuần liền`);
  }
  if (delta !== null && delta <= -STATUS_RULES.strongDrop) {
    return make('RED', `Điểm trung bình giảm ${-delta} điểm`);
  }

  // 🟡 Cần theo dõi
  if (weak.length === 1) {
    const { skill, score } = weak[0];
    const prevScore = prev?.scores[skill];
    let note: string;
    if (trendOf(score, prevScore) === 'UP') note = 'nhưng đang tăng';
    else if (prevScore == null || prevScore >= STATUS_RULES.weakSkillBelow) note = 'mới yếu tuần này';
    else note = 'cần theo dõi thêm';
    return make('YELLOW', `${SKILL_LABELS[skill]} ${score}, ${note}`);
  }
  if (delta !== null && delta <= -STATUS_RULES.trendDelta) {
    return make('YELLOW', `Điểm trung bình giảm ${-delta} điểm`);
  }
  const { assigned, completed } = input;
  if (assigned && assigned > 0 && completed !== undefined && completed < assigned * STATUS_RULES.minCompletionRatio) {
    return make('YELLOW', `Mới làm ${completed}/${assigned} bài được giao tuần này`);
  }

  // 🟢 Học tốt
  return make('GREEN', base.trend === 'UP' ? 'Không có kỹ năng yếu, đang tăng' : 'Không có kỹ năng yếu');
}

/** Màu đang áp dụng (ưu tiên màu giáo viên đã đổi). */
export function effectiveColor(s: StudentStatus): StatusColor {
  return s.overriddenByTeacher?.color ?? s.color;
}

export function effectiveReason(s: StudentStatus): string {
  return s.overriddenByTeacher?.reason ?? s.reason;
}

const COLOR_ORDER: Record<StatusColor, number> = { RED: 0, YELLOW: 1, GREEN: 2, NO_DATA: 3 };

/** Sắp 🔴 → 🟡 → 🟢 → ⚪; cùng màu thì điểm trung bình thấp lên trước. */
export function compareStatus(a: StudentStatus, b: StudentStatus): number {
  const byColor = COLOR_ORDER[effectiveColor(a)] - COLOR_ORDER[effectiveColor(b)];
  if (byColor !== 0) return byColor;
  return (a.average ?? Infinity) - (b.average ?? Infinity);
}
