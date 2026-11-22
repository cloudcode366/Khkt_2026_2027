# Thiết kế

## Dữ liệu
- `UserEntity.DisabledAt` (DateTimeOffset?, nullable), migration `AddUserDisabled`. Đăng nhập user bị khoá → 401 với thông báo "Tài khoản đã bị khoá, em liên hệ giáo viên nhé." (chỉ báo sau khi mật khẩu đúng, để không lộ tài khoản tồn tại). Chỗ kiểm tra token (đang so claim `tv`) cũng từ chối user bị khoá.
- Tách `DemoSeeder`: phần câu hỏi + placement chuyển sang `ContentSeeder.EnsureContentAsync` (chạy mỗi lần khởi động, thêm theo id còn thiếu). `DemoSeeder` giữ phần còn lại. Có thể đọc chung file seed JSON, chỉ tách logic.
- Bootstrap: tạo PRINCIPAL nếu cấu hình có username + password và chưa tồn tại username đó (`MustChangePassword = true`). Không log mật khẩu.

## Sinh tên đăng nhập / mật khẩu (hàm thuần, có test)
- `UsernameGenerator.Base(fullName)`: bỏ dấu (Normalize FormD, bỏ NonSpacingMark, đ/Đ→d), tách từ; = tên (từ cuối) + chữ cái đầu các từ trước theo thứ tự, chỉ [a-z]; rỗng → `hs`. Trùng (trong DB và trong lô đang tạo) → thêm số 2, 3, …
- `TempPassword.Generate()`: 8 ký tự từ `abcdefghjkmnpqrstuvwxyz23456789`, dùng `RandomNumberGenerator`.

## API (prefix /api)
| Method | Path | Quyền | Ghi chú |
|---|---|---|---|
| GET | /classes/{id}/students | GV lớp, BGH | `[{id, fullName, username, dateOfBirth, mustChangePassword}]` |
| POST | /classes/{id}/students | GV lớp, BGH | `{students:[{fullName, dateOfBirth?}]}` → `{created:[{id, fullName, username, tempPassword}]}` |
| POST | /users/{id}/reset-password | GV (học sinh lớp mình), BGH (HS + GV) | → `{username, tempPassword}` |
| DELETE | /classes/{id}/students/{studentId} | GV lớp, BGH | khoá + gỡ khỏi lớp, 204 |
| GET | /admin/teachers | BGH | `[{id, fullName, username, mustChangePassword, classIds}]` |
| POST | /admin/teachers | BGH | `{fullName, username?}` → `{id, username, tempPassword}`; username trùng → 409 |
| POST | /classes | BGH | `{name, teacherId}` → ClassRoomDto (cập nhật `ClassIds` của GV) |
| PUT | /classes/{id} | BGH | `{name?, teacherId?}` |

- `GET /classes` của BGH đã trả mọi lớp (giữ nguyên). Validate độ dài như các endpoint khác.
- Ngày sinh: web nhận `dd/mm/yyyy`, gửi API theo đúng định dạng `DateOfBirth` đang dùng (kiểm tra định dạng hiện có trong seed).
- Bỏ học sinh bị khoá khỏi dashboard, đề xuất, job tuần (vì đã gỡ khỏi `StudentIds` của lớp — kiểm tra không còn chỗ nào đọc học sinh theo `ClassIds` của user).

## Web giáo viên (`apps/web`)
- Route `/classes/:id/students` (link từ Dashboard): bảng học sinh + "Thêm học sinh" (textarea, xem trước danh sách đã phân tích, báo dòng lỗi) + kết quả mật khẩu tạm (cảnh báo "chỉ hiện một lần") + In phiếu (`window.print` + CSS `@media print`) + Tải CSV (UTF-8 BOM cho Excel). Cấp lại mật khẩu → hiện mật khẩu mới.
- Route `/admin` cho BGH (link trong Layout khi role PRINCIPAL): giáo viên (tạo, cấp lại mật khẩu), lớp (tạo, đổi GV).
- Cập nhật `api/types.ts`, http client, **mock** (mode mock vẫn chạy).
- Địa chỉ in trên phiếu: `VITE_STUDENT_APP_URL` (trống → bỏ dòng đó).
- Xác nhận thao tác nguy hiểm (gỡ học sinh) bằng component trong trang, không dùng `window.confirm`, theo spec frontend.

## Ngoài phạm vi
Nhập Excel file, chuyển học sinh giữa lớp, xoá cứng, quên mật khẩu tự phục vụ.
