import AsyncStorage from '@react-native-async-storage/async-storage';

/** Lưu bền trên máy (JSON trong AsyncStorage). */
export async function loadJson<T>(key: string): Promise<T | null> {
  const raw = await AsyncStorage.getItem(key);
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function saveJson<T>(key: string, value: T): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

/** Ghi nhiều khoá trong một lần (multiSet) để tránh trạng thái nửa vời khi app bị tắt giữa chừng. */
export async function saveManyJson(entries: [string, unknown][]): Promise<void> {
  await AsyncStorage.multiSet(entries.map(([k, v]) => [k, JSON.stringify(v)] as const));
}

export async function removeKey(key: string): Promise<void> {
  await AsyncStorage.removeItem(key);
}

export const StorageKeys = {
  session: 'session.v1',
  authToken: 'auth.token.v1',
  assessment: 'assessment.placement.v1',
  progress: (studentId: string) => `progress.v1.${studentId}`,
  attempts: (studentId: string) => `attempts.v1.${studentId}`,
  snapshot: (studentId: string) => `snapshot.v1.${studentId}`,
  audioQueue: (studentId: string) => `audioQueue.v1.${studentId}`,
  practice: (studentId: string) => `practice.v1.${studentId}`,
  mockServer: 'mockServer.v1',
};
