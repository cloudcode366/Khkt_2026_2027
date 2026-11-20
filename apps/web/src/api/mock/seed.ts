// Dữ liệu giả lập dùng chung cho web (design.md mục 4). Mọi dữ liệu mock nằm ở file này.
// Lớp 7A · GV Nguyễn Thị Lan (gv.lan) · BGH bgh.hung · 15 học sinh · mật khẩu mặc định 123456.
// An–Hoa: điểm tuần này đúng bảng ví dụ trong docs/de-xuat-xep-mau-hoc-sinh.md mục 4.
import { resultFromTotal } from '../../domain/rubric';
import { averageScore } from '../../domain/status';
import type {
  Attempt,
  ClassRoom,
  ErrorCode,
  Proposal,
  Question,
  RubricScore,
  SkillScores,
  StatusColor,
  User,
  WeeklySnapshot,
} from '../../domain/types';

export const DEFAULT_PASSWORD = '123456';
export const CLASS_ID = 'class-7a';

/** Tuần đang xét (thứ Hai). Tuần 1 = 02/11, Tuần 2 = 09/11, Tuần 3 = 16/11. */
export const WEEKS = ['2026-11-02', '2026-11-09', '2026-11-16'] as const;
export const CURRENT_WEEK = WEEKS[2];

// ---------------------------------------------------------------- Người dùng

export const TEACHER: User = {
  id: 'gv-lan',
  role: 'TEACHER',
  fullName: 'Nguyễn Thị Lan',
  username: 'gv.lan',
  mustChangePassword: false,
  classIds: [CLASS_ID],
};

export const PRINCIPAL: User = {
  id: 'bgh-hung',
  role: 'PRINCIPAL',
  fullName: 'Trần Văn Hùng',
  username: 'bgh.hung',
  mustChangePassword: false,
  classIds: [CLASS_ID],
};

/** [id, họ tên, tên không dấu, ngày sinh] — username = tên không dấu + ddmmyy. Khớp apps/mobile/src/mock/seed.ts. */
const STUDENT_ROWS: [string, string, string, string][] = [
  ['hs-an', 'Nguyễn Văn An', 'an', '2013-03-15'],
  ['hs-binh', 'Trần Thị Bình', 'binh', '2013-07-22'],
  ['hs-cuong', 'Lê Văn Cường', 'cuong', '2013-01-09'],
  ['hs-dung', 'Phạm Minh Dũng', 'dung', '2013-11-30'],
  ['hs-hoa', 'Hoàng Thị Hoa', 'hoa', '2013-05-04'],
  ['hs-huy', 'Vũ Đức Huy', 'huy', '2013-02-18'],
  ['hs-ha', 'Đỗ Thu Hà', 'ha', '2013-09-12'],
  ['hs-khanh', 'Bùi Ngọc Khánh', 'khanh', '2013-04-27'],
  ['hs-linh', 'Ngô Thuỳ Linh', 'linh', '2013-08-03'],
  ['hs-minh', 'Đặng Quang Minh', 'minh', '2013-06-16'],
  ['hs-nam', 'Phan Hoài Nam', 'nam', '2013-10-21'],
  ['hs-phuong', 'Lý Mai Phương', 'phuong', '2013-12-05'],
  ['hs-quan', 'Trịnh Minh Quân', 'quan', '2013-03-29'],
  ['hs-thao', 'Võ Phương Thảo', 'thao', '2013-07-08'],
  ['hs-tuan', 'Hồ Anh Tuấn', 'tuan', '2013-01-25'],
];

const ddmmyy = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return `${d}${m}${y.slice(2)}`;
};

export const STUDENTS: User[] = STUDENT_ROWS.map(([id, fullName, ascii, dateOfBirth]) => ({
  id,
  role: 'STUDENT',
  fullName,
  username: `${ascii}.${ddmmyy(dateOfBirth)}`,
  mustChangePassword: true,
  classIds: [CLASS_ID],
  dateOfBirth,
}));

export const USERS: User[] = [TEACHER, PRINCIPAL, ...STUDENTS];

