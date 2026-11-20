// Kiểm thử tích hợp với backend thật (Node thuần, không dùng preset jest-expo vì preset thay fetch bằng bản giả).
// Chạy: KHKT_E2E_API_URL=http://localhost:5101 npm run test:e2e
// babel-preset-expo nằm trong node_modules của expo (không phải phụ thuộc trực tiếp)
const babelPresetExpo = require.resolve('babel-preset-expo', { paths: [require.resolve('expo/package.json')] });

module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/__e2e__/**/*.e2e.ts'],
  transform: { '\.[jt]sx?$': ['babel-jest', { presets: [babelPresetExpo] }] },
};
