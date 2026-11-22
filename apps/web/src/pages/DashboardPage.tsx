import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import type { DashboardRow } from '../api/types';
import { useCurrentUser } from '../auth/authContext';
import { useSelectedClass } from '../classes/selectedClass';
import { Modal } from '../components/Modal';
import { NoClass } from '../components/NoClass';
import { StatusBadge } from '../components/StatusBadge';
import { TrendArrow } from '../components/TrendArrow';
import { Button, Card, ErrorBox, Loading } from '../components/ui';
import { STATUS_ICONS, STATUS_LABELS } from '../domain/labels';
import { MAX_OVERRIDE_REASON_LENGTH } from '../domain/limits';
import { effectiveColor, effectiveReason } from '../domain/status';
import type { StatusColor } from '../domain/types';
import { useAsync } from '../hooks/useAsync';
import { useAttemptGraded } from '../hooks/useAttemptGraded';
import { formatWeekRange } from '../lib/format';
import { WEEKLY_RULES } from '../domain/weekly';

const COLORS: StatusColor[] = ['RED', 'YELLOW', 'GREEN', 'NO_DATA'];

export function DashboardPage() {
  const { classId } = useSelectedClass();
  if (!classId) return <NoClass />;
  return <ClassDashboardView key={classId} classId={classId} />;
}

