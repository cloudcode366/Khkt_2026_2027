# Đánh giá tuần, đếm lỗi và sinh đề xuất

> Task cha: `.trellis/tasks/11-17-demo-mvp`. Nghiệp vụ: `docs/de-xuat-tu-dong-va-duyet.md` (đã chốt), `docs/de-xuat-xep-mau-hoc-sinh.md`, `docs/de-xuat-loai-loi.md`, quyết định K10, K17, K18 trong `docs/ban-giao-cho-dev-ky-thuat.md`. Thiết kế: `design.md` cùng thư mục.

## Mục tiêu

Biến bảng theo dõi và trang đề xuất từ dữ liệu mẫu cố định thành dữ liệu tính thật, để buổi demo cho thấy vòng "đánh giá → phát hiện → đề xuất → giáo viên duyệt".

## Yêu cầu

1. **Chốt điểm tuần tự động** (mức 1.8, mục "màu tính lại mỗi tuần"): job nền chạy sáng thứ Hai (giờ Việt Nam) chốt điểm kỹ năng của tuần trước cho mọi học sinh. Màu 🟢🟡🔴 tính từ lịch sử điểm tuần như hiện tại (`StatusRules`).
2. **Nút "Đánh giá lại"** trên bảng theo dõi lớp (câu 6.3: "có nút để giáo viên chủ động"): tính ngay điểm tuần hiện tại cho cả lớp → màu cập nhật; đồng thời sinh đề xuất của tuần nếu chưa có.
3. **Màu đổi tay của giáo viên** giữ tới lần chốt tuần kế tiếp (đã chốt) — lần chốt tự động thứ Hai xoá màu đổi tay; nút "Đánh giá lại" thì **không** xoá.
4. **Bộ đếm "cùng một lỗi 3 lần trong tuần, cùng kỹ năng"** (mức 1.5, K10): tính từ dữ liệu bài làm hiện tại nên tự đúng khi giáo viên sửa loại lỗi. Hiện trên trang chi tiết học sinh (chỉ giáo viên): lỗi nào, kỹ năng nào, mấy lần; đánh dấu khi ≥ 3. Việc app tự đổi cách hỗ trợ cho học sinh **ngoài phạm vi** lần này (chỉ ghi nhận).
5. **Sinh đề xuất theo luật** (mức 3, không dùng AI): kế hoạch tuần (3.1), đưa về mức hỗ trợ nhiều (3.2), giao bài ôn nhóm (3.4), gặp riêng học sinh (3.5). Nhận xét AI (3.3) để sau. Mỗi đề xuất có nội dung tiếng Việt cụ thể như ví dụ trong tài liệu (kèm lý do bằng số liệu). Không tạo trùng trong cùng tuần.
6. **Số bài được giao / đã làm thật** (K17) thay số cố định của dữ liệu mẫu.
7. **Nhắc đề xuất chưa xử lý quá 3 ngày** (K18): chỉ trong hệ thống — bảng theo dõi hiện dòng nhắc kèm số đề xuất quá hạn.
8. Ban giám hiệu: vẫn chỉ đọc, chỉ thấy đề xuất đã duyệt; không được bấm "Đánh giá lại".
9. **Tính lại khi giáo viên sửa điểm (K10):** hồ sơ năng lực "trong tuần" (trang chi tiết) tính lại ngay; **màu giữ nguyên** tới lần chốt/đánh giá lại.

## Ngoài phạm vi
- Công thức ALS khoa học (K4) — giữ `ISkillScorer` tạm.
- App học sinh nhận kế hoạch tuần / bài ôn nhóm và đổi cách hỗ trợ.
- Nhận xét AI về học sinh, báo cáo PDF.

## Tiêu chí nghiệm thu
- [ ] Test xUnit: chốt tuần (đúng tuần, idempotent, xoá màu đổi tay), nút đánh giá lại (quyền GV/BGH/HS), bộ đếm lỗi (tính lại sau khi GV sửa lỗi), từng luật sinh đề xuất + chống trùng + ghi chú "đã đề xuất tuần trước", số bài giao/làm, nhắc quá 3 ngày (dùng `TimeProvider` giả).
- [ ] Web: nút "Đánh giá lại" (có trạng thái đang chạy, báo kết quả), dòng nhắc, bộ đếm lỗi ở chi tiết học sinh, sửa số bài khi chỉnh sửa kế hoạch tuần; bản mock cũng chạy được.
- [ ] Migration an toàn với dữ liệu demo đang có. `dotnet test`, web typecheck/lint/test, mobile tsc/test sạch.
- [ ] README backend cập nhật endpoint mới.
