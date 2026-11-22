# Bản web cho app học sinh

## Bối cảnh
Chưa có tài khoản Apple Developer nên chưa phát hành được app iOS. Học sinh dùng iPhone sẽ dùng **bản web** của chính app Expo học sinh (`apps/mobile`), mở bằng Safari và "Thêm vào Màn hình chính" (PWA). Android vẫn dùng APK + OTA như cũ.

## Yêu cầu
1. `apps/mobile` xuất được web (`npx expo export -p web`), giữ nguyên code chung; khác biệt nền tảng tách bằng file `.web.ts(x)`.
2. Mọi luồng học sinh chạy trên Safari iOS và Chrome: đăng nhập, đổi mật khẩu lần đầu, bài đầu vào, làm bài (mọi loại câu), xem kết quả/hồ sơ, nhận điểm AI (SignalR/poll).
3. Câu SPEAK trên web: ghi âm bằng micro trình duyệt (tối đa 2 bản, nghe lại, chọn 1 — K9), gửi lên server (webm hoặc mp4).
   - Web không giữ được file ghi âm sau khi tải lại trang: nếu chưa gửi được mà trang bị tải lại thì bản ghi mất; server đã có cơ chế chuyển NEEDS_REVIEW (AudioWaitService). Chấp nhận cho MVP, có ghi chú cho học sinh khi offline.
4. Không có OTA trên web (banner cập nhật ẩn); web cập nhật bằng deploy lại.
5. PWA: manifest (tên "Học tập thích ứng", icon, `display: standalone`), thẻ meta cho iOS (`apple-mobile-web-app-capable`, `apple-touch-icon`), viewport không zoom lệch khi nhập.
6. Deploy: image `khkt2627-student` (nginx, SPA fallback) tại `hs2627.khkt-pho-hoa-2026.io.vn`, CORS server cho phép origin này.
7. APK/OTA Android không bị ảnh hưởng (vẫn `platforms` build native như cũ; thêm web không làm hỏng `eas update`).

## Tiêu chí chấp nhận
- `npx tsc --noEmit`, `npm test`, `npm run lint` trong `apps/mobile` qua.
- `npx expo export -p web` thành công; mở bản build tĩnh, đăng nhập được với API thật.
- `npm run update:preview` vẫn chỉ đẩy android+ios (không lỗi do web).
- Ghi âm và nộp câu SPEAK trên Chrome desktop thành công (server nhận file).