export const CLASSES: ClassRoom[] = [
  { id: CLASS_ID, name: '7A', teacherId: TEACHER.id, studentIds: STUDENTS.map((s) => s.id) },
];

// ---------------------------------------------------------------- Điểm theo tuần

type Six = [number, number, number, number, number, number]; // NB YC NN SX DD LN
const sc = ([NB, YC, NN, SX, DD, LN]: Six): SkillScores => ({ NB, YC, NN, SX, DD, LN });

/** studentId → điểm 6 kỹ năng theo WEEKS (null = tuần đó chưa có dữ liệu). */
const SCORE_TABLE: Record<string, (Six | null)[]> = {
  // Màu dự kiến (tuần 3) ghi ở cuối dòng.
  'hs-an': [[68, 64, 70, 62, 66, 60], [72, 68, 74, 66, 70, 64], [78, 72, 80, 70, 75, 68]], // 🟢 74 ↑
  'hs-binh': [[55, 50, 35, 52, 60, 50], [60, 52, 38, 56, 64, 54], [65, 58, 45, 60, 70, 62]], // 🟡 60 ↑
  'hs-cuong': [[52, 45, 55, 58, 48, 60], [50, 42, 54, 56, 46, 58], [48, 40, 52, 55, 45, 60]], // 🔴 50 →
  'hs-dung': [[88, 85, 84, 88, 84, 86], [90, 88, 86, 90, 86, 88], [85, 80, 78, 82, 76, 74]], // 🟡 79 ↓
  'hs-hoa': [null, null, null], // ⚪
  'hs-ha': [null, [80, 79, 78, 82, 80, 77], [82, 80, 78, 84, 80, 76]], // 🟢 80 →
  'hs-khanh': [[60, 58, 57, 46, 62, 58], [63, 60, 57, 44, 62, 60], [62, 60, 58, 43, 64, 61]], // 🔴 SX không tăng 2 tuần
  'hs-linh': [null, [78, 74, 76, 72, 72, 70], [70, 62, 66, 64, 60, 58]], // 🔴 giảm 11
  'hs-minh': [null, [70, 70, 66, 72, 66, 64], [72, 70, 68, 74, 66, 64]], // 🟡 làm 3/8 bài
  'hs-nam': [null, [70, 66, 62, 68, 62, 55], [70, 66, 64, 68, 62, 47]], // 🟡 LN mới yếu
  'hs-huy': [null, [82, 78, 80, 84, 76, 76], [88, 84, 86, 90, 82, 80]], // 🟢 85 ↑
  'hs-quan': [[50, 48, 55, 56, 52, 57], [47, 46, 53, 54, 49, 55], [45, 48, 52, 55, 50, 56]], // 🔴 2 tuần liền
  'hs-thao': [null, null, null], // ⚪
  'hs-tuan': [null, [74, 72, 72, 76, 70, 68], [70, 68, 66, 72, 64, 62]], // 🟡 giảm đúng 5
  'hs-phuong': [null, null, [76, 74, 72, 78, 70, 68]], // 🟢 tuần đầu, chưa có mũi tên
};

export const SNAPSHOTS: WeeklySnapshot[] = Object.entries(SCORE_TABLE).flatMap(([studentId, rows]) =>
  rows.flatMap((row, i) => {
    if (!row) return [];
    const scores = sc(row);
    return [{ studentId, weekStart: WEEKS[i], scores, average: averageScore(scores) }];
  }),
);

/** Số bài được giao / đã làm trong tuần đang xét. */
export const WEEK_PROGRESS: Record<string, { assigned: number; completed: number }> = Object.fromEntries(
  STUDENTS.map((s) => {
    const completed: Record<string, number> = {
      'hs-hoa': 0,
      'hs-thao': 0,
      'hs-minh': 3,
      'hs-cuong': 5,
      'hs-quan': 6,
    };
    return [s.id, { assigned: 8, completed: completed[s.id] ?? (s.id.length % 2 === 0 ? 8 : 7) }];
  }),
);

/** Màu giáo viên đã đổi trong tuần (khởi tạo rỗng). */
export const OVERRIDES: Record<string, { color: StatusColor; reason: string; weekStart: string }> = {};

