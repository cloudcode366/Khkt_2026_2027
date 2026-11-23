import type { Question } from '../domain/types';

/**
 * Câu luyện tập của bản mock (chạy demo không cần server). Bản thật lấy từ ngân hàng câu hỏi ở backend
 * (GET /api/practice/session). Chủ đề: nhà Trần, cùng chủ đề với bài đánh giá đầu vào.
 */

const PASSAGE_QUOC_TOAN =
  'Năm 1282, vua Trần họp các vương hầu ở Bình Than để bàn kế đánh giặc. Trần Quốc Toản còn nhỏ tuổi nên không được dự. ' +
  'Quá uất ức, em bóp nát quả cam đang cầm trong tay lúc nào không biết. ' +
  'Về nhà, Trần Quốc Toản tập hợp hơn nghìn người, sắm vũ khí, may lá cờ đề sáu chữ "Phá cường địch, báo hoàng ân" rồi xin đi đánh giặc.';

const PASSAGE_DONG_BO_DAU =
  'Năm 1258, quân Mông Cổ tràn vào nước ta. Vua Trần cho quân rút khỏi kinh đô Thăng Long, nhân dân thực hiện "vườn không nhà trống". ' +
  'Giặc vào Thăng Long nhưng không có lương thực, lại bị quân dân ta quấy rối nên rất mệt mỏi. ' +
  'Nhân lúc đó, quân Trần phản công ở Đông Bộ Đầu. Quân Mông Cổ thua, phải rút chạy về nước.';

