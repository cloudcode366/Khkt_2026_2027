import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import type { User } from '../domain/types';
import { loadJson, removeKey, saveJson, StorageKeys } from '../storage/storage';

interface SessionValue {
  /** đã đọc xong phiên đăng nhập lưu trên máy */
  ready: boolean;
  user: User | null;
  login(username: string, password: string): Promise<User>;
  changePassword(oldPassword: string, newPassword: string): Promise<void>;
  logout(): Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  // Phiên được lưu trên máy → mở lại app không cần đăng nhập, kể cả khi offline.
  useEffect(() => {
    loadJson<{ user: User }>(StorageKeys.session)
      .then((s) => setUser(s?.user ?? null))
      .finally(() => setReady(true));
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const u = await api.auth.login(username, password);
    await saveJson(StorageKeys.session, { user: u });
    setUser(u);
    return u;
  }, []);

  const changePassword = useCallback(
    async (oldPassword: string, newPassword: string) => {
      if (!user) throw new Error('Chưa đăng nhập');
      const u = await api.auth.changePassword(user.id, oldPassword, newPassword);
      await saveJson(StorageKeys.session, { user: u });
      setUser(u);
    },
    [user],
  );

  const logout = useCallback(async () => {
    await api.auth.logout();
    await removeKey(StorageKeys.session);
    setUser(null);
  }, []);

  // Server báo hết phiên (401) → tự đăng xuất. Bài làm chưa gửi vẫn nằm trên máy, đăng nhập lại sẽ gửi tiếp.
  useEffect(() => api.auth.onUnauthorized(() => void logout()), [logout]);

  const value = useMemo(() => ({ ready, user, login, changePassword, logout }), [ready, user, login, changePassword, logout]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const v = useContext(SessionContext);
  if (!v) throw new Error('useSession phải nằm trong SessionProvider');
  return v;
}
