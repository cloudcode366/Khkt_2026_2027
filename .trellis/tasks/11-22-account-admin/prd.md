# Quản lý lớp và tài khoản

## Bối cảnh
Hiện mọi tài khoản, lớp và **cả ngân hàng câu hỏi + bài đánh giá đầu vào** chỉ được nạp từ dữ liệu demo (`DemoSeeder`, khi `Seed:Enabled`). Muốn dùng thật cho một lớp thì phải tạo được tài khoản thật và có câu hỏi mà không cần dữ liệu demo.

## Phân quyền (diễn giải của dev, chờ khách xác nhận)
- **BGH (PRINCIPAL)**: tạo tài khoản giáo viên, tạo lớp và gán giáo viên, cấp lại mật khẩu cho giáo viên.
- **Giáo viên (TEACHER)**: quản lý học sinh **lớp mình**: thêm hàng loạt, cấp lại mật khẩu, gỡ (khoá) học sinh khỏi lớp. BGH cũng làm được mọi việc này.
- Tài khoản BGH đầu tiên tạo từ cấu hình server (`Bootstrap:PrincipalUsername`, `Bootstrap:PrincipalPassword`, `Bootstrap:PrincipalFullName`), chỉ tạo khi chưa có username đó; bắt đổi mật khẩu lần đầu.

## Yêu cầu
1. **Nội dung tách khỏi demo**: câu hỏi và bài đánh giá đầu vào luôn được nạp (thêm cái còn thiếu theo id, không ghi đè cái đã có) dù tắt dữ liệu demo. Dữ liệu demo (tài khoản, lớp, bài làm, đề xuất mẫu) vẫn chỉ nạp khi `Seed:Enabled` và DB chưa có user.
2. **Thêm học sinh hàng loạt**: giáo viên dán danh sách, mỗi dòng `Họ và tên` hoặc `Họ và tên; dd/mm/yyyy` (chấp nhận cả dấu tab — dán từ Excel). Hệ thống tự sinh tên đăng nhập (không dấu, chữ thường, duy nhất toàn hệ thống, ví dụ `Nguyễn Văn An` → `annv`, trùng thì `annv2`…) và mật khẩu tạm (8 ký tự, bỏ ký tự dễ nhầm 0/O/1/l/I). Học sinh mới `mustChangePassword = true`.
   - Mật khẩu tạm **chỉ trả về một lần** trong phản hồi, không ghi log, không lưu dạng rõ.
   - Web hiện bảng kết quả (họ tên, tên đăng nhập, mật khẩu tạm) với nút **In phiếu** (mỗi học sinh một phiếu cắt được: tên app, địa chỉ web học sinh, tên đăng nhập, mật khẩu) và **Tải CSV**.
   - Giới hạn: tối đa 60 học sinh mỗi lần, họ tên 2–80 ký tự.
3. **Cấp lại mật khẩu** (GV lớp/BGH cho học sinh; BGH cho GV): sinh mật khẩu tạm mới, `mustChangePassword = true`, tăng `TokenVersion` (đăng xuất mọi phiên cũ), mở khoá đăng nhập sai nếu đang bị khoá.
4. **Gỡ học sinh khỏi lớp**: đánh dấu tài khoản bị khoá (`DisabledAt`), bỏ khỏi danh sách lớp; bài làm cũ giữ nguyên. Tài khoản bị khoá không đăng nhập được và token cũ bị từ chối. Không xoá cứng.
5. **BGH**: trang quản trị liệt kê giáo viên và lớp; tạo giáo viên (họ tên, tên đăng nhập tuỳ chọn → trả mật khẩu tạm một lần); tạo lớp (tên, giáo viên); đổi giáo viên của lớp.
6. Giáo viên có trang "Học sinh của lớp" (danh sách, ngày sinh, đã đổi mật khẩu chưa, cấp lại mật khẩu, gỡ khỏi lớp, thêm học sinh).
7. Sửa test e2e web (`apps/web/src/api/http/http.e2e.test.ts`) đang hỏng vì học sinh seed bị bắt đổi mật khẩu (K13).

## Tiêu chí chấp nhận
- Tắt `Seed:Enabled` trên DB trống: có câu hỏi + bài đầu vào; BGH bootstrap đăng nhập → đổi mật khẩu → tạo GV + lớp → GV thêm học sinh → học sinh đăng nhập, đổi mật khẩu, làm bài đầu vào được.
- Quyền: GV không thao tác được lớp khác (403); học sinh không gọi được API quản trị.
- Test backend cho sinh username (bỏ dấu, đ→d, trùng), mật khẩu, quyền, khoá tài khoản; test web cho phân tích danh sách dán vào.
- `dotnet build && dotnet test`; `apps/web`: `npm run typecheck && npm run lint && npm test` qua.
