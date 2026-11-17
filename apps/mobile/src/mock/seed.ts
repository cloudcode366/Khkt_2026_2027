/**
 * DỮ LIỆU MOCK DÙNG CHUNG (design.md mục 4).
 * Giữ toàn bộ seed trong một file để đối chiếu / gom chung với apps/web sau demo.
 * Chủ đề: Lịch sử 7 — Nhà Trần, ba lần kháng chiến chống quân xâm lược Mông–Nguyên
 * (1258, 1285, 1287–1288).
 */
import type { ClassRoom, Question, SkillScores, User, WeeklySnapshot } from '../domain/types';

export const DEFAULT_PASSWORD = '123456';
export const CLASS_ID = 'class-7a';

export const CURRENT_WEEK_START = '2026-11-16';
export const PREVIOUS_WEEK_START = '2026-11-09';

// ---------------------------------------------------------------------------
// Người dùng
// ---------------------------------------------------------------------------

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

/** [id, họ tên, tên không dấu, ngày sinh ISO] — username = tên không dấu + ddmmyy */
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

function ddmmyy(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  return `${d}${m}${y.slice(2)}`;
}

export const STUDENTS: User[] = STUDENT_ROWS.map(([id, fullName, ascii, dob]) => ({
  id,
  role: 'STUDENT',
  fullName,
  username: `${ascii}.${ddmmyy(dob)}`, // ví dụ an.150313
  mustChangePassword: true,
  classIds: [CLASS_ID],
  dateOfBirth: dob,
}));

export const USERS: User[] = [TEACHER, PRINCIPAL, ...STUDENTS];

export const CLASS_7A: ClassRoom = {
  id: CLASS_ID,
  name: '7A',
  teacherId: TEACHER.id,
  studentIds: STUDENTS.map((s) => s.id),
};

// ---------------------------------------------------------------------------
// Điểm năng lực theo tuần. An–Dũng: tuần này ĐÚNG như bảng ví dụ trong
// docs/de-xuat-xep-mau-hoc-sinh.md mục 4; tuần trước chọn sao cho TB khớp bảng
// (An 69, Bình 54, Cường 51, Dũng 88). Hoa chưa làm bài đầu vào → không có snapshot.
// Thứ tự cột: NB, YC, NN, SX, DD, LN.
// ---------------------------------------------------------------------------

type Row = [number, number, number, number, number, number];
const SNAPSHOT_ROWS: Record<string, { current: Row; previous?: Row }> = {
  'hs-an': { current: [78, 72, 80, 70, 75, 68], previous: [72, 68, 75, 66, 69, 62] }, // 73,8 / 68,7 → ↑
  'hs-binh': { current: [65, 58, 45, 60, 70, 62], previous: [60, 52, 40, 55, 65, 52] }, // 60 / 54 → ↑
  'hs-cuong': { current: [48, 40, 52, 55, 45, 60], previous: [50, 42, 53, 56, 46, 59] }, // 50 / 51 → →
  'hs-dung': { current: [85, 80, 78, 82, 76, 74], previous: [90, 88, 87, 90, 86, 87] }, // 79,2 / 88 → ↓
  'hs-huy': { current: [82, 78, 75, 80, 72, 70], previous: [80, 75, 74, 78, 70, 69] },
  'hs-ha': { current: [70, 65, 68, 72, 66, 64], previous: [66, 60, 62, 68, 60, 58] },
  'hs-khanh': { current: [42, 46, 55, 58, 50, 52], previous: [45, 48, 56, 60, 52, 54] },
  'hs-linh': { current: [88, 85, 82, 90, 84, 80], previous: [86, 84, 80, 88, 82, 79] },
  'hs-minh': { current: [62, 55, 48, 64, 60, 58], previous: [64, 56, 47, 65, 62, 60] },
  'hs-nam': { current: [72, 70, 66, 74, 68, 65], previous: [74, 72, 70, 75, 70, 68] },
  'hs-phuong': { current: [76, 74, 72, 78, 80, 76] }, // tuần đầu, chưa có tuần trước
  'hs-quan': { current: [55, 52, 50, 58, 54, 51], previous: [65, 62, 60, 68, 64, 63] },
  'hs-thao': { current: [80, 76, 79, 82, 78, 75], previous: [74, 70, 72, 76, 72, 70] },
  'hs-tuan': { current: [60, 62, 58, 65, 52, 47], previous: [58, 60, 55, 63, 50, 44] },
};

