# Backend KHKT 2026–2027 (ASP.NET Core 10 + SignalR)

API cho app học sinh (`apps/mobile`) và web giáo viên (`apps/web`). Hợp đồng dữ liệu: `.trellis/tasks/11-17-demo-mvp/design.md`.

```
backend/
  Khkt.sln
  src/Khkt.Api/
    Program.cs              cấu hình DI, JWT, CORS, SignalR, chọn bộ chấm thật/Fake
    Domain/                 kiểu dữ liệu (khớp TS), Rubric, StatusRules (xếp màu), SkillScorer (ALS tạm), ObjectiveGrading,
                            Weekly.cs (điểm tuần, bộ đếm lỗi, luật sinh đề xuất — hàm thuần)
    Data/                   EF Core (Postgres; InMemory khi test), Migrations/
    Endpoints/              REST API (ApiEndpoints.cs) + service nghiệp vụ
    Grading/                hàng đợi chấm nền, Claude/OpenAI và bản Fake
    Realtime/GradingHub.cs  SignalR
    Audio/                  lưu ghi âm + job xoá sau 30 ngày
    Seed/                   seed.json + ContentSeeder (câu hỏi, bài đầu vào: luôn nạp) + DemoSeeder + PrincipalBootstrap
  tests/Khkt.Api.Tests/     xUnit (domain + tích hợp qua WebApplicationFactory)
  tools/seed-dump/          sinh lại seed.json từ seed TS của 2 app
```

## Chạy local

Cần .NET SDK 10.

```bash
cd backend
dotnet test                                   # 108 test, không gọi mạng ngoài
cd src/Khkt.Api
dotnet run                                    # http://localhost:5047, DB trong bộ nhớ + dữ liệu demo
```

