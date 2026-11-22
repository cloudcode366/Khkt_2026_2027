import { createContext, useContext } from 'react';
import type { ClassRoom } from '../domain/types';

export interface SelectedClassState {
  /** Lớp đang xem (luôn thuộc user.classIds), undefined khi tài khoản chưa có lớp. */
  classId: string | undefined;
  /** Các lớp của người dùng (GET /classes), rỗng khi đang tải. */
  classes: ClassRoom[];
  setClassId(id: string): void;
}

export const SelectedClassContext = createContext<SelectedClassState | null>(null);

export const SELECTED_CLASS_KEY = 'teacher-web.classId';

/** Lớp đang chọn ở thanh tiêu đề (dùng trong các trang nằm dưới Layout). */
export function useSelectedClass(): SelectedClassState {
  const ctx = useContext(SelectedClassContext);
  if (!ctx) throw new Error('useSelectedClass phải dùng bên trong <SelectedClassProvider>.');
  return ctx;
}

/** Lớp đã chọn lần trước; null nếu chưa chọn hoặc trình duyệt chặn localStorage. */
export function readStoredClassId(): string | null {
  try {
    return localStorage.getItem(SELECTED_CLASS_KEY);
  } catch {
    return null;
  }
}

export function storeClassId(id: string) {
  try {
    localStorage.setItem(SELECTED_CLASS_KEY, id);
  } catch {
    // Chế độ riêng tư / bị chặn: chỉ nhớ trong phiên hiện tại.
  }
}
