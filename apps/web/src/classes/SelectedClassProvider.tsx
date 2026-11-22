import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { api } from '../api';
import { useCurrentUser } from '../auth/authContext';
import { useAsync } from '../hooks/useAsync';
import { readStoredClassId, SelectedClassContext, storeClassId, type SelectedClassState } from './selectedClass';

/**
 * Lớp đang xem cho giáo viên / ban giám hiệu có nhiều lớp. Mặc định lớp chọn lần trước (localStorage) nếu vẫn thuộc
 * user.classIds, không thì lớp đầu tiên. Tên lớp lấy từ GET /classes.
 */
export function SelectedClassProvider({ children }: { children: ReactNode }) {
  const user = useCurrentUser();
  const [chosen, setChosen] = useState<string | null>(readStoredClassId);
  const classId = chosen && user.classIds.includes(chosen) ? chosen : user.classIds[0];
  const { data } = useAsync(
    () => (user.classIds.length > 0 ? api.classes.listClasses(user) : Promise.resolve([])),
    [user],
  );

  const setClassId = useCallback((id: string) => {
    setChosen(id);
    storeClassId(id);
  }, []);

  const value = useMemo<SelectedClassState>(() => {
    const classes = [...(data ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }));
    return { classId, classes, setClassId };
  }, [classId, data, setClassId]);

  return <SelectedClassContext.Provider value={value}>{children}</SelectedClassContext.Provider>;
}