// ---------------------------------------------------------------- Câu hỏi (Nhà Trần – kháng chiến chống Mông–Nguyên)

export const QUESTIONS: Question[] = [
  {
    id: 'q-nb-1',
    type: 'MCQ',
    skill: 'NB',
    level: 1,
    prompt: 'Ai là người chỉ huy quân dân nhà Trần trong trận Bạch Đằng năm 1288?',
    options: [
      { id: 'a', text: 'Ngô Quyền', errorCode: 'A1' },
      { id: 'b', text: 'Trần Hưng Đạo' },
      { id: 'c', text: 'Lê Lợi', errorCode: 'A1' },
      { id: 'd', text: 'Lý Thường Kiệt', errorCode: 'A1' },
    ],
    correctOptionId: 'b',
    hint: 'Em thử nhớ lại vị tướng viết "Hịch tướng sĩ" nhé.',
  },
  {
    id: 'q-nb-2',
    type: 'MCQ',
    skill: 'NB',
    level: 2,
    prompt: 'Trận Bạch Đằng năm 1288 thuộc lần kháng chiến thứ mấy chống quân Mông–Nguyên?',
    options: [
      { id: 'a', text: 'Lần thứ nhất', errorCode: 'A2' },
      { id: 'b', text: 'Lần thứ hai', errorCode: 'A2' },
      { id: 'c', text: 'Lần thứ ba' },
    ],
    correctOptionId: 'c',
    hint: 'Ba lần kháng chiến diễn ra vào các năm 1258, 1285 và 1287–1288.',
  },
  {
    id: 'q-nb-3',
    type: 'MCQ',
    skill: 'NB',
    level: 2,
    prompt: 'Hội nghị Diên Hồng là hội nghị nhà Trần mời ai đến để hỏi ý kiến đánh giặc?',
    options: [
      { id: 'a', text: 'Các bô lão trong cả nước' },
      { id: 'b', text: 'Các vương hầu, tướng lĩnh', errorCode: 'A3' },
      { id: 'c', text: 'Sứ giả nhà Nguyên', errorCode: 'A4' },
    ],
    correctOptionId: 'a',
    hint: 'Đây là hội nghị mà những người cao tuổi đồng thanh hô "Đánh!".',
  },
  {
    id: 'q-nn-1',
    type: 'MCQ',
    skill: 'NN',
    level: 2,
    prompt: 'Vì sao nhà Trần thực hiện kế "vườn không nhà trống"?',
    options: [
      { id: 'a', text: 'Để quân giặc thiếu lương thực, suy yếu dần' },
      { id: 'b', text: 'Vì nhà Trần sợ hãi nên bỏ chạy', errorCode: 'A4' },
      { id: 'c', text: 'Vì quân Nguyên đã rút về nước', errorCode: 'B2' },
    ],
    correctOptionId: 'a',
    hint: 'Em nghĩ xem quân giặc ở xa đến sẽ cần gì để đánh lâu dài nhé.',
  },
  {
    id: 'q-yc-1',
    type: 'MCQ',
    skill: 'YC',
    level: 2,
    passage:
      'Trước nguy cơ quân Nguyên xâm lược, nhà Trần mời các bô lão trong cả nước về kinh thành dự Hội nghị Diên Hồng để hỏi nên hoà hay nên đánh. Các bô lão đồng thanh hô "Đánh!".',
    prompt: 'Ý chính của đoạn văn trên là gì?',
    options: [
      { id: 'a', text: 'Cả nước đồng lòng, quyết tâm đánh giặc' },
      { id: 'b', text: 'Hội nghị diễn ra ở điện Diên Hồng', errorCode: 'B1' },
      { id: 'c', text: 'Các bô lão đi về kinh thành', errorCode: 'B1' },
    ],
    correctOptionId: 'a',
    hint: 'Em đọc lại câu cuối xem các bô lão muốn nói điều gì nhé.',
  },
  {
    id: 'q-sx-1',
    type: 'ORDER',
    skill: 'SX',
    level: 2,
    prompt: 'Sắp xếp các sự kiện sau theo đúng thứ tự thời gian.',
    items: [
      { id: 'bachdang', text: 'Trận Bạch Đằng (1288)' },
      { id: 'binhthan', text: 'Hội nghị Bình Than (1282)' },
      { id: 'dienhong', text: 'Hội nghị Diên Hồng (đầu năm 1285)' },
    ],
    correctOrder: ['binhthan', 'dienhong', 'bachdang'],
    orderErrorCode: 'B4',
    hint: 'Em nhìn vào năm diễn ra của từng sự kiện nhé.',
  },
  {
    id: 'q-nn-w1',
    type: 'WRITE',
    skill: 'NN',
    level: 3,
    prompt: 'Vì sao quân dân nhà Trần đánh thắng quân Mông–Nguyên? Em hãy trả lời bằng 2–3 câu.',
    keyPoints: [
      'Tinh thần đoàn kết, quyết tâm đánh giặc của toàn dân (Hội nghị Diên Hồng, Hịch tướng sĩ)',
      'Sự lãnh đạo tài giỏi của các vua Trần và Trần Hưng Đạo',
      'Cách đánh đúng đắn (kế "vườn không nhà trống", trận Bạch Đằng)',
    ],
    sampleAnswer:
      'Nhà Trần thắng vì cả nước đoàn kết, quyết tâm đánh giặc. Các vua Trần và Trần Hưng Đạo lãnh đạo tài giỏi, dùng kế vườn không nhà trống rồi đánh tan giặc ở sông Bạch Đằng.',
    graderNote: 'Chấp nhận nếu học sinh nêu Hịch tướng sĩ thay cho Hội nghị Diên Hồng.',
  },
  {
    id: 'q-dd-w1',
    type: 'WRITE',
    skill: 'DD',
    level: 2,
    prompt: 'Em hãy viết 2–3 câu giới thiệu về Hội nghị Diên Hồng.',
    keyPoints: [
      'Nhà Trần mời các bô lão trong cả nước về dự hội nghị',
      'Hỏi ý kiến nên hoà hay nên đánh quân Nguyên',
      'Các bô lão đồng thanh hô "Đánh!", thể hiện ý chí đoàn kết, quyết tâm',
    ],
    sampleAnswer:
      'Hội nghị Diên Hồng là hội nghị nhà Trần mời các bô lão trong cả nước về hỏi nên hoà hay nên đánh quân Nguyên. Các bô lão đồng thanh hô "Đánh!", thể hiện cả nước đoàn kết, quyết tâm đánh giặc.',
  },
  {
    id: 'q-ln-s1',
    type: 'SPEAK',
    skill: 'LN',
    level: 2,
    prompt: 'Em hãy nói 2–3 câu kể về trận Bạch Đằng năm 1288.',
    keyPoints: [
      'Trần Hưng Đạo chỉ huy',
      'Cắm cọc gỗ đầu bịt sắt dưới lòng sông Bạch Đằng',
      'Lợi dụng thuỷ triều rút, tiêu diệt đoàn thuyền của giặc',
    ],
    sampleAnswer:
      'Năm 1288, Trần Hưng Đạo cho quân cắm cọc gỗ đầu bịt sắt dưới lòng sông Bạch Đằng. Khi nước triều rút, thuyền giặc mắc cọc và bị quân ta tiêu diệt.',
  },
];

