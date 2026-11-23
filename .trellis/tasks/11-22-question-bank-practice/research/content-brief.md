# Hướng dẫn soạn câu hỏi seed (cho agent nội dung)

Đối tượng: học sinh lớp 7 (12 tuổi), nhiều em **cần hỗ trợ** (đọc chậm, dễ nhầm). Môn Lịch sử 7, chương trình GDPT 2018 (bộ sách Kết nối tri thức / Chân trời sáng tạo / Cánh diều; lấy kiến thức chung của chương trình, không chép nguyên văn sách giáo khoa).

## Định dạng: file JSON là **mảng** các câu
```json
{
  "id": "tg-nb-001",
  "type": "MCQ",
  "skill": "NB",
  "level": 1,
  "topic": "Tây Âu thời trung đại",
  "prompt": "…",
  "passage": "… (tuỳ chọn, ≤ 1500 ký tự, dùng cho YC/NN)",
  "options": [{"id":"a","text":"…"},{"id":"b","text":"…","errorCode":"A1"}],
  "correctOptionId": "a",
  "hint": "Gợi ý thân thiện, xưng 'em', không lộ thẳng đáp án"
}
```
- ORDER: `"items":[{"id":"x","text":"…"}]` (3–5 sự kiện, id chữ thường không dấu), `"correctOrder":["…"]`, `"orderErrorCode":"B4"`.
- WRITE/SPEAK: `"keyPoints":[1–3 ý]`, `"sampleAnswer":"2–3 câu"`, `"graderNote"` (tuỳ chọn: chấp nhận cách diễn đạt nào).

## Kỹ năng
| Mã | Tên | Dạng câu nên dùng |
|---|---|---|
| NB | Nhận biết thông tin (ai, khi nào, ở đâu, cái gì) | MCQ |
| YC | Xác định ý chính (thường kèm `passage` 3–6 câu) | MCQ |
| NN | Hiểu nguyên nhân / ý nghĩa (vì sao) | MCQ, một ít WRITE |
| SX | Sắp xếp sự kiện theo thời gian | ORDER (chủ yếu), MCQ "sự kiện nào diễn ra trước" |
| DD | Diễn đạt (viết 2–3 câu) | WRITE (chủ yếu), MCQ chọn câu diễn đạt đúng/đủ ý |
| LN | Trả lời bằng lời nói | SPEAK (chủ yếu), MCQ |

Bậc: 1 = nhớ một chi tiết rõ ràng; 2 = phân biệt / liên hệ hai chi tiết; 3 = suy luận, so sánh, giải thích.

## Mã lỗi cho đáp án sai (MCQ) — chọn đúng loại nhầm lẫn mà đáp án đó "bẫy"
A1 nhầm nhân vật · A2 nhầm mốc thời gian · A3 nhầm sự kiện/địa danh · A4 hiểu sai nội dung · B1 chọn chi tiết phụ thay ý chính · B2 nhầm nguyên nhân với diễn biến/kết quả · B3 nguyên nhân chưa đủ · B4 sai trình tự · C2 câu chưa hoàn chỉnh · C3 chưa đúng trọng tâm (C2/C3 chỉ dùng cho MCQ kỹ năng DD).
Đáp án đúng **không** có errorCode.

## Phân bổ cho mỗi file (~100 câu)
- Mỗi kỹ năng ~16–17 câu, mỗi bậc ~1/3.
- Loại: ~65 MCQ, ~13 ORDER, ~12 WRITE, ~10 SPEAK.
- 3–4 đáp án mỗi MCQ, đáp án đúng nằm ở vị trí ngẫu nhiên (không luôn là "a").
- Câu ngắn (prompt ≤ 200 ký tự trừ khi có passage), từ ngữ đơn giản, không phủ định kép, không "tất cả các đáp án trên".

## Độ chính xác (quan trọng nhất)
- Tra cứu trên internet (WebSearch/WebFetch): ưu tiên tài liệu bài học Lịch sử 7, Wikipedia tiếng Việt, trang giáo dục uy tín. Mỗi sự kiện/năm/nhân vật phải được ít nhất một nguồn xác nhận; chỗ các nguồn mâu thuẫn thì **không ra câu** về chi tiết đó.
- Ghi danh sách nguồn đã dùng vào file `research/sources-<nhóm>.md` (URL + chủ đề đã kiểm chứng) và liệt kê câu nào bạn chưa chắc 100%.

## Kiểm tra trước khi xong
Chạy `python -I -X utf8 .trellis/tasks/11-22-question-bank-practice/research/validate_questions.py <file>` (phiên chính viết sẵn) và sửa đến khi không còn lỗi.
