# Web giáo viên

> Task cha: `.trellis/tasks/11-17-demo-mvp` — đọc `prd.md` và **`design.md`** (hợp đồng dữ liệu) của task cha trước.

## Mục tiêu

Web chạy trên laptop cho **giáo viên** và **ban giám hiệu**, dùng dữ liệu mock.

## Yêu cầu

1. **Khởi tạo** `apps/web/`: Vite + React + TypeScript, React Router, Tailwind CSS, Vitest.
2. **Đăng nhập** (mock) theo vai trò TEACHER / PRINCIPAL.
3. **Bảng theo dõi lớp** (màn hình chính), theo mẫu trong `docs/de-xuat-xep-mau-hoc-sinh.md` mục 4:
   - Đầu trang: tên lớp, sĩ số, tuần; đếm 🔴 / 🟡 / 🟢 / ⚪.
   - Danh sách tự xếp 🔴 → 🟡 → 🟢 → ⚪, mỗi dòng có điểm trung bình, mũi tên ↑→↓, **1 dòng lý do**.
   - Giáo viên **đổi màu** cho một em, bắt buộc nhập lý do; hiện nhãn "GV đã đổi".
4. **Chi tiết học sinh:** 6 kỹ năng (điểm, mũi tên từng kỹ năng), biểu đồ điểm trung bình theo tuần, danh sách bài làm có **mã và tên loại lỗi** (giáo viên được thấy).
5. **"Cần xem lại":** danh sách câu WRITE/SPEAK AI đã chấm mà giáo viên chưa xem. Giáo viên sửa **từng tiêu chí** (7/2/1) và **loại lỗi**, tổng tự làm tròn 0,5 và hiện Đạt / Đạt một phần / Chưa đạt. Câu SPEAK có `NEEDS_REVIEW` (máy nghe không rõ, K8) được làm nổi bật.
6. **Đề xuất chờ duyệt:** danh sách Proposal với [Đồng ý] / [Chỉnh sửa] / [Không áp dụng]; [Không áp dụng] có lý do bấm nhanh không bắt buộc ("Tôi sẽ dạy trực tiếp trên lớp", "Em đang ốm/nghỉ học", "Đề xuất chưa hợp lý"). Đề xuất quá 3 ngày chưa xử lý có nhãn nhắc.
7. **Ban giám hiệu:** chỉ xem (không sửa), và **không thấy đề xuất AI chưa duyệt**.
8. Logic xếp màu và xu hướng đặt ở `src/domain/`, đúng quy tắc trong `design.md` mục 3.

Ngoài phạm vi lần này: import Excel, nhập danh sách lớp, xuất PDF (làm sau).

## Tiêu chí nghiệm thu

- [ ] `npm run dev`, `npm run build`, `npm run lint`, `npm test` đều chạy sạch.
- [ ] Unit test xếp màu cho đủ 5 học sinh mẫu An/Bình/Cường/Dũng/Hoa ra **đúng màu và lý do** như bảng trong tài liệu, cộng các ca biên (đúng 50, giảm đúng 5, giảm đúng 10).
- [ ] Unit test rubric: ví dụ Bình 6,67 → 6,5, Cường 1,17 → 1.
- [ ] README ngắn trong `apps/web/`.
