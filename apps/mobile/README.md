# App học sinh (Expo)

App điện thoại cho học sinh lớp 7, chạy trên Android/iPhone qua **Expo Go** (Expo SDK 58, expo-router), dùng được khi mất mạng. Chạy bằng dữ liệu **mock** (mặc định) hoặc nối vào **backend thật** (`backend/`).

## Chạy

```bash
cd apps/mobile
npm install
npx expo start        # quét QR bằng Expo Go
npm test              # jest: logic nghiệp vụ trong src/domain
npm run typecheck     # tsc --noEmit
npm run lint          # expo lint
```

Tài khoản thử (mật khẩu mặc định `123456`, lần đầu bắt đổi mật khẩu):
`an.150313`, `binh.220713`, `cuong.090113`, `dung.301113`, `hoa.040513`, … (xem `src/mock/seed.ts`).
Muốn làm lại từ đầu: xoá dữ liệu app Expo Go (hoặc gỡ/cài lại).

## Nối vào backend

| Biến | Ý nghĩa |
|---|---|
| `EXPO_PUBLIC_API_MODE` | `mock` (mặc định, không cần server) hoặc `http` |
| `EXPO_PUBLIC_API_URL` | Địa chỉ backend khi `http`, không có `/` cuối. Mặc định `http://localhost:5047` |

Điện thoại chạy Expo Go **không gọi được `localhost` của máy tính** → dùng IP LAN của máy chạy backend
(và backend phải nghe trên IP đó, ví dụ `ASPNETCORE_URLS=http://0.0.0.0:5047`):

```bash
# cửa sổ 1: backend (DB trong bộ nhớ, dữ liệu demo, chấm Fake)
cd backend/src/Khkt.Api && ASPNETCORE_URLS=http://0.0.0.0:5047 dotnet run
# cửa sổ 2: app
cd apps/mobile
EXPO_PUBLIC_API_MODE=http EXPO_PUBLIC_API_URL=http://192.168.1.10:5047 npx expo start
```

Có thể đặt hai biến trong `apps/mobile/.env` (Expo tự đọc). Đổi biến xong cần khởi động lại `expo start` (thêm `-c` để xoá cache).

Bản `http` (`src/api/http.ts`):
- Đăng nhập gửi `app: "MOBILE"`, lưu JWT trong AsyncStorage. Server trả 401 → app tự đăng xuất (bài chưa gửi vẫn nằm trên máy).
  Lỗi hiện câu `detail` tiếng Việt của server.
- Hàng đợi gửi theo lô `POST /api/attempts/batch`; `DUPLICATE` coi như đã gửi.
- Câu nói: gửi bài (kèm `audioUri` trên máy để server giữ PENDING) rồi mới gửi file `POST /api/attempts/{id}/audio`.
  File được giữ trên máy tới khi gửi xong (hàng đợi `audioQueue`), server nhận xong thì xoá khỏi máy ngay (server lưu 30 ngày, K9). Khi mở app, file đã gửi còn sót từ bản cũ được dọn; file chưa gửi không bao giờ bị xoá.
- Kết quả chấm câu viết/nói về qua SignalR `/hubs/grading` (`gradingUpdated`). Mỗi lần kết nối (lại) app hỏi bù
  `GET /api/attempts/grading-updates`; khi không có SignalR thì hỏi mỗi 3 giây như bản mock, có SignalR thì 30 giây/lần để phòng sót.

Kiểm thử tích hợp với backend thật (Node thuần, không dùng preset jest-expo vì preset thay `fetch` bằng bản giả):

```bash
cd backend/src/Khkt.Api && ASPNETCORE_URLS=http://localhost:5101 dotnet run     # cửa sổ 1
cd apps/mobile && KHKT_E2E_API_URL=http://localhost:5101 npm run test:e2e        # cửa sổ 2
```

## Thử chế độ offline

Trang chính có công tắc **"Giả lập mất mạng (demo)"** (hoặc tắt Wi-Fi/4G thật). Khi mất mạng vẫn làm bài tiếp được;
bài làm nằm trong hàng đợi trên máy, có mạng lại thì tự gửi (mỗi 3 giây và khi mạng thay đổi). Câu viết/nói được "chấm" giả sau ~6 giây kể từ khi gửi.

## Cấu trúc

```
src/
  app/          màn hình (expo-router): login, change-password, home, assessment, summary, profile
  domain/       kiểu dữ liệu chung (chép từ design.md) + logic thuần có unit test
    types.ts        hợp đồng dữ liệu
    grading.ts      chấm MCQ/ORDER, D1, D2 (K14)
    difficulty.ts   tăng/giảm bậc, chọn câu tiếp theo
    als.ts          SkillScorer + ALS tạm (chờ K4)
    rubric.ts       thang 7/2/1, làm tròn 0,5, ngưỡng đạt
  api/          interface Api + bản mock + bản http (REST + SignalR); __e2e__/ test tích hợp
  mock/seed.ts  toàn bộ dữ liệu mock (lớp 7A, 15 học sinh, 20 câu hỏi, điểm tuần)
  state/        phiên đăng nhập, dữ liệu học sinh + hàng đợi đồng bộ (syncLogic.ts: logic thuần có test)
  net/          trạng thái mạng (NetInfo + công tắc giả lập)
  storage/      AsyncStorage
```

## Còn lại / TODO

- Bản mock chấm câu viết/nói giả (`src/mock/mockGrader.ts`); bản http do server chấm.
- Ghi âm: dùng `expo-audio`; bản chọn được giữ ở `documentDirectory/recordings` tới khi gửi xong, gửi xong thì xoá ngay.
