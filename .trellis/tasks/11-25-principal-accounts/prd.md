# Tạo tài khoản BGH trên web

## Bối cảnh
Hiện tài khoản ban giám hiệu (BGH) chỉ được tạo qua biến môi trường `Bootstrap__PrincipalUsername/Password/FullName` lúc khởi động server (`Seed/PrincipalBootstrap.cs`). Muốn thêm BGH phải sửa env và restart container. Web chỉ cho BGH tạo giáo viên và lớp.

## Mục tiêu
BGH đang đăng nhập tạo được tài khoản BGH khác ngay trên trang Quản trị web, không cần đụng server.

## Yêu cầu
- R1. Endpoint `GET /api/admin/principals`: danh sách BGH đang hoạt động (`id, fullName, username, mustChangePassword`). Chỉ BGH.
- R2. Endpoint `POST /api/admin/principals`: `{ fullName, username? }` → `{ id, fullName, username, tempPassword }`. Quy tắc giống `POST /api/admin/teachers` (username tuỳ chọn 3–32 ký tự `a-z0-9._-`, trống thì tự sinh; trùng → 409; mật khẩu tạm chỉ trả một lần, không log; `mustChangePassword = true`). Chỉ BGH.
- R3. BGH mới có `ClassIds` = mọi lớp hiện có (lớp tạo sau vẫn tự thêm như hiện nay).
- R4. `POST /api/users/{id}/reset-password`: BGH cấp lại mật khẩu được cho BGH khác (không cho chính mình qua đường này — tự đổi qua đổi mật khẩu).
- R5. Web: trang Quản trị có mục "Ban giám hiệu": danh sách + nút thêm + cấp lại mật khẩu, hiện mật khẩu tạm một lần (tái dùng UI tạo giáo viên/phiếu in nếu có).
- R6. Giữ nguyên `PrincipalBootstrap` để tạo BGH đầu tiên.

## Ngoài phạm vi (đã chốt 2026-11-25)
- Khoá/gỡ tài khoản BGH: không làm ở task này (tránh BGH khoá nhầm nhau hoặc khoá hết BGH).

## Tiêu chí chấp nhận
- [x] BGH tạo được BGH mới trên web, nhận mật khẩu tạm; BGH mới đăng nhập web, bị bắt đổi mật khẩu, thấy mọi lớp.
- [x] Giáo viên / học sinh gọi 2 endpoint mới → 403.
- [x] Trùng username → 409, thông báo tiếng Việt.
- [x] Test backend (xUnit) cho tạo/list/reset BGH; test web (mock API) cho mục Ban giám hiệu.
- [x] Cập nhật `backend/README.md` (bảng endpoint) và tài liệu hướng dẫn web giáo viên (phần BGH).
