// Hàm thuần cho nhập câu hỏi từ Excel: cột file mẫu, dữ liệu file mẫu, đọc bảng (mảng 2 chiều) thành câu hỏi.
// Đọc/ghi file .xlsx thật nằm ở trang (read-excel-file / write-excel-file); ở đây chỉ xử lý dữ liệu ô.
import type { ErrorCode, Level, Option, Question, QuestionType, SkillCode } from '../domain/types';
import { SKILL_LABELS } from '../domain/types';
import { ERROR_LABELS } from '../domain/labels';
import { foldVietnamese } from './accounts';
import { CHOICE_ERROR_CODES, MAX_HINT, MAX_PASSAGE, MAX_PROMPT, compactQuestion, normalizeQuestion, validateQuestion } from './questionRules';

export const QUESTION_SHEET = 'Câu hỏi';
export const GUIDE_SHEET = 'Hướng dẫn';
export const TEMPLATE_FILE_NAME = 'mau-ngan-hang-cau-hoi.xlsx';
export const MAX_IMPORT = 500;

const LETTERS = ['A', 'B', 'C', 'D'] as const;
type Letter = (typeof LETTERS)[number];

export const TYPE_NAMES: Record<QuestionType, string> = {
  MCQ: 'Trắc nghiệm',
  ORDER: 'Sắp xếp',
  WRITE: 'Viết',
  SPEAK: 'Nói',
};

type Field =
  | 'id' | 'topic' | 'type' | 'skill' | 'level' | 'prompt' | 'passage'
  | `answer${Letter}` | 'correct' | `error${Letter}`
  | 'event1' | 'event2' | 'event3' | 'event4' | 'event5'
  | 'key1' | 'key2' | 'key3'
  | 'sample' | 'graderNote' | 'hint';

/** Cột của sheet "Câu hỏi" theo đúng thứ tự file mẫu. */
export const COLUMNS: { field: Field; title: string; width: number; guide: string }[] = [
  { field: 'id', title: 'Mã câu (tuỳ chọn)', width: 16, guide: 'Để trống để hệ thống tự đặt. Nếu điền: chữ thường không dấu, số, dấu gạch ngang (ví dụ: tran-nb-01), không trùng câu đã có.' },
  { field: 'topic', title: 'Chủ đề', width: 22, guide: 'Bắt buộc. Ví dụ: Nhà Trần, Nhà Lý. Dùng để lọc ngân hàng câu hỏi.' },
  { field: 'type', title: 'Loại', width: 14, guide: 'Bắt buộc: Trắc nghiệm, Sắp xếp, Viết hoặc Nói.' },
  { field: 'skill', title: 'Kỹ năng', width: 22, guide: 'Bắt buộc: mã (NB, YC, NN, SX, DD, LN) hoặc tên kỹ năng (xem bảng bên dưới).' },
  { field: 'level', title: 'Bậc (1-3)', width: 10, guide: 'Bắt buộc: 1 (dễ), 2 hoặc 3 (khó).' },
  { field: 'prompt', title: 'Câu hỏi', width: 50, guide: `Bắt buộc, tối đa ${MAX_PROMPT} ký tự. Câu ngắn, rõ ràng.` },
  { field: 'passage', title: 'Đoạn đọc', width: 40, guide: `Tuỳ chọn, tối đa ${MAX_PASSAGE} ký tự. Đoạn văn học sinh đọc trước khi trả lời.` },
  ...LETTERS.map((l) => ({
    field: `answer${l}` as Field,
    title: `Đáp án ${l}`,
    width: 26,
    guide: l === 'D' ? 'Trắc nghiệm: đáp án D (có thể bỏ trống nếu chỉ có 3 đáp án).' : `Trắc nghiệm: đáp án ${l}.`,
  })),
  { field: 'correct', title: 'Đáp án đúng (A-D)', width: 12, guide: 'Trắc nghiệm: chữ cái của đáp án đúng (A, B, C hoặc D).' },
  ...LETTERS.map((l) => ({
    field: `error${l}` as Field,
    title: `Mã lỗi ${l}`,
    width: 10,
    guide: `Trắc nghiệm: loại lỗi khi học sinh chọn đáp án ${l} (nếu là đáp án sai). Bỏ trống → A1. Đáp án đúng để trống.`,
  })),
  ...[1, 2, 3, 4, 5].map((n) => ({
    field: `event${n}` as Field,
    title: `Sự kiện ${n}`,
    width: 26,
    guide:
      n === 1
        ? 'Sắp xếp: điền 3–5 sự kiện theo ĐÚNG thứ tự thời gian (Sự kiện 1 xảy ra trước). Ứng dụng tự xáo trộn khi hiển thị.'
        : `Sắp xếp: sự kiện thứ ${n}${n > 3 ? ' (tuỳ chọn)' : ''}.`,
  })),
  ...[1, 2, 3].map((n) => ({
    field: `key${n}` as Field,
    title: `Ý chính ${n}`,
    width: 26,
    guide: n === 1 ? 'Viết / Nói: 1–3 ý chính bài trả lời cần có (dùng để chấm).' : `Viết / Nói: ý chính ${n} (tuỳ chọn).`,
  })),
  { field: 'sample', title: 'Bài mẫu', width: 40, guide: 'Viết / Nói: bắt buộc. Câu trả lời mẫu đủ ý.' },
  { field: 'graderNote', title: 'Ghi chú chấm', width: 30, guide: 'Viết / Nói: tuỳ chọn. Lưu ý cho người chấm.' },
  { field: 'hint', title: 'Gợi ý', width: 40, guide: `Tuỳ chọn, tối đa ${MAX_HINT} ký tự. Lời gợi ý thân thiện hiện cho học sinh.` },
];

