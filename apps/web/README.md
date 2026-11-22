# Web giáo viên và ban giám hiệu (demo)

Vite + React + TypeScript + React Router + Tailwind CSS + Vitest. Mặc định chạy bằng **dữ liệu giả lập (mock)** trong bộ nhớ (tải lại trang thì dữ liệu về như cũ); đặt `VITE_API_MODE=http` để gọi backend thật (`backend/`).

## Chạy

```bash
cd apps/web
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck (tsc -b) + build
npm run lint       # oxlint
npm test           # vitest run
```

Tài khoản demo (mật khẩu `123456`):

| Tài khoản | Vai trò |
|---|---|
| `gv.lan` | Giáo viên Nguyễn Thị Lan, lớp 7A: xem, đổi màu, sửa điểm, duyệt đề xuất |
| `bgh.hung` | Ban giám hiệu: chỉ xem, chỉ thấy đề xuất đã duyệt |

## Màn hình

- Tài khoản có nhiều lớp: ô **Chọn lớp** trên thanh tiêu đề (ẩn khi chỉ có một lớp) đổi lớp cho bảng theo dõi, cần xem lại, đề xuất và học sinh của lớp; lựa chọn được nhớ trong `localStorage` (`teacher-web.classId`).
- `/lop`: bảng theo dõi lớp. Đếm 🔴🟡🟢⚪, danh sách sắp 🔴 → 🟡 → 🟢 → ⚪, giáo viên đổi màu kèm lý do bắt buộc.
- `/hoc-sinh/:id`: 6 kỹ năng kèm mũi tên, biểu đồ điểm trung bình theo tuần, bài làm kèm mã và tên loại lỗi.
- `/can-xem-lai` (chỉ giáo viên): sửa từng tiêu chí 7/2/1 và loại lỗi. Câu nói máy nghe không rõ được tô nổi.
- `/de-xuat`: [Đồng ý] / [Chỉnh sửa] / [Không áp dụng]. Đề xuất chưa xử lý từ 3 ngày trở lên có nhãn nhắc.
- `/lop/:classId/hoc-sinh` (giáo viên của lớp, ban giám hiệu; nút "Học sinh của lớp" trên bảng theo dõi): danh sách tài khoản học sinh, **thêm hàng loạt** bằng cách dán danh sách (`Họ và tên` hoặc `Họ và tên; dd/mm/yyyy`, dán từ Excel được; có xem trước và báo dòng lỗi), cấp lại mật khẩu, gỡ khỏi lớp (khoá tài khoản, có hộp xác nhận). Mật khẩu tạm chỉ hiện một lần: **In phiếu** (mỗi em một phiếu cắt được) và **Tải CSV** (UTF-8 có BOM cho Excel).
- `/quan-tri` (chỉ ban giám hiệu): tạo giáo viên (tên đăng nhập tuỳ chọn), cấp lại mật khẩu giáo viên, tạo lớp, đổi tên lớp, đổi giáo viên phụ trách.

## Cấu trúc

```
src/
  domain/   kiểu dữ liệu chung (types.ts chép từ design.md), xếp màu (status.ts), rubric, ALS tạm (skillScorer.ts) và unit test
  api/      interface (types.ts), chọn bản cài đặt (index.ts), mock/ (seed.ts chứa toàn bộ dữ liệu giả lập),
            http/ (gọi REST + SignalR của backend)
  auth/     đăng nhập (context)
  pages/    các màn hình
  components/
```

## Trỏ vào backend

Tạo `apps/web/.env.local` (xem `.env.example`):

```bash
VITE_API_MODE=http                 # mock (mặc định) | http
VITE_API_URL=http://localhost:5047 # địa chỉ backend, mặc định http://localhost:5047
VITE_STUDENT_APP_URL=              # địa chỉ app học sinh in trên phiếu tài khoản (trống → không in dòng này)
```

Chạy backend (`cd backend/src/Khkt.Api && dotnet run`, DB trong bộ nhớ + dữ liệu demo) rồi `npm run dev`. Khi deploy backend riêng, nhớ thêm origin của web vào `CORS_ORIGINS` của backend.

Bản http:

- Đăng nhập gửi `app: "WEB"` (tài khoản học sinh bị chặn), lưu JWT trong `sessionStorage` (`teacher-web.session`). Server trả 401 → tự đăng xuất, về trang đăng nhập.
- Lỗi hiển thị câu `detail` (tiếng Việt) trong ProblemDetails của server.
- SignalR `/hubs/grading`: nhận `attemptGraded` → "Cần xem lại" và bảng theo dõi tự tải lại; kết nối lại cũng tải lại để không sót.
- "Nghe ghi âm" trong "Cần xem lại" tải `GET /api/attempts/{id}/audio` kèm token rồi phát trên trình duyệt.

Kiểm tra bản http với backend thật (test bị bỏ qua nếu không có `API_E2E_URL`; test sửa dữ liệu nên khởi động lại backend trước mỗi lần chạy):

```bash
cd backend/src/Khkt.Api && ASPNETCORE_URLS=http://localhost:5102 dotnet run   # cửa sổ khác
cd apps/web && API_E2E_URL=http://localhost:5102 npx vitest run src/api/http
```
