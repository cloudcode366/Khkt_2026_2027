// Tiêu chí chấm câu viết / câu nói — docs/de-xuat-tieu-chi-cham.md (đã chốt 16/11/2026).
import type { Attempt, RubricScore } from './types';

export const RUBRIC_MAX = { content: 7, focus: 2, expression: 1 } as const;
export const FOCUS_VALUES = [0, 1, 2] as const;
export const EXPRESSION_VALUES = [0, 0.5, 1] as const;
/** Ngưỡng: từ 8 đạt · 5–7,5 đạt một phần · dưới 5 chưa đạt. */
export const PASS_FROM = 8;
export const PARTIAL_FROM = 5;

export type AttemptResult = NonNullable<Attempt['result']>;
export type KeyPointLevel = 'FULL' | 'HALF' | 'NONE';

export const RESULT_LABELS: Record<AttemptResult, string> = {
  PASS: 'Đạt',
  PARTIAL: 'Đạt một phần',
  FAIL: 'Chưa đạt',
};

const round1 = (x: number) => Math.round(x * 10) / 10;

/** Làm tròn đến 0,5 gần nhất (6,67 → 6,5; 1,17 → 1). */
export function roundToHalf(x: number): number {
  return Math.round(round1(x) * 2) / 2;
}

/** Điểm nội dung: 7 điểm chia đều cho các ý chính; mỗi ý đủ / nửa / 0. Giữ 1 chữ số thập phân. */
export function contentScore(levels: KeyPointLevel[]): number {
  if (levels.length === 0) return 0;
  const per = RUBRIC_MAX.content / levels.length;
  const sum = levels.reduce((acc, l) => acc + (l === 'FULL' ? per : l === 'HALF' ? per / 2 : 0), 0);
  return round1(sum);
}

export function clampContent(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return round1(Math.min(RUBRIC_MAX.content, Math.max(0, x)));
}

export function resultFromTotal(total: number): AttemptResult {
  if (total >= PASS_FROM) return 'PASS';
  if (total >= PARTIAL_FROM) return 'PARTIAL';
  return 'FAIL';
}

/** Tạo RubricScore hợp lệ: content ≤ 7, focus ∈ {0,1,2}, expression ∈ {0,0.5,1}, total làm tròn 0,5. */
export function buildRubric(content: number, focus: number, expression: number): RubricScore {
  if (!(FOCUS_VALUES as readonly number[]).includes(focus)) throw new Error(`focus không hợp lệ: ${focus}`);
  if (!(EXPRESSION_VALUES as readonly number[]).includes(expression)) {
    throw new Error(`expression không hợp lệ: ${expression}`);
  }
  const c = clampContent(content);
  return { content: c, focus, expression, total: roundToHalf(c + focus + expression) };
}
