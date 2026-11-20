import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import { AverageChart } from '../components/AverageChart';
import { ErrorTags } from '../components/ErrorTags';
import { StatusBadge } from '../components/StatusBadge';
import { TrendArrow } from '../components/TrendArrow';
import { Card, ErrorBox, Loading } from '../components/ui';
import { ERROR_LABELS, SKILL_CODES, STATUS_LABELS, SUPPORT_LABELS } from '../domain/labels';
import { RESULT_LABELS } from '../domain/rubric';
import { STATUS_RULES, effectiveColor, effectiveReason } from '../domain/status';
import { WEEKLY_RULES } from '../domain/weekly';
import type { StudentDetail } from '../api/types';
import { SKILL_LABELS, type Attempt, type GradingStatus, type QuestionType } from '../domain/types';
import { useAsync } from '../hooks/useAsync';
import { formatDate, formatDateTime, formatScore } from '../lib/format';

const TYPE_LABELS: Record<QuestionType, string> = {
  MCQ: 'Trắc nghiệm',
  ORDER: 'Sắp xếp',
  WRITE: 'Viết',
  SPEAK: 'Nói',
};

const GRADING_LABELS: Record<GradingStatus, string> = {
  LOCAL: 'Chưa gửi',
  PENDING: 'Đang chấm',
  GRADED: 'Máy/AI đã chấm',
  NEEDS_REVIEW: 'Máy nghe không rõ, chờ GV',
  TEACHER_EDITED: 'GV đã xem',
};

function ResultCell({ a }: { a: Attempt }) {
  if (!a.result) return <span className="text-slate-400">Chưa có điểm</span>;
  const cls = { PASS: 'text-emerald-700', PARTIAL: 'text-amber-700', FAIL: 'text-red-700' }[a.result];
  return (
    <span className={cls}>
      {a.rubric ? `${formatScore(a.rubric.total)}/10 · ` : ''}
      {RESULT_LABELS[a.result]}
    </span>
  );
}

