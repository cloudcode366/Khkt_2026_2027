import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import type { StudentAccount } from '../api/types';
import { useCurrentUser } from '../auth/authContext';
import { useSelectedClass } from '../classes/selectedClass';
import { CredentialsPanel, type Credential } from '../components/CredentialsPanel';
import { Modal } from '../components/Modal';
import { Button, Card, ErrorBox, Loading } from '../components/ui';
import { MAX_STUDENTS_PER_BATCH } from '../domain/limits';
import { useAsync } from '../hooks/useAsync';
import { formatDateOfBirth, parseStudentList } from '../lib/accounts';

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Học sinh của lớp: danh sách, thêm hàng loạt, cấp lại mật khẩu, gỡ khỏi lớp (giáo viên của lớp và ban giám hiệu). */
export function ClassStudentsPage() {
  const { classId = '' } = useParams();
  const user = useCurrentUser();
  const selected = useSelectedClass();
  const { setClassId } = selected;
  // Mở trang qua link của một lớp → lớp đó thành lớp đang xem ở các trang khác.
  useEffect(() => {
    if (user.classIds.includes(classId)) setClassId(classId);
  }, [classId, user.classIds, setClassId]);
  const { data, error, loading, reload } = useAsync(() => api.accounts.listStudents(classId), [classId]);
  const [adding, setAdding] = useState(false);
  const [credentials, setCredentials] = useState<{ title: string; accounts: Credential[] }>();
  const [confirm, setConfirm] = useState<{ kind: 'remove' | 'reset'; student: StudentAccount }>();
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string }>();

  const className = selected.classes.find((c) => c.id === classId)?.name;

  if (error) return <ErrorBox message={error} />;
  if (loading || !data) return <Loading />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start gap-3">
        <div>
          <h1 className="text-2xl font-semibold">
            Học sinh lớp {className ?? ''} <span className="text-slate-400">·</span> {data.length} em
          </h1>
          <p className="text-sm text-slate-500">
            <Link to="/lop" className="text-sky-800 hover:underline">
              ← Bảng theo dõi lớp
            </Link>
          </p>
        </div>
        {!adding && (
          <Button className="ml-auto" onClick={() => setAdding(true)}>
            Thêm học sinh
          </Button>
        )}
      </div>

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
          classLabel={className}
          onClose={() => setCredentials(undefined)}
        />
      )}

      {adding && (
        <AddStudentsForm
          classId={classId}
          onCancel={() => setAdding(false)}
          onCreated={(created) => {
            setAdding(false);
            setNotice({ kind: 'ok', text: `Đã thêm ${created.length} học sinh.` });
            setCredentials({ title: `Tài khoản của ${created.length} học sinh mới`, accounts: created });
            reload();
          }}
        />
      )}

      <Card className="!p-0">
        {data.length === 0 ? (
          <p className="p-5 text-slate-500">Lớp chưa có học sinh. Bấm "Thêm học sinh" để tạo tài khoản cho cả lớp.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Họ và tên</th>
                <th className="px-4 py-3">Tên đăng nhập</th>
                <th className="px-4 py-3">Ngày sinh</th>
                <th className="px-4 py-3">Mật khẩu</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((s, i) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 tabular-nums text-slate-500">{i + 1}</td>
                  <td className="px-4 py-3 font-medium">{s.fullName}</td>
                  <td className="px-4 py-3 font-mono">{s.username}</td>
                  <td className="px-4 py-3 tabular-nums">{formatDateOfBirth(s.dateOfBirth) || '–'}</td>
                  <td className="px-4 py-3">
                    {s.mustChangePassword ? (
                      <span className="text-amber-800">Chưa đổi mật khẩu tạm</span>
                    ) : (
                      <span className="text-emerald-800">Đã đổi</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <Button variant="ghost" onClick={() => setConfirm({ kind: 'reset', student: s })}>
                      Cấp lại mật khẩu
                    </Button>
                    <Button variant="ghost" className="!text-red-700" onClick={() => setConfirm({ kind: 'remove', student: s })}>
                      Gỡ khỏi lớp
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {confirm && (
        <ConfirmDialog
          kind={confirm.kind}
          student={confirm.student}
          onClose={() => setConfirm(undefined)}
          onConfirm={async () => {
            const s = confirm.student;
            if (confirm.kind === 'remove') {
              await api.accounts.removeStudent(classId, s.id);
              setNotice({ kind: 'ok', text: `Đã gỡ em ${s.fullName} khỏi lớp. Tài khoản bị khoá, bài làm cũ vẫn được giữ.` });
            } else {
              const r = await api.accounts.resetPassword(s.id);
              setCredentials({
                title: `Mật khẩu mới của em ${s.fullName}`,
                accounts: [{ fullName: s.fullName, username: r.username, tempPassword: r.tempPassword }],
              });
              setNotice(undefined);
            }
            setConfirm(undefined);
            reload();
          }}
        />
      )}
    </div>
  );
}

function ConfirmDialog({
  kind,
  student,
  onClose,
  onConfirm,
}: {
  kind: 'remove' | 'reset';
  student: StudentAccount;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const remove = kind === 'remove';

  async function run() {
    setBusy(true);
    setError(undefined);
    try {
      await onConfirm();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <Modal title={remove ? `Gỡ em ${student.fullName} khỏi lớp?` : `Cấp lại mật khẩu cho em ${student.fullName}?`} onClose={onClose}>
      <p className="text-sm text-slate-600">
        {remove
          ? 'Tài khoản của em sẽ bị khoá (không đăng nhập được nữa) và không còn trong danh sách lớp. Bài làm cũ vẫn được giữ.'
          : 'Em sẽ nhận mật khẩu tạm mới và phải đổi lại khi đăng nhập. Mọi phiên đăng nhập cũ của em bị đăng xuất.'}
      </p>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Huỷ
        </Button>
        <Button variant={remove ? 'danger' : 'primary'} disabled={busy} onClick={run}>
          {remove ? 'Gỡ khỏi lớp' : 'Cấp lại mật khẩu'}
        </Button>
      </div>
    </Modal>
  );
}

const PLACEHOLDER = `Nguyễn Văn An; 15/03/2013
Trần Thị Bình; 22/07/2013
Lê Văn Cường`;

function AddStudentsForm({
  classId,
  onCancel,
  onCreated,
}: {
  classId: string;
  onCancel: () => void;
  onCreated: (created: Credential[]) => void;
}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const parsed = useMemo(() => parseStudentList(text), [text]);
  const canSubmit = parsed.students.length > 0 && parsed.errors.length === 0 && !busy;

  async function submit() {
    setBusy(true);
    setError(undefined);
    try {
      const created = await api.accounts.addStudents(
        classId,
        parsed.students.map(({ fullName, dateOfBirth }) => ({ fullName, dateOfBirth })),
      );
      onCreated(created);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="mb-1 text-lg font-semibold">Thêm học sinh</h2>
      <p className="mb-3 text-sm text-slate-600">
        Dán danh sách, mỗi dòng một em: <code>Họ và tên</code> hoặc <code>Họ và tên; dd/mm/yyyy</code>. Dán thẳng từ Excel (cột
        họ tên, cột ngày sinh) cũng được. Tối đa {MAX_STUDENTS_PER_BATCH} em mỗi lần. Tên đăng nhập và mật khẩu tạm do hệ
        thống tự tạo.
      </p>
      <textarea
        aria-label="Danh sách học sinh"
        className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
        rows={8}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={PLACEHOLDER}
      />

      {parsed.errors.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {parsed.errors.map((e) => (
            <li key={`${e.line}-${e.message}`}>
              {e.line > 0 && <strong>Dòng {e.line}: </strong>}
              {e.message}
              {e.text && <span className="text-red-600"> ({e.text})</span>}
            </li>
          ))}
        </ul>
      )}

      {parsed.students.length > 0 && (
        <div className="mt-3">
          <p className="mb-1 text-sm text-slate-600">Xem trước: {parsed.students.length} học sinh</p>
          <div className="max-h-64 overflow-auto rounded-lg ring-1 ring-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2">Dòng</th>
                  <th className="px-3 py-2">Họ và tên</th>
                  <th className="px-3 py-2">Ngày sinh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {parsed.students.map((s) => (
                  <tr key={s.line}>
                    <td className="px-3 py-1.5 tabular-nums text-slate-500">{s.line}</td>
                    <td className="px-3 py-1.5">{s.fullName}</td>
                    <td className="px-3 py-1.5 tabular-nums">{formatDateOfBirth(s.dateOfBirth) || '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Huỷ
        </Button>
        <Button disabled={!canSubmit} onClick={submit}>
          {busy ? 'Đang tạo tài khoản…' : parsed.students.length ? `Tạo ${parsed.students.length} tài khoản` : 'Tạo tài khoản'}
        </Button>
      </div>
    </Card>
  );
}
