// Đẩy bản cập nhật OTA (EAS Update) cho app học sinh.
// Dùng: npm run update:preview -- "Nội dung thay đổi"   |   npm run update:production -- "..."
// Biến EXPO_PUBLIC_* được gắn vào bundle lúc publish, nên phải đặt ở đây (eas.json chỉ áp dụng khi build).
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
};
const r = spawnSync('npx', ['--yes', 'eas-cli@latest', 'update', '--channel', channel, '--message', message, '--non-interactive'], {
  env,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
process.exit(r.status ?? 1);
