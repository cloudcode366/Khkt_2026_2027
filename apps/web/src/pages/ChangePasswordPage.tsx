import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/authContext';
import { Button, Card, Loading } from '../components/ui';
import { MIN_PASSWORD_LENGTH } from '../domain/limits';

const MAX_PASSWORD_LENGTH = 128;

/** Đổi mật khẩu: bắt buộc ở lần đăng nhập đầu (mustChangePassword), hoặc tự đổi từ thanh tiêu đề. */
export function ChangePasswordPage() {
  const { user, restoring, changePassword, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  if (restoring) return <Loading />;
  if (!user) return <Navigate to="/dang-nhap" replace />;
  const forced = user.mustChangePassword;
  const from = (location.state as { from?: string } | null)?.from ?? '/lop';

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(undefined);
    if (newPassword.length < MIN_PASSWORD_LENGTH) return setError(`Mật khẩu mới cần ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`);
    if (newPassword === oldPassword) return setError('Mật khẩu mới phải khác mật khẩu cũ.');
    if (newPassword !== confirm) return setError('Hai lần nhập mật khẩu mới chưa giống nhau.');
    setBusy(true);
    try {
      await changePassword(oldPassword, newPassword);
      navigate(from === '/doi-mat-khau' ? '/lop' : from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const field = (label: string, value: string, set: (v: string) => void, autoComplete: string) => (
    <label className="block text-sm">
      {label}
      <input
        type="password"
        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
        value={value}
        onChange={(e) => set(e.target.value)}
        autoComplete={autoComplete}
        maxLength={MAX_PASSWORD_LENGTH}
        required
      />
    </label>
  );

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <h1 className="text-xl font-semibold text-sky-800">Đổi mật khẩu</h1>
        <p className="mb-5 text-sm text-slate-500">
          {forced
            ? 'Đây là lần đăng nhập đầu tiên. Vui lòng đặt mật khẩu mới trước khi sử dụng.'
            : 'Sau khi đổi, các phiên đăng nhập trên máy khác sẽ phải đăng nhập lại.'}
        </p>
        <form onSubmit={submit} className="space-y-3">
          {field('Mật khẩu hiện tại', oldPassword, setOldPassword, 'current-password')}
          {field(`Mật khẩu mới (ít nhất ${MIN_PASSWORD_LENGTH} ký tự)`, newPassword, setNewPassword, 'new-password')}
          {field('Nhập lại mật khẩu mới', confirm, setConfirm, 'new-password')}
          {error && <p className="text-sm text-red-700">{error}</p>}
          <Button type="submit" className="w-full py-2" disabled={busy}>
            {busy ? 'Đang lưu…' : 'Đổi mật khẩu'}
          </Button>
          <Button
            variant="ghost"
            className="w-full"
            onClick={() => {
              if (forced) {
                logout();
                navigate('/dang-nhap', { replace: true });
              } else navigate(-1);
            }}
          >
            {forced ? 'Đăng xuất' : 'Quay lại'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
