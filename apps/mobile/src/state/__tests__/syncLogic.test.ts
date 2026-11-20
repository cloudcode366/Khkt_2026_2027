import type { Attempt } from '../../domain/types';
import { applyGradingUpdates, applySubmitResults, audioToUpload, pendingGradingIds, uploadedAudio } from '../syncLogic';

const base = (id: string, extra: Partial<Attempt> = {}): Attempt => ({
  id,
  studentId: 'hs-an',
  questionId: 'q',
  answer: {},
  startedAt: '',
  submittedAt: '',
  durationMs: 1000,
  errorCodes: [],
  gradingStatus: 'LOCAL',
  synced: false,
  ...extra,
});

describe('applySubmitResults', () => {
  it('ACCEPTED và DUPLICATE đều là đã gửi', () => {
    const out = applySubmitResults(
      [base('a'), base('b'), base('c')],
      [
        { id: 'a', status: 'ACCEPTED' },
        { id: 'b', status: 'DUPLICATE' },
      ],
    );
    expect(out.map((x) => x.synced)).toEqual([true, true, false]);
  });

  it('REJECTED: thôi gửi, câu đang chờ chấm chuyển NEEDS_REVIEW', () => {
    const out = applySubmitResults([base('a', { gradingStatus: 'PENDING' }), base('b')], [
      { id: 'a', status: 'REJECTED', error: 'x' },
      { id: 'b', status: 'REJECTED', error: 'x' },
    ]);
    expect(out[0]).toMatchObject({ synced: true, gradingStatus: 'NEEDS_REVIEW' });
    expect(out[1]).toMatchObject({ synced: true, gradingStatus: 'LOCAL' });
  });
});

describe('applyGradingUpdates', () => {
  it('cập nhật đúng bài, giữ nguyên bài khác', () => {
    const list = [base('a', { gradingStatus: 'PENDING', synced: true }), base('b')];
    const out = applyGradingUpdates(list, [
      { id: 'a', gradingStatus: 'GRADED', result: 'PARTIAL', rubric: { content: 4.7, focus: 1, expression: 1, total: 6.5 } },
    ]);
    expect(out[0]).toMatchObject({ gradingStatus: 'GRADED', result: 'PARTIAL', errorCodes: [] });
    expect(out[0].rubric?.total).toBe(6.5);
    expect(out[1]).toBe(list[1]);
  });

  it('không có bài nào khớp → trả lại đúng mảng cũ', () => {
    const list = [base('a')];
    expect(applyGradingUpdates(list, [{ id: 'zz', gradingStatus: 'GRADED' }])).toBe(list);
  });

  it('NEEDS_REVIEW không có điểm: giữ trường cũ', () => {
    const out = applyGradingUpdates([base('a', { gradingStatus: 'PENDING' })], [{ id: 'a', gradingStatus: 'NEEDS_REVIEW' }]);
    expect(out[0].gradingStatus).toBe('NEEDS_REVIEW');
    expect(out[0].rubric).toBeUndefined();
  });
});

describe('hàng đợi', () => {
  it('chỉ hỏi kết quả các bài đã gửi và còn PENDING', () => {
    expect(
      pendingGradingIds([base('a', { synced: true, gradingStatus: 'PENDING' }), base('b', { gradingStatus: 'PENDING' }), base('c', { synced: true })]),
    ).toEqual(['a']);
  });

  it('ghi âm chỉ gửi sau khi bài đã lên server, và chưa gửi lần nào', () => {
    const queue = [
      { attemptId: 'a', fileUri: 'file:///a.m4a' },
      { attemptId: 'b', fileUri: 'file:///b.m4a' },
      { attemptId: 'c', fileUri: 'file:///c.m4a', uploadedAt: '2026-11-01T00:00:00Z' },
    ];
    const attempts = [base('a', { synced: true }), base('b'), base('c', { synced: true })];
    expect(audioToUpload(queue, attempts).map((e) => e.attemptId)).toEqual(['a']);
  });

  it('file đã gửi (kể cả còn sót từ bản cũ giữ 30 ngày) thì xoá ngay, chưa gửi thì giữ', () => {
    const queue = [
      { attemptId: 'old', fileUri: 'x', uploadedAt: '2026-11-30T00:00:00Z' },
      { attemptId: 'just', fileUri: 'y', uploadedAt: new Date().toISOString() },
      { attemptId: 'wait', fileUri: 'z' },
    ];
    expect(uploadedAudio(queue).map((e) => e.attemptId)).toEqual(['old', 'just']);
    expect(uploadedAudio([{ attemptId: 'wait', fileUri: 'z' }])).toEqual([]);
  });
});
