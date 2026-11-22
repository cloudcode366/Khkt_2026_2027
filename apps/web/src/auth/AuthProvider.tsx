import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../api';
import type { User } from '../domain/types';
import { AuthContext, type AuthState } from './authContext';

const SESSION_KEY = 'teacher-web.userId';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [restoring, setRestoring] = useState(() => sessionStorage.getItem(SESSION_KEY) !== null);

  useEffect(() => {
    const id = sessionStorage.getItem(SESSION_KEY);
    if (!id) return;
    api.auth
      .getUser(id)
      .then((u) => setUser(u && u.role !== 'STUDENT' ? u : null))
      .catch(() => setUser(null))
      .finally(() => setRestoring(false));
  }, []);

  // Server báo hết phiên (401) → đăng xuất; RequireAuth sẽ đưa về trang đăng nhập.
  useEffect(
    () =>
      api.auth.onSessionExpired(() => {
        sessionStorage.removeItem(SESSION_KEY);
        setUser(null);
      }),
    [],
  );

  const login = useCallback(async (username: string, password: string) => {
    const u = await api.auth.login(username, password);
    sessionStorage.setItem(SESSION_KEY, u.id);
    setUser(u);
    return u;
  }, []);

  const changePassword = useCallback(async (oldPassword: string, newPassword: string) => {
    const u = await api.auth.changePassword(oldPassword, newPassword);
    setUser(u);
    return u;
  }, []);

  const refreshUser = useCallback(async () => {
    const id = sessionStorage.getItem(SESSION_KEY);
    if (!id) return;
    const u = await api.auth.getUser(id);
    if (u && u.role !== 'STUDENT') setUser(u);
  }, []);

  const logout = useCallback(() => {
    api.auth.logout();
    sessionStorage.removeItem(SESSION_KEY);
    setUser(null);
  }, []);

  const value = useMemo<AuthState>(
    () => ({ user, restoring, login, changePassword, refreshUser, logout }),
    [user, restoring, login, changePassword, refreshUser, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
