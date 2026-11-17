import { Redirect } from 'expo-router';
import { ReactNode } from 'react';
import { useSession } from '../state/session';

/** Chỉ cho vào khi đã đăng nhập và đã đổi mật khẩu lần đầu (K13). */
export function RequireStudent({ children }: { children: ReactNode }) {
  const { user } = useSession();
  if (!user) return <Redirect href="/login" />;
  if (user.mustChangePassword) return <Redirect href="/change-password" />;
  return <>{children}</>;
}