- Không đặt `ConnectionStrings__Default` → dùng DB trong bộ nhớ (mất khi tắt). Có chuỗi kết nối → Postgres, tự chạy migration khi khởi động.
- Môi trường Development tự nạp dữ liệu demo (`Seed:Enabled=true`) và tự sinh khoá JWT tạm nếu thiếu `JWT_SIGNING_KEY`.
- **Câu hỏi + bài đánh giá đầu vào luôn được nạp** mỗi lần khởi động (`ContentSeeder`, thêm cái còn thiếu theo id, không ghi đè), kể cả khi tắt dữ liệu demo. Dữ liệu demo (tài khoản, lớp, bài làm, đề xuất) chỉ nạp khi `Seed:Enabled=true` **và** DB chưa có user.
- **Dùng thật (không demo)**: đặt `Bootstrap__PrincipalUsername` + `Bootstrap__PrincipalPassword` (+ `Bootstrap__PrincipalFullName`) → khởi động tạo tài khoản ban giám hiệu đầu tiên (chỉ khi chưa có tên đăng nhập đó, bắt đổi mật khẩu lần đầu). BGH đăng nhập web → tạo giáo viên + lớp → giáo viên thêm học sinh. BGH khác tạo trên web (Quản trị → Ban giám hiệu), không cần đổi biến môi trường.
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
| `GROQ_API_KEY` | Khoá Groq; chuyển giọng nói bằng Whisper (`whisper-large-v3-turbo`) khi `Grading__UseRealAi=true`. Có khoá này thì mặc định dùng Groq |
| `OPENAI_API_KEY` | Khoá OpenAI; phương án dự phòng chuyển giọng nói (`gpt-4o-mini-transcribe`) |
| `Grading__Transcriber` (`TRANSCRIBER`) | `groq` \| `openai`. Trống = Groq nếu có `GROQ_API_KEY`, không thì OpenAI. Thiếu khoá của bên được chọn → bản Fake |
| `Grading__TranscribeModel` (`TRANSCRIBE_MODEL`) | Model Groq: `whisper-large-v3-turbo` (mặc định) hoặc `whisper-large-v3` |
| `CORS_ORIGINS` | Origin web được phép, cách nhau dấu phẩy (trống: Dev cho mọi origin, Production chặn) |
| `Seed__Enabled` (`SEED_DEMO` trong compose) | Nạp dữ liệu demo khi DB chưa có user (câu hỏi + bài đầu vào thì luôn nạp) |
| `Bootstrap__PrincipalUsername`, `Bootstrap__PrincipalPassword`, `Bootstrap__PrincipalFullName` | Tạo tài khoản ban giám hiệu đầu tiên khi khởi động (chỉ khi chưa có tên đăng nhập đó; mật khẩu ≥ 6 ký tự; bắt đổi mật khẩu lần đầu). Không ghi log mật khẩu |
| `Demo__CurrentWeek` (`DEMO_CURRENT_WEEK`) | Ghim "tuần hiện tại" (yyyy-MM-dd, thứ Hai). Trống = theo ngày thật (giờ VN) |
| `Grading__UseRealAi` (`USE_REAL_AI`) | Mặc định `false` = luôn dùng bản Fake. `true` + có khoá = gọi AI thật (tốn tiền) |
| `Grading__MaxTries`, `Grading__RetryDelayMs` | Số lần thử chấm khi lỗi mạng/API trước khi chuyển `NEEDS_REVIEW` |
| `Grading__MinTranscriptWords`, `Grading__MinTranscriptConfidence` | Ngưỡng K8: bản chuyển giọng nói ngắn / kém tin cậy → không chấm |
| `Grading__AudioWaitTimeout` | Thời gian chờ file ghi âm của bài SPEAK (mặc định `01:00:00`). Quá hạn → `NEEDS_REVIEW` |
| `Grading__AudioWaitCheckInterval`, `Grading__AudioWaitEnabled` | Chu kỳ quét (mặc định `00:05:00`) / bật-tắt job chờ ghi âm |
| `Audio__Root` | Thư mục lưu ghi âm (Docker: `/data/audio`) |
| `Auth__MaxFailedLogins`, `Auth__LockoutMinutes` | Sai mật khẩu liên tiếp bao nhiêu lần thì khoá tài khoản bao lâu (mặc định 5 lần / 5 phút) |
| `Auth__IpLoginsPerMinute` | Số lượt đăng nhập tối đa mỗi phút từ một IP (mặc định 60; rộng vì cả lớp chung IP mạng trường) |
| `Weekly__JobEnabled` | Bật job chốt điểm tuần sáng thứ Hai (mặc định `true`) |
| `Weekly__CheckInterval` | Chu kỳ job kiểm tra (mặc định `00:15:00`) |
| `Weekly__BaselineOnFirstRun` | Lần đầu job chạy cho một lớp chỉ ghi mốc tuần trước, không chốt/không sinh đề xuất (mặc định `true`) |
| `Weekly__SameErrorThreshold` | "Cùng lỗi N lần trong tuần, cùng kỹ năng" (mặc định 3) |
| `Weekly__DefaultAssigned` | Số bài được giao khi chưa có kế hoạch tuần nào được duyệt (mặc định 10) |
| `Weekly__ReminderDays` | Nhắc đề xuất chưa xử lý quá N ngày (mặc định 3) |
| `Weekly__WeakBelow`, `Weekly__MediumBelow` | Ngưỡng điểm kỹ năng cho kế hoạch tuần / mức hỗ trợ nhiều (mặc định 50 / 70) |
| `Weekly__PlanCountWeak`, `…Medium`, `…Strong` | Số bài của kế hoạch tuần theo điểm kỹ năng yếu nhất (mặc định 8 / 6 / 5, bậc 1 / 2 / 3) |
| `Weekly__GroupMinStudents`, `Weekly__GroupMinRatio`, `Weekly__GroupDueDays` | Bài ôn nhóm: cùng mã lỗi ở ≥ 3 em **và** ≥ 20% sĩ số, hạn 3 ngày |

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
| GET | `/api/practice/session` | Chỉ học sinh (GV/BGH → 403) → `PracticeSession { weekStart, assigned, completed, plan: { skill?, level, support? } \| null, focusSkill?, startLevel, questions: Question[] }`. `assigned`/`completed` và kế hoạch hiệu lực theo K17 (WeeklyService). Chưa có kế hoạch: `focusSkill` = kỹ năng yếu nhất của điểm tuần gần nhất (không có điểm → bỏ trống = trộn), `startLevel` 1. `questions`: ≤ 30 câu, ~70% kỹ năng trọng tâm, câu chưa làm trước rồi câu làm lâu nhất; chỉ gồm câu chung + câu riêng của các giáo viên đang phụ trách lớp của em (theo `classes.TeacherId`); bỏ câu BGH ẩn toàn trường, câu bất kỳ giáo viên nào của em đã ẩn và câu bài đầu vào em chưa làm; bỏ `keyPoints`/`sampleAnswer`/`graderNote` như bài đầu vào |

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
| GET | `/api/classes/{id}/dashboard` | → `ClassDashboard { classRoom, weekStart, weekNumber, rows: [{ student, status }], overdueProposals? }`, đã xếp 🔴→🟡→🟢→⚪. `overdueProposals` = số đề xuất PENDING tạo quá 3 ngày (chỉ GV; BGH không có trường này) | GV, BGH của lớp |
| POST | `/api/classes/{id}/reevaluate` | Nút "Đánh giá lại": tính điểm tuần hiện tại cho cả lớp (nguồn `MANUAL`), sinh đề xuất của tuần nếu chưa có. Không xoá màu GV đổi → `{ dashboard, updatedStudents, createdProposals }` | GV của lớp |
| GET | `/api/students/{id}/detail` | → `StudentDetail` + mở rộng `errorCounts: [{ skill, errorCode, count, reached, support }]` (bộ đếm lỗi tuần hiện tại) và `currentWeek: { weekStart, scores, attemptCount }` (hồ sơ trong tuần, tính trực tiếp từ bài làm). `assigned`/`completed` là số thật (K17) | GV, BGH của lớp |
| PUT | `/api/students/{id}/status-override` | `{ color, reason }` (lý do bắt buộc, ≤ 500 ký tự) → 204. Giữ tới hết tuần | GV của lớp |
| DELETE | `/api/students/{id}/status-override` | → 204 | GV của lớp |
| GET | `/api/classes/{id}/reviews` | → `ReviewItem[]` (bài GRADED / NEEDS_REVIEW chưa xem, NEEDS_REVIEW lên đầu, cũ trước) | GV |
| PUT | `/api/attempts/{id}/review` | `{ rubric: { content, focus, expression }, errorCodes }` → `Attempt` (`TEACHER_EDITED`, tổng tự tính lại). 400 nếu focus ∉ {0,1,2} hoặc expression ∉ {0,0.5,1} | GV của lớp |
| GET | `/api/attempts/{id}/audio` | Nghe ghi âm (hỗ trợ Range). 404 khi đã quá 30 ngày | GV/BGH của lớp, chính học sinh |
| GET | `/api/classes/{id}/proposals` | → `Proposal[]` (mở rộng `weekStart?`, `data?` với đề xuất do hệ thống sinh); BGH chỉ nhận ACCEPTED/EDITED | GV, BGH |
| POST | `/api/proposals/{id}/decision` | `{ decision: "ACCEPTED" }` \| `{ decision: "EDITED", editedBody, editedPlan? }` \| `{ decision: "REJECTED", rejectReason? }` → `Proposal`. `editedBody`/`rejectReason` ≤ 2.000 ký tự (vượt → 400). `editedPlan: { count (1–50), level? (1–3), support? }` chỉ cho WEEKLY_PLAN, lưu vào `data.edited`. 409 nếu không còn PENDING | GV |

