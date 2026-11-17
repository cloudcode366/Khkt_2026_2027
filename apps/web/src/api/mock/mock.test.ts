import { describe, expect, it } from 'vitest';
import { effectiveColor } from '../../domain/status';
import { createMockApi } from './index';
import { CLASS_ID, PRINCIPAL, TEACHER } from './seed';

describe('mock api + dữ liệu mẫu', () => {
  it('5 học sinh mẫu ra đúng màu, điểm TB và lý do như bảng ví dụ', async () => {
    const api = createMockApi();
    const d = await api.classes.getDashboard(CLASS_ID);
    const byName = Object.fromEntries(d.rows.map((r) => [r.student.fullName.split(' ').at(-1), r.status]));
    expect(byName['An']).toMatchObject({ color: 'GREEN', average: 74, trend: 'UP', reason: 'Không có kỹ năng yếu, đang tăng' });
    expect(byName['Bình']).toMatchObject({ color: 'YELLOW', average: 60, trend: 'UP', reason: 'Hiểu nguyên nhân 45, nhưng đang tăng' });
    expect(byName['Cường']).toMatchObject({ color: 'RED', average: 50, trend: 'FLAT', reason: '3 kỹ năng dưới 50' });
    expect(byName['Dũng']).toMatchObject({ color: 'YELLOW', average: 79, trend: 'DOWN', reason: 'Điểm trung bình giảm 9 điểm' });
    expect(byName['Hoa']).toMatchObject({ color: 'NO_DATA', average: null, reason: 'Chưa làm bài đánh giá đầu vào' });
    expect(d.rows).toHaveLength(15);
    expect(d.weekNumber).toBe(3);
    const order = d.rows.map((r) => effectiveColor(r.status));
    expect(order.indexOf('NO_DATA')).toBeGreaterThan(order.lastIndexOf('GREEN'));
    expect(order.lastIndexOf('RED')).toBeLessThan(order.indexOf('YELLOW'));
  });

  it('giáo viên đổi màu, ban giám hiệu không đổi được', async () => {
    const api = createMockApi();
    await api.classes.overrideStatus(TEACHER, 'hs-an', 'YELLOW', 'Em nghỉ ốm 2 buổi');
    const detail = await api.classes.getStudentDetail('hs-an');
    expect(detail.status.overriddenByTeacher).toEqual({ color: 'YELLOW', reason: 'Em nghỉ ốm 2 buổi' });
    await expect(api.classes.overrideStatus(TEACHER, 'hs-an', 'RED', '  ')).rejects.toThrow();
    await expect(api.classes.overrideStatus(PRINCIPAL, 'hs-an', 'RED', 'x')).rejects.toThrow();
  });

  it('ban giám hiệu không thấy đề xuất chưa duyệt', async () => {
    const api = createMockApi();
    const forTeacher = await api.proposals.list(TEACHER, CLASS_ID);
    const forPrincipal = await api.proposals.list(PRINCIPAL, CLASS_ID);
    expect(forTeacher.some((p) => p.decision === 'PENDING')).toBe(true);
    expect(forPrincipal.length).toBeGreaterThan(0);
    expect(forPrincipal.every((p) => p.decision === 'ACCEPTED' || p.decision === 'EDITED')).toBe(true);
    await expect(api.proposals.decide(PRINCIPAL, forTeacher[0].id, { decision: 'ACCEPTED' })).rejects.toThrow();
  });

  it('"Cần xem lại" có câu NEEDS_REVIEW lên đầu và biến mất sau khi giáo viên lưu', async () => {
    const api = createMockApi();
    const pending = await api.reviews.listPending(CLASS_ID);
    expect(pending[0].attempt.gradingStatus).toBe('NEEDS_REVIEW');
    expect(pending.every((p) => p.question.type === 'WRITE' || p.question.type === 'SPEAK')).toBe(true);
    await api.reviews.saveReview(TEACHER, pending[1].attempt.id, { content: 5, focus: 2, expression: 1, total: 8 }, []);
    expect(await api.reviews.listPending(CLASS_ID)).toHaveLength(pending.length - 1);
    await expect(
      api.reviews.saveReview(TEACHER, pending[0].attempt.id, { content: 5, focus: 1.5, expression: 1, total: 7.5 }, []),
    ).rejects.toThrow();
  });

  it('chỉnh sửa rỗng không đổi trạng thái; đề xuất đã xử lý không xử lý lại được', async () => {
    const api = createMockApi();
    const [p] = (await api.proposals.list(TEACHER, CLASS_ID)).filter((x) => x.decision === 'PENDING');
    await expect(api.proposals.decide(TEACHER, p.id, { decision: 'EDITED', editedBody: '   ' })).rejects.toThrow();
    const after = (await api.proposals.list(TEACHER, CLASS_ID)).find((x) => x.id === p.id);
    expect(after?.decision).toBe('PENDING');
    await api.proposals.decide(TEACHER, p.id, { decision: 'REJECTED', rejectReason: '' });
    const rejected = (await api.proposals.list(TEACHER, CLASS_ID)).find((x) => x.id === p.id);
    expect(rejected).toMatchObject({ decision: 'REJECTED', rejectReason: undefined });
    expect((await api.proposals.list(PRINCIPAL, CLASS_ID)).some((x) => x.id === p.id)).toBe(false);
    await expect(api.proposals.decide(TEACHER, p.id, { decision: 'ACCEPTED' })).rejects.toThrow();
  });
});
