import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import type { ProposalAction } from '../api/types';
import { useCurrentUser } from '../auth/authContext';
import { useSelectedClass } from '../classes/selectedClass';
import { NoClass } from '../components/NoClass';
import { Button, Card, ErrorBox, Loading } from '../components/ui';
import { PROPOSAL_KIND_LABELS, SUPPORT_LABELS, SUPPORT_MODES } from '../domain/labels';
import { MAX_PLAN_COUNT, MAX_PROPOSAL_TEXT_LENGTH } from '../domain/limits';
import { WEEKLY_RULES } from '../domain/weekly';
import {
  SKILL_LABELS,
  type EditedPlan,
  type Level,
  type Proposal,
  type ProposalData,
  type ProposalDecision,
  type SupportMode,
  type User,
} from '../domain/types';
import { useAsync } from '../hooks/useAsync';
import { daysSince, formatDateTime } from '../lib/format';

/** Đề xuất chưa xử lý quá số ngày này thì nhắc giáo viên (đã chốt: 3 ngày). */
const REMIND_AFTER_DAYS = WEEKLY_RULES.remindAfterDays;
const QUICK_REJECT_REASONS = ['Tôi sẽ dạy trực tiếp trên lớp', 'Em đang ốm/nghỉ học', 'Đề xuất chưa hợp lý'];

const DECISION_VIEW: Record<Exclude<ProposalDecision, 'PENDING'>, { label: string; cls: string }> = {
  ACCEPTED: { label: '✓ Đã đồng ý', cls: 'bg-emerald-50 text-emerald-800' },
  EDITED: { label: '✎ Đã chỉnh sửa', cls: 'bg-sky-50 text-sky-800' },
  REJECTED: { label: '✕ Không áp dụng', cls: 'bg-slate-100 text-slate-600' },
};

export function ProposalsPage() {
  const { classId } = useSelectedClass();
  if (!classId) return <NoClass />;
  return <ProposalsView key={classId} classId={classId} />;
}

function ProposalsView({ classId }: { classId: string }) {
  const user = useCurrentUser();
  const { data, error, loading, reload } = useAsync(
    () => Promise.all([api.proposals.list(user, classId), api.classes.getDashboard(classId)]),
    [user, classId],
  );

  if (error) return <ErrorBox message={error} />;
  if (loading || !data) return <Loading />;

  const [proposals, dashboard] = data;
  const students = new Map(dashboard.rows.map((r) => [r.student.id, r.student]));
  const isTeacher = user.role === 'TEACHER';
  const pending = proposals.filter((p) => p.decision === 'PENDING');
  const done = proposals.filter((p) => p.decision !== 'PENDING').reverse();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">{isTeacher ? 'Đề xuất chờ duyệt' : 'Đề xuất đã được giáo viên duyệt'}</h1>
        <p className="text-sm text-slate-500">
          {isTeacher
            ? 'Hệ thống không tự áp dụng khi cô chưa xử lý; kế hoạch cũ được giữ nguyên.'
            : 'Ban giám hiệu chỉ thấy những đề xuất giáo viên đã đồng ý hoặc chỉnh sửa.'}
        </p>
      </div>

      {isTeacher && (
        <section className="space-y-3">
          {pending.length === 0 ? (
            <Card>
              <p className="text-slate-600">Không có đề xuất nào đang chờ.</p>
            </Card>
          ) : (
            pending.map((p) => (
              <ProposalCard key={p.id} proposal={p} students={students} actor={user} onChanged={reload} />
            ))
          )}
        </section>
      )}

      {done.length > 0 && (
        <section className="space-y-3">
          {isTeacher && <h2 className="pt-2 font-semibold text-slate-600">Đã xử lý</h2>}
          {done.map((p) => (
            <ProposalCard key={p.id} proposal={p} students={students} actor={user} onChanged={reload} />
          ))}
        </section>
      )}
      {!isTeacher && done.length === 0 && (
        <Card>
          <p className="text-slate-600">Chưa có đề xuất nào được duyệt.</p>
        </Card>
      )}
    </div>
  );
}