### Quản lý tài khoản và lớp

| Method | Đường dẫn | Ghi chú | Ai |
|---|---|---|---|
| GET | `/api/classes/{id}/students` | → `[{ id, fullName, username, dateOfBirth?, mustChangePassword }]` (học sinh đang trong lớp, xếp theo tên) | GV của lớp, BGH |
| POST | `/api/classes/{id}/students` | `{ students: [{ fullName, dateOfBirth? }] }` (1–60 em; họ tên 2–80 ký tự; `dateOfBirth` dạng `yyyy-MM-dd`, không ở tương lai) → `{ created: [{ id, fullName, username, tempPassword }] }`. Tên đăng nhập tự sinh: không dấu, chữ thường, tên + chữ cái đầu họ đệm (`Nguyễn Văn An` → `annv`), trùng thì `annv2`, `annv3`… Mật khẩu tạm 8 ký tự (không có 0/O/1/l/I), **chỉ trả về một lần**, không lưu dạng rõ, không ghi log. Học sinh mới `mustChangePassword = true`. 400 kèm "Dòng n: …" khi dữ liệu sai | GV của lớp, BGH |
| DELETE | `/api/classes/{id}/students/{studentId}` | Gỡ khỏi lớp: khoá tài khoản (`users.DisabledAt`), bỏ khỏi `studentIds`, thu hồi token. Bài làm giữ nguyên, không xoá cứng → 204. 404 nếu em không trong lớp | GV của lớp, BGH |
| POST | `/api/users/{id}/reset-password` | → `{ username, tempPassword }`. Mật khẩu tạm mới, `mustChangePassword = true`, tăng `TokenVersion` (đăng xuất mọi phiên), mở khoá đăng nhập sai. 409 nếu tài khoản đã bị khoá | GV (học sinh lớp mình), BGH (học sinh, giáo viên, BGH khác; không cho chính mình) |
| GET | `/api/admin/principals` | → `[{ id, fullName, username, mustChangePassword }]` (BGH đang hoạt động) | BGH |
| POST | `/api/admin/principals` | `{ fullName, username? }` → `{ id, fullName, username, tempPassword }`. Quy tắc như `POST /api/admin/teachers`. BGH mới có `classIds` = mọi lớp hiện có (lớp tạo sau tự thêm), `mustChangePassword = true` | BGH |
| GET | `/api/admin/teachers` | → `[{ id, fullName, username, mustChangePassword, classIds }]` | BGH |
| POST | `/api/admin/teachers` | `{ fullName, username? }` → `{ id, fullName, username, tempPassword }`. `username` tuỳ chọn (3–32 ký tự `a-z0-9._-`), trống thì tự sinh như học sinh; trùng → 409 | BGH |
| POST | `/api/classes` | `{ name, teacherId }` → `ClassRoom`. Tên lớp 1–50 ký tự, trùng tên → 409. Lớp được thêm vào `classIds` của giáo viên và **mọi** tài khoản BGH | BGH |
| PUT | `/api/classes/{id}` | `{ name?, teacherId? }` → `ClassRoom`. Đổi giáo viên: bỏ lớp khỏi `classIds` của giáo viên cũ, thêm cho giáo viên mới | BGH |
| GET | `/api/questions?topic&skill&level&type&includeHidden&scope&ownerId` | → `[{ question, hidden, hiddenBySchool, attemptCount, createdBy?, createdAt?, ownerId?, ownerName? }]`. **Bộ câu theo giáo viên**: câu chung (`ownerId` trống: có sẵn hoặc BGH nhập) + câu riêng (`ownerId` = giáo viên nhập). Giáo viên chỉ thấy câu chung + câu của mình; BGH thấy mọi câu. `scope`: `all` (mặc định) / `shared` (câu chung) / `mine` (câu chính mình nhập), sai giá trị → 400. `ownerId`: câu riêng của giáo viên đó (giáo viên gửi mã người khác → rỗng). `hidden` = ẩn **với người xem** (GV: BGH ẩn toàn trường hoặc GV tự ẩn; BGH: ẩn toàn trường), `hiddenBySchool` = BGH ẩn toàn trường. Mặc định bỏ câu ẩn; `topic` so khớp không phân biệt hoa thường | GV, BGH |
| GET | `/api/questions/topics` | → `string[]` các chủ đề (giáo viên: chỉ từ câu mình thấy) | GV, BGH |
| POST | `/api/questions/import` | `{ questions: Question[], dryRun }` → `{ created, errors: [{ row, message }], questions }`. `row` = thứ tự trong mảng (từ 1). Mã trống → tự sinh `gv-xxxxxxxx`; trùng mã (toàn ngân hàng, kể cả câu riêng của giáo viên khác / trong file) → lỗi. GV nhập = câu riêng của GV đó, BGH nhập = câu chung. Có lỗi thì không nhập câu nào. Tối đa 500 câu. Câu sắp xếp có `items` đúng bằng `correctOrder` (nhập từ Excel) → server xáo `items` (app hiển thị nguyên thứ tự lưu) | GV, BGH |
| PUT | `/api/questions/{id}/hidden` | `{ hidden }` → item như GET. Câu ẩn không giao trong luyện tập; bài làm cũ giữ nguyên. **GV**: ẩn chỉ áp cho lớp mình (bảng `question_hides`); câu riêng của GV khác → 404; bỏ ẩn câu BGH đã ẩn toàn trường → 409. **BGH**: ẩn/hiện toàn trường (cột `Hidden`) | GV, BGH |

