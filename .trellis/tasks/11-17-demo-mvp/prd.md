# Demo MVP 20/11

## Mục tiêu

Có bản demo chạy được trước **20/11/2026** (trễ tối đa 1–2 ngày) để báo khách. Phạm vi nhỏ nhất theo K1 trong `docs/ban-giao-cho-dev-ky-thuat.md`: **đăng nhập, bài đánh giá đầu vào, hồ sơ năng lực, bảng theo dõi giáo viên**.

## Bản đồ task con

| Task con | Sản phẩm | Thư mục code |
|---|---|---|
| `11-17-student-mobile-app` | App học sinh, Expo, chạy offline | `apps/mobile/` |
| `11-17-teacher-web` | Web giáo viên và ban giám hiệu | `apps/web/` |
| (sau) backend | ASP.NET Core + SignalR, chấm AI bằng Gemini | `backend/` |

Giai đoạn này **cả 2 frontend chạy bằng dữ liệu giả lập (mock)** qua một lớp `api` có interface rõ ràng, để sau thay bằng backend thật mà không sửa UI.

## Ràng buộc

- Hợp đồng dữ liệu chung ở `design.md` của task này. Cả 2 app phải dùng **đúng tên kiểu, mã kỹ năng, mã lỗi, mã màu** như trong đó.
- Nghiệp vụ đã chốt: `docs/de-xuat-*.md`. Quyết định kỹ thuật: `docs/ban-giao-cho-dev-ky-thuat.md`.
- Giao diện tiếng Việt, đối tượng học sinh lớp 7 (app) và giáo viên (web).
- Học sinh **không bao giờ thấy mã/tên loại lỗi**, chỉ thấy lời gợi ý thân thiện.
- Công thức điểm năng lực (ALS) **chưa chốt** (K4): dùng hàm tạm thay được, đặt sau một interface.

## Tiêu chí nghiệm thu chung

- [ ] Cả 2 app chạy được bằng lệnh dev, có README ngắn cách chạy.
- [ ] Typecheck và lint sạch; logic nghiệp vụ thuần (chấm, xếp màu, chọn độ khó) có unit test.
- [ ] Dữ liệu mock giữa 2 app nhất quán (cùng lớp 7A, cùng học sinh, cùng bộ câu hỏi).
