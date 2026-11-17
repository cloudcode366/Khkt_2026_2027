# App học sinh (Expo)

App điện thoại cho học sinh lớp 7, chạy trên Android/iPhone qua **Expo Go** (Expo SDK 58, expo-router), dùng được khi mất mạng. Hiện chạy bằng dữ liệu **mock**.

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

Biến môi trường: `EXPO_PUBLIC_API_MODE=mock|http` (mặc định `mock`; `http` chưa cài đặt).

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
  api/          interface Api + bản mock + bản http (TODO)
  mock/seed.ts  toàn bộ dữ liệu mock (lớp 7A, 15 học sinh, 20 câu hỏi, điểm tuần)
  state/        phiên đăng nhập, dữ liệu học sinh + hàng đợi đồng bộ
  net/          trạng thái mạng (NetInfo + công tắc giả lập)
  storage/      AsyncStorage
```

## Còn lại / TODO

- Backend thật (REST + SignalR) ở `src/api/http.ts`.
- Chấm câu viết/nói hiện là chấm giả (`src/mock/mockGrader.ts`).
- Ghi âm: dùng `expo-audio`. Xoá file ghi âm sau 1 tháng (K9) chưa làm; bản chọn được giữ ở `documentDirectory/recordings`.
