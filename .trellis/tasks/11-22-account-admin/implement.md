# Kế hoạch
1. Backend: hàm thuần `UsernameGenerator`, `TempPassword` + test.
2. `DisabledAt` + migration `AddUserDisabled`; chặn ở login và kiểm tra token; test.
3. Tách `ContentSeeder` (luôn chạy) khỏi `DemoSeeder`; bootstrap BGH từ cấu hình; test (DB trống, seed tắt → có câu hỏi).
4. Service + endpoint quản lý (bảng trong design), kiểm tra quyền; test 403.
5. Web: types/http/mock, trang học sinh của lớp, trang quản trị BGH, in phiếu, CSV, link điều hướng; test phân tích danh sách dán.
6. Sửa `apps/web/src/api/http/http.e2e.test.ts` (đổi mật khẩu trước, hoặc dùng tài khoản không bị bắt đổi).
7. Kiểm tra: `cd backend && dotnet build Khkt.sln && dotnet test`; `cd apps/web && npm run typecheck && npm run lint && npm test`.

Không sửa `backend/docker-compose.yml` / `backend/.env.example` (phiên chính sửa); không đụng `apps/mobile` (task khác đang sửa).
Quay lui: migration chỉ thêm cột nullable.
