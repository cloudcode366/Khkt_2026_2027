import { describe, expect, it } from 'vitest';
import { averageScore, compareStatus, computeStudentStatus, skillTrends, trendOf } from './status';
import type { SkillScores, WeeklySnapshot } from './types';

const W1 = '2026-11-02';
const W2 = '2026-11-09';
const W3 = '2026-11-16';

function scores(nb: number, yc: number, nn: number, sx: number, dd: number, ln: number): SkillScores {
  return { NB: nb, YC: yc, NN: nn, SX: sx, DD: dd, LN: ln };
}
function snap(studentId: string, weekStart: string, s: SkillScores): WeeklySnapshot {
  return { studentId, weekStart, scores: s, average: averageScore(s) };
}

// Bảng ví dụ mục 4 — docs/de-xuat-xep-mau-hoc-sinh.md.
// Điểm tuần này đúng như bảng; điểm tuần trước chọn sao cho TB tuần trước khớp bảng.
const examples = {
  an: [snap('an', W3, scores(78, 72, 80, 70, 75, 68)), snap('an', W2, scores(72, 68, 74, 66, 70, 64))],
  binh: [snap('binh', W3, scores(65, 58, 45, 60, 70, 62)), snap('binh', W2, scores(60, 52, 38, 56, 64, 54))],
  cuong: [snap('cuong', W3, scores(48, 40, 52, 55, 45, 60)), snap('cuong', W2, scores(50, 42, 54, 56, 46, 58))],
  dung: [snap('dung', W3, scores(85, 80, 78, 82, 76, 74)), snap('dung', W2, scores(90, 88, 86, 90, 86, 88))],
};

describe('bảng ví dụ 5 học sinh', () => {
  it('An: 🟢, TB 74, ↑', () => {
    const s = computeStudentStatus({ studentId: 'an', history: examples.an });
    expect(s).toMatchObject({ color: 'GREEN', average: 74, trend: 'UP', reason: 'Không có kỹ năng yếu, đang tăng' });
  });
  it('Bình: 🟡, TB 60, ↑', () => {
    const s = computeStudentStatus({ studentId: 'binh', history: examples.binh });
    expect(s).toMatchObject({ color: 'YELLOW', average: 60, trend: 'UP', reason: 'Hiểu nguyên nhân 45, nhưng đang tăng' });
  });
  it('Cường: 🔴, TB 50, →', () => {
    const s = computeStudentStatus({ studentId: 'cuong', history: examples.cuong });
    expect(s).toMatchObject({ color: 'RED', average: 50, trend: 'FLAT', reason: '3 kỹ năng dưới 50' });
  });
  it('Dũng: 🟡, TB 79, ↓ giảm 9 điểm', () => {
    const s = computeStudentStatus({ studentId: 'dung', history: examples.dung });
    expect(s).toMatchObject({ color: 'YELLOW', average: 79, trend: 'DOWN', reason: 'Điểm trung bình giảm 9 điểm' });
  });
  it('Hoa: ⚪ chưa làm bài đánh giá đầu vào', () => {
    const s = computeStudentStatus({ studentId: 'hoa', history: [] });
    expect(s).toMatchObject({ color: 'NO_DATA', average: null, trend: null, reason: 'Chưa làm bài đánh giá đầu vào' });
  });
});

