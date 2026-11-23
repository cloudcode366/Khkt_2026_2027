import { describe, expect, it } from 'vitest';
import type { Question } from '../domain/types';
import { COLUMNS, mergeServerErrors, parseLetter, parseLevel, parseQuestionSheet, parseSkill, parseType, templateGuideRows, templateQuestionRows, type CellValue } from './questionExcel';
import { normalizeQuestion, validateQuestion } from './questionRules';
import { buildTemplateBlob, readQuestionFile } from './questionXlsx';

const HEADER = COLUMNS.map((c) => c.title);
const col = (title: string) => HEADER.indexOf(title);

/** Dòng dữ liệu theo tên cột. */
function row(values: Record<string, CellValue>): CellValue[] {
  const r: CellValue[] = HEADER.map(() => null);
  for (const [title, v] of Object.entries(values)) {
    const k = col(title);
    if (k < 0) throw new Error(`Không có cột ${title}`);
    r[k] = v;
  }
  return r;
}

const MCQ_ROW = {
  'Chủ đề': 'Nhà Lý',
  Loại: 'Trắc nghiệm',
  'Kỹ năng': 'nhận biết thông tin',
  'Bậc (1-3)': 1,
  'Câu hỏi': 'Ai dời đô về Thăng Long?',
  'Đáp án A': 'Lê Hoàn',
  'Đáp án B': 'Lý Công Uẩn',
  'Đáp án C': 'Ngô Quyền',
  'Đáp án đúng (A-D)': 'b',
  'Mã lỗi C': 'a2',
  'Gợi ý': 'Năm 1010.',
};

describe('ánh xạ ô', () => {
  it('nhận tên loại, kỹ năng (mã hoặc tên), bậc, chữ cái đáp án', () => {
    expect(['Trắc nghiệm', 'trac nghiem', 'MCQ', 'Sắp xếp', 'Viết', 'NÓI'].map(parseType)).toEqual(['MCQ', 'MCQ', 'MCQ', 'ORDER', 'WRITE', 'SPEAK']);
    expect(parseType('Điền khuyết')).toBeUndefined();
    expect(['NB', 'yc', 'Hiểu nguyên nhân', 'trả lời bằng lời nói'].map(parseSkill)).toEqual(['NB', 'YC', 'NN', 'LN']);
    expect(parseSkill('Toán')).toBeUndefined();
    expect(['1', '2', 'Bậc 3', '3'].map(parseLevel)).toEqual([1, 2, 3, 3]);
    expect(['0', '4', '1.5', ''].map(parseLevel)).toEqual([undefined, undefined, undefined, undefined]);
    expect(['A', 'b', 'C.', 'd)'].map(parseLetter)).toEqual(['A', 'B', 'C', 'D']);
    expect(parseLetter('E')).toBeUndefined();
  });
});

