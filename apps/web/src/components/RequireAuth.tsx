import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/authContext';
import type { Role } from '../domain/types';
import { Loading } from './ui';

export function RequireAuth({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { user, restoring } = useAuth();
  const location = useLocation();
  if (restoring) return <Loading />;
  if (!user) return <Navigate to="/dang-nhap" replace state={{ from: location.pathname }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/lop" replace />;
  return <>{children}</>;
}
