# Backend KHKT 2026–2027 (ASP.NET Core 10 + SignalR)

API cho app học sinh (`apps/mobile`) và web giáo viên (`apps/web`). Hợp đồng dữ liệu: `.trellis/tasks/11-17-demo-mvp/design.md`.

```
backend/
  Khkt.sln
  src/Khkt.Api/
    Program.cs              cấu hình DI, JWT, CORS, SignalR, chọn bộ chấm thật/Fake
    Domain/                 kiểu dữ liệu (khớp TS), Rubric, StatusRules (xếp màu), SkillScorer (ALS tạm), ObjectiveGrading
    Data/                   EF Core (Postgres; InMemory khi test), Migrations/
    Endpoints/              REST API (ApiEndpoints.cs) + service nghiệp vụ
    Grading/                hàng đợi chấm nền, Claude/OpenAI và bản Fake
    Realtime/GradingHub.cs  SignalR
    Audio/                  lưu ghi âm + job xoá sau 30 ngày
    Seed/                   seed.json + DemoSeeder
  tests/Khkt.Api.Tests/     xUnit (domain + tích hợp qua WebApplicationFactory)
  tools/seed-dump/          sinh lại seed.json từ seed TS của 2 app
```

## Chạy local

Cần .NET SDK 10.

```bash
cd backend
dotnet test                                   # 76 test, không gọi mạng ngoài
cd src/Khkt.Api
dotnet run                                    # http://localhost:5047, DB trong bộ nhớ + dữ liệu demo
```

- Không đặt `ConnectionStrings__Default` → dùng DB trong bộ nhớ (mất khi tắt). Có chuỗi kết nối → Postgres, tự chạy migration khi khởi động.
- Môi trường Development tự nạp dữ liệu demo (`Seed:Enabled=true`) và tự sinh khoá JWT tạm nếu thiếu `JWT_SIGNING_KEY`.
- **Mặc định luôn chấm bằng bản Fake**, kể cả khi máy có sẵn `ANTHROPIC_API_KEY`. Muốn gọi AI thật: `Grading__UseRealAi=true` và có khoá.
- Chạy với Postgres local:
  ```bash
  docker run -d --rm --name khkt2627-dev-db -e POSTGRES_USER=khkt2627 -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=khkt2627 -p 55432:5432 postgres:17-alpine
  ConnectionStrings__Default="Host=localhost;Port=55432;Database=khkt2627;Username=khkt2627;Password=dev" dotnet run
  ```

Tài khoản demo (mật khẩu `123456`): giáo viên `gv.lan`, ban giám hiệu `bgh.hung`, học sinh `an.150313`, `binh.220713`, `cuong.090113`, `dung.301113`, `hoa.040513` (chưa làm bài đầu vào)...

## Triển khai (Docker)

```bash
cd backend
cp .env.example .env        # điền POSTGRES_PASSWORD, JWT_SIGNING_KEY, API_DOMAIN, TRAEFIK_NETWORK...
docker compose config -q    # kiểm tra (báo lỗi nếu thiếu POSTGRES_PASSWORD / JWT_SIGNING_KEY — cố ý)
docker compose up -d --build
```

Container `khkt2627-api` + `khkt2627-db` (Postgres riêng), volume `khkt2627-pgdata`, `khkt2627-audio`. API vào mạng Traefik có sẵn (`TRAEFIK_NETWORK`, external), router theo `Host(${API_DOMAIN})`, cổng 8080.

## Biến môi trường

