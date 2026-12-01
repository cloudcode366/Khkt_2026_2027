import { describe, expect, it } from 'vitest';
import { effectiveColor } from '../../domain/status';
import { createMockApi } from './index';
import { CLASS_ID, DEFAULT_PASSWORD, PRINCIPAL, TEACHER } from './seed';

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

  it('đánh giá lại: chỉ giáo viên, đề xuất mẫu không tạo trùng; nhắc quá hạn chỉ giáo viên thấy', async () => {
    const api = createMockApi();
    await expect(api.classes.reevaluate(PRINCIPAL, CLASS_ID)).rejects.toThrow();
    await api.auth.login(TEACHER.username, DEFAULT_PASSWORD);
    const r = await api.classes.reevaluate(TEACHER, CLASS_ID);
    expect(r.createdProposals).toBe(2);
    expect(r.dashboard.overdueProposals).toBe(1); // prop-1 tạo 5 ngày trước
    expect((await api.classes.reevaluate(TEACHER, CLASS_ID)).createdProposals).toBe(0);
    await api.auth.login(PRINCIPAL.username, DEFAULT_PASSWORD);
    expect((await api.classes.getDashboard(CLASS_ID)).overdueProposals).toBeUndefined();
  });

  it('chỉnh sửa kế hoạch tuần lưu số bài; đề xuất khác không nhận số bài', async () => {
    const api = createMockApi();
    await api.classes.reevaluate(TEACHER, CLASS_ID);
    const list = await api.proposals.list(TEACHER, CLASS_ID);
    const plan = list.find((p) => p.id === 'prop-re-1')!;
    const support = list.find((p) => p.id === 'prop-re-2')!;
    await expect(
      api.proposals.decide(TEACHER, plan.id, { decision: 'EDITED', editedBody: 'x', editedPlan: { count: 0 } }),
    ).rejects.toThrow();
    await expect(
      api.proposals.decide(TEACHER, support.id, { decision: 'EDITED', editedBody: 'x', editedPlan: { count: 3 } }),
    ).rejects.toThrow();
    const saved = await api.proposals.decide(TEACHER, plan.id, {
      decision: 'EDITED',
      editedBody: 'Tuần này em Khánh làm 5 bài.',
      editedPlan: { count: 5, level: 2, support: 'IMAGE' },
    });
    expect(saved.data).toMatchObject({ count: 8, edited: { count: 5, level: 2, support: 'IMAGE' } });
  });

  it('chi tiết học sinh có bộ đếm lỗi và hồ sơ trong tuần', async () => {
    const api = createMockApi();
    const d = await api.classes.getStudentDetail('hs-cuong');
    expect(d.errorCounts?.length).toBeGreaterThan(0);
    expect(d.currentWeek?.attemptCount).toBeGreaterThan(0);
  });

  it('quản lý tài khoản: giáo viên thêm / cấp lại / gỡ học sinh lớp mình, ban giám hiệu tạo giáo viên và lớp', async () => {
    const api = createMockApi();
    await api.auth.login('gv.lan', DEFAULT_PASSWORD);
    const created = await api.accounts.addStudents(CLASS_ID, [
      { fullName: 'Nguyễn Văn An', dateOfBirth: '2013-01-02' },
      { fullName: 'Nguyễn  Văn An' },
    ]);
    expect(created.map((c) => c.username)).toEqual(['annv', 'annv2']);
    let list = await api.accounts.listStudents(CLASS_ID);
    expect(list).toHaveLength(17);
    const reset = await api.accounts.resetPassword('hs-an');
    expect(reset.tempPassword).toHaveLength(8);
    await expect(api.accounts.resetPassword('bgh-hung')).rejects.toThrow();
    await expect(api.accounts.listTeachers()).rejects.toThrow();
    await api.accounts.removeStudent(CLASS_ID, created[0].id);
    list = await api.accounts.listStudents(CLASS_ID);
    expect(list.some((s) => s.id === created[0].id)).toBe(false);
    expect((await api.classes.getDashboard(CLASS_ID)).rows).toHaveLength(16);

    await api.auth.login('bgh.hung', DEFAULT_PASSWORD);
    const mai = await api.accounts.createTeacher('Lê Thị Mai');
    expect(mai.username).toBe('mailt');
    await expect(api.accounts.createTeacher('Lê Thị Mai', 'gv.lan')).rejects.toThrow('Tên đăng nhập này đã có người dùng.');
    const cls = await api.accounts.createClass('7B', mai.id);
    expect((await api.accounts.listTeachers()).find((t) => t.id === mai.id)?.classIds).toEqual([cls.id]);
    const bgh = await api.auth.getUser(PRINCIPAL.id);
    expect(bgh?.classIds).toContain(cls.id);

    // Tài khoản BGH khác: thấy mọi lớp; cấp lại mật khẩu cho người khác được, cho chính mình thì không.
    const binh = await api.accounts.createPrincipal('Trần Văn Bình', 'bgh.binh');
    expect(binh.tempPassword).toHaveLength(8);
    await expect(api.accounts.createPrincipal('Trần Văn Bình', 'gv.lan')).rejects.toThrow('Tên đăng nhập này đã có người dùng.');
    expect((await api.accounts.listPrincipals()).map((p) => p.username)).toEqual(expect.arrayContaining(['bgh.hung', 'bgh.binh']));
    expect((await api.auth.getUser(binh.id))?.classIds).toEqual(expect.arrayContaining([CLASS_ID, cls.id]));
    await api.auth.login('bgh.hung', DEFAULT_PASSWORD);
    expect((await api.accounts.resetPassword(binh.id)).username).toBe('bgh.binh');
    await expect(api.accounts.resetPassword(PRINCIPAL.id)).rejects.toThrow();

    // Cô Lan không thao tác được lớp 7B, không xem / tạo được BGH.
    await api.auth.login('gv.lan', DEFAULT_PASSWORD);
    await expect(api.accounts.listStudents(cls.id)).rejects.toThrow();
    await expect(api.accounts.listPrincipals()).rejects.toThrow();
    await expect(api.accounts.createPrincipal('Ai Đó')).rejects.toThrow();
    await expect(api.accounts.resetPassword(binh.id)).rejects.toThrow();
  });
});

