# App học sinh (Expo, offline)

> Task cha: `.trellis/tasks/11-17-demo-mvp` — đọc `prd.md` và **`design.md`** (hợp đồng dữ liệu) của task cha trước.

## Mục tiêu

App điện thoại cho học sinh lớp 7, chạy trên Android và iPhone qua Expo Go, **dùng được khi mất mạng**.

## Yêu cầu

1. **Khởi tạo** `apps/mobile/` bằng Expo (bản SDK ổn định mới nhất), TypeScript, expo-router.
2. **Đăng nhập** bằng username + mật khẩu (mock). Nếu `mustChangePassword` thì bắt **đổi mật khẩu ở lần đầu** (K13). Phiên đăng nhập lưu trên máy, mở lại app không phải đăng nhập lại, kể cả khi offline.
3. **Bài đánh giá đầu vào, chạy offline:**
   - Có mạng thì **tải cả đề về máy** (từ mock) và lưu bền (AsyncStorage hoặc expo-sqlite).
   - Làm câu MCQ và ORDER (sắp xếp sự kiện bằng chạm để chọn thứ tự hoặc nút lên/xuống, không cần kéo thả).
   - Chấm MCQ/ORDER **ngay trên máy**, ghi loại lỗi, D1, D2, chọn độ khó tiếp theo theo `design.md` mục 3.
   - Sai thì hiện **lời gợi ý thân thiện** (`hint`), **không hiện mã lỗi**.
   - Câu WRITE: ô nhập văn bản, lưu `gradingStatus: 'PENDING'`. Câu SPEAK: **ghi âm tối đa 2 bản, nghe lại, chọn 1 bản; bản không chọn xoá khỏi máy ngay** (K9). Nếu ghi âm khó làm trong thời gian gấp thì để màn hình giữ chỗ và ghi TODO.
   - Mỗi bài làm vào **hàng đợi đồng bộ**, có mạng thì gửi (mock), `synced = true`. Có chỉ báo online/offline.
   - Cuối bài: màn hình tổng kết. Câu chờ chấm hiện "Đang chấm…" (sau này nhận kết quả qua SignalR, giờ mock bằng timeout).
4. **Hồ sơ năng lực:** 6 kỹ năng 0–100 (thanh tiến độ), lời động viên. Dùng ALS tạm ở `design.md`.
5. Giao diện thân thiện với học sinh 12–13 tuổi: chữ to, nút to, tiếng Việt có dấu, không chê bai.

## Tiêu chí nghiệm thu

- [ ] `npx expo start` chạy được, `npx tsc --noEmit` sạch, lint sạch.
- [ ] Unit test (jest) cho: chấm MCQ/ORDER, D1/D2, chọn độ khó, ALS tạm.
- [ ] Tắt mạng giữa bài vẫn làm tiếp được; bật lại thì hàng đợi tự gửi.
- [ ] README ngắn trong `apps/mobile/`.
