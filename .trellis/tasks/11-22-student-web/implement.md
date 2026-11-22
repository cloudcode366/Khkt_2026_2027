# Kế hoạch thực hiện
1. `npx expo install react-native-web @expo/metro-runtime`; cập nhật `app.json` (web), kiểm tra `npx expo export -p web` chạy.
2. Tách nền tảng: UpdateBanner.web, audioFiles.web, keepChosen, makeAudioPart web.
3. Sửa script OTA để chỉ đẩy android+ios; chạy thử `npx eas-cli update --help` để xác nhận cờ (không publish thật).
4. PWA: manifest, icon, meta iOS; giới hạn bề rộng nội dung trên web.
5. Dockerfile.web, compose service `student`, `.env.example`.
6. Kiểm tra: `cd apps/mobile && npx tsc --noEmit && npm run lint && npm test && npx expo export -p web`; build docker image `khkt2627-student` local; chạy container và kiểm tra trả về index + manifest.
Quay lui: gỡ `web` khỏi platforms, xoá service compose.
