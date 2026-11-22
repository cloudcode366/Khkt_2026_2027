import { isOnline } from '../net/network';
import { loadJson, removeKey, saveJson, StorageKeys } from '../storage/storage';
import { makeAudioPart } from './audioPart';
import { createHttpApi, TokenStore } from './http';
import { mockApi } from './mock';
import type { Api } from './types';

/**
 * Chọn bản cài đặt bằng biến môi trường:
 * - EXPO_PUBLIC_API_MODE = mock | http (mặc định mock)
 * - EXPO_PUBLIC_API_URL  = địa chỉ backend khi dùng http, ví dụ http://192.168.1.10:5047
 */
const mode = process.env.EXPO_PUBLIC_API_MODE === 'http' ? 'http' : 'mock';
export const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:5047';

/** JWT lưu trong AsyncStorage (giữ lại khi mở lại app), có bản trong bộ nhớ cho nhanh. */
let cachedToken: string | null | undefined;
const tokenStore: TokenStore = {
  async get() {
    if (cachedToken === undefined) cachedToken = await loadJson<string>(StorageKeys.authToken);
    return cachedToken;
  },
  async set(token) {
    cachedToken = token;
    if (token) await saveJson(StorageKeys.authToken, token);
    else await removeKey(StorageKeys.authToken);
  },
};

export const api: Api = mode === 'http' ? createHttpApi({ baseUrl: API_URL, tokenStore, isOnline, makeAudioPart }) : mockApi;
export * from './types';
