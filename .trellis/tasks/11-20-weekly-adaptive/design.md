# Thiết kế: đánh giá tuần, đếm lỗi, sinh đề xuất

Các lựa chọn dưới đây là **diễn giải của dev** trong lúc chờ nghiệp vụ trả lời câu 8.2 (`docs/cau-hoi-cho-khach.md`). Đặt mọi ngưỡng trong cấu hình (`Weekly:*`) để chỉnh nhanh.

## 1. Điểm tuần (WeeklySnapshot)

- **Điểm tuần W** = `ISkillScorer.Score` trên các bài có kết quả, **nộp trong tuần W** (`SubmittedAt` theo giờ VN, thứ Hai 00:00 → Chủ nhật 23:59). Kỹ năng không có bài nào trong tuần → **lấy điểm của tuần gần nhất trước đó** (không để mất dữ liệu chỉ vì tuần đó em không làm kỹ năng ấy). Không có gì cả → null.
- Nguồn (`SnapshotSource`): giữ `Seed`, `Placement`; thêm `Weekly` (job chốt) và `Manual` (nút đánh giá lại). Snapshot `Seed` của tuần cũ không bị ghi đè. Job chốt ghi đè `Manual`/`Placement` của tuần được chốt.
- **Job** `WeeklyCloseService` (BackgroundService + `TimeProvider`): định kỳ kiểm tra (mỗi 15 phút); nếu tuần trước (theo `WeekClock`) chưa có snapshot `Weekly` cho học sinh nào thì chốt cả lớp, xoá màu đổi tay của giáo viên, rồi sinh đề xuất (mục 3) cho tuần mới. Idempotent. Bật/tắt `Weekly:JobEnabled`. Lưu ý `Demo:CurrentWeek` ghim tuần → job theo `WeekClock`.
- **Nút đánh giá lại** `POST /api/classes/{id}/reevaluate` (chỉ GV của lớp): ghi snapshot `Manual` cho **tuần hiện tại**, sinh đề xuất tuần hiện tại nếu chưa có, trả về dashboard mới + số đề xuất vừa tạo. Không xoá màu đổi tay.
- **Hồ sơ "trong tuần"** (K10): trang chi tiết học sinh có thêm điểm kỹ năng tính trực tiếp từ bài làm tuần hiện tại (không lưu), cập nhật ngay khi GV sửa điểm. Màu vẫn đọc từ snapshot.

## 2. Bộ đếm lỗi

`ErrorCounter` (hàm thuần): với một học sinh và một tuần, đếm `(skill, errorCode)` trên các bài nộp trong tuần (lỗi của bài là `ErrorCodes` hiện tại, đã gồm sửa của GV; bỏ `OTHER`). Ngưỡng `Weekly:SameErrorThreshold` = 3. Trả cả "cách hỗ trợ gợi ý" theo thang chữ → hình ảnh → từ khoá → câu mẫu → nói: bậc = min(số lần vượt ngưỡng, 4) (3 lần → hình ảnh, 6 lần → từ khoá, …). Có trong `GET /api/students/{id}/detail` (chỉ GV/BGH).

## 3. Luật sinh đề xuất

Chạy cho tuần T (tuần mới khi job chốt; tuần hiện tại khi bấm nút), dùng điểm của snapshot mới nhất. Không tạo nếu đã có đề xuất cùng `(kind, studentIds đã sắp xếp, weekStart)`.

| Loại | Điều kiện | Nội dung (`data` có cấu trúc) |
|---|---|---|
| WEEKLY_PLAN | mỗi học sinh có điểm | Kỹ năng yếu nhất; số bài 8 (<50) / 6 (<70) / 5; bậc 1/2/3 tương ứng; cách hỗ trợ theo bộ đếm lỗi của kỹ năng đó (mặc định "chữ"). Lý do: số bài đúng/tổng tuần trước ở kỹ năng đó + lỗi lặp nhiều nhất. |
| SUPPORT_LEVEL | kỹ năng < 50 (kỹ năng thấp nhất nếu nhiều) | Đưa về bậc 1 trong 1 tuần kèm cách hỗ trợ. Nếu tuần trước đã đề xuất cùng kỹ năng và bị REJECTED mà vẫn < 50 → thêm câu "Đã đề xuất tuần trước, giáo viên chưa áp dụng." |
| GROUP_REVIEW | cùng một mã lỗi xuất hiện trong tuần ở ≥ 3 học sinh **và** ≥ 20% sĩ số | Một đề xuất cho lớp, liệt kê học sinh, hạn 3 ngày. |
| MEET_STUDENT | màu hiệu lực 🔴 ở 2 tuần chốt liền nhau | Đề nghị gặp riêng, kèm lý do màu. |

- Thêm cột `Data` (JSON, nullable) và `WeekStart` (nullable) cho proposal; DTO thêm `data?` và `weekStart?`. Seed cũ để null.
- Khi GV **Chỉnh sửa** WEEKLY_PLAN, cho phép gửi kèm `editedPlan: { count, level?, support? }`; lưu vào `Data.edited`.

## 4. Số bài được giao / đã làm (K17)

- **Được giao tuần T** = `count` của kế hoạch tuần **đang hiệu lực** của em cho tuần T: đề xuất WEEKLY_PLAN tuần T đã ACCEPTED/EDITED (lấy `edited.count` nếu có); nếu tuần T bị REJECTED/PENDING → kế hoạch hiệu lực gần nhất trước đó; không có → `Weekly:DefaultAssigned` (10). Cộng thêm 1 nếu em nằm trong một GROUP_REVIEW đã duyệt của tuần T.
- **Đã làm** = số bài (attempt, đếm theo `questionId` khác nhau) nộp trong tuần T.
- Thay các giá trị cố định đang lấy từ seed khi gọi `StatusRules.Compute`. Tuần cũ chỉ có dữ liệu seed → giữ số seed.

## 5. Nhắc quá 3 ngày (K18)

Dashboard trả thêm `overdueProposals: number` (PENDING, `createdAt` < now − 3 ngày, của lớp). Web hiện dòng nhắc trên bảng theo dõi kèm link sang trang đề xuất. BGH không thấy.

## 6. Tương thích

- Migration chỉ thêm cột/giá trị enum, có mặc định; dữ liệu demo giữ nguyên.
- Hợp đồng TS (`apps/web/src/api/types.ts`) cập nhật tương ứng; mock web tự tính tương tự ở mức tối thiểu (có thể sinh đề xuất mẫu cố định khi bấm nút).