// ---------------------------------------------------------------- Bài làm

const at = (day: string, hhmm: string) => `${day}T${hhmm}:00+07:00`;
let seq = 0;

function choiceAttempt(
  studentId: string,
  questionId: string,
  answer: { optionId?: string; order?: string[] },
  day: string,
  durationMs = 40_000,
  extraErrors: ErrorCode[] = [],
): Attempt {
  const q = QUESTIONS.find((x) => x.id === questionId)!;
  let correct: boolean;
  let errorCodes: ErrorCode[] = [];
  if (q.type === 'ORDER') {
    correct = JSON.stringify(answer.order) === JSON.stringify(q.correctOrder);
    if (!correct) errorCodes = [q.orderErrorCode ?? 'B4'];
  } else {
    correct = answer.optionId === q.correctOptionId;
    const code = q.options?.find((o) => o.id === answer.optionId)?.errorCode;
    if (!correct && code) errorCodes = [code];
  }
  const submitted = new Date(at(day, '09:00'));
  return {
    id: `att-${++seq}`,
    studentId,
    questionId,
    answer,
    startedAt: new Date(submitted.getTime() - durationMs).toISOString(),
    submittedAt: submitted.toISOString(),
    durationMs,
    correct,
    result: correct ? 'PASS' : 'FAIL',
    errorCodes: [...errorCodes, ...extraErrors],
    gradingStatus: 'GRADED',
    synced: true,
  };
}

