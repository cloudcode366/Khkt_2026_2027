import { Link } from 'react-router-dom';
import { useCurrentUser } from '../auth/authContext';
import { Card } from './ui';

/** Tài khoản chưa có lớp nào (giáo viên mới, hoặc ban giám hiệu chưa tạo lớp). */
export function NoClass() {
  const user = useCurrentUser();
  return (
    <Card>
      <h1 className="mb-1 text-lg font-semibold">Chưa có lớp nào</h1>
      {user.role === 'PRINCIPAL' ? (
        <p className="text-sm text-slate-600">
          Tạo giáo viên và lớp ở trang{' '}
          <Link to="/quan-tri" className="font-medium text-sky-800 underline">
            Quản trị
          </Link>
          .
        </p>
      ) : (
        <p className="text-sm text-slate-600">Thầy cô chưa được phân công lớp. Vui lòng liên hệ ban giám hiệu.</p>
      )}
    </Card>
  );
}