const fold = (s: string) => foldVietnamese(s).replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

const HEADER_TO_FIELD = new Map<string, Field>([
  ...COLUMNS.map((c) => [fold(c.title), c.field] as [string, Field]),
  ['ma cau', 'id'],
  ['bac', 'level'],
  ['dap an dung', 'correct'],
]);

const TYPE_ALIASES = new Map<string, QuestionType>([
  ['trac nghiem', 'MCQ'], ['mcq', 'MCQ'],
  ['sap xep', 'ORDER'], ['order', 'ORDER'],
  ['viet', 'WRITE'], ['tu luan', 'WRITE'], ['write', 'WRITE'],
  ['noi', 'SPEAK'], ['speak', 'SPEAK'],
]);

const SKILL_ALIASES = new Map<string, SkillCode>(
  (Object.entries(SKILL_LABELS) as [SkillCode, string][]).flatMap(([code, label]) => [
    [fold(code), code],
    [fold(label), code],
  ]),
);

export type CellValue = string | number | boolean | Date | null | undefined;
export type SheetRows = CellValue[][];

/** Một dòng dữ liệu đã đọc. `question` có khi đọc được (có thể vẫn còn lỗi cấu trúc trong `errors`). */
export interface ParsedQuestionRow {
  /** Số dòng trong Excel (dòng tiêu đề là 1). */
  row: number;
  question?: Question;
  errors: string[];
}

export interface ParsedQuestionSheet {
  rows: ParsedQuestionRow[];
  /** Lỗi chung của file (thiếu cột, không có dữ liệu...). */
  fileErrors: string[];
}

function cellText(v: CellValue): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).trim();
}

export const parseType = (s: string): QuestionType | undefined => TYPE_ALIASES.get(fold(s));
export const parseSkill = (s: string): SkillCode | undefined => SKILL_ALIASES.get(fold(s));

export function parseLevel(s: string): Level | undefined {
  const m = /^(?:bac )?([123])$/.exec(fold(s));
  return m ? (Number(m[1]) as Level) : undefined;
}

export function parseLetter(s: string): Letter | undefined {
  const m = /^([a-d])[.)]?$/i.exec(s.trim());
  return m ? (m[1].toUpperCase() as Letter) : undefined;
}

const ALLOWED_CODES = new Set<string>(CHOICE_ERROR_CODES);