function openAttempt(
  studentId: string,
  questionId: string,
  text: string,
  day: string,
  grading: { rubric?: RubricScore; errorCodes: ErrorCode[]; status: Attempt['gradingStatus'] },
  audio = false,
): Attempt {
  const total = grading.rubric?.total;
  const submitted = new Date(at(day, '10:30'));
  return {
    id: `att-${++seq}`,
    studentId,
    questionId,
    answer: { text, ...(audio ? { audioUri: `mock://audio/${studentId}-${questionId}.m4a` } : {}) },
    startedAt: new Date(submitted.getTime() - 120_000).toISOString(),
    submittedAt: submitted.toISOString(),
    durationMs: 120_000,
    rubric: grading.rubric,
    result: total === undefined ? undefined : resultFromTotal(total),
    errorCodes: grading.errorCodes,
    gradingStatus: grading.status,
    synced: true,
  };
}

const ORDER_OK = ['binhthan', 'dienhong', 'bachdang'];
const ORDER_BAD = ['bachdang', 'binhthan', 'dienhong'];
const D = { mon: '2026-11-16', tue: '2026-11-17', lastFri: '2026-11-13' };

export const ATTEMPTS: Attempt[] = [
  // Trắc nghiệm / sắp xếp (máy tự chấm)
  choiceAttempt('hs-an', 'q-nb-1', { optionId: 'b' }, D.mon),
  choiceAttempt('hs-an', 'q-nn-1', { optionId: 'c' }, D.mon),
  choiceAttempt('hs-an', 'q-sx-1', { order: ORDER_OK }, D.tue),
  choiceAttempt('hs-binh', 'q-nn-1', { optionId: 'c' }, D.lastFri),
  choiceAttempt('hs-binh', 'q-nb-2', { optionId: 'c' }, D.mon),
  choiceAttempt('hs-binh', 'q-yc-1', { optionId: 'a' }, D.tue),
  choiceAttempt('hs-cuong', 'q-nb-1', { optionId: 'a' }, D.mon),
  choiceAttempt('hs-cuong', 'q-nb-2', { optionId: 'b' }, D.mon),
  choiceAttempt('hs-cuong', 'q-yc-1', { optionId: 'b' }, D.tue, 3_000, ['D2']),
  choiceAttempt('hs-cuong', 'q-sx-1', { order: ORDER_BAD }, D.tue),
  choiceAttempt('hs-dung', 'q-nb-3', { optionId: 'b' }, D.mon),
  choiceAttempt('hs-dung', 'q-sx-1', { order: ORDER_OK }, D.tue),
  choiceAttempt('hs-khanh', 'q-sx-1', { order: ORDER_BAD }, D.lastFri),
  choiceAttempt('hs-khanh', 'q-sx-1', { order: ORDER_BAD }, D.mon),
  choiceAttempt('hs-khanh', 'q-nb-2', { optionId: 'a' }, D.tue),
  choiceAttempt('hs-quan', 'q-nb-2', { optionId: 'a' }, D.mon),
  choiceAttempt('hs-quan', 'q-nb-3', { optionId: 'b' }, D.mon),
  choiceAttempt('hs-quan', 'q-yc-1', { optionId: 'c' }, D.tue),
  choiceAttempt('hs-linh', 'q-nb-2', { optionId: 'b' }, D.mon),
  choiceAttempt('hs-nam', 'q-nb-1', { optionId: 'b' }, D.mon),

  // Câu viết / nói (AI chấm, chờ giáo viên xem lại)
  openAttempt(
    'hs-binh',
    'q-nn-w1',
    'Vì Trần Hưng Đạo rất giỏi và nhà Trần dùng kế vườn không nhà trống. Quân Nguyên thua ở sông Bạch Đằng nên phải rút về nước.',
    D.mon,
    { rubric: { content: 4.7, focus: 1, expression: 1, total: 6.5 }, errorCodes: ['B2', 'B3'], status: 'GRADED' },
  ),
  openAttempt('hs-cuong', 'q-nn-w1', 'Trần Hưng Đạo. Bạch Đằng.', D.mon, {
    rubric: { content: 1.2, focus: 0, expression: 0, total: 1 },
    errorCodes: ['C2', 'B3'],
    status: 'GRADED',
  }),
  // Ví dụ sửa điểm trong de-xuat-tu-dong-va-duyet.md: AI chấm An 4/10 vì C3, thực ra em trả lời đúng.
  openAttempt(
    'hs-an',
    'q-dd-w1',
    'Hội nghị Diên Hồng là nhà Trần mời các cụ già cả nước về. Hỏi các cụ là có nên đánh giặc Nguyên không hay là hoà. Các cụ đều hô đánh, ai cũng muốn đánh giặc.',
    D.tue,
    { rubric: { content: 2.3, focus: 1, expression: 0.5, total: 4 }, errorCodes: ['C3'], status: 'GRADED' },
  ),
  openAttempt(
    'hs-dung',
    'q-ln-s1',
    'Dạ, năm 1288 Trần Hưng Đạo cho cắm cọc dưới sông Bạch Đằng. Khi nước rút thì thuyền giặc bị mắc cọc, quân ta đánh tan giặc ạ.',
    D.tue,
    { rubric: { content: 6, focus: 2, expression: 1, total: 9 }, errorCodes: [], status: 'GRADED' },
    true,
  ),
  // K8: máy nghe không rõ → không chấm, chờ giáo viên nghe lại.
  openAttempt('hs-nam', 'q-ln-s1', 'Dạ… Trần Hưng Đạo… [không nghe rõ] … cọc … sông ạ', D.tue, {
    errorCodes: [],
    status: 'NEEDS_REVIEW',
  }, true),
  openAttempt(
    'hs-linh',
    'q-nn-w1',
    'Nhà Trần thắng vì nhân dân đoàn kết và Trần Hưng Đạo chỉ huy giỏi. Trận Bạch Đằng quân ta đánh rất hay.',
    D.mon,
    { rubric: { content: 5.8, focus: 1, expression: 1, total: 8 }, errorCodes: [], status: 'GRADED' },
  ),
  // Đã được giáo viên xem tuần trước (không còn trong "Cần xem lại").
  openAttempt(
    'hs-ha',
    'q-nn-w1',
    'Nhà Trần thắng vì cả nước đồng lòng đánh giặc, vua Trần và Trần Hưng Đạo chỉ huy giỏi, lại có cách đánh hay như vườn không nhà trống và trận Bạch Đằng.',
    D.lastFri,
    { rubric: { content: 7, focus: 2, expression: 1, total: 10 }, errorCodes: [], status: 'TEACHER_EDITED' },
  ),
];

