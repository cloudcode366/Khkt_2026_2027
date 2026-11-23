import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, useCurrentUser } from '../auth/authContext';
import { SelectedClassProvider } from '../classes/SelectedClassProvider';
import { useSelectedClass } from '../classes/selectedClass';
import type { Role } from '../domain/types';

const ROLE_LABEL: Record<Role, string> = { TEACHER: 'Giáo viên', PRINCIPAL: 'Ban giám hiệu', STUDENT: 'Học sinh' };

export function Layout() {
  return (
    <SelectedClassProvider>
      <LayoutShell />
    </SelectedClassProvider>
  );
}

const CLASS_STUDENTS_PATH = /^\/lop\/[^/]+\/hoc-sinh$/;

/** Chọn lớp đang xem; ẩn khi người dùng chỉ có một lớp. */
function ClassSelector() {
  const { classId, classes, setClassId } = useSelectedClass();
  const location = useLocation();
  const navigate = useNavigate();
  if (classes.length < 2) return null;
  return (
    <label className="flex items-center gap-1.5 text-sm text-slate-600">
      Lớp
      <select
        aria-label="Chọn lớp"
        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-slate-800"
        value={classId}
        onChange={(e) => {
          setClassId(e.target.value);
          // Trang học sinh của lớp lấy lớp từ URL → chuyển sang lớp vừa chọn.
          if (CLASS_STUDENTS_PATH.test(location.pathname)) navigate(`/lop/${e.target.value}/hoc-sinh`);
        }}
      >
        {classes.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function LayoutShell() {
  const user = useCurrentUser();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const isTeacher = user.role === 'TEACHER';

  const links = [
    { to: '/lop', label: 'Bảng theo dõi lớp' },
    ...(isTeacher ? [{ to: '/can-xem-lai', label: 'Cần xem lại' }] : []),
    { to: '/de-xuat', label: isTeacher ? 'Đề xuất chờ duyệt' : 'Đề xuất đã duyệt' },
    { to: '/ngan-hang', label: 'Ngân hàng câu hỏi' },
    ...(user.role === 'PRINCIPAL' ? [{ to: '/quan-tri', label: 'Quản trị' }] : []),
  ];

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-3">
          <span className="font-semibold text-sky-800">Học tập thích ứng · Theo dõi lớp</span>
          <nav className="flex gap-1">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-1.5 text-sm ${isActive ? 'bg-sky-50 font-medium text-sky-800' : 'text-slate-600 hover:bg-slate-50'}`
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
          <ClassSelector />
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span>
              {user.fullName} <span className="text-slate-500">· {ROLE_LABEL[user.role]}</span>
            </span>
            <NavLink to="/doi-mat-khau" className="text-slate-500 underline-offset-2 hover:underline">
              Đổi mật khẩu
            </NavLink>
            <button
              type="button"
              className="text-slate-500 underline-offset-2 hover:underline"
              onClick={() => {
                logout();
                navigate('/dang-nhap');
              }}
            >
              Đăng xuất
            </button>
          </div>
        </div>
        {!isTeacher && (
          <p className="bg-slate-100 px-6 py-1.5 text-center text-xs text-slate-600">
            Ban giám hiệu chỉ xem kết quả học tập; tài khoản và lớp quản lý ở trang Quản trị.
          </p>
        )}
      </header>
      <main className="mx-auto max-w-6xl px-6 py-6">
        <Outlet />
      </main>
    </div>
  );
}
