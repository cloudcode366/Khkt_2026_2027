import type { Attempt, ErrorCode, GradingStatus, Question, QuestionType, SkillCode } from './types';

/** Lọc "Bài làm gần đây" ở trang chi tiết học sinh. Mọi trường bỏ trống = không lọc. */
export interface AttemptFilter {
  /** Tìm trong đề, câu trả lời (chữ em viết / máy nghe được từ giọng nói) và mã câu hỏi. Không phân biệt hoa thường, dấu. */
  query?: string;
  type?: QuestionType;
  skill?: SkillCode;
  /** NONE = chưa có điểm (đang chấm, máy nghe không rõ...). */
  result?: 'PASS' | 'PARTIAL' | 'FAIL' | 'NONE';
  gradingStatus?: GradingStatus;
  errorCode?: ErrorCode;
  /** Chỉ bài trong N ngày gần nhất (tính theo lúc nộp). */
  withinDays?: number;
  /** Chỉ câu nói có ghi âm. */
  hasAudio?: boolean;
}

export interface AttemptRow {
  attempt: Attempt;
  question: Question;
}

/** Bỏ dấu tiếng Việt + chữ thường để tìm "bach dang" vẫn ra "Bạch Đằng". */
export function normalizeSearch(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase().trim();
}

export function hasAudio(row: AttemptRow): boolean {
  return row.question.type === 'SPEAK' && !!row.attempt.answer.audioUri;
}

export function filterAttempts(rows: AttemptRow[], f: AttemptFilter, now: Date = new Date()): AttemptRow[] {
  const words = f.query ? normalizeSearch(f.query).split(/\s+/).filter(Boolean) : [];
  const since = f.withinDays ? now.getTime() - f.withinDays * 24 * 60 * 60 * 1000 : undefined;
  return rows.filter((row) => {
    const { attempt: a, question: q } = row;
    if (f.type && q.type !== f.type) return false;
    if (f.skill && q.skill !== f.skill) return false;
    if (f.result && (a.result ?? 'NONE') !== f.result) return false;
    if (f.gradingStatus && a.gradingStatus !== f.gradingStatus) return false;
    if (f.errorCode && !a.errorCodes.includes(f.errorCode)) return false;
    if (f.hasAudio && !hasAudio(row)) return false;
    if (since !== undefined && Date.parse(a.submittedAt) < since) return false;
    if (words.length > 0) {
      const haystack = normalizeSearch([q.prompt, a.answer.text ?? '', q.id].join(' '));
      if (!words.every((w) => haystack.includes(w))) return false;
    }
    return true;
  });
}

export function isFilterEmpty(f: AttemptFilter): boolean {
  return Object.values(f).every((v) => v === undefined || v === '' || v === false);
}
