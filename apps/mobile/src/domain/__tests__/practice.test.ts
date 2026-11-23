import { nextDifficulty } from '../difficulty';
import {
  completedThisWeek,
  mergePracticeSession,
  pickPracticeQuestion,
  PracticeProgress,
  PracticeSessionLike,
  showsHintFirst,
  vnWeekStart,
} from '../practice';
import type { Attempt, Level, Question, QuestionType, SkillCode } from '../types';

function q(id: string, skill: SkillCode, level: Level, type: QuestionType = 'MCQ'): Question {
  return { id, type, skill, level, prompt: '?' };
}

/** Chạy liên tục n câu, mọi câu đều đúng hoặc theo hàm result. */
function run(pool: Question[], n: number, planSkill: SkillCode | null, start: Level, result: (q: Question) => 'PASS' | 'FAIL' = () => 'PASS') {
  const answered: string[] = [];
  let diff = { level: start, streak: 0 };
  const picked: Question[] = [];
  for (let i = 0; i < n; i++) {
    const next = pickPracticeQuestion(pool, answered, diff.level, planSkill);
    if (!next) break;
    picked.push(next);
    answered.push(next.id);
    if (next.type === 'MCQ' || next.type === 'ORDER') diff = nextDifficulty(diff, result(next));
  }
  return { picked, diff };
}

const SKILLS: SkillCode[] = ['NB', 'YC', 'NN', 'SX', 'DD', 'LN'];
/** Mỗi kỹ năng 3 bậc × 3 câu MCQ + 1 câu viết bậc 2. */
const BANK: Question[] = SKILLS.flatMap((s) => [
  ...[1, 2, 3].flatMap((l) => [1, 2, 3].map((i) => q(`${s}-${l}-${i}`, s, l as Level))),
  q(`${s}-w`, s, 2, s === 'LN' ? 'SPEAK' : 'WRITE'),
]);

describe('pickPracticeQuestion', () => {
  it('ưu tiên kỹ năng kế hoạch (~70%) và bắt đầu ở bậc kế hoạch', () => {
    const first = pickPracticeQuestion(BANK, [], 2, 'NN');
    expect(first).toMatchObject({ skill: 'NN', level: 2 });

    const { picked } = run(BANK, 10, 'NN', 1);
    const plan = picked.filter((x) => x.skill === 'NN').length;
    expect(plan).toBe(7);
  });

  it('chọn bậc gần bậc hiện tại nhất, hoà thì bậc thấp hơn', () => {
    const pool = [q('a3', 'NB', 3), q('a1', 'NB', 1)];
    expect(pickPracticeQuestion(pool, [], 2, 'NB')?.id).toBe('a1');
    expect(pickPracticeQuestion(pool, [], 3, 'NB')?.id).toBe('a3');
  });

  it('độ khó đổi theo nextDifficulty: đúng 3 câu liền thì sang bậc trên', () => {
    const { picked } = run(BANK, 5, 'SX', 1);
    const objective = picked.filter((x) => x.type === 'MCQ');
    expect(objective.slice(0, 3).every((x) => x.level === 1)).toBe(true);
    expect(picked.filter((x) => x.skill === 'SX' && x.level === 2).length).toBeGreaterThan(0);

    const fail = run(BANK, 4, 'SX', 3, () => 'FAIL');
    expect(fail.picked[0].level).toBe(3);
    expect(fail.diff.level).toBe(1);
  });

  it('xen câu viết/nói: cứ 4 câu có 1 câu viết/nói', () => {
    const { picked } = run(BANK, 8, 'NN', 1);
    const open = picked.filter((x) => x.type === 'WRITE' || x.type === 'SPEAK').length;
    expect(open).toBe(2);
    expect(['WRITE', 'SPEAK']).toContain(picked[3].type);
  });

  it('không có kỹ năng kế hoạch → trộn đều các kỹ năng', () => {
    const { picked } = run(BANK, 6, null, 1);
    expect(new Set(picked.map((x) => x.skill)).size).toBe(6);
  });

  it('hết câu kỹ năng kế hoạch thì lấy kỹ năng khác; hết kho trả null', () => {
    const pool = [q('nn', 'NN', 1), q('nb', 'NB', 1)];
    expect(pickPracticeQuestion(pool, ['nn'], 1, 'NN')?.id).toBe('nb');
    expect(pickPracticeQuestion(pool, new Set(['nn', 'nb']), 1, 'NN')).toBeNull();
    expect(pickPracticeQuestion([], [], 1, null)).toBeNull();
  });

  it('cùng bậc thì giữ thứ tự của kho (server xếp câu chưa làm trước)', () => {
    const pool = [q('new', 'YC', 1), q('old', 'YC', 1)];
    expect(pickPracticeQuestion(pool, [], 1, 'YC')?.id).toBe('new');
  });
});