describe('parseQuestionSheet', () => {
  it('đọc đủ 4 loại câu; mã lỗi trống → A1; sắp xếp theo đúng thứ tự đã điền', () => {
    const r = parseQuestionSheet([
      HEADER,
      row(MCQ_ROW),
      HEADER.map(() => ''), // dòng trống bị bỏ qua
      row({ 'Chủ đề': 'Nhà Lý', Loại: 'Sắp xếp', 'Kỹ năng': 'SX', 'Bậc (1-3)': '2', 'Câu hỏi': 'Sắp xếp', 'Sự kiện 1': 'Một', 'Sự kiện 2': 'Hai', 'Sự kiện 3': 'Ba' }),
      row({ 'Mã câu (tuỳ chọn)': 'LY-DD-01', 'Chủ đề': 'Nhà Lý', Loại: 'Viết', 'Kỹ năng': 'DD', 'Bậc (1-3)': 3, 'Câu hỏi': 'Viết', 'Ý chính 1': 'Ý 1', 'Ý chính 3': 'Ý 3', 'Bài mẫu': 'Mẫu' }),
      row({ 'Chủ đề': 'Nhà Lý', Loại: 'Nói', 'Kỹ năng': 'LN', 'Bậc (1-3)': 1, 'Câu hỏi': 'Nói', 'Ý chính 1': 'Ý', 'Bài mẫu': 'Mẫu', 'Ghi chú chấm': 'Dễ' }),
    ]);
    expect(r.fileErrors).toEqual([]);
    expect(r.rows.map((x) => x.row)).toEqual([2, 4, 5, 6]);
    expect(r.rows.flatMap((x) => x.errors)).toEqual([]);
    const [mcq, order, write, speak] = r.rows.map((x) => x.question!);
    expect(mcq).toEqual<Question>({
      id: '', type: 'MCQ', skill: 'NB', level: 1, topic: 'Nhà Lý', prompt: 'Ai dời đô về Thăng Long?', hint: 'Năm 1010.',
      correctOptionId: 'b',
      options: [
        { id: 'a', text: 'Lê Hoàn', errorCode: 'A1' },
        { id: 'b', text: 'Lý Công Uẩn' },
        { id: 'c', text: 'Ngô Quyền', errorCode: 'A2' },
      ],
    });
    expect(order.items).toEqual([{ id: 'e1', text: 'Một' }, { id: 'e2', text: 'Hai' }, { id: 'e3', text: 'Ba' }]);
    expect(order.correctOrder).toEqual(['e1', 'e2', 'e3']);
    expect(order.orderErrorCode).toBe('B4');
    expect(write).toMatchObject({ id: 'ly-dd-01', keyPoints: ['Ý 1', 'Ý 3'], sampleAnswer: 'Mẫu' });
    expect(speak).toMatchObject({ type: 'SPEAK', graderNote: 'Dễ' });
  });

  it('nhận cột theo tên, không phụ thuộc thứ tự / dấu', () => {
    const r = parseQuestionSheet([
      ['cau hoi', 'LOAI', 'ky nang', 'Bac', 'Chu de', 'Bai mau', 'Y chinh 1'],
      ['Viết gì đó', 'viet', 'dd', 2, 'T', 'Mẫu', 'Ý'],
    ]);
    expect(r.rows[0].errors).toEqual([]);
    expect(r.rows[0].question).toMatchObject({ type: 'WRITE', skill: 'DD', level: 2, topic: 'T', prompt: 'Viết gì đó' });
  });

  it('báo lỗi đúng dòng Excel', () => {
    const r = parseQuestionSheet([
      HEADER,
      row({ ...MCQ_ROW, Loại: 'Điền khuyết' }),
      row({ ...MCQ_ROW, 'Đáp án đúng (A-D)': 'D' }),
      row({ ...MCQ_ROW, 'Mã lỗi A': 'Z9' }),
      row({ ...MCQ_ROW, 'Chủ đề': '' }),
      row({ ...MCQ_ROW, 'Đáp án C': '' }),
      row({ ...MCQ_ROW, 'Mã câu (tuỳ chọn)': 'trung' }),
      row({ ...MCQ_ROW, 'Mã câu (tuỳ chọn)': 'trung' }),
      row({ 'Chủ đề': 'T', Loại: 'Sắp xếp', 'Kỹ năng': 'SX', 'Bậc (1-3)': 2, 'Câu hỏi': 'S', 'Sự kiện 1': 'Một', 'Sự kiện 2': 'Hai' }),
      row({ 'Chủ đề': 'T', Loại: 'Viết', 'Kỹ năng': 'DD', 'Bậc (1-3)': 4, 'Câu hỏi': 'V' }),
      row(MCQ_ROW),
    ]);
    const bad = r.rows.filter((x) => x.errors.length).map((x) => x.row);
    expect(bad).toEqual([2, 3, 4, 5, 6, 8, 9, 10]);
    expect(r.rows[0].errors[0]).toContain('Điền khuyết');
    expect(r.rows[1].errors[0]).toContain('đáp án D để trống');
    expect(r.rows[3].errors).toEqual(['Thiếu chủ đề.']);
    expect(r.rows[6].errors[0]).toContain('trùng với dòng 7');
    expect(r.rows[9].errors).toEqual([]);
  });

  it('thiếu cột bắt buộc hoặc không có dữ liệu → lỗi chung', () => {
    expect(parseQuestionSheet([['Chủ đề', 'Câu hỏi'], ['a', 'b']]).fileErrors[0]).toContain('Loại');
    expect(parseQuestionSheet([HEADER]).fileErrors[0]).toContain('chưa có câu hỏi');
    expect(parseQuestionSheet([]).fileErrors).toHaveLength(1);
  });

  it('gộp lỗi server (theo thứ tự câu gửi lên) về đúng dòng Excel', () => {
    const sent = [
      { row: 3, errors: [] },
      { row: 7, errors: [] },
    ];
    expect(mergeServerErrors(sent, [{ row: 2, message: 'Mã câu "x" đã có trong ngân hàng.' }])).toEqual([
      { row: 3, errors: [] },
      { row: 7, errors: ['Mã câu "x" đã có trong ngân hàng.'] },
    ]);
  });
});