// ---------------------------------------------------------------- Đề xuất chờ duyệt

const daysAgo = (n: number, hour = 7) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

export const PROPOSALS: Proposal[] = [
  {
    id: 'prop-1',
    kind: 'SUPPORT_LEVEL',
    studentIds: ['hs-khanh'],
    title: 'Đưa em Bùi Ngọc Khánh về mức hỗ trợ nhiều – Sắp xếp sự kiện',
    body: 'Em Khánh có điểm năng lực 43/100 ở kỹ năng Sắp xếp sự kiện và không tăng 2 tuần liền. Đề xuất đưa em về bậc 1, kèm trục thời gian, trong 1 tuần.',
    createdAt: daysAgo(5),
    decision: 'PENDING',
  },
  {
    id: 'prop-2',
    kind: 'WEEKLY_PLAN',
    studentIds: ['hs-binh'],
    title: 'Kế hoạch tuần tới cho em Trần Thị Bình',
    body: 'Tuần tới, em Bình tập trung kỹ năng Hiểu nguyên nhân: 8 bài, độ khó bậc 2, hỗ trợ bằng câu mẫu. Lý do: em mắc lỗi B2 (nhầm nguyên nhân với kết quả) nhiều lần trong tuần.',
    createdAt: daysAgo(1),
    decision: 'PENDING',
  },
  {
    id: 'prop-3',
    kind: 'AI_COMMENT',
    studentIds: ['hs-an'],
    title: 'Nhận xét về em Nguyễn Văn An',
    body: 'Em An nắm tốt các mốc thời gian của ba lần kháng chiến. Em còn nhầm giữa nguyên nhân và kết quả, cần luyện thêm cách trả lời câu hỏi "vì sao".',
    createdAt: daysAgo(1),
    decision: 'PENDING',
  },
  {
    id: 'prop-4',
    kind: 'GROUP_REVIEW',
    studentIds: ['hs-cuong', 'hs-khanh', 'hs-quan'],
    title: 'Giao bài ôn "Trục thời gian ba lần kháng chiến" cho 3 em',
    body: '3/15 em lớp 7A nhầm mốc thời gian giữa ba lần kháng chiến (lỗi A2). Đề xuất giao bài ôn "Trục thời gian ba lần kháng chiến" cho các em này, hạn trong 3 ngày.',
    createdAt: daysAgo(2),
    decision: 'PENDING',
  },
  {
    id: 'prop-5',
    kind: 'MEET_STUDENT',
    studentIds: ['hs-quan'],
    title: 'Gặp riêng em Trịnh Minh Quân',
    body: 'Em Quân ở mức 🔴 Cần hỗ trợ 2 tuần liền (Nhận biết thông tin 45, Xác định ý chính 48). Đề nghị cô gặp riêng em để tìm hiểu nguyên nhân.',
    createdAt: daysAgo(0),
    decision: 'PENDING',
  },
  {
    id: 'prop-6',
    kind: 'AI_COMMENT',
    studentIds: ['hs-huy'],
    title: 'Nhận xét về em Vũ Đức Huy',
    body: 'Em Huy tiến bộ đều ở cả 6 kỹ năng, đặc biệt là Sắp xếp sự kiện.',
    createdAt: daysAgo(8),
    decision: 'EDITED',
    editedBody:
      'Em Huy tiến bộ đều ở cả 6 kỹ năng, nổi bật là Sắp xếp sự kiện. Em nên luyện thêm phần trả lời bằng lời nói cho tự tin hơn.',
  },
];