describe('ca biên', () => {
  const flat = (v: number) => scores(v, v, v, v, v, v);

  it('đúng 50 điểm không phải kỹ năng yếu', () => {
    const s = computeStudentStatus({ studentId: 'x', history: [snap('x', W3, scores(50, 50, 60, 60, 60, 60))] });
    expect(s.color).toBe('GREEN');
  });
  it('49 điểm là kỹ năng yếu', () => {
    const s = computeStudentStatus({ studentId: 'x', history: [snap('x', W3, scores(49, 60, 60, 60, 60, 60))] });
    expect(s).toMatchObject({ color: 'YELLOW', reason: 'Nhận biết thông tin 49, mới yếu tuần này' });
  });
  it('giảm đúng 5 điểm → ↓ và 🟡', () => {
    const s = computeStudentStatus({ studentId: 'x', history: [snap('x', W3, flat(70)), snap('x', W2, flat(75))] });
    expect(s).toMatchObject({ color: 'YELLOW', trend: 'DOWN', reason: 'Điểm trung bình giảm 5 điểm' });
  });
  it('giảm 4 điểm → → và 🟢', () => {
    const s = computeStudentStatus({ studentId: 'x', history: [snap('x', W3, flat(71)), snap('x', W2, flat(75))] });
    expect(s).toMatchObject({ color: 'GREEN', trend: 'FLAT', reason: 'Không có kỹ năng yếu' });
  });
  it('giảm đúng 10 điểm → 🔴', () => {
    const s = computeStudentStatus({ studentId: 'x', history: [snap('x', W3, flat(65)), snap('x', W2, flat(75))] });
    expect(s).toMatchObject({ color: 'RED', trend: 'DOWN', reason: 'Điểm trung bình giảm 10 điểm' });
  });
  it('tăng đúng 5 điểm → ↑', () => {
    expect(trendOf(80, 75)).toBe('UP');
    expect(trendOf(79, 75)).toBe('FLAT');
    expect(trendOf(75, null)).toBeNull();
  });
  it('1 kỹ năng yếu không tăng 2 tuần liền → 🔴', () => {
    const history = [
      snap('x', W3, scores(62, 60, 58, 43, 64, 61)),
      snap('x', W2, scores(63, 60, 57, 44, 62, 60)),
      snap('x', W1, scores(60, 58, 57, 46, 62, 58)),
    ];
    const s = computeStudentStatus({ studentId: 'x', history });
    expect(s).toMatchObject({ color: 'RED', reason: 'Sắp xếp sự kiện 43, không tăng 2 tuần liền' });
  });
  it('1 kỹ năng yếu, tuần trước có tăng → 🟡', () => {
    const history = [
      snap('x', W3, scores(62, 60, 58, 46, 64, 61)),
      snap('x', W2, scores(63, 60, 57, 45, 62, 60)),
      snap('x', W1, scores(60, 58, 57, 38, 62, 58)),
    ];
    const s = computeStudentStatus({ studentId: 'x', history });
    expect(s).toMatchObject({ color: 'YELLOW', reason: 'Sắp xếp sự kiện 46, cần theo dõi thêm' });
  });
  it('làm chưa được một nửa số bài được giao → 🟡', () => {
    const history = [snap('x', W3, flat(70))];
    expect(computeStudentStatus({ studentId: 'x', history, assigned: 8, completed: 3 })).toMatchObject({
      color: 'YELLOW',
      reason: 'Mới làm 3/8 bài được giao tuần này',
    });
    expect(computeStudentStatus({ studentId: 'x', history, assigned: 8, completed: 4 }).color).toBe('GREEN');
  });
  it('xu hướng từng kỹ năng', () => {
    expect(skillTrends(examples.binh)).toEqual({ NB: 'UP', YC: 'UP', NN: 'UP', SX: 'FLAT', DD: 'UP', LN: 'UP' });
  });
  it('sắp xếp 🔴 → 🟡 → 🟢 → ⚪ và tôn trọng màu GV đã đổi', () => {
    const list = [
      computeStudentStatus({ studentId: 'hoa', history: [] }),
      computeStudentStatus({ studentId: 'an', history: examples.an }),
      computeStudentStatus({ studentId: 'dung', history: examples.dung }),
      computeStudentStatus({ studentId: 'cuong', history: examples.cuong }),
    ];
    expect([...list].sort(compareStatus).map((s) => s.studentId)).toEqual(['cuong', 'dung', 'an', 'hoa']);
    list[1] = { ...list[1], overriddenByTeacher: { color: 'RED', reason: 'GV thấy em mệt' } };
    expect([...list].sort(compareStatus).map((s) => s.studentId)).toEqual(['cuong', 'an', 'dung', 'hoa']);
  });
});