export function StudentDetailPage() {
  const { studentId = '' } = useParams();
  const { data, error, loading } = useAsync(() => api.classes.getStudentDetail(studentId), [studentId]);

  if (error) return <ErrorBox message={error} />;
  if (loading || !data) return <Loading />;

  const { student, status, history } = data;
  const current = history.at(-1);

  return (
    <div className="space-y-5">
      <Link to="/lop" className="text-sm text-sky-700 hover:underline">
        ← Bảng theo dõi lớp
      </Link>

      <Card>
        <div className="flex flex-wrap items-start gap-4">
          <div>
            <h1 className="text-2xl font-semibold">{student.fullName}</h1>
            <p className="text-sm text-slate-500">
              {student.username}
              {student.dateOfBirth && ` · Sinh ngày ${new Date(student.dateOfBirth).toLocaleDateString('vi-VN')}`}
            </p>
          </div>
          <div className="ml-auto text-right">
            <StatusBadge color={effectiveColor(status)} />
            <p className="mt-1 text-sm">{effectiveReason(status)}</p>
            {status.overriddenByTeacher && (
              <p className="text-xs text-slate-500">
                GV đã đổi · Hệ thống xếp: {STATUS_LABELS[status.color]} – {status.reason}
              </p>
            )}
          </div>
        </div>
        <dl className="mt-4 flex flex-wrap gap-6 text-sm">
          <div>
            <dt className="text-slate-500">Điểm trung bình</dt>
            <dd className="text-xl font-semibold">
              {status.average ?? '–'} <TrendArrow trend={status.trend} />
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Bài tuần này</dt>
            <dd className="text-xl font-semibold">
              {data.completed}/{data.assigned}
            </dd>
          </div>
        </dl>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-semibold">6 kỹ năng {current && `(tuần ${formatDate(current.weekStart)})`}</h2>
          {!current ? (
            <p className="text-sm text-slate-500">Em chưa làm bài đánh giá đầu vào.</p>
          ) : (
            <ul className="space-y-2">
              {SKILL_CODES.map((code) => {
                const v = current.scores[code];
                const weak = v !== null && v < STATUS_RULES.weakSkillBelow;
                return (
                  <li key={code} className="flex items-center gap-3 text-sm">
                    <span className="w-44 shrink-0">{SKILL_LABELS[code]}</span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${weak ? 'bg-red-500' : 'bg-sky-600'}`}
                        style={{ width: `${v ?? 0}%` }}
                      />
                    </div>
                    <span className={`w-10 text-right tabular-nums font-semibold ${weak ? 'text-red-700' : ''}`}>
                      {v ?? '–'}
                    </span>
                    <span className="w-4 text-center">
                      <TrendArrow trend={data.skillTrends[code]} />
                    </span>
                    {weak && <span className="text-xs text-red-700">yếu</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="mb-3 font-semibold">Điểm trung bình theo tuần</h2>
          <AverageChart history={history} />
          {history.length > 0 && (
            <table className="mt-3 w-full text-center text-xs">
              <thead className="text-slate-500">
                <tr>
                  <th className="text-left font-normal">Tuần</th>
                  {SKILL_CODES.map((c) => (
                    <th key={c} className="font-normal" title={SKILL_LABELS[c]}>
                      {c === 'DD' ? 'DĐ' : c}
                    </th>
                  ))}
                  <th className="font-normal">TB</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {history.map((h) => (
                  <tr key={h.weekStart}>
                    <td className="text-left">{formatDate(h.weekStart)}</td>
                    {SKILL_CODES.map((c) => {
                      const v = h.scores[c];
                      return (
                        <td key={c} className={v !== null && v < STATUS_RULES.weakSkillBelow ? 'font-semibold text-red-700' : ''}>
                          {v ?? '–'}
                        </td>
                      );
                    })}
                    <td className="font-semibold">{h.average ?? '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <ErrorCounterCard detail={data} />
        <LiveWeekCard detail={data} />
      </div>

      {data.approvedComments.length > 0 && (
        <Card>
          <h2 className="mb-2 font-semibold">Nhận xét đã duyệt</h2>
          {data.approvedComments.map((p) => (
            <p key={p.id} className="text-sm">
              {p.editedBody ?? p.body}
            </p>
          ))}
        </Card>
      )}

      <Card className="!p-0">
        <h2 className="px-5 pt-5 font-semibold">Bài làm gần đây</h2>
        {data.attempts.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">Chưa có bài làm.</p>
        ) : (
          <table className="mt-3 w-full text-left text-sm">
            <thead className="border-y border-slate-200 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2">Thời gian</th>
                <th className="px-4 py-2">Câu hỏi</th>
                <th className="px-4 py-2">Kỹ năng</th>
                <th className="px-4 py-2">Kết quả</th>
                <th className="px-4 py-2">Loại lỗi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.attempts.map(({ attempt: a, question: q }) => (
                <tr key={a.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-2 text-slate-500">{formatDateTime(a.submittedAt)}</td>
                  <td className="px-4 py-2">
                    <span className="mr-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                      {TYPE_LABELS[q.type]}
                    </span>
                    {q.prompt}
                    {(q.type === 'WRITE' || q.type === 'SPEAK') && (
                      <span className="block text-xs text-slate-500">{GRADING_LABELS[a.gradingStatus]}</span>
                    )}
                  </td>
                  <td className="px-4 py-2">{SKILL_LABELS[q.skill]}</td>
                  <td className="whitespace-nowrap px-4 py-2">
                    <ResultCell a={a} />
                  </td>
                  <td className="px-4 py-2">
                    <ErrorTags codes={a.errorCodes} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

/** Bộ đếm "cùng một lỗi 3 lần trong tuần, cùng kỹ năng" (chỉ giáo viên / ban giám hiệu thấy). */
function ErrorCounterCard({ detail }: { detail: StudentDetail }) {
  const counts = detail.errorCounts ?? [];
  const threshold = WEEKLY_RULES.sameErrorThreshold;
  return (
    <Card>
      <h2 className="font-semibold">Lỗi lặp lại tuần này</h2>
      <p className="mb-3 text-xs text-slate-500">
        Cùng một lỗi {threshold} lần trong tuần, cùng kỹ năng thì nên đổi cách hỗ trợ. Số lần tự tính lại khi cô sửa loại lỗi.
      </p>
      {counts.length === 0 ? (
        <p className="text-sm text-slate-500">Tuần này em chưa mắc lỗi nào.</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-slate-500">
            <tr>
              <th className="py-1 font-normal">Kỹ năng</th>
              <th className="py-1 font-normal">Loại lỗi</th>
              <th className="py-1 text-right font-normal">Số lần</th>
              <th className="py-1 pl-3 font-normal">Cách hỗ trợ gợi ý</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {counts.map((c) => (
              <tr key={`${c.skill}-${c.errorCode}`} className={c.reached ? 'bg-amber-50' : ''}>
                <td className="py-1.5">{SKILL_LABELS[c.skill]}</td>
                <td className="py-1.5">
                  <b>{c.errorCode}</b> · {ERROR_LABELS[c.errorCode]}
                </td>
                <td className={`py-1.5 text-right tabular-nums ${c.reached ? 'font-semibold text-amber-900' : ''}`}>
                  {c.count}/{threshold}
                </td>
                <td className="py-1.5 pl-3">
                  {c.reached ? (
                    <span className="font-medium text-amber-900">{SUPPORT_LABELS[c.support]}</span>
                  ) : (
                    <span className="text-slate-400">–</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

/** Hồ sơ trong tuần: tính ngay từ bài làm tuần này (đổi khi cô sửa điểm). Màu chỉ đổi khi chốt tuần / đánh giá lại. */
function LiveWeekCard({ detail }: { detail: StudentDetail }) {
  const live = detail.currentWeek;
  if (!live) return null;
  return (
    <Card>
      <h2 className="font-semibold">Hồ sơ trong tuần (tạm tính)</h2>
      <p className="mb-3 text-xs text-slate-500">
        Tính từ {live.attemptCount} bài đã có điểm tuần {formatDate(live.weekStart)}, cập nhật ngay khi cô sửa điểm. Màu
        chỉ đổi khi chốt tuần (sáng thứ Hai) hoặc khi bấm "Đánh giá lại".
      </p>
      {live.attemptCount === 0 ? (
        <p className="text-sm text-slate-500">Tuần này em chưa có bài nào được chấm.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          {SKILL_CODES.map((code) => {
            const v = live.scores[code];
            const weak = v !== null && v < STATUS_RULES.weakSkillBelow;
            return (
              <li key={code} className="flex justify-between gap-2">
                <span className="text-slate-600">{SKILL_LABELS[code]}</span>
                <span className={`tabular-nums font-semibold ${weak ? 'text-red-700' : ''}`}>{v ?? '–'}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
