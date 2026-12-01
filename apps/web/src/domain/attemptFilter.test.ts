import { describe, expect, it } from 'vitest';
import { filterAttempts, isFilterEmpty, normalizeSearch, type AttemptRow } from './attemptFilter';
import type { Attempt, Question } from './types';

const NOW = new Date('2026-12-01T10:00:00Z');

function q(id: string, type: Question['type'], skill: Question['skill'], prompt: string): Question {
  return { id, type, skill, level: 1, prompt } as Question;
}

function a(id: string, over: Partial<Attempt>): Attempt {
  return {
    id,
    studentId: 'hs-1',
    questionId: 'x',
    answer: {},
    startedAt: '2026-11-30T09:00:00Z',
    submittedAt: '2026-11-30T09:01:00Z',
    durationMs: 60000,
    synced: true,
    errorCodes: [],
    gradingStatus: 'LOCAL',
    ...over,
  } as Attempt;
}

const rows: AttemptRow[] = [
  {
    question: q('speak-1', 'SPEAK', 'DD', 'Kể lại trận Bạch Đằng năm 1288'),
    attempt: a('a1', { answer: { audioUri: 'file:///r.m4a', text: 'Các mạch đàn do Trần Hưng Đạo' }, gradingStatus: 'GRADED', result: 'FAIL', errorCodes: ['C4'] }),
  },
  {
    question: q('speak-2', 'SPEAK', 'DD', 'Vì sao quân ta thắng?'),
    attempt: a('a2', { answer: { audioUri: 'file:///r2.m4a' }, gradingStatus: 'NEEDS_REVIEW', submittedAt: '2026-11-01T09:00:00Z' }),
  },
  {
    question: q('write-1', 'WRITE', 'LN', 'Nêu ý nghĩa chiến thắng'),
    attempt: a('a3', { answer: { text: 'Bảo vệ độc lập' }, gradingStatus: 'TEACHER_EDITED', result: 'PASS' }),
  },
  {
    question: q('nb-1', 'MCQ', 'NB', 'Ai chỉ huy?'),
    attempt: a('a4', { answer: { optionId: 'b' }, result: 'FAIL', errorCodes: ['A1', 'D2'] }),
  },
];

const ids = (f: Parameters<typeof filterAttempts>[1]) => filterAttempts(rows, f, NOW).map((r) => r.attempt.id);

describe('filterAttempts', () => {
  it('không lọc gì thì giữ nguyên', () => {
    expect(ids({})).toEqual(['a1', 'a2', 'a3', 'a4']);
  });

  it('tìm không dấu trong đề và trong chữ máy nghe được', () => {
    expect(ids({ query: 'bach dang' })).toEqual(['a1']);
    expect(ids({ query: 'TRAN HUNG' })).toEqual(['a1']);
    expect(ids({ query: 'doc lap' })).toEqual(['a3']);
    expect(ids({ query: 'speak-2' })).toEqual(['a2']);
  });

  it('mọi từ khoá đều phải có', () => {
    expect(ids({ query: 'bach dang 1288' })).toEqual(['a1']);
    expect(ids({ query: 'bach dang xyz' })).toEqual([]);
  });

  it('lọc theo loại, kỹ năng, kết quả, trạng thái, loại lỗi', () => {
    expect(ids({ type: 'SPEAK' })).toEqual(['a1', 'a2']);
    expect(ids({ skill: 'LN' })).toEqual(['a3']);
    expect(ids({ result: 'FAIL' })).toEqual(['a1', 'a4']);
    expect(ids({ result: 'NONE' })).toEqual(['a2']);
    expect(ids({ gradingStatus: 'NEEDS_REVIEW' })).toEqual(['a2']);
    expect(ids({ errorCode: 'D2' })).toEqual(['a4']);
  });

  it('chỉ bài có ghi âm và theo số ngày', () => {
    expect(ids({ hasAudio: true })).toEqual(['a1', 'a2']);
    expect(ids({ withinDays: 7 })).toEqual(['a1', 'a3', 'a4']);
    expect(ids({ hasAudio: true, withinDays: 7 })).toEqual(['a1']);
  });
});

describe('normalizeSearch / isFilterEmpty', () => {
  it('bỏ dấu, đổi đ → d', () => {
    expect(normalizeSearch('  Bạch Đằng ')).toBe('bach dang');
  });
  it('bộ lọc rỗng', () => {
    expect(isFilterEmpty({})).toBe(true);
    expect(isFilterEmpty({ query: '', hasAudio: false })).toBe(true);
    expect(isFilterEmpty({ type: 'SPEAK' })).toBe(false);
  });
});
