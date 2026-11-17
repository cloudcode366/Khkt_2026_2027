import type { Level, Question, SkillCode } from './types';
import { SKILL_CODES } from './types';

/** Mục 1.4 (de-xuat-tu-dong-va-duyet.md). Chỉnh hằng số ở đây. */
export const DIFFICULTY_CONFIG = {
  startLevel: 1 as Level,
  minLevel: 1 as Level,
  maxLevel: 3 as Level,
  /** Số câu đúng liền để tăng 1 bậc */
  streakToLevelUp: 3,
};

export interface DifficultyState {
  level: Level;
  /** số câu đúng liên tiếp ở bậc hiện tại */
  streak: number;
}

export function initialDifficulty(): DifficultyState {
  return { level: DIFFICULTY_CONFIG.startLevel, streak: 0 };
}

function clampLevel(n: number): Level {
  return Math.min(DIFFICULTY_CONFIG.maxLevel, Math.max(DIFFICULTY_CONFIG.minLevel, n)) as Level;
}

/**
 * Cập nhật độ khó sau một câu MCQ/ORDER.
 * Đúng 3 câu liền → +1 bậc (tối đa 3). Sai 1 câu → −1 bậc (tối thiểu 1).
 * PARTIAL (chỉ có ở câu viết/nói) → giữ nguyên.
 */
export function nextDifficulty(state: DifficultyState, result: 'PASS' | 'PARTIAL' | 'FAIL'): DifficultyState {
  if (result === 'FAIL') return { level: clampLevel(state.level - 1), streak: 0 };
  if (result === 'PARTIAL') return state;
  const streak = state.streak + 1;
  if (streak >= DIFFICULTY_CONFIG.streakToLevelUp) {
    return { level: clampLevel(state.level + 1), streak: 0 };
  }
  return { level: state.level, streak };
}

/**
 * Chọn câu tiếp theo của bài đánh giá đầu vào:
 * - Đi lần lượt theo kỹ năng (skillOrder), hết câu MCQ/ORDER của kỹ năng này mới sang kỹ năng sau.
 * - Trong một kỹ năng, chọn câu có bậc gần với bậc hiện tại nhất (hoà thì lấy bậc thấp hơn).
 * - Hết MCQ/ORDER thì tới các câu WRITE/SPEAK theo thứ tự trong đề.
 * Trả về null khi đã làm hết.
 */
export function pickNextQuestion(
  questions: Question[],
  answeredIds: ReadonlySet<string> | string[],
  level: Level,
  skillOrder: SkillCode[] = SKILL_CODES,
): Question | null {
  const answered = answeredIds instanceof Set ? answeredIds : new Set(answeredIds);
  const remaining = questions.filter((q) => !answered.has(q.id));
  const objective = remaining.filter((q) => q.type === 'MCQ' || q.type === 'ORDER');

  for (const skill of skillOrder) {
    const candidates = objective.filter((q) => q.skill === skill);
    if (candidates.length === 0) continue;
    return candidates.reduce((best, q) => {
      const d = Math.abs(q.level - level);
      const bd = Math.abs(best.level - level);
      if (d < bd || (d === bd && q.level < best.level)) return q;
      return best;
    });
  }
  const leftoverObjective = objective[0];
  if (leftoverObjective) return leftoverObjective;
  return remaining[0] ?? null;
}