| Biến | Ý nghĩa |
|---|---|
| `ConnectionStrings__Default` | Chuỗi kết nối Postgres (compose tự ghép từ `POSTGRES_*`) |
| `JWT_SIGNING_KEY` | Khoá ký JWT ≥ 32 ký tự. Bắt buộc ở Production |
| `ANTHROPIC_API_KEY` | Khoá Claude; chỉ dùng khi `Grading__UseRealAi=true` (chấm bằng `claude-haiku-5-5`) |
| `OPENAI_API_KEY` | Khoá OpenAI; chỉ dùng khi `Grading__UseRealAi=true` (`gpt-4o-mini-transcribe`) |
| `CORS_ORIGINS` | Origin web được phép, cách nhau dấu phẩy (trống: Dev cho mọi origin, Production chặn) |
| `Seed__Enabled` (`SEED_DEMO` trong compose) | Nạp dữ liệu demo khi DB trống |
| `Demo__CurrentWeek` (`DEMO_CURRENT_WEEK`) | Ghim "tuần hiện tại" (yyyy-MM-dd, thứ Hai). Trống = theo ngày thật (giờ VN) |
| `Grading__UseRealAi` (`USE_REAL_AI`) | Mặc định `false` = luôn dùng bản Fake. `true` + có khoá = gọi AI thật (tốn tiền) |
| `Grading__MaxTries`, `Grading__RetryDelayMs` | Số lần thử chấm khi lỗi mạng/API trước khi chuyển `NEEDS_REVIEW` |
| `Grading__MinTranscriptWords`, `Grading__MinTranscriptConfidence` | Ngưỡng K8: bản chuyển giọng nói ngắn / kém tin cậy → không chấm |
| `Grading__AudioWaitTimeout` | Thời gian chờ file ghi âm của bài SPEAK (mặc định `01:00:00`). Quá hạn → `NEEDS_REVIEW` |
| `Grading__AudioWaitCheckInterval`, `Grading__AudioWaitEnabled` | Chu kỳ quét (mặc định `00:05:00`) / bật-tắt job chờ ghi âm |
| `Audio__Root` | Thư mục lưu ghi âm (Docker: `/data/audio`) |
| `Auth__MaxFailedLogins`, `Auth__LockoutMinutes` | Sai mật khẩu liên tiếp bao nhiêu lần thì khoá tài khoản bao lâu (mặc định 5 lần / 5 phút) |
| `Auth__IpLoginsPerMinute` | Số lượt đăng nhập tối đa mỗi phút từ một IP (mặc định 60; rộng vì cả lớp chung IP mạng trường) |

## API

Mọi endpoint (trừ `/health`, `/api/auth/login`) cần header `Authorization: Bearer <token>`. JSON camelCase, enum là chuỗi đúng như TS (`"NO_DATA"`, `"A1"`...), trường optional không có thì bị bỏ. Lỗi trả `application/problem+json`, câu thông báo tiếng Việt ở `detail`; mã: 400 dữ liệu sai, 401 chưa đăng nhập / sai mật khẩu / token đã bị thu hồi, 403 không có quyền hoặc chưa đổi mật khẩu lần đầu, 404, 409 xung đột (đề xuất đã xử lý), 429 đăng nhập sai quá nhiều lần.

### Xác thực

| Method | Đường dẫn | Body / kết quả | Ai |
|---|---|---|---|
| POST | `/api/auth/login` | `{ username, password, app?: "MOBILE"\|"WEB" }` → `{ token, expiresAt, user }`. `app` giới hạn vai trò: MOBILE chỉ học sinh, WEB chỉ GV/BGH (403 kèm câu báo) | mọi người |
| POST | `/api/auth/change-password` | `{ oldPassword, newPassword }` (≥ 6 ký tự) → `{ token, expiresAt, user }` (`mustChangePassword: false`). **Thu hồi mọi token cũ** — client dùng ngay token mới | đã đăng nhập |
| GET | `/api/auth/me` | → `User` | đã đăng nhập |
| GET | `/api/users/{id}` | → `User` (404 nếu không có) | chính mình, GV/BGH của lớp |

Bảo mật đăng nhập (giữ trong bộ nhớ, 1 instance):
- **Khoá theo tài khoản**: sai mật khẩu 5 lần liên tiếp → lần thứ 5 và mọi lần đăng nhập trong 5 phút sau (kể cả đúng mật khẩu) trả **429** "Sai mật khẩu nhiều lần. Em thử lại sau 5 phút nhé." Đăng nhập đúng thì đặt lại bộ đếm. Tên đăng nhập không tồn tại cũng được đếm y hệt nên phản hồi không lộ tài khoản có hay không.
- **Giới hạn theo IP**: tối đa 60 lượt đăng nhập/phút/IP → 429. IP lấy từ `CF-Connecting-IP` (Cloudflare), nếu không có thì `RemoteIpAddress` sau ForwardedHeaders (Traefik).
- **Bắt buộc đổi mật khẩu lần đầu (K13)**: tài khoản `mustChangePassword = true` chỉ dùng được `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/change-password`; mọi endpoint khác và hub SignalR trả **403** "Bạn cần đổi mật khẩu lần đầu trước khi tiếp tục sử dụng." (tra DB mỗi request, không phụ thuộc claim).
- **Thu hồi token**: JWT mang claim `tv` = `users.TokenVersion`; mỗi request kiểm khớp DB (`OnTokenValidated`). Đổi mật khẩu tăng `TokenVersion` → mọi token cũ (mọi máy) nhận **401**; `change-password` trả token mới, client phải dùng ngay. Token cấp trước khi có claim `tv` coi như phiên bản 0. Kết nối SignalR đang mở không bị cắt, nhưng lần kết nối lại phải dùng token mới.

