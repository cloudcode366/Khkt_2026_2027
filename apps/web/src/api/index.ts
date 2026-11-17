import { createMockApi } from './mock';
import type { Api } from './types';

export type { Api } from './types';

/** Chọn bản cài đặt theo VITE_API_MODE: `mock` (mặc định) hoặc `http` (chưa làm). */
function createApi(): Api {
  const mode = import.meta.env.VITE_API_MODE ?? 'mock';
  if (mode === 'http') {
    // TODO: cài đặt bản http gọi backend ASP.NET Core khi backend sẵn sàng.
    throw new Error('VITE_API_MODE=http chưa được cài đặt. Hãy dùng mock.');
  }
  return createMockApi();
}

export const api: Api = createApi();