function ProposalCard({
  proposal: p,
  students,
  actor,
  onChanged,
}: {
  proposal: Proposal;
  students: Map<string, User>;
  actor: User;
  onChanged: () => void;
}) {
  const [mode, setMode] = useState<'view' | 'edit' | 'reject'>('view');
  const [editedBody, setEditedBody] = useState(p.editedBody ?? p.body);
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  // Kế hoạch tuần: giáo viên chỉnh số bài / bậc / cách hỗ trợ (lưu vào data.edited).
  const isPlan = p.kind === 'WEEKLY_PLAN';
  const basePlan = p.data?.edited ?? p.data;
  const [planCount, setPlanCount] = useState(basePlan?.count ? String(basePlan.count) : '');
  const [planLevel, setPlanLevel] = useState<Level | ''>(basePlan?.level ?? '');
  const [planSupport, setPlanSupport] = useState<SupportMode | ''>(basePlan?.support ?? '');
  const count = Number(planCount);
  const planValid = planCount.trim() === '' || (Number.isInteger(count) && count >= 1 && count <= MAX_PLAN_COUNT);
  const editedPlan: EditedPlan | undefined =
    isPlan && planCount.trim() !== '' && planValid
      ? { count, level: planLevel || undefined, support: planSupport || undefined }
      : undefined;

  const isPending = p.decision === 'PENDING';
  const canAct = isPending && actor.role === 'TEACHER';
  const overdue = isPending && daysSince(p.createdAt) >= REMIND_AFTER_DAYS;

  async function decide(action: ProposalAction) {
    setBusy(true);
    setError(undefined);
    try {
      await api.proposals.decide(actor, p.id, action);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <Card className={overdue ? 'ring-2 !ring-amber-400' : ''}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">{PROPOSAL_KIND_LABELS[p.kind]}</span>
        {overdue && (
          <span className="rounded bg-amber-100 px-2 py-0.5 font-medium text-amber-900">
            ⏰ Đã {daysSince(p.createdAt)} ngày chưa xử lý
          </span>
        )}
        {!isPending && (
          <span className={`rounded px-2 py-0.5 font-medium ${DECISION_VIEW[p.decision as Exclude<ProposalDecision, 'PENDING'>].cls}`}>
            {DECISION_VIEW[p.decision as Exclude<ProposalDecision, 'PENDING'>].label}
          </span>
        )}
        <span className="ml-auto text-slate-500">{formatDateTime(p.createdAt)}</span>
      </div>
      <h3 className="mt-2 font-semibold">💡 {p.title}</h3>
      <p className="mt-1 text-sm text-slate-500">
        Học sinh:{' '}
        {p.studentIds.map((id, i) => (
          <span key={id}>
            {i > 0 && ', '}
            <Link to={`/hoc-sinh/${id}`} className="text-sky-700 hover:underline">
              {students.get(id)?.fullName ?? id}
            </Link>
          </span>
        ))}
      </p>

      {mode !== 'edit' && isPlan && p.data && <PlanSummary data={p.data} />}

      {mode === 'edit' ? (
        <>
          {isPlan && (
            <div className="mt-3 flex flex-wrap items-end gap-3 rounded-lg bg-slate-50 p-3 text-sm">
              <label className="block">
                Số bài
                <input
                  type="number"
                  min={1}
                  max={MAX_PLAN_COUNT}
                  className={`mt-1 block w-20 rounded-lg border px-2 py-1 ${planValid ? 'border-slate-300' : 'border-red-500'}`}
                  value={planCount}
                  onChange={(e) => setPlanCount(e.target.value)}
                />
              </label>
              <label className="block">
                Bậc độ khó
                <select
                  className="mt-1 block rounded-lg border border-slate-300 px-2 py-1"
                  value={planLevel}
                  onChange={(e) => setPlanLevel(e.target.value ? (Number(e.target.value) as Level) : '')}
                >
                  <option value="">Giữ nguyên</option>
                  {[1, 2, 3].map((l) => (
                    <option key={l} value={l}>
                      Bậc {l}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                Cách hỗ trợ
                <select
                  className="mt-1 block rounded-lg border border-slate-300 px-2 py-1"
                  value={planSupport}
                  onChange={(e) => setPlanSupport(e.target.value as SupportMode | '')}
                >
                  <option value="">Giữ nguyên</option>
                  {SUPPORT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {SUPPORT_LABELS[m]}
                    </option>
                  ))}
                </select>
              </label>
              {!planValid && <p className="w-full text-xs text-red-700">Số bài phải từ 1 đến {MAX_PLAN_COUNT}.</p>}
              <p className="w-full text-xs text-slate-500">
                Số bài này được tính là "số bài được giao" của em trong tuần. Nhớ sửa cả câu chữ bên dưới cho khớp.
              </p>
            </div>
          )}
          <textarea
            className="mt-3 w-full rounded-lg border border-slate-300 p-3 text-sm"
            rows={4}
            value={editedBody}
            onChange={(e) => setEditedBody(e.target.value)}
            maxLength={MAX_PROPOSAL_TEXT_LENGTH}
          />
          <p className="text-right text-xs text-slate-500">
            {editedBody.length}/{MAX_PROPOSAL_TEXT_LENGTH}
          </p>
        </>
      ) : (
        <p className="mt-3 text-sm">{p.decision === 'EDITED' ? p.editedBody : p.body}</p>
      )}
      {p.decision === 'EDITED' && (
        <details className="mt-1 text-xs text-slate-500">
          <summary className="cursor-pointer">Đề xuất gốc của AI</summary>
          <p className="mt-1">{p.body}</p>
        </details>
      )}
      {p.decision === 'REJECTED' && p.rejectReason && (
        <p className="mt-1 text-xs text-slate-500">Lý do: {p.rejectReason}</p>
      )}

      {mode === 'reject' && (
        <div className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3 text-sm">
          <p className="text-slate-600">Lý do (không bắt buộc):</p>
          <div className="flex flex-wrap gap-1">
            {QUICK_REJECT_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={rejectReason === r}
                onClick={() => setRejectReason(rejectReason === r ? '' : r)}
                className={`rounded-full px-3 py-1 text-xs ring-1 ring-inset ${
                  rejectReason === r ? 'bg-slate-700 text-white ring-slate-700' : 'bg-white ring-slate-300 hover:bg-slate-100'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <input
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
            placeholder="Hoặc ghi lý do khác…"
            value={QUICK_REJECT_REASONS.includes(rejectReason) ? '' : rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            maxLength={MAX_PROPOSAL_TEXT_LENGTH}
          />
        </div>
      )}

      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}

      {canAct && (
        <div className="mt-4 flex flex-wrap gap-2">
          {mode === 'view' && (
            <>
              <Button disabled={busy} onClick={() => decide({ decision: 'ACCEPTED' })}>
                Đồng ý
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => setMode('edit')}>
                Chỉnh sửa
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => setMode('reject')}>
                Không áp dụng
              </Button>
            </>
          )}
          {mode === 'edit' && (
            <>
              <Button
                disabled={busy || !editedBody.trim() || !planValid}
                onClick={() => decide({ decision: 'EDITED', editedBody, ...(editedPlan ? { editedPlan } : {}) })}
              >
                Lưu bản chỉnh sửa
              </Button>
              <Button variant="secondary" onClick={() => setMode('view')}>
                Huỷ
              </Button>
            </>
          )}
          {mode === 'reject' && (
            <>
              <Button variant="danger" disabled={busy} onClick={() => decide({ decision: 'REJECTED', rejectReason })}>
                Xác nhận không áp dụng
              </Button>
              <Button variant="secondary" onClick={() => setMode('view')}>
                Huỷ
              </Button>
            </>
          )}
        </div>
      )}
    </Card>
  );
}

/** Tóm tắt kế hoạch tuần (bản AI đề xuất, và bản giáo viên chỉnh nếu có). */
function PlanSummary({ data }: { data: ProposalData }) {
  const describe = (d: { count?: number; level?: Level; support?: SupportMode }) =>
    [d.count && `${d.count} bài`, d.level && `bậc ${d.level}`, d.support && SUPPORT_LABELS[d.support]].filter(Boolean).join(' · ');
  const original = describe(data);
  if (!original) return null;
  return (
    <p className="mt-2 flex flex-wrap gap-2 text-xs">
      <span className="rounded bg-sky-50 px-2 py-0.5 text-sky-900">
        {data.skill && `${SKILL_LABELS[data.skill]}: `}
        {original}
      </span>
      {data.edited && (
        <span className="rounded bg-emerald-50 px-2 py-0.5 text-emerald-900">
          Cô đã chỉnh: {describe({ ...data, ...data.edited })}
        </span>
      )}
    </p>
  );
}
