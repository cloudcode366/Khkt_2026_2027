import type { Attempt, ErrorCode, Question } from '../domain/types';
import { makeRubric, resultFromTotal } from '../domain/rubric';
import type { GradingUpdate } from '../api/types';

/**
 * CHẤM GIẢ cho demo — thay bằng AI (Gemini) ở backend.
 * Câu viết: ý chính được tính là "có" nếu câu trả lời chứa ≥ 1/3 số từ khoá (từ dài ≥ 4 ký tự) của ý đó.
 * Câu nói: chưa có chữ chuyển từ giọng nói nên trả về một điểm cố định.
 */
function normalize(s: string): string {
  return s.toLowerCase().normalize('NFC');
}

export function mockGrade(attempt: Attempt, question: Question): GradingUpdate {
  if (question.type === 'SPEAK') {
    // TODO: backend — chuyển giọng nói thành chữ; nếu không chắc chắn thì NEEDS_REVIEW (K8).
    const rubric = makeRubric(4.7, 2, 1);
    return { id: attempt.id, rubric, result: resultFromTotal(rubric.total), errorCodes: [], gradingStatus: 'GRADED' };
  }

  const text = normalize(attempt.answer.text ?? '');
  const keyPoints = question.keyPoints ?? [];
  const perPoint = keyPoints.length > 0 ? 7 / keyPoints.length : 0;
  let content = 0;
  let missing = 0;
  for (const kp of keyPoints) {
    const words = normalize(kp)
      .replace(/[(),."]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4);
    const hits = words.filter((w) => text.includes(w)).length;
    if (words.length > 0 && hits / words.length >= 1 / 3) content += perPoint;
    else if (hits > 0) content += perPoint / 2;
    else missing += 1;
  }
  const sentences = text.split(/[.!?]/).filter((s) => s.trim().split(/\s+/).length >= 4).length;
  const expression = sentences >= 2 ? 1 : sentences === 1 ? 0.5 : 0;
  const focus = content > 0 ? 2 : 0;
  const errorCodes: ErrorCode[] = [];
  if (missing > 0 && question.skill === 'NN') errorCodes.push('B3');
  if (expression === 0) errorCodes.push('C2');

  const rubric = makeRubric(Math.round(content * 10) / 10, focus, expression);
  return { id: attempt.id, rubric, result: resultFromTotal(rubric.total), errorCodes, gradingStatus: 'GRADED' };
}
