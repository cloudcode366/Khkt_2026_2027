import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import type { ReviewItem } from '../api/types';
import { useCurrentUser } from '../auth/authContext';
import { useSelectedClass } from '../classes/selectedClass';
import { NoClass } from '../components/NoClass';
import { ErrorTags } from '../components/ErrorTags';
import { Button, Card, ErrorBox, Loading } from '../components/ui';
import { ERROR_CODES, ERROR_LABELS } from '../domain/labels';
import {
  EXPRESSION_VALUES,
  FOCUS_VALUES,
  RESULT_LABELS,
  RUBRIC_MAX,
  buildRubric,
  clampContent,
  resultFromTotal,
} from '../domain/rubric';
import { SKILL_LABELS, type ErrorCode } from '../domain/types';
import { useAsync } from '../hooks/useAsync';
import { useAttemptGraded } from '../hooks/useAttemptGraded';
import { formatDateTime, formatScore } from '../lib/format';

export function ReviewPage() {
  const { classId } = useSelectedClass();
  if (!classId) return <NoClass />;
  return <ReviewView key={classId} classId={classId} />;
}

function ReviewView({ classId }: { classId: string }) {
  const { data, error, loading, reload } = useAsync(() => api.reviews.listPending(classId), [classId]);
  // Có bài mới chấm xong (hoặc vừa kết nối lại) → làm mới danh sách.
  useAttemptGraded(reload);

  if (error) return <ErrorBox message={error} />;
  if (loading || !data) return <Loading />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">Cần xem lại</h1>
        <p className="text-sm text-slate-500">
          Câu viết và câu nói AI đã chấm mà cô chưa xem. Cô sửa được từng tiêu chí và loại lỗi; hệ thống tính lại theo
          điểm cô sửa.
        </p>
      </div>
      {data.length === 0 ? (
        <Card>
          <p className="text-slate-600">Không còn bài nào cần xem lại.</p>
        </Card>
      ) : (
        data.map((item) => <ReviewCard key={item.attempt.id} item={item} onSaved={reload} />)
      )}
    </div>
  );
}

