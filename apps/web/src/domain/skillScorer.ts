// ALS tạm (chờ chốt K4). Đặt sau interface SkillScorer để thay công thức sau mà không sửa nơi gọi.
import { SKILL_CODES } from './labels';
import type { Attempt, Question, SkillCode, SkillScores } from './types';

export interface SkillScorer {
  score(attempts: Attempt[], questions: Record<string, Question>): SkillScores;
}

const RESULT_WEIGHT = { PASS: 1, PARTIAL: 0.5, FAIL: 0 } as const;

/**
 * Tỷ lệ đúng có trọng số × 100 (PASS=1, PARTIAL=0,5, FAIL=0).
 * WRITE/SPEAK: 9/10 tính vào kỹ năng chính, 1/10 vào DD (WRITE) hoặc LN (SPEAK).
 * Bỏ qua attempt chưa có kết quả (đang chờ chấm / cần nghe lại).
 */
export const weightedRatioScorer: SkillScorer = {
  score(attempts, questions) {
    const earned = Object.fromEntries(SKILL_CODES.map((s) => [s, 0])) as Record<SkillCode, number>;
    const weight = Object.fromEntries(SKILL_CODES.map((s) => [s, 0])) as Record<SkillCode, number>;
    const add = (skill: SkillCode, w: number, value: number) => {
      earned[skill] += w * value;
      weight[skill] += w;
    };

    for (const a of attempts) {
      const q = questions[a.questionId];
      if (!q || !a.result) continue;
      const v = RESULT_WEIGHT[a.result];
      if (q.type === 'WRITE' || q.type === 'SPEAK') {
        add(q.skill, 0.9, v);
        add(q.type === 'WRITE' ? 'DD' : 'LN', 0.1, v);
      } else {
        add(q.skill, 1, v);
      }
    }

    return Object.fromEntries(
      SKILL_CODES.map((s) => [s, weight[s] === 0 ? null : Math.round((earned[s] / weight[s]) * 100)]),
    ) as SkillScores;
  },
};
