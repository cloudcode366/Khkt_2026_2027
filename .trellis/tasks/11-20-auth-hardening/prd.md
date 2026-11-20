# Siết bảo mật đăng nhập và giới hạn dữ liệu

> Task cha: `.trellis/tasks/11-17-demo-mvp`. Nguồn: kết quả rà soát chất lượng ngày 20/11/2026. Hợp đồng API: `backend/README.md`.

## Bối cảnh

Mật khẩu ban đầu của học sinh là `123456` (theo ngày sinh/seed). Học sinh cả lớp thường dùng chung một mạng trường (cùng IP public sau NAT), API nằm sau Cloudflare + Traefik.

Quyết định đã chốt: đáp án MCQ/ORDER **vẫn** gửi xuống máy học sinh để chấm offline (chấp nhận rủi ro cho bản đi thi) — không đổi phần này.

## Yêu cầu

### 1. Giới hạn đăng nhập sai
- Theo **tài khoản**: sai 5 lần liên tiếp → khoá đăng nhập tài khoản đó 5 phút (trả 429 kèm thông báo tiếng Việt, ví dụ "Sai mật khẩu nhiều lần. Em thử lại sau 5 phút nhé."). Đăng nhập đúng thì đặt lại bộ đếm.
- Theo **IP**: giới hạn rộng (ví dụ 60 lần/phút) vì cả lớp chung IP; lấy IP thật sau proxy (ForwardedHeaders đã bật; Cloudflare gửi `CF-Connecting-IP`).
- Lưu trong bộ nhớ là đủ (1 instance). Không lộ việc tài khoản có tồn tại hay không.

### 2. Bắt buộc đổi mật khẩu lần đầu ở server (K13)
- Tài khoản `mustChangePassword = true`: mọi endpoint (kể cả hub SignalR) trả 403 với `detail` tiếng Việt rõ ràng, **trừ** đăng nhập, `GET /api/auth/me`, `POST /api/auth/change-password`.
- Kiểm tra qua claim trong JWT hoặc tra DB — chọn cách đơn giản, đúng.

### 3. Thu hồi token khi đổi mật khẩu
- Đổi mật khẩu → mọi token cũ của tài khoản đó hết hiệu lực (ví dụ cột `TokenVersion`/`PasswordChangedAt` + claim, kiểm trong `OnTokenValidated`). Cần EF migration cho Postgres.
- `change-password` trả token mới (nếu hiện chưa trả) và **cập nhật client** mobile + web để dùng token mới ngay, không bị đăng xuất sau khi đổi.

### 4. Giới hạn độ dài dữ liệu
- `answer.text`: tối đa 5.000 ký tự — server **cắt bớt** khi lưu (không từ chối bài, tránh mất bài làm offline).
- Ghi chú/nhập liệu của giáo viên (lý do đổi màu, `editedBody`, `rejectReason`, …): giới hạn hợp lý (ví dụ 2.000 ký tự), vượt thì 400 với `detail` tiếng Việt. Web hiện bộ đếm hoặc `maxLength` tương ứng.

### 5. Kiểm nội dung file ghi âm
- Ngoài đuôi file và kích thước, kiểm "magic bytes" khớp với định dạng cho phép (m4a/mp4, mp3, wav, webm, aac, ogg, 3gp, caf). Không khớp → 400.

## Tiêu chí nghiệm thu
- [ ] Test xUnit cho từng mục 1–5 (đặc biệt: khoá sau 5 lần sai, mở lại sau 5 phút với `TimeProvider` giả; token cũ bị từ chối sau đổi mật khẩu; tài khoản chưa đổi mật khẩu bị 403).
- [ ] `dotnet build` + `dotnet test`; mobile `tsc` + lint + test; web typecheck + lint + test đều sạch.
- [ ] Migration chạy được trên Postgres (DB demo hiện có dữ liệu — migration không làm mất dữ liệu).
- [ ] README backend cập nhật.