describe('mock ngân hàng câu hỏi', () => {
  const mcq = (id = '') => ({
    id, type: 'MCQ' as const, skill: 'NB' as const, level: 1 as const, topic: 'Bài nhập thử', prompt: 'Ai dời đô?',
    options: [{ id: 'a', text: 'Lý Công Uẩn' }, { id: 'b', text: 'Lê Hoàn' }, { id: 'c', text: 'Ngô Quyền' }],
    correctOptionId: 'a',
  });

  it('nhập (xem trước → thật), lọc theo chủ đề, ẩn/hiện', async () => {
    const api = createMockApi();
    await api.auth.login(TEACHER.username, DEFAULT_PASSWORD);
    const before = (await api.questions.list()).length;

    const dry = await api.questions.import([mcq(), mcq('q-nb-1'), { ...mcq(), options: [] }], true);
    expect(dry.created).toBe(0);
    expect([...new Set(dry.errors.map((e) => e.row))]).toEqual([2, 3]);

    const ok = await api.questions.import([mcq(), mcq('gv-tu-dat')], false);
    expect(ok.created).toBe(2);
    expect(ok.questions[0].id).toMatch(/^gv-[0-9a-f]{8}$/);
    expect(ok.questions[0].options![1].errorCode).toBe('A1');
    expect(await api.questions.list()).toHaveLength(before + 2);
    expect(await api.questions.list({ topic: 'bài nhập thử' })).toHaveLength(2);
    expect(await api.questions.topics()).toContain('Bài nhập thử');

    const hidden = await api.questions.setHidden('gv-tu-dat', true);
    expect(hidden).toMatchObject({ hidden: true, createdBy: TEACHER.id, attemptCount: 0 });
    expect(await api.questions.list()).toHaveLength(before + 1);
    expect((await api.questions.list({ includeHidden: true })).find((i) => i.question.id === 'gv-tu-dat')?.hidden).toBe(true);
  });

  it('bộ câu theo giáo viên: câu riêng, lọc nguồn, ẩn theo giáo viên / BGH toàn trường', async () => {
    const api = createMockApi();
    await api.auth.login(PRINCIPAL.username, DEFAULT_PASSWORD);
    const mai = await api.accounts.createTeacher('Trần Thị Mai');
    await api.questions.import([mcq('bgh-1')], false);

    await api.auth.login(mai.username, mai.tempPassword);
    await api.questions.import([mcq('gv-mai-1')], false);

    await api.auth.login(TEACHER.username, DEFAULT_PASSWORD);
    await api.questions.import([mcq('gv-lan-1')], false);
    const ids = async (f = {}) => (await api.questions.list(f)).map((i) => i.question.id);
    expect(await ids()).not.toContain('gv-mai-1');
    expect(await ids()).toEqual(expect.arrayContaining(['bgh-1', 'gv-lan-1']));
    expect(await ids({ scope: 'mine' })).toEqual(['gv-lan-1']);
    expect(await ids({ scope: 'shared' })).toContain('bgh-1');
    expect(await ids({ scope: 'shared' })).not.toContain('gv-lan-1');
    await expect(api.questions.setHidden('gv-mai-1', true)).rejects.toThrow('Không tìm thấy');
    const own = (await api.questions.list({ scope: 'mine' }))[0];
    expect(own).toMatchObject({ ownerId: TEACHER.id, ownerName: TEACHER.fullName, hiddenBySchool: false });

    // Lan ẩn câu chung chỉ với mình.
    await api.questions.setHidden('q-nb-1', true);
    await api.auth.login(PRINCIPAL.username, DEFAULT_PASSWORD);
    expect((await api.questions.list()).find((i) => i.question.id === 'q-nb-1')?.hidden).toBe(false);
    expect(await ids({ ownerId: TEACHER.id })).toEqual(['gv-lan-1']);
    expect((await api.questions.list()).map((i) => i.question.id)).toContain('gv-mai-1');

    // BGH ẩn toàn trường → giáo viên không bỏ ẩn được.
    await api.questions.setHidden('q-nb-2', true);
    await api.auth.login(TEACHER.username, DEFAULT_PASSWORD);
    const school = (await api.questions.list({ includeHidden: true })).find((i) => i.question.id === 'q-nb-2');
    expect(school).toMatchObject({ hidden: true, hiddenBySchool: true });
    await expect(api.questions.setHidden('q-nb-2', false)).rejects.toThrow('ban giám hiệu');
  });
});