/** Đọc một dòng (đã gom theo trường) thành câu hỏi + lỗi ánh xạ. */
function rowToQuestion(get: (f: Field) => string): { question?: Question; errors: string[] } {
  const errors: string[] = [];
  const typeText = get('type');
  const type = parseType(typeText);
  if (!type) errors.push(typeText ? `Loại "${typeText}" không hợp lệ (Trắc nghiệm / Sắp xếp / Viết / Nói).` : 'Thiếu loại câu.');
  const skillText = get('skill');
  const skill = parseSkill(skillText);
  if (!skill) errors.push(skillText ? `Kỹ năng "${skillText}" không hợp lệ.` : 'Thiếu kỹ năng.');
  const levelText = get('level');
  const level = parseLevel(levelText);
  if (!level) errors.push(levelText ? `Bậc "${levelText}" không hợp lệ (1, 2 hoặc 3).` : 'Thiếu bậc.');
  if (!type || !skill || !level) return { errors };

  const q: Question = {
    id: get('id').toLowerCase(),
    type,
    skill,
    level,
    topic: get('topic') || undefined,
    prompt: get('prompt'),
    passage: get('passage') || undefined,
    hint: get('hint') || undefined,
  };

  if (type === 'MCQ') {
    const options: Option[] = [];
    for (const l of LETTERS) {
      const text = get(`answer${l}`);
      const codeText = get(`error${l}`).toUpperCase();
      if (!text) {
        if (codeText) errors.push(`Có mã lỗi ${l} nhưng đáp án ${l} để trống.`);
        continue;
      }
      let errorCode: ErrorCode | undefined;
      if (codeText) {
        if (ALLOWED_CODES.has(codeText)) errorCode = codeText as ErrorCode;
        else errors.push(`Mã lỗi ${l} "${codeText}" không hợp lệ (dùng ${CHOICE_ERROR_CODES.join(', ')}).`);
      }
      options.push({ id: l.toLowerCase(), text, errorCode });
    }
    const correctText = get('correct');
    const letter = parseLetter(correctText);
    if (!letter) errors.push(correctText ? `Đáp án đúng "${correctText}" không hợp lệ (A, B, C hoặc D).` : 'Thiếu đáp án đúng.');
    else if (!options.some((o) => o.id === letter.toLowerCase())) errors.push(`Đáp án đúng là ${letter} nhưng đáp án ${letter} để trống.`);
    q.correctOptionId = letter?.toLowerCase();
    // Mã lỗi ghi ở đáp án đúng bị bỏ qua (đáp án đúng không có lỗi).
    q.options = options.map((o) => (o.id === q.correctOptionId ? { id: o.id, text: o.text } : o));
  } else if (type === 'ORDER') {
    const texts = ([1, 2, 3, 4, 5] as const).map((n) => get(`event${n}`)).filter(Boolean);
    q.items = texts.map((text, i) => ({ id: `e${i + 1}`, text }));
    q.correctOrder = q.items.map((i) => i.id);
    q.orderErrorCode = 'B4';
  } else {
    q.keyPoints = ([1, 2, 3] as const).map((n) => get(`key${n}`)).filter(Boolean);
    q.sampleAnswer = get('sample') || undefined;
    q.graderNote = get('graderNote') || undefined;
  }
  return { question: compactQuestion(normalizeQuestion(q)), errors };
}

/**
 * Đọc sheet "Câu hỏi" (mảng 2 chiều, dòng đầu là tiêu đề). Nhận diện cột theo tên (không phân biệt dấu, hoa thường,
 * thứ tự cột), bỏ dòng trống. Mỗi dòng: ánh xạ ô → câu hỏi rồi kiểm tra cấu trúc giống server.
 */
export function parseQuestionSheet(data: SheetRows): ParsedQuestionSheet {
  const header = (data[0] ?? []).map((c) => HEADER_TO_FIELD.get(fold(cellText(c))));
  const fileErrors: string[] = [];
  const missing = (['type', 'skill', 'level', 'prompt'] as Field[]).filter((f) => !header.includes(f));
  if (missing.length) {
    const titles = missing.map((f) => COLUMNS.find((c) => c.field === f)!.title);
    fileErrors.push(`File thiếu cột: ${titles.join(', ')}. Hãy dùng file mẫu.`);
    return { rows: [], fileErrors };
  }

  const rows: ParsedQuestionRow[] = [];
  const ids = new Map<string, number>();
  data.slice(1).forEach((cells, i) => {
    if (cells.every((c) => cellText(c) === '')) return;
    const row = i + 2;
    const get = (f: Field) => {
      const k = header.indexOf(f);
      return k < 0 ? '' : cellText(cells[k]);
    };
    const { question, errors } = rowToQuestion(get);
    if (question && errors.length === 0) {
      // Mã trống: server tự sinh — kiểm tra cấu trúc với mã tạm.
      errors.push(...validateQuestion({ ...question, id: question.id || 'tam' }));
    }
    if (question?.id) {
      const prev = ids.get(question.id);
      if (prev) errors.push(`Mã câu "${question.id}" trùng với dòng ${prev}.`);
      else ids.set(question.id, row);
    }
    rows.push({ row, question, errors: [...new Set(errors)] });
  });
  if (rows.length === 0) fileErrors.push('File chưa có câu hỏi nào (dữ liệu bắt đầu từ dòng 2 của sheet "Câu hỏi").');
  if (rows.length > MAX_IMPORT) fileErrors.push(`Mỗi lần nhập tối đa ${MAX_IMPORT} câu (file có ${rows.length} câu).`);
  return { rows, fileErrors };
}

/** Gộp lỗi server (theo vị trí trong mảng gửi lên, từ 1) vào các dòng Excel tương ứng. */
export function mergeServerErrors(
  sent: ParsedQuestionRow[],
  errors: { row: number; message: string }[],
): ParsedQuestionRow[] {
  const byRow = new Map(sent.map((r) => [r.row, [...r.errors]]));
  for (const e of errors) {
    const target = sent[e.row - 1];
    if (!target) continue;
    const list = byRow.get(target.row)!;
    if (!list.includes(e.message)) list.push(e.message);
  }
  return sent.map((r) => ({ ...r, errors: byRow.get(r.row)! }));
}

