# Thiết kế

## Phụ thuộc & cấu hình
- Thêm `react-native-web`, `react-dom` (đã có), `@expo/metro-runtime` theo `npx expo install`.
- `app.json`: `platforms: ["ios","android","web"]`, `web: { bundler: "metro", output: "single", favicon }`. Để `eas update` không đóng gói web: script `publish-update.mjs` truyền `--platform android` và `--platform ios`? (`eas update --platform all` gồm web nếu có trong platforms) → dùng `--platform` cụ thể hoặc chạy 2 lần; người implement kiểm tra cờ CLI thực tế.
- Biến môi trường build web giống app: `EXPO_PUBLIC_API_MODE=http`, `EXPO_PUBLIC_API_URL`.

## Tách nền tảng
| Module | Native (giữ) | Web (mới) |
|---|---|---|
| `components/UpdateBanner` | expo-updates | `UpdateBanner.web.tsx` trả `null` |
| `storage/audioFiles` | expo-file-system | `.web.ts`: registry trong bộ nhớ các blob URL đã tạo; `exists` = có trong registry; `delete` = `URL.revokeObjectURL` + bỏ khỏi registry |
| `SpeakQuestion.keepChosen` | chuyển file sang documents | web: trả nguyên uri (tách hàm ra module có `.web.ts`) |
| tạo multipart audio (`makeAudioPart` trong `api/index.ts`) | `{uri,name,type}` | web: `fetch(blobUrl).blob()`, tên/đuôi theo `blob.type` (`audio/webm`→`.webm`, `audio/mp4`→`.m4a`) |
| AsyncStorage, NetInfo, SignalR | — | chạy được trên web, giữ nguyên |

- expo-audio trên web dùng MediaRecorder; kiểm tra `RecordingPresets.HIGH_QUALITY` có cấu hình `web` (mimeType) hay không; không có thì để trình duyệt tự chọn.
- `setAudioModeAsync`/`requestRecordingPermissionsAsync` trên web: gọi được (hoặc bọc try) — micro yêu cầu HTTPS (có).
- Giao diện: kiểm tra `Pressable`, `ScrollView`, `KeyboardAvoidingView` trên web; giới hạn bề rộng nội dung (~600px, căn giữa) để màn hình máy tính không bị kéo giãn.

## PWA
- `public/manifest.json`, icon 192/512 từ `assets/` sẵn có, `apple-touch-icon`; thẻ meta qua template HTML mà Expo dùng cho `output: single` (người implement xác định đúng cơ chế của SDK 58, ví dụ `public/index.html`).
- Không làm service worker (offline) ở MVP.

## Deploy
- `apps/mobile/Dockerfile.web` (+ `.dockerignore`): node build `expo export -p web` với ARG `EXPO_PUBLIC_API_URL` → nginx (copy `apps/web/nginx.conf` kiểu SPA, cache `/_expo/static`).
- `backend/docker-compose.yml`: service `student` (`khkt2627-student`), router Host(`${STUDENT_DOMAIN}`), cùng nhãn Traefik như `web`. `.env.example` thêm `STUDENT_DOMAIN`. CORS_ORIGINS thêm domain này (cấu hình server, làm ở bước deploy).
- DNS/tunnel Cloudflare do phiên chính làm (giữ nguyên rule cũ).
