# Thiết kế

## Phân chia công việc (chạy song song)
| Phần | Người làm | Phạm vi file |
|---|---|---|
| Nội dung | 3 agent nội dung | chỉ `backend/src/Khkt.Api/Seed/questions/{the-gioi,ngo-ly,tran-le}.json` + `research/` của task |
| Ngân hàng + nhập Excel | agent BANK | `QuestionDto.Topic`, `QuestionEntity.Hidden`, migration, ContentSeeder đọc `Seed/questions/*.json`, validator, endpoint ngân hàng, web giáo viên |
| Luyện tập | agent PRACTICE | `PracticeService` + endpoint, `apps/mobile` (màn luyện tập, home) |

## Định dạng câu hỏi (hợp đồng chung, giữ như `Question` hiện có)
`{ id, type: MCQ|ORDER|WRITE|SPEAK, skill: NB|YC|NN|SX|DD|LN, level: 1|2|3, topic?, prompt, passage?, options?[{id,text,errorCode?}], correctOptionId?, items?, correctOrder?, orderErrorCode?, keyPoints?[1..3], sampleAnswer?, graderNote?, hint? }`

Quy tắc kiểm tra (validator dùng chung cho seed và nhập Excel):
- MCQ: 3–4 options, id duy nhất, `correctOptionId` thuộc options, mỗi đáp án sai có `errorCode` ∈ {A1..A4, B1..B4, C1..C4} (không dùng D1, D2, OTHER), đáp án đúng không có errorCode.
- ORDER: 3–5 items, `correctOrder` là hoán vị đúng các id item, `orderErrorCode` (mặc định B4).
- WRITE/SPEAK: 1–3 keyPoints, có `sampleAnswer`.
- prompt ≤ 500 ký tự, passage ≤ 1500, hint ≤ 300; skill/level hợp lệ; id `[a-z0-9-]`, duy nhất toàn ngân hàng.

## Ngân hàng (agent BANK)
- `QuestionDto.Topic` (string?, TS `topic?: string`) ở backend + `apps/web/src/api/types.ts` + `apps/mobile/src/domain/types.ts`.
- `QuestionEntity.Hidden` (bool, mặc định false) + `CreatedBy`, `CreatedAt` (nullable) — migration `AddQuestionBank`. Câu ẩn không trả về trong luyện tập; bài đầu vào giữ nguyên.
- ContentSeeder: đọc thêm mọi file `Seed/questions/*.json` (copy ra output), thêm câu còn thiếu theo id. Test: mọi file qua validator, id duy nhất (gồm cả seed.json).
- API (GV, BGH): `GET /api/questions?topic&skill&level&type&includeHidden` (kèm số lần đã được làm), `GET /api/questions/topics`, `POST /api/questions/import` `{questions:[...], dryRun}` → `{created, errors:[{row, message}]}` (dryRun để xem trước; id tự sinh nếu trống), `PUT /api/questions/{id}/hidden` `{hidden}`.
- Web: trang `/ngan-hang` (link trong Layout cho GV/BGH): bảng + lọc + xem chi tiết + ẩn/hiện; nút **Tải file mẫu** (tạo `.xlsx` ở client, có sheet "Hướng dẫn" và ví dụ mỗi loại) và **Nhập từ Excel** (đọc `.xlsx` ở client bằng thư viện được duy trì, ví dụ `exceljs` hoặc `read-excel-file`; không dùng gói `xlsx` bản npm cũ có lỗ hổng) → gọi import dryRun → xem trước/lỗi → xác nhận.
- Cột file mẫu: `Mã câu (tuỳ chọn) | Chủ đề | Loại (Trắc nghiệm/Sắp xếp/Viết/Nói) | Kỹ năng (mã hoặc tên) | Bậc (1-3) | Câu hỏi | Đoạn đọc | Đáp án A..D | Đáp án đúng (A-D) | Mã lỗi A..D | Sự kiện 1..5 (sắp xếp, theo đúng thứ tự) | Ý chính 1..3 | Bài mẫu | Ghi chú chấm | Gợi ý`. ORDER: nhập sự kiện theo thứ tự đúng, hệ thống tự xáo khi hiển thị (đã có).

## Luyện tập (agent PRACTICE)
- `GET /api/practice/session` (học sinh): `{ weekStart, assigned, completed, plan: {skill, level, support} | null, questions: Question[] }`.
  - `assigned`/kế hoạch hiệu lực: dùng lại logic K17 trong WeeklyService (tách hàm dùng chung nếu cần). Không có kế hoạch → kỹ năng yếu nhất của snapshot gần nhất, bậc 1, `DefaultAssigned`.
  - `completed` = số câu khác nhau nộp trong tuần (như dashboard).
  - `questions`: kho ứng viên (≈ 30 câu, bỏ câu ẩn, bỏ câu thuộc bài đầu vào chưa làm? — câu đầu vào đã làm thì coi như đã làm): ~70% kỹ năng kế hoạch (mọi bậc), ~30% kỹ năng khác; câu chưa làm trước, rồi câu làm lâu nhất. Không gửi đáp án? — Lưu ý: app đang chấm MCQ/ORDER ở máy nên câu hỏi vẫn mang đáp án như bài đầu vào hiện tại (giữ hợp đồng).
- Mobile: `api.practice.getSession()` (http + mock), màn `practice.tsx` dùng lại component câu hỏi + luồng nộp/đồng bộ của bài đầu vào; chọn câu bằng hàm thuần mới `pickPracticeQuestion(pool, answered, level, planSkill)` (ưu tiên kỹ năng kế hoạch, gần bậc hiện tại) + `nextDifficulty`. Bộ đề phiên được lưu máy để làm offline. Home: thẻ tiến độ tuần + nút Luyện tập / Luyện thêm. Support TEXT/KEYWORD/SAMPLE → hiện gợi ý trước.
- Câu ẩn: lọc theo `QuestionEntity.Hidden` (agent BANK thêm cột; nếu chưa có lúc làm thì để TODO rõ ràng và phiên chính nối lại).

## Rủi ro
- Nội dung do AI soạn từ nguồn internet có thể sai chi tiết → ghi rõ "bản nháp", giáo viên ẩn được câu sai.
- Xung đột file giữa agent BANK và PRACTICE: chỉ BANK sửa `QuestionDto`/`QuestionEntity`/migration; PRACTICE chỉ thêm file mới + `ApiEndpoints.cs` (một dòng map) + `apps/mobile`.