### Học sinh (`apps/mobile/src/api/types.ts`)

| Method | Đường dẫn | Ghi chú |
|---|---|---|
| GET | `/api/assessments/placement` | → `Assessment { id, title, questions: Question[] }` (đủ đáp án MCQ/ORDER để app chấm offline; với học sinh bỏ `keyPoints`, `sampleAnswer`, `graderNote` của câu viết/nói) |
| POST | `/api/attempts` | Body `Attempt` → `{ id, status: "ACCEPTED"\|"DUPLICATE", gradingStatus }`. 400 nếu bị từ chối |
| POST | `/api/attempts/batch` | `{ attempts: Attempt[] }` (≤ 200) → `{ results: [{ id, status: "ACCEPTED"\|"DUPLICATE"\|"REJECTED", gradingStatus?, error? }] }` |
| POST | `/api/attempts/{id}/audio` | multipart, field `file` (m4a/mp3/wav/webm/aac/ogg/3gp/caf, ≤ 15 MB). Server kiểm cả **magic bytes**: nội dung không phải định dạng âm thanh nào kể trên → 400; đuôi lệch nhưng nội dung hợp lệ (ví dụ WAV đặt tên .m4a) → nhận, lưu theo định dạng thật. Gửi **sau** khi đã gửi attempt SPEAK → `{ id, gradingStatus }`. Gửi lại thì bỏ qua |
| GET | `/api/attempts/grading-updates?ids=a,b,c` | → `GradingUpdate[]` (chỉ bài đã có kết quả). Đường dự phòng khi mất SignalR |
| GET | `/api/students/{id}/snapshots/latest` | → `WeeklySnapshot` hoặc `null` |

Quy tắc nhận bài:
- **Không bao giờ gửi `errorCodes` cho học sinh** (batch, upload ghi âm, `grading-updates`, SignalR). Chỉ endpoint giáo viên/BGH có mã lỗi.
- `answer.text` dài quá **5.000 ký tự** thì server **cắt bớt** khi lưu (không từ chối, tránh mất bài làm offline).
- **Idempotent theo `attempt.id`**: gửi lại → `DUPLICATE`, không tạo bản mới, không đổi dữ liệu. `studentId` phải là người đang đăng nhập.
- Server **chấm lại MCQ/ORDER** bằng cùng quy tắc với app (D1, D2, mã lỗi đáp án), lưu `gradingStatus: LOCAL`.
- WRITE bỏ trống / SPEAK không có ghi âm → D1, 0 điểm, `LOCAL`. WRITE có chữ → `PENDING`, vào hàng đợi chấm ngay. SPEAK → `PENDING`, chấm khi file ghi âm tới. Quá `Grading:AudioWaitTimeout` (tính từ lúc server nhận bài) mà file chưa tới → `NEEDS_REVIEW` với ghi chú "Không nhận được file ghi âm", phát `gradingUpdated`/`attemptGraded`. File tới muộn khi giáo viên chưa sửa điểm → vẫn nhận và chấm lại. `audioUri` từ máy bị bỏ, thay bằng `/api/attempts/{id}/audio`.
- Học sinh chưa có điểm tuần nào (ví dụ Hoa): mỗi khi có bài được chấm, server tính hồ sơ năng lực tuần hiện tại bằng ALS tạm. Điểm tuần đã có không bị ghi đè (màu chỉ đổi theo tuần).

### Giáo viên / Ban giám hiệu (`apps/web/src/api/types.ts`)