function ReviewCard({ item, onSaved }: { item: ReviewItem; onSaved: () => void }) {
  const user = useCurrentUser();
  const { attempt, question, student } = item;
  const needsReview = attempt.gradingStatus === 'NEEDS_REVIEW';
  const ai = attempt.rubric;

  const [contentText, setContentText] = useState(String(ai?.content ?? 0).replace('.', ','));
  // Chấp nhận dấu phẩy kiểu Việt Nam (4,7). Rỗng, chữ hoặc ngoài 0–7 thì báo lỗi, không lưu.
  const contentRaw = contentText.trim() === '' ? Number.NaN : Number(contentText.trim().replace(',', '.'));
  const contentInvalid = !Number.isFinite(contentRaw) || contentRaw < 0 || contentRaw > RUBRIC_MAX.content;
  const content = clampContent(contentRaw);
  const [focus, setFocus] = useState<number>(ai?.focus ?? 0);
  const [expression, setExpression] = useState<number>(ai?.expression ?? 0);
  const [codes, setCodes] = useState<ErrorCode[]>(attempt.errorCodes);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const rubric = buildRubric(content, focus, expression);
  const result = resultFromTotal(rubric.total);
  const keyPoints = question.keyPoints ?? [];
  const perPoint = keyPoints.length ? RUBRIC_MAX.content / keyPoints.length : RUBRIC_MAX.content;

  const toggle = (c: ErrorCode) => setCodes((cur) => (cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c]));

  async function save() {
    setBusy(true);
    setError(undefined);
    try {
      await api.reviews.saveReview(user, attempt.id, rubric, codes);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <Card className={needsReview ? 'ring-2 !ring-amber-400' : ''}>
      {needsReview && (
        <p className="-mx-5 -mt-5 mb-4 rounded-t-xl bg-amber-50 px-5 py-2 text-sm font-medium text-amber-900">
          ⚠ Máy nghe không rõ giọng nói nên chưa chấm. Cô nghe lại ghi âm rồi chấm giúp em.
        </p>
      )}
      <div className="flex flex-wrap items-baseline gap-x-3 text-sm text-slate-500">
        <Link to={`/hoc-sinh/${student.id}`} className="text-base font-semibold text-sky-800 hover:underline">
          {student.fullName}
        </Link>
        <span>{question.type === 'WRITE' ? 'Câu viết' : 'Câu nói'}</span>
        <span>· {SKILL_LABELS[question.skill]}</span>
        <span>· Bậc {question.level}</span>
        <span className="ml-auto">{formatDateTime(attempt.submittedAt)}</span>
      </div>
      <p className="mt-2 font-medium">{question.prompt}</p>

      <div className="mt-4 grid gap-5 lg:grid-cols-2">
        <div className="space-y-3 text-sm">
          <div>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
              {question.type === 'SPEAK' ? 'Chữ do máy chuyển từ giọng nói' : 'Bài làm của em'}
            </h3>
            <blockquote className="rounded-lg bg-slate-50 p-3 italic">{attempt.answer.text || '(bỏ trống)'}</blockquote>
            {question.type === 'SPEAK' && <AudioPlayer attemptId={attempt.id} hasAudio={!!attempt.answer.audioUri} />}
          </div>
          <div>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Ý chính (mỗi ý {formatScore(perPoint)} điểm)
            </h3>
            <ol className="list-decimal space-y-0.5 pl-5">
              {keyPoints.map((k) => (
                <li key={k}>{k}</li>
              ))}
            </ol>
          </div>
          {question.sampleAnswer && (
            <div>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Đáp án mẫu</h3>
              <p className="text-slate-600">{question.sampleAnswer}</p>
            </div>
          )}
          {question.graderNote && <p className="text-xs text-slate-500">Ghi chú cho người chấm: {question.graderNote}</p>}
          <div className="text-xs text-slate-500">
            AI chấm:{' '}
            {ai
              ? `Nội dung ${formatScore(ai.content)} · Trọng tâm ${ai.focus} · Diễn đạt ${formatScore(ai.expression)} → ${formatScore(ai.total)}/10`
              : 'chưa chấm'}
            <span className="ml-2 inline-block align-middle">
              <ErrorTags codes={attempt.errorCodes} />
            </span>
          </div>
        </div>

        <div className="space-y-4 rounded-lg bg-slate-50 p-4 text-sm">
          <label className="block">
            <span className="font-medium">① Nội dung</span> <span className="text-slate-500">(0–7, giữ 1 chữ số thập phân)</span>
            <input
              inputMode="decimal"
              value={contentText}
              onChange={(e) => setContentText(e.target.value)}
              onBlur={() => {
                if (!contentInvalid) setContentText(String(content).replace('.', ','));
              }}
              aria-invalid={contentInvalid}
              className={`mt-1 block w-28 rounded-lg border bg-white px-3 py-1.5 ${contentInvalid ? 'border-red-500' : 'border-slate-300'}`}
            />
            {contentInvalid && <span className="mt-1 block text-xs text-red-700">Nhập số từ 0 đến 7, ví dụ 4,7.</span>}
          </label>
          <ChoiceRow label="② Đúng trọng tâm" values={FOCUS_VALUES} value={focus} onChange={setFocus} />
          <ChoiceRow label="③ Diễn đạt" values={EXPRESSION_VALUES} value={expression} onChange={setExpression} />

          <div className="flex items-baseline gap-3 border-t border-slate-200 pt-3">
            <span className="text-slate-500">Tổng (làm tròn 0,5):</span>
            <span className="text-2xl font-semibold tabular-nums">{formatScore(rubric.total)}/10</span>
            <span
              className={`rounded px-2 py-0.5 text-xs font-medium ${
                { PASS: 'bg-emerald-100 text-emerald-800', PARTIAL: 'bg-amber-100 text-amber-800', FAIL: 'bg-red-100 text-red-800' }[result]
              }`}
            >
              {RESULT_LABELS[result]}
            </span>
          </div>

          <fieldset>
            <legend className="mb-1 font-medium">Loại lỗi</legend>
            <div className="flex flex-wrap gap-1">
              {ERROR_CODES.map((c) => {
                const on = codes.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    title={ERROR_LABELS[c]}
                    aria-pressed={on}
                    onClick={() => toggle(c)}
                    className={`rounded px-2 py-1 text-xs ring-1 ring-inset ${
                      on ? 'bg-violet-600 text-white ring-violet-600' : 'bg-white text-slate-700 ring-slate-300 hover:bg-violet-50'
                    }`}
                  >
                    {c === 'OTHER' ? 'Khác' : `${c} ${ERROR_LABELS[c]}`}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {error && <p className="text-red-700">{error}</p>}
          <div className="flex justify-end">
            <Button onClick={save} disabled={busy || contentInvalid}>
              {busy ? 'Đang lưu…' : 'Lưu và đánh dấu đã xem'}
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

function ChoiceRow({
  label,
  values,
  value,
  onChange,
}: {
  label: string;
  values: readonly number[];
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <span className="font-medium">{label}</span>
      <div className="mt-1 flex gap-1">
        {values.map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={value === v}
            onClick={() => onChange(v)}
            className={`w-12 rounded-lg py-1.5 ring-1 ring-inset ${
              value === v ? 'bg-sky-700 text-white ring-sky-700' : 'bg-white ring-slate-300 hover:bg-sky-50'
            }`}
          >
            {formatScore(v)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Phát ghi âm câu nói: tải file kèm token rồi phát bằng object URL. */
function AudioPlayer({ attemptId, hasAudio }: { attemptId: string; hasAudio: boolean }) {
  const [state, setState] = useState<{ url?: string; message?: string; busy?: boolean }>({});

  // Giải phóng object URL khi rời trang.
  useEffect(() => {
    const url = state.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [state.url]);

  if (!hasAudio) return <p className="mt-1 text-xs text-slate-500">🔊 Ghi âm: không có</p>;
  if (state.url) return <audio className="mt-2 w-full" controls autoPlay src={state.url} />;

  async function load() {
    setState({ busy: true });
    try {
      const blob = await api.reviews.getAudio(attemptId);
      if (blob) setState({ url: URL.createObjectURL(blob) });
      else setState({ message: 'Không còn file ghi âm (đã quá 30 ngày, chưa gửi lên hoặc dữ liệu giả lập).' });
    } catch (e) {
      setState({ message: e instanceof Error ? e.message : String(e) });
    }
  }

  return (
    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
      <button
        type="button"
        className="rounded border border-slate-300 px-2 py-0.5 text-sky-700 hover:bg-sky-50 disabled:opacity-50"
        onClick={() => void load()}
        disabled={state.busy}
      >
        {state.busy ? 'Đang tải…' : '🔊 Nghe ghi âm'}
      </button>
      {state.message && <span>{state.message}</span>}
    </p>
  );
}
