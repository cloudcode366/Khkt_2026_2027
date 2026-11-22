// Đẩy bản cập nhật OTA (EAS Update) cho app học sinh.
// Dùng: npm run update:preview -- "Nội dung thay đổi"   |   npm run update:production -- "..."
// Biến EXPO_PUBLIC_* được gắn vào bundle lúc publish, nên phải đặt ở đây (eas.json chỉ áp dụng khi build).
//
// Vì app.json có thêm platform "web" (bản web cho iPhone), ta tự export bundle CHỈ cho android + ios
// rồi gọi `eas update --skip-bundler`. Không để eas-cli tự export: eas-cli không tìm thấy @expo/cli ở gốc
// node_modules (nằm trong expo/node_modules) nên dùng nhánh `expo export --platform=all` → gồm cả web.
import { spawnSync } from 'node:child_process';

const channel = process.argv[2];
const message = process.argv.slice(3).join(' ').trim();
if (!['preview', 'production'].includes(channel) || !message) {
  console.error('Cách dùng: node scripts/publish-update.mjs <preview|production> "Nội dung thay đổi"');
  process.exit(2);
}
const env = {
  ...process.env,
  EXPO_PUBLIC_API_MODE: 'http',
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL || 'https://api2627.khkt-pho-hoa-2026.io.vn',
  // Giống eas-cli khi có --environment: không đọc file .env cục bộ
  EXPO_NO_DOTENV: '1',
};
const OUT_DIR = 'dist';

// Windows cần shell để chạy npx.cmd → tự bọc từng tham số trong dấu nháy kép để nội dung có dấu cách không bị tách.
function npx(args) {
  const r = process.platform === 'win32'
    ? spawnSync(['npx', ...args.map((a) => `"${a.replace(/"/g, '\\"')}"`)].join(' '), { env, stdio: 'inherit', shell: true })
    : spawnSync('npx', args, { env, stdio: 'inherit' });
  return r.status ?? 1;
}

const exported = npx(['expo', 'export', '--output-dir', OUT_DIR, '--dump-assetmap', '--platform', 'android', '--platform', 'ios']);
if (exported !== 0) process.exit(exported);

const status = npx([
  '--yes', 'eas-cli@latest', 'update',
  '--skip-bundler', '--input-dir', OUT_DIR,
  '--channel', channel, '--message', message, '--environment', channel, '--non-interactive',
]);
process.exit(status);