describe('cách hỗ trợ', () => {
  it('TEXT/KEYWORD/SAMPLE hiện gợi ý trước; còn lại chỉ sau khi sai', () => {
    expect(showsHintFirst('TEXT')).toBe(true);
    expect(showsHintFirst('KEYWORD')).toBe(true);
    expect(showsHintFirst('SAMPLE')).toBe(true);
    expect(showsHintFirst('IMAGE')).toBe(false);
    expect(showsHintFirst('SPEECH')).toBe(false);
    expect(showsHintFirst(undefined)).toBe(false);
    expect(showsHintFirst(null)).toBe(false);
  });
});

describe('tuần và số bài đã làm', () => {
  it('tuần theo giờ Việt Nam (thứ Hai 00:00 +07)', () => {
    expect(vnWeekStart(new Date('2026-11-15T17:30:00Z'))).toBe('2026-11-16'); // 00:30 thứ Hai giờ VN
    expect(vnWeekStart(new Date('2026-11-15T16:59:00Z'))).toBe('2026-11-09'); // 23:59 Chủ nhật giờ VN
    expect(vnWeekStart(new Date('2026-11-22T10:00:00Z'))).toBe('2026-11-16');
  });

  function att(questionId: string, submittedAt: string): Attempt {
    return { id: questionId + submittedAt, studentId: 's', questionId, answer: {}, startedAt: submittedAt, submittedAt, durationMs: 0, errorCodes: [], gradingStatus: 'LOCAL', synced: false };
  }

  it('đếm câu khác nhau trong tuần, lấy số lớn hơn với số server', () => {
    const list = [
      att('a', '2026-11-16T01:00:00Z'),
      att('a', '2026-11-17T01:00:00Z'),
      att('b', '2026-11-18T01:00:00Z'),
      att('c', '2026-11-15T10:00:00Z'), // tuần trước
    ];
    expect(completedThisWeek(list, '2026-11-16', 0)).toBe(2);
    expect(completedThisWeek(list, '2026-11-16', 5)).toBe(5);
  });
});

describe('mergePracticeSession', () => {
  const session = (over: Partial<PracticeSessionLike> = {}): PracticeSessionLike => ({
    weekStart: '2026-11-16',
    focusSkill: 'NN',
    startLevel: 2,
    questions: [q('x', 'NN', 2), q('y', 'NN', 1)],
    ...over,
  });

  it('lần đầu / tuần mới / đổi kế hoạch → bắt đầu lại ở bậc kế hoạch', () => {
    const first = mergePracticeSession(null, session(), 't');
    expect(first).toMatchObject({ answeredIds: [], difficulty: { level: 2, streak: 0 } });

    const prev: PracticeProgress = { ...first, answeredIds: ['x'], difficulty: { level: 3, streak: 1 } };
    expect(mergePracticeSession(prev, session({ weekStart: '2026-11-23' }), 't').difficulty).toEqual({ level: 2, streak: 0 });
    expect(mergePracticeSession(prev, session({ focusSkill: 'SX' }), 't').answeredIds).toEqual([]);
  });

  it('cùng tuần, cùng kế hoạch → giữ độ khó và câu đã làm còn trong kho', () => {
    const prev: PracticeProgress = { session: session(), fetchedAt: 't0', answeredIds: ['x', 'gone'], difficulty: { level: 3, streak: 1 } };
    const merged = mergePracticeSession(prev, session(), 't1');
    expect(merged).toMatchObject({ fetchedAt: 't1', answeredIds: ['x'], difficulty: { level: 3, streak: 1 } });
  });
});
