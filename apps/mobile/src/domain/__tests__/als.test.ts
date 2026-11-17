import { averageScore, temporarySkillScorer } from '../als';
import { makeRubric, resultFromTotal, roundToHalf } from '../rubric';
import type { Attempt, Question } from '../types';

const q = (id: string, type: Question['type'], skill: Question['skill']): Question => ({ id, type, skill, level: 1, prompt: '' });

const questions: Question[] = [
  q('nb1', 'MCQ', 'NB'),
  q('nb2', 'MCQ', 'NB'),
  q('nb3', 'MCQ', 'NB'),
  q('sx1', 'ORDER', 'SX'),
  q('w1', 'WRITE', 'NN'),
  q('s1', 'SPEAK', 'NB'),
];

let n = 0;
function attempt(questionId: string, extra: Partial<Attempt>): Attempt {
  n += 1;
  return {
    id: `a${n}`,
    studentId: 'hs-an',
    questionId,
    answer: {},
    startedAt: '',
    submittedAt: '',
    durationMs: 10_000,
    errorCodes: [],
    gradingStatus: 'LOCAL',
    synced: false,
    ...extra,
  };
}

describe('rubric', () => {
  it('làm tròn tổng đến 0,5 gần nhất', () => {
    expect(roundToHalf(6.67)).toBe(6.5); // ví dụ em Bình
    expect(roundToHalf(1.17)).toBe(1); // ví dụ em Cường
    expect(roundToHalf(7.75)).toBe(8);
    expect(makeRubric(4.7, 1, 1).total).toBe(6.5);
  });

  it('ngưỡng đạt 8 / 5', () => {
    expect(resultFromTotal(8)).toBe('PASS');
    expect(resultFromTotal(7.5)).toBe('PARTIAL');
    expect(resultFromTotal(5)).toBe('PARTIAL');
    expect(resultFromTotal(4.5)).toBe('FAIL');
  });
});

describe('temporarySkillScorer (ALS tạm)', () => {
  it('chưa có bài → tất cả null', () => {
    const s = temporarySkillScorer.score([], questions);
    expect(Object.values(s).every((v) => v === null)).toBe(true);
    expect(averageScore(s)).toBeNull();
  });

  it('MCQ/ORDER: tỷ lệ đúng × 100', () => {
    const s = temporarySkillScorer.score(
      [
        attempt('nb1', { result: 'PASS' }),
        attempt('nb2', { result: 'PASS' }),
        attempt('nb3', { result: 'FAIL' }),
        attempt('sx1', { result: 'FAIL' }),
      ],
      questions,
    );
    expect(s.NB).toBe(67);
    expect(s.SX).toBe(0);
    expect(s.YC).toBeNull();
  });

  it('WRITE: 9/10 vào kỹ năng chính, 1/10 vào DD theo rubric', () => {
    // ví dụ em Bình: 4,7 + 1 + 1
    const s = temporarySkillScorer.score([attempt('w1', { rubric: makeRubric(4.7, 1, 1), result: 'PARTIAL', gradingStatus: 'GRADED' })], questions);
    expect(s.NN).toBe(Math.round((5.7 / 9) * 100)); // 63
    expect(s.DD).toBe(100);
    expect(s.LN).toBeNull();
  });

  it('SPEAK: phần diễn đạt vào LN, trộn với MCQ cùng kỹ năng theo trọng số', () => {
    const s = temporarySkillScorer.score(
      [
        attempt('nb1', { result: 'PASS' }),
        attempt('s1', { rubric: makeRubric(0, 0, 0.5), result: 'FAIL', gradingStatus: 'GRADED' }),
      ],
      questions,
    );
    // NB: (1×1 + 0,9×0) / 1,9
    expect(s.NB).toBe(Math.round((1 / 1.9) * 100));
    expect(s.LN).toBe(50);
  });

  it('bỏ qua bài đang chờ chấm', () => {
    const s = temporarySkillScorer.score([attempt('w1', { gradingStatus: 'PENDING' })], questions);
    expect(s.NN).toBeNull();
    expect(s.DD).toBeNull();
  });

  it('điểm trung bình chỉ tính kỹ năng đã có dữ liệu', () => {
    expect(averageScore({ NB: 80, YC: 60, NN: null, SX: null, DD: null, LN: null })).toBe(70);
  });
});
