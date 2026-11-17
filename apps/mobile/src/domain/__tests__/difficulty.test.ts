import { initialDifficulty, nextDifficulty, pickNextQuestion } from '../difficulty';
import type { Question } from '../types';
import { PLACEMENT_QUESTIONS } from '../../mock/seed';

describe('nextDifficulty', () => {
  it('bắt đầu ở bậc 1', () => {
    expect(initialDifficulty()).toEqual({ level: 1, streak: 0 });
  });

  it('đúng 3 câu liền → tăng 1 bậc và đếm lại', () => {
    let s = initialDifficulty();
    s = nextDifficulty(s, 'PASS');
    s = nextDifficulty(s, 'PASS');
    expect(s).toEqual({ level: 1, streak: 2 });
    s = nextDifficulty(s, 'PASS');
    expect(s).toEqual({ level: 2, streak: 0 });
  });

  it('không vượt quá bậc 3', () => {
    let s = { level: 3 as const, streak: 2 };
    s = nextDifficulty(s, 'PASS') as typeof s;
    expect(s).toEqual({ level: 3, streak: 0 });
  });

  it('sai 1 câu → giảm 1 bậc, mất chuỗi đúng', () => {
    expect(nextDifficulty({ level: 3, streak: 2 }, 'FAIL')).toEqual({ level: 2, streak: 0 });
  });

  it('không thấp hơn bậc 1', () => {
    expect(nextDifficulty({ level: 1, streak: 1 }, 'FAIL')).toEqual({ level: 1, streak: 0 });
  });

  it('PARTIAL giữ nguyên', () => {
    expect(nextDifficulty({ level: 2, streak: 1 }, 'PARTIAL')).toEqual({ level: 2, streak: 1 });
  });
});

describe('pickNextQuestion', () => {
  const qs: Question[] = [
    { id: 'nb1', type: 'MCQ', skill: 'NB', level: 1, prompt: '' },
    { id: 'nb2', type: 'MCQ', skill: 'NB', level: 2, prompt: '' },
    { id: 'nb3', type: 'MCQ', skill: 'NB', level: 3, prompt: '' },
    { id: 'sx3', type: 'ORDER', skill: 'SX', level: 3, prompt: '' },
    { id: 'w', type: 'WRITE', skill: 'NN', level: 2, prompt: '' },
  ];

  it('chọn câu đúng bậc hiện tại trong kỹ năng đầu tiên', () => {
    expect(pickNextQuestion(qs, [], 2)?.id).toBe('nb2');
  });

  it('không có câu đúng bậc thì lấy bậc gần nhất, hoà thì lấy bậc thấp', () => {
    expect(pickNextQuestion(qs, ['nb2'], 2)?.id).toBe('nb1');
    expect(pickNextQuestion(qs, ['nb1', 'nb2'], 1)?.id).toBe('nb3');
  });

  it('hết kỹ năng này thì sang kỹ năng sau, rồi mới tới câu viết/nói', () => {
    expect(pickNextQuestion(qs, ['nb1', 'nb2', 'nb3'], 1)?.id).toBe('sx3');
    expect(pickNextQuestion(qs, ['nb1', 'nb2', 'nb3', 'sx3'], 1)?.id).toBe('w');
    expect(pickNextQuestion(qs, qs.map((q) => q.id), 1)).toBeNull();
  });

  it('đề mẫu: duyệt hết đủ 20 câu, 2 câu cuối là WRITE/SPEAK', () => {
    const answered: string[] = [];
    let q = pickNextQuestion(PLACEMENT_QUESTIONS, answered, 1);
    while (q) {
      answered.push(q.id);
      q = pickNextQuestion(PLACEMENT_QUESTIONS, answered, 2);
    }
    expect(answered).toHaveLength(PLACEMENT_QUESTIONS.length);
    expect(PLACEMENT_QUESTIONS).toHaveLength(20);
    expect(answered.slice(-2)).toEqual(['write-1', 'speak-1']);
  });
});
