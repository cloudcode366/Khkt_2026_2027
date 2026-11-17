import { buildAttempt, gradeObjective, isBlank, rushThresholdMs, wordCount } from '../grading';
import type { Question } from '../types';

const mcq: Question = {
  id: 'q1',
  type: 'MCQ',
  skill: 'NB',
  level: 1,
  prompt: 'Ai chỉ huy trận Bạch Đằng năm 1288?', // 8 từ
  options: [
    { id: 'a', text: 'Trần Hưng Đạo' }, // 3
    { id: 'b', text: 'Ngô Quyền', errorCode: 'A1' }, // 2
    { id: 'c', text: 'Lý Thường Kiệt' }, // 3 — cố tình thiếu errorCode
  ],
  correctOptionId: 'a',
};

const order: Question = {
  id: 'q2',
  type: 'ORDER',
  skill: 'SX',
  level: 2,
  prompt: 'Sắp xếp',
  items: [
    { id: 'x', text: 'X' },
    { id: 'y', text: 'Y' },
    { id: 'z', text: 'Z' },
  ],
  correctOrder: ['x', 'y', 'z'],
};

const SLOW = 60_000;

describe('wordCount / rushThresholdMs (K14)', () => {
  it('đếm từ theo khoảng trắng', () => {
    expect(wordCount('  Trần  Hưng Đạo ')).toBe(3);
    expect(wordCount('')).toBe(0);
  });

  it('ngưỡng tối thiểu 1 giây khi đề ngắn', () => {
    // 16 từ / 300 * 60000 = 3200ms
    expect(rushThresholdMs(mcq)).toBeCloseTo(3200);
    // ORDER: "Sắp xếp X Y Z" = 5 từ → 1000ms → giữ tối thiểu 1000
    expect(rushThresholdMs(order)).toBe(1000);
  });

  it('đề có đoạn đọc dài thì ngưỡng dài hơn (300 từ ≈ 60 giây)', () => {
    const passage = Array.from({ length: 300 }, () => 'chữ').join(' ');
    const q: Question = { ...mcq, passage, prompt: '', options: [] };
    expect(rushThresholdMs(q)).toBe(60_000);
  });
});

describe('gradeObjective MCQ', () => {
  it('đúng → PASS, không có lỗi', () => {
    expect(gradeObjective(mcq, { optionId: 'a' }, SLOW)).toEqual({ correct: true, result: 'PASS', errorCodes: [] });
  });

  it('sai → lấy errorCode của phương án đã chọn', () => {
    expect(gradeObjective(mcq, { optionId: 'b' }, SLOW)).toEqual({ correct: false, result: 'FAIL', errorCodes: ['A1'] });
  });

  it('phương án sai chưa gán mã → OTHER', () => {
    expect(gradeObjective(mcq, { optionId: 'c' }, SLOW).errorCodes).toEqual(['OTHER']);
  });

  it('D1: bỏ trống', () => {
    expect(gradeObjective(mcq, {}, 500)).toEqual({ correct: false, result: 'FAIL', errorCodes: ['D1'] });
  });

  it('D2: sai và nhanh hơn ngưỡng đọc', () => {
    expect(gradeObjective(mcq, { optionId: 'b' }, 3000).errorCodes).toEqual(['A1', 'D2']);
  });

  it('không gán D2 khi đúng dù làm nhanh', () => {
    expect(gradeObjective(mcq, { optionId: 'a' }, 100).errorCodes).toEqual([]);
  });

  it('không gán D2 khi thời gian bằng đúng ngưỡng', () => {
    expect(gradeObjective(mcq, { optionId: 'b' }, 3200).errorCodes).toEqual(['A1']);
  });
});

describe('gradeObjective ORDER', () => {
  it('đúng thứ tự → PASS', () => {
    expect(gradeObjective(order, { order: ['x', 'y', 'z'] }, SLOW).correct).toBe(true);
  });

  it('sai thứ tự → B4 mặc định', () => {
    expect(gradeObjective(order, { order: ['y', 'x', 'z'] }, SLOW).errorCodes).toEqual(['B4']);
  });

  it('dùng orderErrorCode nếu có', () => {
    const q = { ...order, orderErrorCode: 'A2' as const };
    expect(gradeObjective(q, { order: ['z', 'y', 'x'] }, SLOW).errorCodes).toEqual(['A2']);
  });

  it('thiếu phần tử → sai', () => {
    expect(gradeObjective(order, { order: ['x', 'y'] }, SLOW).correct).toBe(false);
  });

  it('D1 khi không xếp gì', () => {
    expect(gradeObjective(order, { order: [] }, SLOW).errorCodes).toEqual(['D1']);
  });

  it('D2 khi sai dưới 1 giây', () => {
    expect(gradeObjective(order, { order: ['y', 'x', 'z'] }, 999).errorCodes).toEqual(['B4', 'D2']);
  });
});

describe('buildAttempt', () => {
  const base = { id: 'att1', studentId: 'hs-an', startedAt: '2026-11-17T08:00:00.000Z', submittedAt: '2026-11-17T08:00:10.000Z' };

  it('MCQ: chấm trên máy, LOCAL, synced=false, tính durationMs', () => {
    const a = buildAttempt({ ...base, question: mcq, answer: { optionId: 'b' } });
    expect(a).toMatchObject({ durationMs: 10_000, correct: false, result: 'FAIL', errorCodes: ['A1'], gradingStatus: 'LOCAL', synced: false });
  });

  it('WRITE có nội dung → PENDING', () => {
    const q: Question = { ...mcq, id: 'w', type: 'WRITE', options: undefined };
    const a = buildAttempt({ ...base, question: q, answer: { text: 'Vì toàn dân đoàn kết.' } });
    expect(a.gradingStatus).toBe('PENDING');
    expect(a.result).toBeUndefined();
  });

  it('WRITE bỏ trống → D1, 0 điểm, FAIL', () => {
    const q: Question = { ...mcq, id: 'w', type: 'WRITE', options: undefined };
    const a = buildAttempt({ ...base, question: q, answer: { text: '   ' } });
    expect(a).toMatchObject({ errorCodes: ['D1'], result: 'FAIL', gradingStatus: 'LOCAL', rubric: { total: 0 } });
  });

  it('SPEAK không có ghi âm → bỏ trống', () => {
    const q: Question = { ...mcq, id: 's', type: 'SPEAK' };
    expect(isBlank(q, {})).toBe(true);
    expect(isBlank(q, { audioUri: 'file:///a.m4a' })).toBe(false);
  });
});