Tài khoản bị khoá: đăng nhập đúng mật khẩu → 401 "Tài khoản đã bị khoá, em liên hệ giáo viên nhé." (sai mật khẩu thì vẫn báo chung chung, không lộ tài khoản); token cũ → 401.

`Attempt` trả cho giáo viên có thêm trường mở rộng `gradingNotes?: { content?, focus?, expression?, summary? }` (lý do ngắn của AI). Client TS bỏ qua được.

## Đánh giá tuần, bộ đếm lỗi, đề xuất theo luật

Thiết kế: `.trellis/tasks/11-20-weekly-adaptive/design.md`. Mọi ngưỡng ở cấu hình `Weekly:*`.

- **Điểm tuần W** = ALS tạm trên các bài có kết quả nộp trong tuần W (thứ Hai 00:00 → Chủ nhật 23:59 giờ VN). Kỹ năng không có bài nào trong tuần lấy điểm tuần gần nhất trước đó. Lưu kèm `assigned`/`completed` của tuần để màu không đổi sau từng bài.
- **Nguồn điểm tuần**: `SEED` (dữ liệu demo — **không bao giờ bị ghi đè**), `PLACEMENT` (bài đầu vào), `MANUAL` (nút đánh giá lại), `WEEKLY` (job chốt, không bị ghi đè). Job ghi đè `MANUAL`/`PLACEMENT` của tuần được chốt.
- **Job chốt tuần** (`WeeklyCloseService`, 15 phút/lần): nếu lớp chưa chốt tuần trước (bảng `weekly_closes`) → ghi điểm `WEEKLY`, sinh đề xuất cho tuần mới (số liệu tuần vừa chốt), **xoá màu GV đổi** của các tuần đã qua, ghi mốc. Lần đầu chạy cho một lớp chỉ ghi mốc (không sinh hàng loạt đề xuất ngay khi triển khai giữa tuần). Theo `WeekClock` nên tôn trọng `Demo:CurrentWeek`.
- **Bộ đếm lỗi**: đếm `(kỹ năng của câu, mã lỗi)` trên bài trong tuần, bỏ `OTHER`, dùng mã lỗi hiện tại (đã gồm sửa của GV). `reached` khi ≥ 3; `support` theo thang `TEXT → IMAGE → KEYWORD → SAMPLE → SPEECH` (bậc = min(số lần / 3, 4)). Chỉ GV/BGH thấy.
- **Đề xuất** (không dùng AI, `Data` lưu dạng có cấu trúc): `WEEKLY_PLAN` mỗi em có điểm (kỹ năng thấp nhất; < 50 → 8 bài bậc 1, < 70 → 6 bài bậc 2, còn lại 5 bài bậc 3); `SUPPORT_LEVEL` khi kỹ năng thấp nhất < 50 (ghi chú "Đã đề xuất tuần trước, giáo viên chưa áp dụng." nếu tuần trước bị REJECTED cùng kỹ năng); `GROUP_REVIEW` khi cùng mã lỗi ở ≥ 3 em và ≥ 20% sĩ số; `MEET_STUDENT` khi màu hiệu lực 🔴 hai tuần liền. Chống trùng theo (loại, học sinh, tuần); bài ôn nhóm theo (mã lỗi, tuần). Đề xuất seed cũ không có `weekStart` thì coi là tuần chứa `createdAt`.
- **Số bài được giao (K17)** = `count` (hoặc `data.edited.count`) của kế hoạch tuần đã duyệt mới nhất có tuần ≤ tuần đang xét, không có thì `Weekly:DefaultAssigned`; +1 cho mỗi bài ôn nhóm đã duyệt của tuần. **Đã làm** = số câu hỏi khác nhau nộp trong tuần. Tuần có số liệu seed giữ số được giao của seed.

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
   - Groq (`GroqTranscriber`): gọi `verbose_json`; độ tin cậy = `exp` của trung bình `avg_logprob` các đoạn (trọng số theo độ dài; exp(−0,5) ≈ 0,61). Bỏ đoạn im lặng (`no_speech_prob` ≥ 0,9, hoặc > 0,6 kèm `avg_logprob` < −1) và câu Whisper hay bịa ("đăng ký kênh", "subscribe"...). Đoạn có `compression_ratio` > 2,4 (lặp từ) → độ tin cậy tối đa 0,5. Gặp 429/5xx thì thử lại tối đa 3 lần theo `retry-after` (≤ 30 giây) trước khi báo lỗi cho pipeline.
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