export const PRACTICE_QUESTIONS: Question[] = [
  {
    id: 'pr-nb-1',
    type: 'MCQ',
    skill: 'NB',
    level: 1,
    prompt: 'Nhà Trần được thành lập vào năm nào?',
    options: [
      { id: 'a', text: 'Năm 1010', errorCode: 'A1' },
      { id: 'b', text: 'Năm 1226' },
      { id: 'c', text: 'Năm 1428', errorCode: 'A1' },
    ],
    correctOptionId: 'b',
    hint: 'Đầu năm 1226, Lý Chiêu Hoàng nhường ngôi cho chồng là Trần Cảnh. Em nhớ lại nhé!',
  },
  {
    id: 'pr-nb-2',
    type: 'MCQ',
    skill: 'NB',
    level: 2,
    prompt: 'Theo đoạn văn, lá cờ của Trần Quốc Toản đề những chữ gì?',
    passage: PASSAGE_QUOC_TOAN,
    options: [
      { id: 'a', text: '"Sát Thát"', errorCode: 'A3' },
      { id: 'b', text: '"Phá cường địch, báo hoàng ân"' },
      { id: 'c', text: '"Đánh!"', errorCode: 'A3' },
      { id: 'd', text: '"Đầu thần chưa rơi xuống đất"', errorCode: 'A3' },
    ],
    correctOptionId: 'b',
    hint: 'Em đọc lại câu cuối của đoạn văn, chỗ nói về lá cờ nhé.',
  },
  {
    id: 'pr-nb-3',
    type: 'MCQ',
    skill: 'NB',
    level: 3,
    prompt: 'Quân Mông Cổ xâm lược nước ta lần thứ nhất vào năm nào?',
    options: [
      { id: 'a', text: 'Năm 1258' },
      { id: 'b', text: 'Năm 1285', errorCode: 'A1' },
      { id: 'c', text: 'Năm 1288', errorCode: 'A1' },
      { id: 'd', text: 'Năm 1226', errorCode: 'A1' },
    ],
    correctOptionId: 'a',
    hint: 'Ba lần kháng chiến là các năm 1258, 1285 và 1287–1288. Lần đầu tiên là năm sớm nhất.',
  },
  {
    id: 'pr-yc-1',
    type: 'MCQ',
    skill: 'YC',
    level: 1,
    prompt: 'Ý chính của đoạn văn là gì?',
    passage: PASSAGE_QUOC_TOAN,
    options: [
      { id: 'a', text: 'Trần Quốc Toản tuy nhỏ tuổi nhưng rất yêu nước, quyết tâm đi đánh giặc' },
      { id: 'b', text: 'Trần Quốc Toản bóp nát quả cam', errorCode: 'B1' },
      { id: 'c', text: 'Hội nghị Bình Than họp năm 1282', errorCode: 'B1' },
    ],
    correctOptionId: 'a',
    hint: 'Em tự hỏi: cả đoạn văn muốn khen Trần Quốc Toản điều gì? Đó là ý chính.',
  },
  {
    id: 'pr-yc-2',
    type: 'MCQ',
    skill: 'YC',
    level: 2,
    prompt: 'Câu nào nêu đúng ý chính của đoạn văn?',
    passage: PASSAGE_DONG_BO_DAU,
    options: [
      { id: 'a', text: 'Quân Mông Cổ vào được kinh đô Thăng Long', errorCode: 'B1' },
      { id: 'b', text: 'Nhờ "vườn không nhà trống" rồi phản công, quân Trần đánh bại quân Mông Cổ năm 1258' },
      { id: 'c', text: 'Quân Trần thua nên phải rút khỏi kinh đô', errorCode: 'A4' },
    ],
    correctOptionId: 'b',
    hint: 'Có chi tiết đúng nhưng chưa phải điều quan trọng nhất. Em đọc câu cuối để biết kết quả nhé.',
  },
  {
    id: 'pr-nn-1',
    type: 'MCQ',
    skill: 'NN',
    level: 1,
    prompt: 'Theo đoạn văn, vì sao quân Mông Cổ ở Thăng Long rất mệt mỏi?',
    passage: PASSAGE_DONG_BO_DAU,
    options: [
      { id: 'a', text: 'Vì không có lương thực và bị quân dân ta quấy rối' },
      { id: 'b', text: 'Vì quân Mông Cổ thua ở Đông Bộ Đầu', errorCode: 'B2' },
      { id: 'c', text: 'Vì vua Trần mời giặc vào kinh đô', errorCode: 'A4' },
    ],
    correctOptionId: 'a',
    hint: 'Em tìm câu có chữ "mệt mỏi" trong đoạn văn rồi xem phía trước nói lý do gì nhé.',
  },
  {
    id: 'pr-nn-2',
    type: 'MCQ',
    skill: 'NN',
    level: 2,
    prompt: 'Vì sao Trần Quốc Toản bóp nát quả cam?',
    passage: PASSAGE_QUOC_TOAN,
    options: [
      { id: 'a', text: 'Vì em muốn may cờ đi đánh giặc', errorCode: 'B2' },
      { id: 'b', text: 'Vì em uất ức khi không được dự bàn việc nước' },
      { id: 'c', text: 'Vì quả cam bị hỏng', errorCode: 'A4' },
    ],
    correctOptionId: 'b',
    hint: 'Câu hỏi "vì sao" cần lý do xảy ra TRƯỚC việc bóp cam. Em đọc lại câu thứ hai và thứ ba nhé.',
  },
  {
    id: 'pr-sx-1',
    type: 'ORDER',
    skill: 'SX',
    level: 1,
    prompt: 'Em hãy sắp xếp các sự kiện sau theo thứ tự thời gian, từ trước đến sau.',
    items: [
      { id: 'phancong', text: 'Quân Trần phản công ở Đông Bộ Đầu' },
      { id: 'rut', text: 'Quân Trần rút khỏi kinh đô Thăng Long' },
      { id: 'vao', text: 'Quân Mông Cổ tràn vào nước ta' },
    ],
    correctOrder: ['vao', 'rut', 'phancong'],
    orderErrorCode: 'B4',
    hint: 'Giặc phải sang trước thì quân ta mới rút, rồi mới phản công. Em thử lại nhé.',
  },
  {
    id: 'pr-sx-2',
    type: 'MCQ',
    skill: 'SX',
    level: 2,
    prompt: 'Sự kiện nào diễn ra SỚM NHẤT?',
    options: [
      { id: 'a', text: 'Trận Bạch Đằng năm 1288', errorCode: 'A2' },
      { id: 'b', text: 'Nhà Trần được thành lập' },
      { id: 'c', text: 'Hội nghị Diên Hồng', errorCode: 'A2' },
    ],
    correctOptionId: 'b',
    hint: 'Phải có nhà Trần rồi mới có các cuộc kháng chiến của nhà Trần.',
  },
  {
    id: 'pr-dd-1',
    type: 'MCQ',
    skill: 'DD',
    level: 1,
    prompt: 'Câu hỏi: "Trần Quốc Toản đã làm gì sau khi về nhà?" Câu trả lời nào là một câu hoàn chỉnh?',
    options: [
      { id: 'a', text: 'Cờ. Vũ khí.', errorCode: 'C2' },
      { id: 'b', text: 'Trần Quốc Toản tập hợp người, sắm vũ khí và may cờ để đi đánh giặc.' },
      { id: 'c', text: 'Quả cam bị bóp nát.', errorCode: 'C3' },
    ],
    correctOptionId: 'b',
    hint: 'Một câu hoàn chỉnh cần nói rõ ai đã làm gì.',
  },
  {
    id: 'pr-dd-w1',
    type: 'WRITE',
    skill: 'DD',
    level: 2,
    prompt: 'Em học được điều gì từ tấm gương Trần Quốc Toản? Em hãy viết 2–3 câu.',
    keyPoints: [
      'Trần Quốc Toản nhỏ tuổi nhưng yêu nước, muốn góp sức đánh giặc',
      'Em học được lòng yêu nước, ý chí quyết tâm',
      'Liên hệ việc em làm (chăm học, giúp ích cho mọi người)',
    ],
    sampleAnswer:
      'Trần Quốc Toản tuy còn nhỏ nhưng rất yêu nước, đã tự lập đội quân để đi đánh giặc. ' +
      'Em học được lòng yêu nước và quyết tâm của bạn ấy. Em sẽ chăm chỉ học tập để sau này giúp ích cho đất nước.',
    hint: 'Em có thể bắt đầu bằng: "Trần Quốc Toản tuy nhỏ tuổi nhưng… Em học được…"',
  },
  {
    id: 'pr-ln-1',
    type: 'MCQ',
    skill: 'LN',
    level: 1,
    prompt: 'Cô hỏi: "Ai là vị vua đầu tiên của nhà Trần?" Em sẽ trả lời bằng lời nói như thế nào là tốt nhất?',
    options: [
      { id: 'a', text: '"Dạ… nhà Trần ạ."', errorCode: 'C4' },
      { id: 'b', text: '"Dạ, vị vua đầu tiên của nhà Trần là Trần Thái Tông, tên là Trần Cảnh ạ."' },
      { id: 'c', text: '"Dạ… vua…"', errorCode: 'C4' },
    ],
    correctOptionId: 'b',
    hint: 'Khi trả lời, em nói thành một câu trọn vẹn để cô nghe hiểu ngay nhé.',
  },
  {
    id: 'pr-ln-s1',
    type: 'SPEAK',
    skill: 'LN',
    level: 2,
    prompt: 'Em hãy kể ngắn gọn câu chuyện Trần Quốc Toản bóp nát quả cam.',
    keyPoints: [
      'Trần Quốc Toản nhỏ tuổi, không được dự hội nghị Bình Than',
      'Em uất ức, bóp nát quả cam',
      'Về nhà tập hợp người, may cờ, đi đánh giặc',
    ],
    sampleAnswer:
      'Năm 1282, vua Trần họp ở Bình Than. Trần Quốc Toản còn nhỏ nên không được dự, em uất ức bóp nát quả cam. ' +
      'Về nhà, em tập hợp người, may cờ "Phá cường địch, báo hoàng ân" rồi đi đánh giặc.',
    hint: 'Em có thể kể theo 3 ý: chuyện ở hội nghị, chuyện quả cam, và việc em làm khi về nhà.',
  },
];
