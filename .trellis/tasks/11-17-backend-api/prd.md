# Backend API (.NET + SignalR)

> Task cha: `.trellis/tasks/11-17-demo-mvp`. Đọc `prd.md` và **`design.md`** (hợp đồng dữ liệu) của task cha trước.

## Mục tiêu

Backend thật cho app học sinh và web giáo viên, thay lớp mock. Chạy bằng Docker trên server có sẵn (Ubuntu, 2 vCPU / 3,8 GB, Traefik + Cloudflare Tunnel). **Không dùng bất kỳ tài nguyên nào của dự án `khkt-history` trên server.**

## Nguồn hợp đồng API

- Kiểu dữ liệu: `design.md` mục 2 của task cha.
- Các interface phía client mà backend phải phục vụ: `apps/mobile/src/api/types.ts`, `apps/web/src/api/types.ts` (đọc kèm bản mock để hiểu hành vi mong đợi: `apps/mobile/src/api/mock.ts`, `apps/web/src/api/mock/index.ts`).
- Dữ liệu seed: `apps/mobile/src/mock/seed.ts` (câu hỏi, học sinh) và `apps/web/src/api/mock/seed.ts` (điểm tuần, bài chờ xem, đề xuất). Khi hai bên lệch nhau, **lấy bộ câu hỏi của mobile**, lấy điểm tuần, bài chờ xem, đề xuất của web.

## Yêu cầu (theo thứ tự ưu tiên)

1. **Khởi tạo** `backend/`: .NET 10, ASP.NET Core, EF Core + Npgsql (PostgreSQL), SignalR, xUnit. Cấu trúc gọn (một project API + một project test là đủ). Mã API trả JSON camelCase khớp kiểu TS.
2. **Xác thực:** đăng nhập username/mật khẩu (băm bằng `PasswordHasher` của ASP.NET Identity hoặc tương đương), JWT. Ba vai trò STUDENT / TEACHER / PRINCIPAL. Đổi mật khẩu lần đầu (K13). **Kiểm tra quyền ở server** cho mọi endpoint (ban giám hiệu chỉ đọc, không thấy đề xuất PENDING/REJECTED).
3. **Học sinh:** tải gói đề đánh giá đầu vào; nhận bài làm theo lô (idempotent theo `attempt.id`, gửi lại không tạo trùng); hồ sơ năng lực.
4. **Chấm câu WRITE/SPEAK chạy nền** (hàng đợi trong process, ví dụ `Channel` + `BackgroundService`), xong thì **đẩy kết quả qua SignalR** cho đúng học sinh (K16).
   - Interface `IAnswerGrader`; bản thật dùng **Claude Haiku 5.5** (`claude-haiku-5-5`) qua **SDK chính thức của Anthropic cho C#**. Đọc tài liệu SDK trước khi viết: `C:\Users\Wiramin\AppData\Local\Temp\claude\bundled-skills\2.1.326\f681912433fb856392e1a2565a7b27f8\claude-api\csharp\claude-api\README.md` (và `tool-use.md` cùng thư mục cho structured output). Không đoán tên API của SDK.
   - Đầu ra JSON theo schema (structured output): điểm 3 tiêu chí theo `docs/de-xuat-tieu-chi-cham.md`, mã lỗi, lý do ngắn. Server **tự tính lại tổng và làm tròn 0,5**, kiểm tra thang điểm; kết quả sai thang thì đánh dấu `NEEDS_REVIEW`.
   - **An toàn trẻ em:** không gửi tên, username, id học sinh lên API; system prompt nêu rõ đối tượng là học sinh 12–13 tuổi, giọng nhận xét tích cực, không chê bai.
   - Interface `ITranscriber`; bản thật gọi OpenAI `gpt-4o-mini-transcribe` (HTTP, ngôn ngữ `vi`). Nếu kết quả rỗng/quá ngắn/độ tin cậy thấp thì **không chấm**, đặt `NEEDS_REVIEW` (K8).
   - Có bản **Fake** cho cả hai interface, tự dùng khi thiếu API key, để chạy local và test không tốn tiền.
   - Lưu kết quả theo hash nội dung câu trả lời + câu hỏi để chấm lại cùng bài ra cùng điểm (K6).
5. **Giáo viên:** bảng theo dõi lớp (màu, lý do, xu hướng — **chép đúng logic** từ `apps/web/src/domain/status.ts`, có test cho 5 học sinh mẫu), chi tiết học sinh, danh sách cần xem lại, sửa rubric/loại lỗi (validate như `buildRubric` của web), đổi màu kèm lý do, duyệt đề xuất (Đồng ý / Chỉnh sửa / Không áp dụng; chỉ xử lý được khi còn PENDING).
6. **Ghi âm:** nhận file bản được chọn, lưu vào volume, **tự xoá sau 30 ngày** (job nền chạy hằng ngày).
7. **Triển khai:** `Dockerfile` và `docker-compose.yml` gồm API + **Postgres riêng** (volume riêng, tên container có tiền tố `khkt2627-`), label Traefik với domain lấy từ biến môi trường (chưa có domain thật). `.env.example` liệt kê `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `JWT_SIGNING_KEY`, chuỗi kết nối, domain. Không commit bí mật.
8. **Seed** dữ liệu demo khi DB trống (bật bằng cấu hình).

Ngoài phạm vi lần này: nối `http` client ở app và web (task sau), import Excel, xuất PDF, công thức ALS thật (K4, giữ `SkillScorer` tạm như design.md).

## Tiêu chí nghiệm thu

- [ ] `dotnet build` và `dotnet test` sạch; test gồm: xếp màu 5 học sinh mẫu + ca biên, rubric làm tròn, quyền theo vai trò, nhận bài trùng id không tạo trùng, pipeline chấm với bản Fake (bài vào hàng đợi → có điểm → sự kiện SignalR được phát).
- [ ] `docker compose config` hợp lệ. Không cần chạy Docker thật.
- [ ] README trong `backend/`: cách chạy local, biến môi trường, danh sách endpoint.