// ---------------- File mẫu ----------------

type TemplateValue = string | number;

const EXAMPLES: Partial<Record<Field, TemplateValue>>[] = [
  {
    topic: 'Nhà Trần', type: TYPE_NAMES.MCQ, skill: 'NB', level: 1,
    prompt: 'Ai là người chỉ huy quân Trần trong trận Bạch Đằng năm 1288?',
    answerA: 'Trần Hưng Đạo', answerB: 'Ngô Quyền', answerC: 'Lý Thường Kiệt', answerD: 'Trần Quốc Toản',
    correct: 'A', errorB: 'A1', errorC: 'A1', errorD: 'A1',
    hint: 'Ngô Quyền thắng trên sông Bạch Đằng năm 938. Em nhớ lại vị tướng tài của nhà Trần nhé!',
  },
  {
    topic: 'Nhà Trần', type: TYPE_NAMES.ORDER, skill: 'Sắp xếp sự kiện', level: 2,
    prompt: 'Sắp xếp các sự kiện sau theo đúng thứ tự thời gian.',
    event1: 'Nhà Trần được thành lập (1226)', event2: 'Kháng chiến chống Mông Cổ lần thứ nhất (1258)',
    event3: 'Hội nghị Diên Hồng (1284)', event4: 'Chiến thắng Bạch Đằng (1288)',
    hint: 'Em nhìn số năm trong ngoặc để sắp xếp nhé.',
  },
  {
    topic: 'Nhà Trần', type: TYPE_NAMES.WRITE, skill: 'NN', level: 2,
    prompt: 'Vì sao nhà Trần ba lần đánh thắng quân Mông – Nguyên? Em hãy viết 2–3 câu.',
    key1: 'Cả nước đồng lòng đánh giặc', key2: 'Có tướng tài như Trần Hưng Đạo', key3: 'Cách đánh đúng đắn (vườn không nhà trống)',
    sample: 'Nhà Trần thắng vì cả nước đồng lòng đánh giặc. Nhà Trần có tướng tài là Trần Hưng Đạo và có cách đánh hay như vườn không nhà trống.',
    graderNote: 'Đủ 2 ý là đạt.',
    hint: 'Em nghĩ về con người và cách đánh giặc nhé.',
  },
  {
    topic: 'Nhà Trần', type: TYPE_NAMES.SPEAK, skill: 'LN', level: 1,
    prompt: 'Em hãy nói 1–2 câu: Trần Hưng Đạo là ai?',
    key1: 'Vị tướng chỉ huy quân Trần đánh thắng quân Mông – Nguyên',
    sample: 'Trần Hưng Đạo là vị tướng tài của nhà Trần, người chỉ huy quân ta đánh thắng quân Mông – Nguyên.',
  },
];

/** Dữ liệu sheet "Câu hỏi" của file mẫu: dòng tiêu đề + 1 ví dụ cho mỗi loại câu. */
export function templateQuestionRows(): TemplateValue[][] {
  return [COLUMNS.map((c) => c.title), ...EXAMPLES.map((ex) => COLUMNS.map((c) => ex[c.field] ?? ''))];
}

/** Dữ liệu sheet "Hướng dẫn". */
export function templateGuideRows(): string[][] {
  return [
    ['HƯỚNG DẪN NHẬP NGÂN HÀNG CÂU HỎI', ''],
    ['', ''],
    ['Cách làm', 'Điền mỗi câu hỏi vào một dòng của sheet "Câu hỏi" (giữ nguyên dòng tiêu đề, có thể xoá các dòng ví dụ). Lưu file .xlsx rồi bấm "Nhập từ Excel" trên trang Ngân hàng câu hỏi. Hệ thống kiểm tra và báo lỗi theo dòng trước khi nhập; chỉ nhập khi tất cả các dòng đều hợp lệ.'],
    ['Loại câu', 'Trắc nghiệm: điền Đáp án A–D (3 hoặc 4 đáp án), Đáp án đúng, Mã lỗi cho từng đáp án sai. Sắp xếp: điền Sự kiện 1–5 theo đúng thứ tự. Viết / Nói: điền Ý chính 1–3 và Bài mẫu.'],
    ['', ''],
    ['Cột', 'Cách điền'],
    ...COLUMNS.map((c) => [c.title, c.guide]),
    ['', ''],
    ['Mã kỹ năng', 'Tên kỹ năng'],
    ...(Object.entries(SKILL_LABELS) as [SkillCode, string][]).map(([code, label]) => [code, label]),
    ['', ''],
    ['Mã lỗi (đáp án sai)', 'Ý nghĩa'],
    ...CHOICE_ERROR_CODES.map((code) => [code, ERROR_LABELS[code]]),
  ];
}