/** Đề xuất mẫu bản mock thêm khi giáo viên bấm "Đánh giá lại" (server sinh thật theo luật). */
export const REEVALUATE_PROPOSALS: Omit<Proposal, 'createdAt'>[] = [
  {
    id: 'prop-re-1',
    kind: 'WEEKLY_PLAN',
    studentIds: ['hs-khanh'],
    title: 'Kế hoạch học tập tuần 16/11 cho em Bùi Ngọc Khánh',
    body: 'Tuần này, em Khánh tập trung kỹ năng Sắp xếp sự kiện: 8 bài, độ khó bậc 1, hỗ trợ bằng lời gợi ý. Lý do: đây là kỹ năng em có điểm thấp nhất (43/100); tuần này em làm đúng 0/1 bài ở kỹ năng này và mắc lỗi B4 (sai trình tự) 1 lần.',
    decision: 'PENDING',
    data: { skill: 'SX', count: 8, level: 1, support: 'TEXT', score: 43 },
  },
  {
    id: 'prop-re-2',
    kind: 'SUPPORT_LEVEL',
    studentIds: ['hs-cuong'],
    title: 'Đưa em Lê Văn Cường về mức hỗ trợ nhiều – Xác định ý chính',
    body: 'Em Cường có điểm năng lực 40/100 ở kỹ năng Xác định ý chính. Đề xuất đưa em về bậc 1, hỗ trợ bằng lời gợi ý, trong 1 tuần để em lấy lại tự tin.',
    decision: 'PENDING',
    data: { skill: 'YC', level: 1, support: 'TEXT', score: 40 },
  },
];
