# Nối app và web vào backend

> Task cha: `.trellis/tasks/11-17-demo-mvp`. Hợp đồng API: **`backend/README.md`** (endpoint, SignalR) và code trong `backend/src/Khkt.Api/Endpoints/`.

## Mục tiêu

Thay lớp `mock` bằng bản `http` thật ở cả hai app, **giữ nguyên bản mock** để vẫn demo được khi không có server. Chọn bằng biến môi trường như hiện tại (`EXPO_PUBLIC_API_MODE`, `VITE_API_MODE`) + biến URL API.

## Yêu cầu

### Chung
- Đăng nhập lưu JWT; tự đăng xuất khi 401. Lỗi ProblemDetails: hiện `detail` (tiếng Việt) cho người dùng.
- SignalR (`@microsoft/signalr`), hub `/hubs/grading`, token qua `accessTokenFactory`. Kết nối lại tự động; sau khi kết nối lại gọi `GET /api/attempts/grading-updates?ids=…` để không sót kết quả.
- Gửi `app: "MOBILE"` / `"WEB"` khi đăng nhập.

### apps/mobile
- Bản `http` cho mọi interface trong `src/api/types.ts`. Hàng đợi đồng bộ gửi qua `POST /api/attempts/batch`, coi `DUPLICATE` là đã gửi thành công.
- Câu SPEAK: gửi attempt trước, rồi upload file lên `/api/attempts/{id}/audio`; **giữ file trên máy tới khi upload thành công** (thêm vào hàng đợi), sau đó mới được xoá theo quy định.
- Nhận `gradingUpdated` qua SignalR để cập nhật màn tổng kết "Đang chấm…".
- **Đồng bộ quy tắc với web/backend** (backend đang theo web): làm tròn rubric (làm tròn 1 chữ số thập phân rồi mới làm tròn 0,5), ALS tạm theo PASS/PARTIAL/FAIL như `design.md`, điểm trung bình làm tròn số nguyên. Sửa test tương ứng.
- Không bao giờ hiển thị `errorCodes` cho học sinh.

### apps/web
- Bản `http` cho mọi interface trong `src/api/types.ts`.
- Nhận `attemptGraded` qua SignalR để làm mới danh sách "Cần xem lại" và bảng theo dõi.
- Phát file ghi âm câu nói trong "Cần xem lại" qua `GET /api/attempts/{id}/audio` (kèm token).

### Ngoài phạm vi
- Sửa backend (nếu thấy backend sai hoặc thiếu, ghi lại trong báo cáo, không tự sửa).
- Gom dữ liệu mock hai bên về một chỗ chung.

## Tiêu chí nghiệm thu
- [ ] Mỗi app: typecheck, lint, test sạch; bản mock vẫn chạy như cũ.
- [ ] Chạy backend local (DB trong bộ nhớ, bản chấm Fake) và gọi thử thật từ client: đăng nhập, tải đề, gửi bài, nhận kết quả chấm qua SignalR (mobile); bảng theo dõi, sửa điểm, duyệt đề xuất (web). Có thể kiểm bằng script node hoặc test tích hợp, không cần mở điện thoại.
- [ ] README mỗi app ghi cách trỏ vào backend.
