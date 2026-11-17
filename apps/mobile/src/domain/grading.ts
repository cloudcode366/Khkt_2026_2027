import type { Attempt, ErrorCode, Question } from './types';
import { makeRubric } from './rubric';

/** K14: tốc độ đọc dùng để tính ngưỡng "trả lời quá vội" (D2) */
export const READING_WORDS_PER_MINUTE = 300;
/** K14: ngưỡng tối thiểu 1 giây */
export const MIN_RUSH_THRESHOLD_MS = 1000;

export function wordCount(text: string): number {
  return text.split(/\s+/).filter((w) => w.length > 0).length;
}

/** Toàn bộ chữ học sinh phải đọc: đề + đoạn đọc + các phương án / sự kiện */
export function questionReadingText(q: Question): string {
  return [q.prompt, q.passage ?? '', ...(q.options ?? []).map((o) => o.text), ...(q.items ?? []).map((o) => o.text)].join(' ');
}

/** K14: max(1000, số từ / 300 * 60000) ms */
export function rushThresholdMs(q: Question): number {
  const ms = (wordCount(questionReadingText(q)) / READING_WORDS_PER_MINUTE) * 60000;
  return Math.max(MIN_RUSH_THRESHOLD_MS, ms);
}

export type AttemptAnswer = Attempt['answer'];

/** D1: bỏ trống */
export function isBlank(q: Question, answer: AttemptAnswer): boolean {
  switch (q.type) {
    case 'MCQ':
      return !answer.optionId;
    case 'ORDER':
      return !answer.order || answer.order.length === 0;
    case 'WRITE':
      return !answer.text || answer.text.trim().length === 0;
    case 'SPEAK':
      return !answer.audioUri;
  }
}

export interface ObjectiveGrade {
  correct: boolean;
  result: 'PASS' | 'FAIL';
  errorCodes: ErrorCode[];
}

/** Chấm MCQ/ORDER trên máy, kèm D1/D2. */
export function gradeObjective(q: Question, answer: AttemptAnswer, durationMs: number): ObjectiveGrade {
  if (q.type !== 'MCQ' && q.type !== 'ORDER') {
    throw new Error(`gradeObjective chỉ dùng cho MCQ/ORDER, nhận ${q.type}`);
  }
  if (isBlank(q, answer)) {
    return { correct: false, result: 'FAIL', errorCodes: ['D1'] };
  }

  let correct: boolean;
  const errorCodes: ErrorCode[] = [];
  if (q.type === 'MCQ') {
    correct = answer.optionId === q.correctOptionId;
    if (!correct) {
      const chosen = q.options?.find((o) => o.id === answer.optionId);
      errorCodes.push(chosen?.errorCode ?? 'OTHER');
    }
  } else {
    const expected = q.correctOrder ?? [];
    const given = answer.order ?? [];
    correct = expected.length === given.length && expected.every((id, i) => given[i] === id);
    if (!correct) errorCodes.push(q.orderErrorCode ?? 'B4');
  }

  if (!correct && durationMs < rushThresholdMs(q)) errorCodes.push('D2');
  return { correct, result: correct ? 'PASS' : 'FAIL', errorCodes };
}

export interface BuildAttemptInput {
  id: string;
  studentId: string;
  question: Question;
  answer: AttemptAnswer;
  startedAt: string;
  submittedAt: string;
}

/**
 * Tạo Attempt từ câu trả lời.
 * - MCQ/ORDER: chấm ngay trên máy (gradingStatus LOCAL).
 * - WRITE/SPEAK bỏ trống: D1, 0 điểm, chấm luôn trên máy.
 * - WRITE/SPEAK có trả lời: PENDING, chờ server (AI) chấm.
 */
export function buildAttempt(input: BuildAttemptInput): Attempt {
  const { question: q, answer } = input;
  const durationMs = Math.max(0, Date.parse(input.submittedAt) - Date.parse(input.startedAt));
  const base = {
    id: input.id,
    studentId: input.studentId,
    questionId: q.id,
    answer,
    startedAt: input.startedAt,
    submittedAt: input.submittedAt,
    durationMs,
    synced: false,
  };

  if (q.type === 'MCQ' || q.type === 'ORDER') {
    const g = gradeObjective(q, answer, durationMs);
    return { ...base, correct: g.correct, result: g.result, errorCodes: g.errorCodes, gradingStatus: 'LOCAL' };
  }

  if (isBlank(q, answer)) {
    return { ...base, rubric: makeRubric(0, 0, 0), result: 'FAIL', errorCodes: ['D1'], gradingStatus: 'LOCAL' };
  }
  return { ...base, errorCodes: [], gradingStatus: 'PENDING' };
}
