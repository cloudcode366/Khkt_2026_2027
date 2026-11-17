import { httpApi } from './http';
import { mockApi } from './mock';
import type { Api } from './types';

/** Chọn bản cài đặt bằng biến môi trường EXPO_PUBLIC_API_MODE = mock | http (mặc định mock). */
const mode = process.env.EXPO_PUBLIC_API_MODE === 'http' ? 'http' : 'mock';

export const api: Api = mode === 'http' ? httpApi : mockApi;
export * from './types';
