import type { Attempt, RubricScore } from './types';

/** Thang 7/2/1 (docs/de-xuat-tieu-chi-cham.md). Chép đúng apps/web/src/domain/rubric.ts và backend Rubric.cs. */
export const RUBRIC_MAX = { content: 7, focus: 2, expression: 1 } as const;
/** Ngưỡng đạt đã chốt: >= 8 Đạt, 5–7,5 Đạt một phần, < 5 Chưa đạt */
export const PASS_THRESHOLD = 8;
export const PARTIAL_THRESHOLD = 5;

const round1 = (x: number) => Math.round(x * 10) / 10;

/**
 * Làm tròn đến 0,5 gần nhất: 6,67 → 6,5; 1,17 → 1.
 * Làm tròn 1 chữ số thập phân trước (tránh lỗi số thực như 6,7499999 → 6,5) rồi mới làm tròn 0,5 — giống web/backend.
 */
export function roundToHalf(value: number): number {
  return Math.round(round1(value) * 2) / 2;
}

export function makeRubric(content: number, focus: number, expression: number): RubricScore {
  return { content, focus, expression, total: roundToHalf(content + focus + expression) };
}

export function resultFromTotal(total: number): NonNullable<Attempt['result']> {
  if (total >= PASS_THRESHOLD) return 'PASS';
  if (total >= PARTIAL_THRESHOLD) return 'PARTIAL';
  return 'FAIL';
}