function rowToScores(r: Row): SkillScores {
  return { NB: r[0], YC: r[1], NN: r[2], SX: r[3], DD: r[4], LN: r[5] };
}
function avg(r: Row): number {
  return r.reduce((a, b) => a + b, 0) / r.length;
}

export const WEEKLY_SNAPSHOTS: WeeklySnapshot[] = Object.entries(SNAPSHOT_ROWS).flatMap(([studentId, { current, previous }]) => {
  const list: WeeklySnapshot[] = [];
  if (previous) list.push({ studentId, weekStart: PREVIOUS_WEEK_START, scores: rowToScores(previous), average: avg(previous) });
  list.push({ studentId, weekStart: CURRENT_WEEK_START, scores: rowToScores(current), average: avg(current) });
  return list;
});

// ---------------------------------------------------------------------------
// Bài đánh giá đầu vào: 18 câu MCQ/ORDER (3 câu × 6 kỹ năng, bậc 1–3)
// + 1 câu WRITE (tính phần diễn đạt vào DD) + 1 câu SPEAK (tính phần diễn đạt vào LN).
// ---------------------------------------------------------------------------

export const PLACEMENT_ASSESSMENT_ID = 'placement-nha-tran-v1';
export const PLACEMENT_ASSESSMENT_TITLE = 'Bài đánh giá đầu vào: Nhà Trần và ba lần kháng chiến chống Mông–Nguyên';

const PASSAGE_DIEN_HONG =
  'Trước cuộc kháng chiến lần thứ hai, Thượng hoàng Trần Thánh Tông mời các bô lão trong cả nước về kinh đô, họp ở điện Diên Hồng. ' +
  'Thượng hoàng hỏi nên đánh hay nên hoà. Các bô lão đồng thanh hô "Đánh!". ' +
  'Hội nghị Diên Hồng cho thấy cả nước đồng lòng, quyết tâm đánh giặc.';

const PASSAGE_HICH =
  'Trước cuộc kháng chiến lần thứ hai, Trần Hưng Đạo viết "Hịch tướng sĩ". ' +
  'Bài hịch phê phán những tướng sĩ chỉ lo ăn chơi, đồng thời kêu gọi mọi người chăm lo luyện tập, sẵn sàng đánh giặc. ' +
  'Đọc bài hịch, tướng sĩ ai cũng hăng hái, quyết tâm chiến đấu. Nhiều người còn thích lên cánh tay hai chữ "Sát Thát" (giết giặc Mông Cổ).';

const PASSAGE_VAN_DON =
  'Trong cuộc kháng chiến lần thứ ba, quân Nguyên cho một đoàn thuyền lớn chở lương thực theo đường biển sang nước ta. ' +
  'Đoàn thuyền do Trương Văn Hổ chỉ huy. Tướng Trần Khánh Dư đem quân chặn đánh ở Vân Đồn, đánh tan đoàn thuyền lương. ' +
  'Mất lương thực, quân Nguyên lâm vào tình thế rất khó khăn.';

const PASSAGE_BACH_DANG =
  'Năm 1288, Trần Hưng Đạo cho quân đóng cọc gỗ đầu nhọn, bịt sắt dưới lòng sông Bạch Đằng. ' +
  'Khi nước triều lên, cọc bị che khuất. Quân ta nhử thuyền giặc vào bãi cọc. ' +
  'Khi nước triều rút, thuyền giặc mắc cọc, vỡ và đắm rất nhiều. Tướng giặc Ô Mã Nhi bị bắt sống.';

