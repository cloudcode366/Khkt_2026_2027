import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import type { TeacherAccount } from '../api/types';
import { useAuth, useCurrentUser } from '../auth/authContext';
import { CredentialsPanel, type Credential } from '../components/CredentialsPanel';
import { Modal } from '../components/Modal';
import { Button, Card, ErrorBox, Loading } from '../components/ui';
import { MAX_CLASS_NAME_LENGTH, MAX_FULL_NAME_LENGTH, MAX_USERNAME_LENGTH } from '../domain/limits';
import type { ClassRoom } from '../domain/types';
import { useAsync } from '../hooks/useAsync';

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5';

/** Trang quản trị của ban giám hiệu: giáo viên (tạo, cấp lại mật khẩu) và lớp (tạo, đổi tên, đổi giáo viên). */
export function AdminPage() {
  const user = useCurrentUser();
  const { refreshUser } = useAuth();
  const data = useAsync(
    async () => {
      const [teachers, classes] = await Promise.all([api.accounts.listTeachers(), api.classes.listClasses(user)]);
      return { teachers, classes };
    },
    [user],
  );
  const [credentials, setCredentials] = useState<{ title: string; accounts: Credential[] }>();
  const [resetting, setResetting] = useState<TeacherAccount>();
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string }>();

  if (data.error) return <ErrorBox message={data.error} />;
  if (data.loading || !data.data) return <Loading />;
  const { teachers, classes } = data.data;
  const teacherName = (id: string) => teachers.find((t) => t.id === id)?.fullName ?? '–';

  async function changeTeacher(c: ClassRoom, teacherId: string) {
    setNotice(undefined);
    try {
      await api.accounts.updateClass(c.id, { teacherId });
      setNotice({ kind: 'ok', text: `Lớp ${c.name} giờ do ${teacherName(teacherId)} phụ trách.` });
      data.reload();
    } catch (e) {
      setNotice({ kind: 'error', text: errorText(e) });
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Quản trị tài khoản và lớp</h1>

      {notice && (
        <p
          role="status"
          className={`rounded-lg px-4 py-2 text-sm ${notice.kind === 'ok' ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-800'}`}
        >
          {notice.text}
        </p>
      )}

      {credentials && (
        <CredentialsPanel
          title={credentials.title}
          accounts={credentials.accounts}
          audience="giáo viên"
          onClose={() => setCredentials(undefined)}
        />
      )}

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Giáo viên</h2>
        {teachers.length === 0 ? (
          <p className="text-sm text-slate-500">Chưa có giáo viên nào.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2">Họ và tên</th>
                <th className="px-3 py-2">Tên đăng nhập</th>
                <th className="px-3 py-2">Lớp phụ trách</th>
                <th className="px-3 py-2">Mật khẩu</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {teachers.map((t) => (
                <tr key={t.id}>
                  <td className="px-3 py-2 font-medium">{t.fullName}</td>
                  <td className="px-3 py-2 font-mono">{t.username}</td>
                  <td className="px-3 py-2">
                    {classes
                      .filter((c) => c.teacherId === t.id)
                      .map((c) => c.name)
                      .join(', ') || '–'}
                  </td>
                  <td className="px-3 py-2">
                    {t.mustChangePassword ? (
                      <span className="text-amber-800">Chưa đổi mật khẩu tạm</span>
                    ) : (
                      <span className="text-emerald-800">Đã đổi</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Button variant="ghost" onClick={() => setResetting(t)}>
                      Cấp lại mật khẩu
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <CreateTeacherForm
          onCreated={(created) => {
            setNotice({ kind: 'ok', text: `Đã tạo tài khoản giáo viên ${created.fullName}.` });
            setCredentials({ title: `Tài khoản giáo viên ${created.fullName}`, accounts: [created] });
            data.reload();
          }}
        />
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Lớp</h2>
        {classes.length === 0 ? (
          <p className="text-sm text-slate-500">Chưa có lớp nào.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2">Tên lớp</th>
                <th className="px-3 py-2">Giáo viên phụ trách</th>
                <th className="px-3 py-2 text-right">Sĩ số</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {classes.map((c) => (
                <ClassRow
                  key={c.id}
                  classRoom={c}
                  teachers={teachers}
                  onChangeTeacher={(teacherId) => changeTeacher(c, teacherId)}
                  onRenamed={(name) => {
                    setNotice({ kind: 'ok', text: `Đã đổi tên lớp thành ${name}.` });
                    void refreshUser(); // tải lại tên lớp ở ô chọn lớp
                    data.reload();
                  }}
                />
              ))}
            </tbody>
          </table>
        )}
        <CreateClassForm
          teachers={teachers}
          onCreated={async (c) => {
            setNotice({ kind: 'ok', text: `Đã tạo lớp ${c.name}.` });
            await refreshUser(); // lớp mới được thêm vào danh sách lớp của ban giám hiệu
            data.reload();
          }}
        />
      </Card>

      {resetting && (
        <ResetTeacherDialog
          teacher={resetting}
          onClose={() => setResetting(undefined)}
          onDone={(credential) => {
            setResetting(undefined);
            setNotice(undefined);
            setCredentials({ title: `Mật khẩu mới của ${credential.fullName}`, accounts: [credential] });
            data.reload();
          }}
        />
      )}
    </div>
  );
}

function ClassRow({
  classRoom: c,
  teachers,
  onChangeTeacher,
  onRenamed,
}: {
  classRoom: ClassRoom;
  teachers: TeacherAccount[];
  onChangeTeacher: (teacherId: string) => void;
  onRenamed: (name: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(c.name);
  const [error, setError] = useState<string>();

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(undefined);
    try {
      const updated = await api.accounts.updateClass(c.id, { name });
      setEditing(false);
      onRenamed(updated.name);
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <tr>
      <td className="px-3 py-2 font-medium">
        {editing ? (
          <form onSubmit={save} className="flex items-center gap-2">
            <input
              aria-label="Tên lớp"
              className="w-28 rounded-lg border border-slate-300 px-2 py-1"
              value={name}
              maxLength={MAX_CLASS_NAME_LENGTH}
              onChange={(e) => setName(e.target.value)}
            />
            <Button type="submit" disabled={!name.trim()}>
              Lưu
            </Button>
            <Button variant="ghost" onClick={() => setEditing(false)}>
              Huỷ
            </Button>
            {error && <span className="text-xs text-red-700">{error}</span>}
          </form>
        ) : (
          <>
            {c.name}{' '}
            <button type="button" className="ml-1 text-xs text-sky-700 hover:underline" onClick={() => setEditing(true)}>
              Đổi tên
            </button>
          </>
        )}
      </td>
      <td className="px-3 py-2">
        <select
          aria-label={`Giáo viên lớp ${c.name}`}
          className="rounded-lg border border-slate-300 px-2 py-1"
          value={c.teacherId}
          onChange={(e) => onChangeTeacher(e.target.value)}
        >
          {!teachers.some((t) => t.id === c.teacherId) && <option value={c.teacherId}>–</option>}
          {teachers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.fullName}
            </option>
          ))}
        </select>
      </td>
      <td className="px-3 py-2 text-right tabular-nums">{c.studentIds.length}</td>
      <td className="px-3 py-2 text-right">
        <Link to={`/lop/${c.id}/hoc-sinh`} className="text-sky-800 hover:underline">
          Học sinh
        </Link>
      </td>
    </tr>
  );
}

function CreateTeacherForm({ onCreated }: { onCreated: (created: Credential & { id: string }) => void }) {
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const created = await api.accounts.createTeacher(fullName.trim(), username.trim() || undefined);
      setFullName('');
      setUsername('');
      onCreated(created);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-4 border-t border-slate-200 pt-4">
      <h3 className="mb-2 text-sm font-semibold">Thêm giáo viên</h3>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block min-w-56 flex-1 text-sm">
          Họ và tên
          <input
            className={inputClass}
            value={fullName}
            maxLength={MAX_FULL_NAME_LENGTH}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Nguyễn Thị Lan"
          />
        </label>
        <label className="block min-w-48 text-sm">
          Tên đăng nhập <span className="text-slate-500">(tuỳ chọn)</span>
          <input
            className={inputClass}
            value={username}
            maxLength={MAX_USERNAME_LENGTH}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Để trống: tự tạo"
          />
        </label>
        <Button type="submit" disabled={busy || fullName.trim().length < 2}>
          {busy ? 'Đang tạo…' : 'Tạo tài khoản'}
        </Button>
      </div>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </form>
  );
}

function CreateClassForm({ teachers, onCreated }: { teachers: TeacherAccount[]; onCreated: (c: ClassRoom) => Promise<void> }) {
  const [name, setName] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const c = await api.accounts.createClass(name.trim(), teacherId);
      setName('');
      setTeacherId('');
      await onCreated(c);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-4 border-t border-slate-200 pt-4">
      <h3 className="mb-2 text-sm font-semibold">Tạo lớp</h3>
      {teachers.length === 0 ? (
        <p className="text-sm text-slate-500">Cần tạo tài khoản giáo viên trước khi tạo lớp.</p>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          <label className="block w-40 text-sm">
            Tên lớp
            <input
              className={inputClass}
              value={name}
              maxLength={MAX_CLASS_NAME_LENGTH}
              onChange={(e) => setName(e.target.value)}
              placeholder="7A"
            />
          </label>
          <label className="block min-w-56 text-sm">
            Giáo viên phụ trách
            <select className={inputClass} value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
              <option value="">– Chọn giáo viên –</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName} ({t.username})
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" disabled={busy || !name.trim() || !teacherId}>
            {busy ? 'Đang tạo…' : 'Tạo lớp'}
          </Button>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </form>
  );
}

function ResetTeacherDialog({
  teacher,
  onClose,
  onDone,
}: {
  teacher: TeacherAccount;
  onClose: () => void;
  onDone: (credential: Credential) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function run() {
    setBusy(true);
    setError(undefined);
    try {
      const r = await api.accounts.resetPassword(teacher.id);
      onDone({ fullName: teacher.fullName, username: r.username, tempPassword: r.tempPassword });
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <Modal title={`Cấp lại mật khẩu cho ${teacher.fullName}?`} onClose={onClose}>
      <p className="text-sm text-slate-600">
        Giáo viên sẽ nhận mật khẩu tạm mới và phải đổi lại khi đăng nhập. Mọi phiên đăng nhập cũ bị đăng xuất.
      </p>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Huỷ
        </Button>
        <Button disabled={busy} onClick={run}>
          Cấp lại mật khẩu
        </Button>
      </div>
    </Modal>
  );
}