| Method | Đường dẫn | Ghi chú | Ai |
|---|---|---|---|
| GET | `/api/classes` | → `ClassRoom[]` của người dùng | GV, BGH |
| GET | `/api/classes/{id}/dashboard` | → `ClassDashboard { classRoom, weekStart, weekNumber, rows: [{ student, status }] }`, đã xếp 🔴→🟡→🟢→⚪ | GV, BGH của lớp |
| GET | `/api/students/{id}/detail` | → `StudentDetail` | GV, BGH của lớp |
| PUT | `/api/students/{id}/status-override` | `{ color, reason }` (lý do bắt buộc, ≤ 500 ký tự) → 204. Giữ tới hết tuần | GV của lớp |
| DELETE | `/api/students/{id}/status-override` | → 204 | GV của lớp |
| GET | `/api/classes/{id}/reviews` | → `ReviewItem[]` (bài GRADED / NEEDS_REVIEW chưa xem, NEEDS_REVIEW lên đầu, cũ trước) | GV |
| PUT | `/api/attempts/{id}/review` | `{ rubric: { content, focus, expression }, errorCodes }` → `Attempt` (`TEACHER_EDITED`, tổng tự tính lại). 400 nếu focus ∉ {0,1,2} hoặc expression ∉ {0,0.5,1} | GV của lớp |
| GET | `/api/attempts/{id}/audio` | Nghe ghi âm (hỗ trợ Range). 404 khi đã quá 30 ngày | GV/BGH của lớp, chính học sinh |
| GET | `/api/classes/{id}/proposals` | → `Proposal[]`; BGH chỉ nhận ACCEPTED/EDITED | GV, BGH |
| POST | `/api/proposals/{id}/decision` | `{ decision: "ACCEPTED" }` \| `{ decision: "EDITED", editedBody }` \| `{ decision: "REJECTED", rejectReason? }` → `Proposal`. `editedBody`/`rejectReason` ≤ 2.000 ký tự (vượt → 400). 409 nếu không còn PENDING | GV |

`Attempt` trả cho giáo viên có thêm trường mở rộng `gradingNotes?: { content?, focus?, expression?, summary? }` (lý do ngắn của AI). Client TS bỏ qua được.

## SignalR

- Hub: `/hubs/grading`. Token: `accessTokenFactory` (gửi qua query `access_token`). JSON camelCase như REST.
- Server chỉ đẩy xuống, client không cần gọi method nào.

| Sự kiện | Ai nhận | Payload |
|---|---|---|
| `gradingUpdated` | Học sinh chủ bài (theo user id) | `GradingUpdate { id, rubric?, result?, gradingStatus }` (không có `errorCodes`: mã lỗi chỉ giáo viên thấy) — khi chấm xong (GRADED / NEEDS_REVIEW) và khi GV sửa điểm (TEACHER_EDITED) |
| `attemptGraded` | GV/BGH của lớp (nhóm `class:{classId}`, tự vào khi kết nối) | `{ attemptId, studentId, questionId, gradingStatus }` — để làm mới mục "Cần xem lại" |

Ví dụ (`@microsoft/signalr`):

```ts
const conn = new HubConnectionBuilder()
  .withUrl(`${API_URL}/hubs/grading`, { accessTokenFactory: () => token })
  .withAutomaticReconnect()
  .build();
conn.on('gradingUpdated', (u: GradingUpdate) => applyUpdate(u));
await conn.start();
```

Sau khi kết nối lại, app nên gọi `grading-updates` cho các bài còn PENDING để không sót sự kiện.

## Chấm câu viết / câu nói

`hàng đợi (Channel) → GradingWorker (BackgroundService) → GradingProcessor`:
1. SPEAK: `ITranscriber` chuyển giọng nói. Rỗng / < 3 từ / độ tin cậy < 0,6 → **không chấm**, `NEEDS_REVIEW` (K8).
2. Cache theo hash (bộ chấm + câu hỏi + câu trả lời đã chuẩn hoá) → chấm lại cùng bài ra cùng điểm (K6).
3. `IAnswerGrader` trả mức từng ý chính (FULL/HALF/NONE), trọng tâm, diễn đạt, mã lỗi, lý do. **Server tự tính** điểm nội dung (7 chia đều), tổng làm tròn 0,5; sai thang hoặc sai số ý → `NEEDS_REVIEW`.
4. Lỗi mạng/API: thử lại tối đa 3 lần rồi `NEEDS_REVIEW`. Khởi động lại server thì các bài `PENDING` được nạp lại hàng đợi.
5. Lưu, tính lại hồ sơ (nếu là tuần đầu), phát SignalR.

Bộ chấm thật dùng SDK `Anthropic` (C#), model `claude-haiku-5-5`, structured output theo JSON schema. Chỉ gửi đề, ý chính, đáp án mẫu, ghi chú và câu trả lời — **không gửi tên, username, id học sinh**. System prompt nêu rõ đối tượng 12–13 tuổi, lời nhận xét tích cực.

## Sinh lại dữ liệu seed

```bash
cd backend/tools/seed-dump
node --import ./register.mjs dump.mjs ../../src/Khkt.Api/Seed/seed.json
```

Câu hỏi đánh giá đầu vào lấy của mobile (20 câu, id `nb-1`...`speak-1`); điểm tuần, bài làm, đề xuất lấy của web (kèm 9 câu `q-*` mà bài làm của web tham chiếu).
