import { describe, expect, it } from 'vitest';
import type { Attempt, Question } from './types';
import { countErrors, supportFor } from './weekly';

const q = (id: string, skill: Question['skill']): Question => ({ id, type: 'MCQ', skill, level: 1, prompt: '?' });
const QS = { nn: q('nn', 'NN'), nb: q('nb', 'NB') };
const a = (questionId: string, ...errorCodes: Attempt['errorCodes']): Attempt => ({
  id: Math.random().toString(36),
  studentId: 's',
  questionId,
  answer: {},
  startedAt: '',
  submittedAt: '',
  durationMs: 0,
  errorCodes,
  gradingStatus: 'LOCAL',
  synced: true,
});

describe('bộ đếm lỗi (khớp backend ErrorCounter)', () => {
  it('đếm theo kỹ năng + mã lỗi, bỏ "Khác", đủ 3 lần thì đổi cách hỗ trợ', () => {
    const counts = countErrors([a('nn', 'B2', 'OTHER'), a('nn', 'B2'), a('nn', 'B2'), a('nb', 'B2'), a('nb', 'A2', 'A2')], QS);
    expect(counts[0]).toEqual({ skill: 'NN', errorCode: 'B2', count: 3, reached: true, support: 'IMAGE' });
    expect(counts).toContainEqual({ skill: 'NB', errorCode: 'A2', count: 1, reached: false, support: 'TEXT' });
    expect(counts.some((c) => c.errorCode === 'OTHER')).toBe(false);
  });

  it('thang hỗ trợ: 3 → hình ảnh, 6 → từ khoá, 9 → câu mẫu, nhiều hơn → lời nói', () => {
    expect([2, 3, 6, 9, 30].map((n) => supportFor(n))).toEqual(['TEXT', 'IMAGE', 'KEYWORD', 'SAMPLE', 'SPEECH']);
  });
});