export const PLACEMENT_QUESTIONS: Question[] = [
  // ----- NB: Nhận biết thông tin -----
  {
    id: 'nb-1',
    type: 'MCQ',
    skill: 'NB',
    level: 1,
    prompt: 'Ai là người chỉ huy quân Trần trong trận Bạch Đằng năm 1288?',
    options: [
      { id: 'a', text: 'Trần Hưng Đạo' },
      { id: 'b', text: 'Ngô Quyền', errorCode: 'A1' },
      { id: 'c', text: 'Lý Thường Kiệt', errorCode: 'A1' },
      { id: 'd', text: 'Trần Quốc Toản', errorCode: 'A1' },
    ],
    correctOptionId: 'a',
    hint: 'Ngô Quyền đánh thắng trên sông Bạch Đằng từ năm 938. Em thử nhớ lại vị tướng tài của nhà Trần nhé!',
  },
  {
    id: 'nb-2',
    type: 'MCQ',
    skill: 'NB',
    level: 2,
    prompt: 'Theo đoạn văn, những ai được mời về dự Hội nghị Diên Hồng?',
    passage: PASSAGE_DIEN_HONG,
    options: [
      { id: 'a', text: 'Các vương hầu và tướng lĩnh', errorCode: 'A3' },
      { id: 'b', text: 'Các bô lão trong cả nước' },
      { id: 'c', text: 'Các binh sĩ thích chữ "Sát Thát"', errorCode: 'A3' },
      { id: 'd', text: 'Sứ giả của quân Nguyên', errorCode: 'A4' },
    ],
    correctOptionId: 'b',
    hint: 'Em đọc lại câu đầu tiên của đoạn văn xem Thượng hoàng mời ai về kinh đô nhé.',
  },
  {
    id: 'nb-3',
    type: 'MCQ',
    skill: 'NB',
    level: 3,
    prompt: 'Câu nói "Đầu thần chưa rơi xuống đất, xin bệ hạ đừng lo" trong cuộc kháng chiến lần thứ nhất (1258) là của ai?',
    options: [
      { id: 'a', text: 'Trần Hưng Đạo', errorCode: 'A1' },
      { id: 'b', text: 'Trần Quốc Toản', errorCode: 'A1' },
      { id: 'c', text: 'Trần Thủ Độ' },
      { id: 'd', text: 'Trần Khánh Dư', errorCode: 'A1' },
    ],
    correctOptionId: 'c',
    hint: 'Câu nói này có từ lần kháng chiến thứ nhất, khi vua Trần Thái Tông hỏi ý kiến một vị quan đứng đầu triều đình. Em thử nhớ lại nhé!',
  },

  // ----- YC: Xác định ý chính -----
  {
    id: 'yc-1',
    type: 'MCQ',
    skill: 'YC',
    level: 1,
    prompt: 'Ý chính của đoạn văn là gì?',
    passage: PASSAGE_DIEN_HONG,
    options: [
      { id: 'a', text: 'Hội nghị diễn ra ở điện Diên Hồng', errorCode: 'B1' },
      { id: 'b', text: 'Các bô lão từ nhiều nơi về kinh đô', errorCode: 'B1' },
      { id: 'c', text: 'Cả nước đồng lòng, quyết tâm đánh giặc' },
    ],
    correctOptionId: 'c',
    hint: 'Ý chính là điều quan trọng nhất cả đoạn muốn nói. Em đọc lại câu cuối của đoạn văn xem nhé.',
  },
  {
    id: 'yc-2',
    type: 'MCQ',
    skill: 'YC',
    level: 2,
    prompt: 'Ý chính của đoạn văn là gì?',
    passage: PASSAGE_HICH,
    options: [
      { id: 'a', text: 'Hịch tướng sĩ khích lệ tướng sĩ hăng hái, quyết tâm đánh giặc' },
      { id: 'b', text: 'Tướng sĩ thích lên tay hai chữ "Sát Thát"', errorCode: 'B1' },
      { id: 'c', text: 'Có những tướng sĩ chỉ lo ăn chơi', errorCode: 'B1' },
      { id: 'd', text: 'Trần Hưng Đạo viết bài hịch sau khi kháng chiến thắng lợi', errorCode: 'A2' },
    ],
    correctOptionId: 'a',
    hint: 'Em thử tự hỏi: bài hịch đã làm cho tướng sĩ thay đổi thế nào? Đó chính là ý quan trọng nhất.',
  },
  {
    id: 'yc-3',
    type: 'MCQ',
    skill: 'YC',
    level: 3,
    prompt: 'Câu nào nêu đúng ý chính của đoạn văn?',
    passage: PASSAGE_VAN_DON,
    options: [
      { id: 'a', text: 'Đoàn thuyền lương do Trương Văn Hổ chỉ huy', errorCode: 'B1' },
      { id: 'b', text: 'Quân Nguyên chở lương thực bằng đường biển', errorCode: 'B1' },
      { id: 'c', text: 'Trận Vân Đồn làm quân Nguyên mất lương thực, lâm vào thế khó khăn' },
      { id: 'd', text: 'Trận Vân Đồn diễn ra trong cuộc kháng chiến lần thứ nhất', errorCode: 'A2' },
    ],
    correctOptionId: 'c',
    hint: 'Có nhiều chi tiết đúng, nhưng em hãy tìm câu nói lên kết quả quan trọng nhất của trận đánh nhé.',
  },

  // ----- NN: Hiểu nguyên nhân -----
  {
    id: 'nn-1',
    type: 'MCQ',
    skill: 'NN',
    level: 1,
    prompt: 'Vì sao nhà Trần thực hiện kế "vườn không nhà trống"?',
    options: [
      { id: 'a', text: 'Để quân giặc không có lương thực, không có chỗ dựa' },
      { id: 'b', text: 'Vì quân Trần sợ giặc nên bỏ chạy', errorCode: 'A4' },
      { id: 'c', text: 'Vì quân Nguyên đã rút về nước', errorCode: 'B2' },
    ],
    correctOptionId: 'a',
    hint: 'Khi đến nơi mà không có gì để ăn, quân giặc sẽ gặp khó khăn gì? Em nghĩ thêm một chút nhé.',
  },
  {
    id: 'nn-2',
    type: 'MCQ',
    skill: 'NN',
    level: 2,
    prompt: 'Vì sao Trần Hưng Đạo cho quân đóng cọc gỗ dưới lòng sông Bạch Đằng?',
    passage: PASSAGE_BACH_DANG,
    options: [
      { id: 'a', text: 'Vì Ô Mã Nhi bị bắt sống', errorCode: 'B2' },
      { id: 'b', text: 'Để khi nước triều rút, thuyền giặc mắc cọc, bị vỡ và đắm' },
      { id: 'c', text: 'Để đánh dấu đường đi cho thuyền quân ta', errorCode: 'A4' },
      { id: 'd', text: 'Vì quân Nguyên thua và phải rút về nước', errorCode: 'B2' },
    ],
    correctOptionId: 'b',
    hint: 'Câu hỏi "vì sao" cần em tìm mục đích của việc đóng cọc, không phải kết quả trận đánh. Em đọc lại câu thứ tư nhé.',
  },
  {
    id: 'nn-3',
    type: 'MCQ',
    skill: 'NN',
    level: 3,
    prompt: 'Câu nào nêu ĐẦY ĐỦ nhất nguyên nhân quân dân nhà Trần đánh thắng quân Mông–Nguyên?',
    options: [
      { id: 'a', text: 'Nhờ Trần Hưng Đạo chỉ huy giỏi', errorCode: 'B3' },
      { id: 'b', text: 'Vì quân Nguyên thua ở sông Bạch Đằng và rút về nước', errorCode: 'B2' },
      { id: 'c', text: 'Toàn dân đoàn kết, quyết tâm; vua tướng nhà Trần lãnh đạo tài giỏi; cách đánh đúng đắn' },
      { id: 'd', text: 'Nhờ kế "vườn không nhà trống"', errorCode: 'B3' },
    ],
    correctOptionId: 'c',
    hint: 'Có phương án đúng nhưng mới nêu một nguyên nhân. Em tìm câu nêu được nhiều nguyên nhân nhất nhé.',
  },

  // ----- SX: Sắp xếp sự kiện -----
  {
    id: 'sx-1',
    type: 'MCQ',
    skill: 'SX',
    level: 1,
    prompt: 'Trận Bạch Đằng năm 1288 thuộc cuộc kháng chiến chống Mông–Nguyên lần thứ mấy?',
    options: [
      { id: 'a', text: 'Lần thứ nhất (1258)', errorCode: 'A2' },
      { id: 'b', text: 'Lần thứ hai (1285)', errorCode: 'A2' },
      { id: 'c', text: 'Lần thứ ba (1287–1288)' },
    ],
    correctOptionId: 'c',
    hint: 'Em nhìn năm 1288 rồi so với năm của ba lần kháng chiến nhé.',
  },
  {
    id: 'sx-2',
    type: 'ORDER',
    skill: 'SX',
    level: 2,
    prompt: 'Em hãy sắp xếp các sự kiện sau theo thứ tự thời gian, từ trước đến sau.',
    items: [
      { id: 'bachdang', text: 'Trận Bạch Đằng' },
      { id: 'binhthan', text: 'Hội nghị Bình Than' },
      { id: 'dienhong', text: 'Hội nghị Diên Hồng' },
    ],
    correctOrder: ['binhthan', 'dienhong', 'bachdang'],
    orderErrorCode: 'B4',
    hint: 'Hai hội nghị đều diễn ra trước khi kháng chiến lần thứ hai bắt đầu. Hội nghị bàn kế với các tướng có trước nhé.',
  },
  {
    id: 'sx-3',
    type: 'ORDER',
    skill: 'SX',
    level: 3,
    prompt: 'Em hãy sắp xếp các sự kiện sau theo thứ tự thời gian, từ trước đến sau.',
    items: [
      { id: 'vandon', text: 'Trần Khánh Dư đánh tan đoàn thuyền lương ở Vân Đồn' },
      { id: 'dongbodau', text: 'Chiến thắng Đông Bộ Đầu' },
      { id: 'bachdang', text: 'Chiến thắng Bạch Đằng, Ô Mã Nhi bị bắt' },
      { id: 'dienhong', text: 'Hội nghị Diên Hồng' },
    ],
    correctOrder: ['dongbodau', 'dienhong', 'vandon', 'bachdang'],
    orderErrorCode: 'B4',
    hint: 'Em thử nhớ mỗi sự kiện thuộc lần kháng chiến nào (1258, 1285, 1287–1288) rồi xếp lại nhé.',
  },

  // ----- DD: Diễn đạt -----
  {
    id: 'dd-1',
    type: 'MCQ',
    skill: 'DD',
    level: 1,
    prompt: 'Câu hỏi: "Ai chỉ huy trận Bạch Đằng năm 1288?" Câu trả lời nào là một câu hoàn chỉnh?',
    options: [
      { id: 'a', text: 'Trần Hưng Đạo. Bạch Đằng.', errorCode: 'C2' },
      { id: 'b', text: 'Trần Hưng Đạo là người chỉ huy trận Bạch Đằng năm 1288.' },
      { id: 'c', text: 'Trận Bạch Đằng có rất nhiều thuyền.', errorCode: 'C3' },
    ],
    correctOptionId: 'b',
    hint: 'Một câu hoàn chỉnh cần nói rõ ai đã làm gì. Em thử tìm câu như vậy nhé.',
  },
  {
    id: 'dd-2',
    type: 'MCQ',
    skill: 'DD',
    level: 2,
    prompt: 'Câu hỏi: "Vì sao quân dân nhà Trần đánh thắng quân Mông–Nguyên?" Câu trả lời nào đúng trọng tâm nhất?',
    options: [
      { id: 'a', text: 'Quân Nguyên thua nên phải rút về nước.', errorCode: 'B2' },
      {
        id: 'b',
        text: 'Năm 1288 quân ta đóng cọc ở sông Bạch Đằng, thuyền giặc kéo vào, nước rút, thuyền mắc cọc, rồi Ô Mã Nhi bị bắt.',
        errorCode: 'C3',
      },
      { id: 'c', text: 'Nhà Trần thắng vì toàn dân đoàn kết và có cách đánh đúng đắn.' },
    ],
    correctOptionId: 'c',
    hint: 'Câu hỏi bắt đầu bằng "vì sao", nên câu trả lời tốt sẽ nêu lý do, không kể lại cả trận đánh.',
  },
  // TODO: nghiệp vụ kiểm tra — phương án chép nguyên văn (C1) được coi là sai ở câu trắc nghiệm này.
  {
    id: 'dd-3',
    type: 'MCQ',
    skill: 'DD',
    level: 3,
    prompt: 'Đọc đoạn văn, rồi chọn câu tự diễn đạt bằng lời của mình (không chép nguyên văn) để trả lời: "Hội nghị Diên Hồng nói lên điều gì?"',
    passage: PASSAGE_DIEN_HONG,
    options: [
      { id: 'a', text: 'Hội nghị Diên Hồng cho thấy cả nước đồng lòng, quyết tâm đánh giặc.', errorCode: 'C1' },
      { id: 'b', text: 'Các bô lão. Đánh.', errorCode: 'C2' },
      { id: 'c', text: 'Khi các bô lão cùng hô "Đánh!", ta thấy mọi người dân đều muốn chống giặc đến cùng.' },
    ],
    correctOptionId: 'c',
    hint: 'Có một câu giống hệt câu trong đoạn văn. Em hãy chọn câu nói cùng ý nhưng bằng lời khác nhé.',
  },

  // ----- LN: Trả lời bằng lời nói -----
  // TODO: nghiệp vụ kiểm tra — cách đánh giá kỹ năng nói bằng câu trắc nghiệm (chọn câu nói tốt nhất).
  {
    id: 'ln-1',
    type: 'MCQ',
    skill: 'LN',
    level: 1,
    prompt: 'Cô hỏi: "Ai chỉ huy trận Bạch Đằng năm 1288?" Em sẽ trả lời bằng lời nói như thế nào là tốt nhất?',
    options: [
      { id: 'a', text: '"Dạ… đánh giặc ạ."', errorCode: 'C4' },
      { id: 'b', text: '"Dạ, người chỉ huy là Trần Hưng Đạo ạ."' },
      { id: 'c', text: '"Dạ… sông…"', errorCode: 'C4' },
    ],
    correctOptionId: 'b',
    hint: 'Khi trả lời, em nói thành một câu trọn vẹn để cô nghe hiểu ngay nhé.',
  },
  {
    id: 'ln-2',
    type: 'MCQ',
    skill: 'LN',
    level: 2,
    prompt: 'Cô hỏi: "Vì sao quân ta đóng cọc trên sông Bạch Đằng?" Câu nói nào trả lời đúng vào câu hỏi?',
    options: [
      { id: 'a', text: '"Dạ, để khi nước triều rút thì thuyền giặc mắc cọc và bị đắm ạ."' },
      {
        id: 'b',
        text: '"Dạ, hồi đó quân Nguyên sang đánh nước ta lần thứ ba, rồi có trận Vân Đồn, rồi quân ta rút lui, rồi…"',
        errorCode: 'C3',
      },
      { id: 'c', text: '"Dạ, vì quân Nguyên thua ạ."', errorCode: 'B2' },
    ],
    correctOptionId: 'a',
    hint: 'Câu hỏi "vì sao" chỉ cần em nói lý do, không cần kể lại cả cuộc kháng chiến đâu.',
  },
  {
    id: 'ln-3',
    type: 'MCQ',
    skill: 'LN',
    level: 3,
    prompt: 'Cô hỏi: "Hịch tướng sĩ có tác dụng gì?" Câu nói nào đúng trọng tâm và đủ ý nhất?',
    options: [
      { id: 'a', text: '"Dạ, Hịch tướng sĩ do Trần Hưng Đạo viết ạ."', errorCode: 'B1' },
      { id: 'b', text: '"Dạ… tướng sĩ…"', errorCode: 'C4' },
      { id: 'c', text: '"Dạ, bài hịch làm cho tướng sĩ hăng hái luyện tập, quyết tâm đánh giặc ạ."' },
    ],
    correctOptionId: 'c',
    hint: 'Câu hỏi hỏi về "tác dụng", tức là bài hịch đã làm thay đổi tướng sĩ thế nào. Em thử lại nhé.',
  },

  // ----- WRITE: phần diễn đạt tính vào DD -----
  {
    id: 'write-1',
    type: 'WRITE',
    skill: 'NN',
    level: 2,
    prompt: 'Vì sao quân dân nhà Trần đánh thắng quân Mông–Nguyên? Em hãy trả lời bằng 2–3 câu.',
    keyPoints: [
      'Tinh thần đoàn kết, quyết tâm đánh giặc của toàn dân (ví dụ Hội nghị Diên Hồng, Hịch tướng sĩ)',
      'Sự lãnh đạo tài giỏi của các vua Trần và Trần Hưng Đạo',
      'Cách đánh đúng đắn (ví dụ kế "vườn không nhà trống", trận Bạch Đằng)',
    ],
    sampleAnswer:
      'Nhà Trần thắng vì cả nước đoàn kết, quyết tâm đánh giặc, như các bô lão ở Hội nghị Diên Hồng đều hô "Đánh!". ' +
      'Các vua Trần và Trần Hưng Đạo chỉ huy rất giỏi, dùng kế vườn không nhà trống làm giặc thiếu lương thực rồi đánh tan ở sông Bạch Đằng.',
    graderNote: 'Chấp nhận nếu học sinh nêu Hịch tướng sĩ thay cho Hội nghị Diên Hồng.',
    hint: 'Em có thể bắt đầu bằng: "Nhà Trần thắng vì… Ngoài ra còn vì…"',
  },

  // ----- SPEAK: phần diễn đạt tính vào LN -----
  {
    id: 'speak-1',
    type: 'SPEAK',
    skill: 'NB',
    level: 2,
    prompt: 'Em hãy kể ngắn gọn về trận Bạch Đằng năm 1288: ai chỉ huy, và quân ta đã đánh giặc bằng cách nào?',
    keyPoints: [
      'Trần Hưng Đạo chỉ huy',
      'Đóng cọc gỗ dưới lòng sông Bạch Đằng',
      'Nước triều rút, thuyền giặc mắc cọc, quân ta đánh tan giặc',
    ],
    sampleAnswer:
      'Trận Bạch Đằng năm 1288 do Trần Hưng Đạo chỉ huy. Quân ta đóng cọc gỗ dưới lòng sông, nhử giặc vào lúc nước lên. ' +
      'Khi nước rút, thuyền giặc mắc cọc, quân ta đánh tan giặc và bắt sống Ô Mã Nhi.',
    hint: 'Em có thể nói theo 3 ý: ai chỉ huy, quân ta chuẩn bị gì trên sông, và chuyện gì xảy ra khi nước rút.',
  },
];