describe('questionRules (giống QuestionValidator.cs)', () => {
  const mcq: Question = {
    id: 'q-1', type: 'MCQ', skill: 'NB', level: 1, topic: 'T', prompt: 'P', correctOptionId: 'a',
    options: [{ id: 'a', text: 'Đ' }, { id: 'b', text: 'S', errorCode: 'A1' }, { id: 'c', text: 'S', errorCode: 'B2' }],
  };
  it('hợp lệ / không hợp lệ', () => {
    expect(validateQuestion(mcq)).toEqual([]);
    expect(validateQuestion({ ...mcq, id: 'Q 1' })).toHaveLength(1);
    expect(validateQuestion({ ...mcq, topic: undefined })).toEqual(['Thiếu chủ đề.']);
    expect(validateQuestion({ ...mcq, topic: undefined }, { requireTopic: false })).toEqual([]);
    expect(validateQuestion({ ...mcq, options: [...mcq.options!.slice(0, 2), { id: 'c', text: 'S', errorCode: 'D1' }] })).toHaveLength(1);
    expect(validateQuestion({ ...mcq, options: [{ id: 'a', text: 'Đ', errorCode: 'A1' }, ...mcq.options!.slice(1)] })).toHaveLength(1);
    expect(validateQuestion({ ...mcq, prompt: 'x'.repeat(501) })).toHaveLength(1);
  });
  it('chuẩn hoá: bỏ trường thừa, mặc định A1', () => {
    const n = normalizeQuestion({ ...mcq, prompt: ' P ', keyPoints: ['x'], options: [{ id: 'a', text: 'Đ' }, { id: 'b', text: 'S' }, { id: 'c', text: 'S' }] });
    expect(n.prompt).toBe('P');
    expect(n.keyPoints).toBeUndefined();
    expect(n.options!.map((o) => o.errorCode)).toEqual([undefined, 'A1', 'A1']);
  });
});

describe('file mẫu .xlsx', () => {
  it('có đủ cột, ví dụ mỗi loại câu đều hợp lệ; ghi ra rồi đọc lại được', async () => {
    const rows = templateQuestionRows();
    expect(rows[0]).toEqual(HEADER);
    expect(rows).toHaveLength(5);
    expect(templateGuideRows().some(([a]) => a === 'A1')).toBe(true);

    const parsed = await readQuestionFile(await buildTemplateBlob());
    expect(parsed.fileErrors).toEqual([]);
    expect(parsed.rows.map((r) => r.errors)).toEqual([[], [], [], []]);
    expect(parsed.rows.map((r) => r.question!.type)).toEqual(['MCQ', 'ORDER', 'WRITE', 'SPEAK']);
  });

  it('file không phải xlsx → lỗi chung', async () => {
    const r = await readQuestionFile(new Blob(['không phải excel']));
    expect(r.fileErrors).toHaveLength(1);
  });
});
