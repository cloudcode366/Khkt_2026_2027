import { createContext, useContext } from 'react';
import type { User } from '../domain/types';

export interface AuthState {
  user: User | null;
  /** true khi đang khôi phục phiên đăng nhập cũ. */
  restoring: boolean;
  login(username: string, password: string): Promise<User>;
  /** Đổi mật khẩu; phiên dùng token mới ngay (không bị đăng xuất). */
  changePassword(oldPassword: string, newPassword: string): Promise<User>;
  /** Tải lại thông tin người dùng (ví dụ classIds sau khi ban giám hiệu tạo lớp). */
  refreshUser(): Promise<void>;
  logout(): void;
}

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth phải dùng bên trong <AuthProvider>.');
  return ctx;
}

/** Dùng trong các trang đã qua RequireAuth. */
export function useCurrentUser(): User {
  const { user } = useAuth();
  if (!user) throw new Error('Chưa đăng nhập.');
  return user;
}
