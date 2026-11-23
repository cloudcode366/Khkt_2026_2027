import type { Attempt, Question } from '../domain/types';

const PRAISES = ['Chính xác! Giỏi lắm! 🎉', 'Đúng rồi! Em làm tốt lắm! ⭐', 'Tuyệt vời! Đúng rồi! 👏'];

/** Lời nhắn sau mỗi câu (bài đầu vào và luyện tập). KHÔNG hiện mã/tên loại lỗi cho học sinh. */
export function feedbackFor(
  q: Question,
  a: Attempt,
  online: boolean,
  where: 'placement' | 'practice' = 'placement',
): { tone: 'success' | 'hint'; text: string } {
  const skipped = a.errorCodes.includes('D1');
  if (q.type === 'WRITE' || q.type === 'SPEAK') {
    if (skipped) return { tone: 'hint', text: 'Không sao, mình sang câu tiếp nhé.' };
    return {
      tone: 'success',
      text: `Bài của em đã được lưu trên máy. ${online ? (where === 'placement' ? 'Thầy cô và máy sẽ chấm, em xem kết quả ở cuối bài nhé.' : 'Thầy cô và máy sẽ chấm bài của em.') : 'Khi có mạng, bài sẽ tự gửi đi để chấm.'}`,
    };
  }
  if (a.correct) return { tone: 'success', text: PRAISES[a.questionId.length % PRAISES.length] };
  if (skipped) return { tone: 'hint', text: 'Không sao, mình sang câu tiếp nhé.' };
  const rushed = a.errorCodes.includes('D2') ? ' Lần sau em đọc chậm lại một chút nhé.' : '';
  return { tone: 'hint', text: `💡 ${q.hint ?? 'Em đọc lại đề thêm một lần nữa nhé.'}${rushed}` };
}
