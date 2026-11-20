// Bộ đếm "cùng một lỗi 3 lần trong tuần, cùng kỹ năng" — CHÉP ĐÚNG backend Domain/Weekly.cs (ErrorCounter).
// Bản mock dùng; bản http nhận sẵn từ server. Sửa một bên thì sửa cả bên kia.
import type { Attempt, ErrorCode, Question, SkillCode, SupportMode } from './types';

export const WEEKLY_RULES = {
  /** Đã chốt: 3 lần trong cùng một tuần, cùng một kỹ năng. */
  sameErrorThreshold: 3,
  /** Đã chốt: nhắc đề xuất chưa xử lý sau 3 ngày. */
  remindAfterDays: 3,
} as const;

export interface ErrorCount {
  skill: SkillCode;
  errorCode: ErrorCode;
  count: number;
  /** Đã đủ số lần để đổi cách hỗ trợ. */
  reached: boolean;
  /** Cách hỗ trợ gợi ý theo số lần. */
  support: SupportMode;
}

const LADDER: SupportMode[] = ['TEXT', 'IMAGE', 'KEYWORD', 'SAMPLE', 'SPEECH'];

/** Thang chữ → hình ảnh → từ khoá → câu mẫu → nói: bậc = min(số lần / ngưỡng, 4). */
export function supportFor(count: number, threshold: number = WEEKLY_RULES.sameErrorThreshold): SupportMode {
  return LADDER[Math.min(Math.floor(count / Math.max(threshold, 1)), LADDER.length - 1)];
}

/** Đếm (kỹ năng của câu, mã lỗi) trên các bài của một học sinh trong một tuần. Bỏ "Khác"; mỗi bài tính một lần cho mỗi mã. */
export function countErrors(
  attempts: Attempt[],
  questions: Record<string, Question>,
  threshold: number = WEEKLY_RULES.sameErrorThreshold,
): ErrorCount[] {
  const counts = new Map<string, { skill: SkillCode; errorCode: ErrorCode; count: number }>();
  for (const a of attempts) {
    const q = questions[a.questionId];
    if (!q) continue;
    for (const code of new Set(a.errorCodes)) {
      if (code === 'OTHER') continue;
      const key = `${q.skill}|${code}`;
      const cur = counts.get(key) ?? { skill: q.skill, errorCode: code, count: 0 };
      cur.count += 1;
      counts.set(key, cur);
    }
  }
  return [...counts.values()]
    .map((c) => ({ ...c, reached: c.count >= threshold, support: supportFor(c.count, threshold) }))
    .sort((a, b) => b.count - a.count || a.skill.localeCompare(b.skill) || a.errorCode.localeCompare(b.errorCode));
}

/** Khoảng [thứ Hai 00:00, thứ Hai tuần sau 00:00) theo giờ máy, từ ngày thứ Hai ISO. */
export function inWeek(iso: string, weekStart: string): boolean {
  const start = new Date(`${weekStart}T00:00:00`).getTime();
  const t = new Date(iso).getTime();
  return t >= start && t < start + 7 * 86_400_000;
}
