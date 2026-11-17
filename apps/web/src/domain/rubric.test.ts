import { describe, expect, it } from 'vitest';
import { buildRubric, contentScore, resultFromTotal, roundToHalf } from './rubric';
import { weightedRatioScorer } from './skillScorer';
import type { Attempt, Question } from './types';

describe('rubric 7/2/1', () => {
  it('làm tròn tổng đến 0,5 gần nhất', () => {
    expect(roundToHalf(6.67)).toBe(6.5); // Bình
    expect(roundToHalf(1.17)).toBe(1); // Cường
    expect(roundToHalf(7.75)).toBe(8);
    expect(roundToHalf(10)).toBe(10);
  });
  it('ví dụ chấm thử trong tài liệu', () => {
    // Bình: có ý 2, ý 3 → 4,7 · trọng tâm 1 · diễn đạt 1 → 6,5 Đạt một phần
    const binh = buildRubric(contentScore(['NONE', 'FULL', 'FULL']), 1, 1);
    expect(binh).toEqual({ content: 4.7, focus: 1, expression: 1, total: 6.5 });
    expect(resultFromTotal(binh.total)).toBe('PARTIAL');
    // Cường: nửa điểm ý 2 → 1,2 · 0 · 0 → 1 Chưa đạt
    const cuong = buildRubric(contentScore(['NONE', 'HALF', 'NONE']), 0, 0);
    expect(cuong).toEqual({ content: 1.2, focus: 0, expression: 0, total: 1 });
    expect(resultFromTotal(cuong.total)).toBe('FAIL');
    // An: đủ 3 ý → 10 Đạt
    const an = buildRubric(contentScore(['FULL', 'FULL', 'FULL']), 2, 1);
    expect(an.total).toBe(10);
    expect(resultFromTotal(an.total)).toBe('PASS');
  });
  it('ngưỡng Đạt / Đạt một phần / Chưa đạt', () => {
    expect(resultFromTotal(8)).toBe('PASS');
    expect(resultFromTotal(7.5)).toBe('PARTIAL');
    expect(resultFromTotal(5)).toBe('PARTIAL');
    expect(resultFromTotal(4.5)).toBe('FAIL');
  });
  it('chặn giá trị ngoài thang', () => {
    expect(buildRubric(9, 2, 1).content).toBe(7);
    expect(() => buildRubric(5, 1.5, 1)).toThrow();
    expect(() => buildRubric(5, 1, 0.3)).toThrow();
  });
});

describe('ALS tạm', () => {
  const questions: Record<string, Question> = {
    m: { id: 'm', type: 'MCQ', skill: 'NB', level: 1, prompt: '' },
    w: { id: 'w', type: 'WRITE', skill: 'NN', level: 2, prompt: '' },
  };
  const attempt = (questionId: string, result: Attempt['result']): Attempt => ({
    id: questionId + result,
    studentId: 's',
    questionId,
    answer: {},
    startedAt: '',
    submittedAt: '',
    durationMs: 0,
    result,
    errorCodes: [],
    gradingStatus: 'GRADED',
    synced: true,
  });
  it('tính tỷ lệ có trọng số và chia điểm câu viết vào DD', () => {
    const s = weightedRatioScorer.score(
      [attempt('m', 'PASS'), attempt('m', 'FAIL'), attempt('w', 'PARTIAL')],
      questions,
    );
    expect(s).toEqual({ NB: 50, YC: null, NN: 50, SX: null, DD: 50, LN: null });
  });
});
