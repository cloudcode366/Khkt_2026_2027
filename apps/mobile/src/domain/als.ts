import type { Attempt, Question, SkillCode, SkillScores } from './types';
import { SKILL_CODES } from './types';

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
 * ALS tạm (design.md mục 3, chép đúng apps/web/src/domain/skillScorer.ts và backend SkillScorer.cs):
 * tỷ lệ đúng có trọng số × 100 (PASS=1, PARTIAL=0,5, FAIL=0), làm tròn số nguyên.
 * - MCQ/ORDER: trọng số 1 vào kỹ năng chính.
 * - WRITE/SPEAK: 0,9 vào kỹ năng chính, 0,1 vào DD (viết) hoặc LN (nói), cùng giá trị theo result.
 * - Bài chưa có kết quả (PENDING / NEEDS_REVIEW chưa chấm) không được tính.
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
      const v = RESULT_VALUE[a.result];
      if (q.type === 'MCQ' || q.type === 'ORDER') {
        add(q.skill, 1, v);
        continue;
      }
      add(q.skill, CONTENT_WEIGHT, v);
      add(q.type === 'WRITE' ? 'DD' : 'LN', EXPRESSION_WEIGHT, v);
    }

    const scores = emptyScores();
    for (const s of SKILL_CODES) {
      if (sum[s].w > 0) scores[s] = Math.round((sum[s].v / sum[s].w) * 100);
    }
    return scores;
  },
};

/** Điểm trung bình các kỹ năng đã có điểm, làm tròn số nguyên (như web/backend). */
export function averageScore(scores: SkillScores): number | null {
  const values = SKILL_CODES.map((s) => scores[s]).filter((v): v is number => v !== null);
  if (values.length === 0) return null;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}
