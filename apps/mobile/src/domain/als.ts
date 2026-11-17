import type { Attempt, Question, SkillCode, SkillScores } from './types';
import { SKILL_CODES } from './types';
import { RUBRIC_MAX } from './rubric';

/**
 * Cách tính điểm năng lực (ALS). Công thức chính thức chưa chốt (K4),
 * nên UI chỉ gọi qua interface này để thay sau.
 */
export interface SkillScorer {
  score(attempts: Attempt[], questions: Question[]): SkillScores;
}

const RESULT_VALUE = { PASS: 1, PARTIAL: 0.5, FAIL: 0 } as const;
/** WRITE/SPEAK: 9/10 vào kỹ năng chính, 1/10 vào DD (viết) hoặc LN (nói) */
export const CONTENT_WEIGHT = 0.9;
export const EXPRESSION_WEIGHT = 0.1;

export function emptyScores(): SkillScores {
  return { NB: null, YC: null, NN: null, SX: null, DD: null, LN: null };
}

/**
 * ALS tạm: tỷ lệ đúng có trọng số × 100, làm tròn số nguyên.
 * - MCQ/ORDER: trọng số 1, giá trị PASS=1 / FAIL=0.
 * - WRITE/SPEAK có rubric: 0,9 × (nội dung + trọng tâm)/9 vào kỹ năng chính,
 *   0,1 × diễn đạt/1 vào DD hoặc LN. Không có rubric thì dùng PASS/PARTIAL/FAIL cho cả hai phần.
 * - Bài chưa có kết quả (PENDING) không được tính.
 */
export const temporarySkillScorer: SkillScorer = {
  score(attempts, questions) {
    const byId = new Map(questions.map((q) => [q.id, q]));
    const sum: Record<SkillCode, { w: number; v: number }> = Object.fromEntries(
      SKILL_CODES.map((s) => [s, { w: 0, v: 0 }]),
    ) as Record<SkillCode, { w: number; v: number }>;
    const add = (skill: SkillCode, weight: number, value: number) => {
      sum[skill].w += weight;
      sum[skill].v += weight * value;
    };

    for (const a of attempts) {
      const q = byId.get(a.questionId);
      if (!q || !a.result) continue;
      if (q.type === 'MCQ' || q.type === 'ORDER') {
        add(q.skill, 1, RESULT_VALUE[a.result]);
        continue;
      }
      const expressionSkill: SkillCode = q.type === 'WRITE' ? 'DD' : 'LN';
      const contentValue = a.rubric
        ? (a.rubric.content + a.rubric.focus) / (RUBRIC_MAX.content + RUBRIC_MAX.focus)
        : RESULT_VALUE[a.result];
      const expressionValue = a.rubric ? a.rubric.expression / RUBRIC_MAX.expression : RESULT_VALUE[a.result];
      add(q.skill, CONTENT_WEIGHT, contentValue);
      add(expressionSkill, EXPRESSION_WEIGHT, expressionValue);
    }

    const scores = emptyScores();
    for (const s of SKILL_CODES) {
      if (sum[s].w > 0) scores[s] = Math.round((sum[s].v / sum[s].w) * 100);
    }
    return scores;
  },
};

export function averageScore(scores: SkillScores): number | null {
  const values = SKILL_CODES.map((s) => scores[s]).filter((v): v is number => v !== null);
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}
