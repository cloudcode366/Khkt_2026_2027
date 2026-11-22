import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/authContext';
import { Button, Card } from '../components/ui';

const DEMO_ACCOUNTS = [
  { username: 'gv.lan', label: 'Giáo viên – Nguyễn Thị Lan' },
  { username: 'bgh.hung', label: 'Ban giám hiệu – Trần Văn Hùng' },
];

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const from = (location.state as { from?: string } | null)?.from ?? '/lop';
  if (user) return <Navigate to={from} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await login(username, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <h1 className="text-xl font-semibold text-sky-800">Học tập thích ứng – Giáo viên</h1>
        <p className="mb-5 text-sm text-slate-500">Dành cho giáo viên và ban giám hiệu</p>
        <form onSubmit={submit} className="space-y-3">
          <label className="block text-sm">
            Tên đăng nhập
            <input
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              required
            />
          </label>
          <label className="block text-sm">
            Mật khẩu
            <input
              type="password"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
          {error && <p className="text-sm text-red-700">{error}</p>}
          <Button type="submit" className="w-full py-2" disabled={busy}>
            {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
          </Button>
        </form>
        <div className="mt-6 border-t border-slate-100 pt-4 text-sm text-slate-500">
          <p className="mb-2">Tài khoản demo (mật khẩu 123456):</p>
          <div className="flex flex-col gap-1">
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.username}
                type="button"
                className="rounded px-2 py-1 text-left text-sky-700 hover:bg-sky-50"
                onClick={() => {
                  setUsername(a.username);
                  setPassword('123456');
                }}
              >
                {a.username} · {a.label}
              </button>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}
