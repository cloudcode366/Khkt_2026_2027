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
      .finally(() => setRestoring(false));
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const u = await api.auth.login(username, password);
    sessionStorage.setItem(SESSION_KEY, u.id);
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(() => {
    sessionStorage.removeItem(SESSION_KEY);
    setUser(null);
  }, []);

  const value = useMemo<AuthState>(() => ({ user, restoring, login, logout }), [user, restoring, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
