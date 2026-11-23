import type { DifficultyState } from './difficulty';
import type { Attempt, Level, Question, SkillCode, SupportMode } from './types';
import { SKILL_CODES } from './types';

/** Luyện tập — .trellis/tasks/11-22-question-bank-practice/design.md. Chỉnh hằng số ở đây. */
export const PRACTICE_CONFIG = {
  /** Tỉ lệ câu thuộc kỹ năng của kế hoạch. */
  planShare: 0.7,
  /** Cứ mỗi N câu thì có 1 câu viết/nói (nếu còn câu viết/nói). */
  openEvery: 4,
};

const isOpen = (q: Question) => q.type === 'WRITE' || q.type === 'SPEAK';

function closestLevel(candidates: Question[], level: Level): Question {
  // Hoà khoảng cách thì lấy bậc thấp hơn; hoà tiếp thì giữ thứ tự của kho (server đã xếp câu chưa làm trước).
  return candidates.reduce((best, q) => {
    const d = Math.abs(q.level - level);
    const bd = Math.abs(best.level - level);
    if (d < bd || (d === bd && q.level < best.level)) return q;
    return best;
  });
}

/**
 * Chọn câu luyện tập tiếp theo trong kho:
 * 1. Kỹ năng: có kỹ năng kế hoạch → khoảng 70% số câu thuộc kỹ năng đó (đếm theo các câu đã làm trong vòng này),
 *    hết câu thì lấy kỹ năng khác. Không có kỹ năng kế hoạch → xoay vòng, kỹ năng đã làm ít nhất trước.
 * 2. Loại câu: cứ 4 câu có 1 câu viết/nói (nếu trong nhóm có cả hai loại).
 * 3. Bậc gần bậc hiện tại nhất (hoà thì bậc thấp hơn), rồi theo thứ tự của kho.
 * Trả về null khi đã làm hết kho.
 */
export function pickPracticeQuestion(
  pool: Question[],
  answeredIds: ReadonlySet<string> | string[],
  level: Level,
  planSkill?: SkillCode | null,
): Question | null {
  const answered = answeredIds instanceof Set ? answeredIds : new Set(answeredIds);
  const done = pool.filter((q) => answered.has(q.id));
  const remaining = pool.filter((q) => !answered.has(q.id));
  if (remaining.length === 0) return null;

  let candidates: Question[];
  if (planSkill) {
    const plan = remaining.filter((q) => q.skill === planSkill);
    const other = remaining.filter((q) => q.skill !== planSkill);
    const planDone = done.filter((q) => q.skill === planSkill).length;
    const wantPlan = planDone < Math.ceil(PRACTICE_CONFIG.planShare * (done.length + 1));
    candidates = (wantPlan && plan.length > 0) || other.length === 0 ? plan : other;
  } else {
    const count = (s: SkillCode) => done.filter((q) => q.skill === s).length;
    const skills = SKILL_CODES.filter((s) => remaining.some((q) => q.skill === s));
    const fewest = Math.min(...skills.map(count));
    // Hoà: kỹ năng của câu đứng trước trong kho
    const skill = remaining.find((q) => count(q.skill) === fewest)!.skill;
    candidates = remaining.filter((q) => q.skill === skill);
  }

  const open = candidates.filter(isOpen);
  const objective = candidates.filter((q) => !isOpen(q));
  if (open.length > 0 && objective.length > 0) {
    const wantOpen = done.filter(isOpen).length < Math.floor((done.length + 1) / PRACTICE_CONFIG.openEvery);
    candidates = wantOpen ? open : objective;
  }
  return closestLevel(candidates, level);
}

/** Cách hỗ trợ TEXT/KEYWORD/SAMPLE: hiện sẵn gợi ý trước khi làm. Còn lại: chỉ hiện gợi ý sau khi sai. */
export function showsHintFirst(support?: SupportMode | null): boolean {
  return support === 'TEXT' || support === 'KEYWORD' || support === 'SAMPLE';
}

const DAY_MS = 24 * 60 * 60 * 1000;
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Thứ Hai (yyyy-MM-dd) của tuần chứa thời điểm `at`, theo giờ Việt Nam (giống WeekClock ở server). */
export function vnWeekStart(at: Date): string {
  const vn = new Date(at.getTime() + VN_OFFSET_MS);
  const offset = (vn.getUTCDay() + 6) % 7; // thứ Hai = 0
  return new Date(vn.getTime() - offset * DAY_MS).toISOString().slice(0, 10);
}

/** Khoảng [bắt đầu, kết thúc) của tuần (ms UTC). */
export function weekRangeMs(weekStart: string): [number, number] {
  const start = Date.parse(`${weekStart}T00:00:00+07:00`);
  return [start, start + 7 * DAY_MS];
}

/**
 * Số bài đã làm trong tuần = số câu khác nhau nộp trong tuần (như server).
 * Lấy số lớn hơn giữa số server báo lúc tải phiên và số đếm từ bài làm trên máy (gồm cả bài chưa gửi).
 */
export function completedThisWeek(attempts: Attempt[], weekStart: string, serverCompleted: number): number {
  const [start, end] = weekRangeMs(weekStart);
  const ids = new Set(
    attempts
      .filter((a) => {
        const t = Date.parse(a.submittedAt);
        return t >= start && t < end;
      })
      .map((a) => a.questionId),
  );
  return Math.max(serverCompleted, ids.size);
}

export interface PracticeSessionLike {
  weekStart: string;
  focusSkill?: SkillCode;
  startLevel: Level;
  questions: Question[];
}

/** Tiến độ luyện tập lưu trên máy. */
export interface PracticeProgress<S extends PracticeSessionLike = PracticeSessionLike> {
  session: S;
  fetchedAt: string;
  /** Câu đã làm trong vòng hiện tại của kho (hết kho thì bắt đầu vòng mới). */
  answeredIds: string[];
  difficulty: DifficultyState;
}

/**
 * Ghép phiên mới tải về với tiến độ đang có: cùng tuần, cùng kỹ năng và bậc kế hoạch → giữ độ khó hiện tại và các câu đã làm
 * (còn trong kho mới); khác (tuần mới, giáo viên đổi kế hoạch) → bắt đầu lại ở bậc của kế hoạch.
 */
export function mergePracticeSession<S extends PracticeSessionLike>(
  prev: PracticeProgress<S> | null,
  session: S,
  fetchedAt: string,
): PracticeProgress<S> {
  const same =
    prev !== null &&
    prev.session.weekStart === session.weekStart &&
    prev.session.focusSkill === session.focusSkill &&
    prev.session.startLevel === session.startLevel;
  if (!same) return { session, fetchedAt, answeredIds: [], difficulty: { level: session.startLevel, streak: 0 } };
  const ids = new Set(session.questions.map((q) => q.id));
  return { session, fetchedAt, answeredIds: prev.answeredIds.filter((id) => ids.has(id)), difficulty: prev.difficulty };
}