function ClassDashboardView({ classId }: { classId: string }) {
  const user = useCurrentUser();
  const { data, error, loading, reload } = useAsync(() => api.classes.getDashboard(classId), [classId]);
  const [editing, setEditing] = useState<DashboardRow>();
  const [reevaluating, setReevaluating] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string; created?: number }>();
  // Bài được chấm có thể đổi hồ sơ tuần đầu của học sinh → tải lại bảng.
  useAttemptGraded(reload);

  if (error) return <ErrorBox message={error} />;
  if (loading || !data) return <Loading />;

  const counts = COLORS.map((c) => ({ color: c, n: data.rows.filter((r) => effectiveColor(r.status) === c).length }));
  const canEdit = user.role === 'TEACHER';
  const overdue = data.overdueProposals ?? 0;

  async function reevaluate() {
    setReevaluating(true);
    setNotice(undefined);
    try {
      const r = await api.classes.reevaluate(user, classId);
      setNotice({
        kind: 'ok',
        text:
          `Đã đánh giá lại: tính lại điểm tuần cho ${r.updatedStudents} học sinh, ` +
          (r.createdProposals > 0 ? `có ${r.createdProposals} đề xuất mới chờ cô duyệt.` : 'không có đề xuất mới.'),
        created: r.createdProposals,
      });
      reload();
    } catch (e) {
      setNotice({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setReevaluating(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start gap-3">
        <div>
          <h1 className="text-2xl font-semibold">
            Lớp {data.classRoom.name} <span className="text-slate-400">·</span> {data.classRoom.studentIds.length} học
            sinh <span className="text-slate-400">·</span> Tuần {data.weekNumber}
          </h1>
          <p className="text-sm text-slate-500">
            {formatWeekRange(data.weekStart)} · Màu được tính lại mỗi sáng thứ Hai
            {canEdit ? ' hoặc khi cô bấm "Đánh giá lại".' : '.'}
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Link
            to={`/lop/${classId}/hoc-sinh`}
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-sky-700 ring-1 ring-inset ring-sky-200 hover:bg-sky-50"
          >
            Học sinh của lớp
          </Link>
          {canEdit && (
            <Button disabled={reevaluating} onClick={reevaluate}>
              {reevaluating ? 'Đang đánh giá lại…' : 'Đánh giá lại'}
            </Button>
          )}
        </div>
      </div>

      {notice && (
        <p
          role="status"
          className={`rounded-lg px-4 py-2 text-sm ${notice.kind === 'ok' ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-800'}`}
        >
          {notice.text}
          {notice.kind === 'ok' && !!notice.created && (
            <>
              {' '}
              <Link to="/de-xuat" className="font-medium underline">
                Xem đề xuất
              </Link>
            </>
          )}
        </p>
      )}

      {canEdit && overdue > 0 && (
        <p className="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-900 ring-1 ring-inset ring-amber-200">
          ⏰ Có {overdue} đề xuất chưa xử lý quá {WEEKLY_RULES.remindAfterDays} ngày. Hệ thống không tự áp dụng, kế hoạch cũ
          vẫn được giữ.{' '}
          <Link to="/de-xuat" className="font-medium underline">
            Xem đề xuất
          </Link>
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {counts.map(({ color, n }) => (
          <Card key={color} className="!p-4">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <span aria-hidden>{STATUS_ICONS[color]}</span> {STATUS_LABELS[color]}
            </div>
            <div className="mt-1 text-3xl font-semibold">{n}</div>
          </Card>
        ))}
      </div>

      <Card className="!p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Mức</th>
              <th className="px-4 py-3">Học sinh</th>
              <th className="px-4 py-3 text-right">Điểm TB</th>
              <th className="px-4 py-3 text-center">Xu hướng</th>
              <th className="px-4 py-3">Lý do</th>
              {canEdit && <th className="px-4 py-3" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.rows.map((row) => {
              const s = row.status;
              const overridden = !!s.overriddenByTeacher;
              return (
                <tr key={row.student.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <StatusBadge color={effectiveColor(s)} size="sm" />
                  </td>
                  <td className="px-4 py-3 font-medium">
                    <Link to={`/hoc-sinh/${row.student.id}`} className="text-sky-800 hover:underline">
                      {row.student.fullName}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{s.average ?? '–'}</td>
                  <td className="px-4 py-3 text-center text-lg">
                    <TrendArrow trend={s.trend} />
                  </td>
                  <td className="px-4 py-3">
                    <span>{effectiveReason(s)}</span>
                    {overridden && (
                      <span
                        className="ml-2 rounded bg-sky-50 px-1.5 py-0.5 text-xs font-medium text-sky-800 ring-1 ring-inset ring-sky-200"
                        title={`Hệ thống xếp: ${STATUS_LABELS[s.color]} – ${s.reason}`}
                      >
                        GV đã đổi
                      </span>
                    )}
                  </td>
                  {canEdit && (
                    <td className="px-4 py-3 text-right">
                      <Button variant="ghost" onClick={() => setEditing(row)}>
                        Đổi màu
                      </Button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      {editing && (
        <OverrideDialog
          row={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            reload();
          }}
        />
      )}
    </div>
  );
}

function OverrideDialog({ row, onClose, onSaved }: { row: DashboardRow; onClose: () => void; onSaved: () => void }) {
  const user = useCurrentUser();
  const s = row.status;
  const [color, setColor] = useState<StatusColor>(effectiveColor(s));
  const [reason, setReason] = useState(s.overriddenByTeacher?.reason ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <Modal title={`Đổi màu cho em ${row.student.fullName}`} onClose={onClose}>
      <p className="mb-3 text-sm text-slate-600">
        Hệ thống xếp: <StatusBadge color={s.color} size="sm" /> <span className="block pt-1">{s.reason}</span>
      </p>
      <div className="mb-3 grid grid-cols-2 gap-2">
        {COLORS.map((c) => (
          <label
            key={c}
            className={`flex cursor-pointer items-center gap-2 rounded-lg p-2 ring-1 ${color === c ? 'ring-2 ring-sky-600' : 'ring-slate-200'}`}
          >
            <input type="radio" name="color" checked={color === c} onChange={() => setColor(c)} />
            <StatusBadge color={c} size="sm" />
          </label>
        ))}
      </div>
      <label className="block text-sm">
        Lý do <span className="text-red-700">*</span>
        <textarea
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={MAX_OVERRIDE_REASON_LENGTH}
          placeholder="Ví dụ: Em nghỉ ốm 2 buổi nên chưa làm đủ bài"
        />
        <span className="block text-right text-xs text-slate-500">
          {reason.length}/{MAX_OVERRIDE_REASON_LENGTH}
        </span>
      </label>
      <p className="mt-1 text-xs text-slate-500">Màu này giữ tới lần đánh giá lại tuần sau.</p>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="mt-4 flex items-center justify-end gap-2">
        {s.overriddenByTeacher && (
          <Button
            variant="danger"
            className="mr-auto"
            disabled={busy}
            onClick={() => run(() => api.classes.clearOverride(user, row.student.id))}
          >
            Trả về màu hệ thống
          </Button>
        )}
        <Button variant="secondary" onClick={onClose}>
          Huỷ
        </Button>
        <Button
          disabled={busy || !reason.trim()}
          onClick={() => run(() => api.classes.overrideStatus(user, row.student.id, color, reason))}
        >
          Lưu
        </Button>
      </div>
    </Modal>
  );
}
