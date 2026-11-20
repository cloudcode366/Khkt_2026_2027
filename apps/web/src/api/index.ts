import { createHttpApi } from './http';
import { createMockApi } from './mock';
import type { Api } from './types';

export type { Api } from './types';

const DEFAULT_API_URL = 'http://localhost:5047';

/**
 * Chọn bản cài đặt theo VITE_API_MODE: `mock` (mặc định, dữ liệu giả lập trong bộ nhớ)
 * hoặc `http` (gọi backend tại VITE_API_URL).
 */
function createApi(): Api {
  const mode = import.meta.env.VITE_API_MODE ?? 'mock';
  if (mode === 'http') return createHttpApi({ baseUrl: import.meta.env.VITE_API_URL || DEFAULT_API_URL });
  if (mode !== 'mock') throw new Error(`VITE_API_MODE="${mode}" không hợp lệ (mock | http).`);
  return createMockApi();
}

export const api: Api = createApi();
