import { useRef, useState, type ReactNode } from 'react';
import { api } from '../api';
import type { QuestionBankItem, QuestionFilter } from '../api/types';
import { useAuth } from '../auth/authContext';
import { Modal } from '../components/Modal';
import { Button, Card, ErrorBox, Loading } from '../components/ui';
import { ERROR_LABELS, SKILL_CODES } from '../domain/labels';
import { SKILL_LABELS, type Level, type Question, type QuestionType, type SkillCode, type User } from '../domain/types';
import { useAsync } from '../hooks/useAsync';
import { TEMPLATE_FILE_NAME, TYPE_NAMES, mergeServerErrors, type ParsedQuestionRow } from '../lib/questionExcel';

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const QUESTION_TYPES = Object.keys(TYPE_NAMES) as QuestionType[];
const selectClass = 'rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm text-slate-800';

/** Nguồn câu: câu chung (có sẵn / BGH nhập) hoặc câu riêng của một giáo viên. */
function sourceLabel(item: QuestionBankItem, viewer: User | null | undefined): string {
  if (!item.ownerId) return item.createdBy ? 'BGH nhập' : 'Có sẵn';
  if (item.ownerId === viewer?.id) return 'Của tôi';
  return item.ownerName ?? 'Giáo viên';
}

/** Giá trị ô "Nguồn": all | shared | mine | owner:<mã giáo viên> (chỉ BGH). */
function sourceValue(f: QuestionFilter): string {
  return f.ownerId ? `owner:${f.ownerId}` : (f.scope ?? 'all');
}

function applySource(f: QuestionFilter, value: string): QuestionFilter {
  if (value.startsWith('owner:')) return { ...f, scope: undefined, ownerId: value.slice('owner:'.length) };
  return { ...f, ownerId: undefined, scope: value === 'all' ? undefined : (value as QuestionFilter['scope']) };
}

/** Ngân hàng câu hỏi (giáo viên, ban giám hiệu): lọc, xem chi tiết, ẩn/hiện, nhập từ Excel. */
export function QuestionBankPage() {
  const { user } = useAuth();
  const isPrincipal = user?.role === 'PRINCIPAL';
  const [filter, setFilter] = useState<QuestionFilter>({});
  const teachers = useAsync(() => (isPrincipal ? api.accounts.listTeachers() : Promise.resolve([])), [isPrincipal]);
  const { data, error, loading, reload } = useAsync(() => api.questions.list(filter), [JSON.stringify(filter)]);
  const topics = useAsync(() => api.questions.topics(), []);
  const [detail, setDetail] = useState<QuestionBankItem>();
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string }>();
  const [importing, setImporting] = useState<ImportState>();
  const fileInput = useRef<HTMLInputElement>(null);

  async function downloadTemplate() {
    try {
      const { buildTemplateBlob } = await import('../lib/questionXlsx');
      const url = URL.createObjectURL(await buildTemplateBlob());
      const a = document.createElement('a');
      a.href = url;
      a.download = TEMPLATE_FILE_NAME;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setNotice({ kind: 'error', text: `Không tạo được file mẫu: ${errorText(e)}` });
    }
  }

  async function chooseFile(file: File) {
    setNotice(undefined);
    setImporting({ fileName: file.name, checking: true, rows: [], fileErrors: [] });
    try {
      const { readQuestionFile } = await import('../lib/questionXlsx');
      const parsed = await readQuestionFile(file);
      if (parsed.fileErrors.length) {
        setImporting({ fileName: file.name, checking: false, ...parsed });
        return;
      }
      // Gửi các dòng đã hợp lệ ở máy cho server kiểm tra (trùng mã với ngân hàng...), chưa lưu.
      const ready = parsed.rows.filter((r) => r.question && r.errors.length === 0);
      let rows = parsed.rows;
      if (ready.length) {
        const res = await api.questions.import(ready.map((r) => r.question!), true);
        const merged = new Map(mergeServerErrors(ready, res.errors).map((r) => [r.row, r]));
        rows = parsed.rows.map((r) => merged.get(r.row) ?? r);
      }
      setImporting({ fileName: file.name, checking: false, rows, fileErrors: [] });
    } catch (e) {
      setImporting({ fileName: file.name, checking: false, rows: [], fileErrors: [errorText(e)] });
    }
  }

  function updateItem(item: QuestionBankItem) {
    setDetail((d) => (d && d.question.id === item.question.id ? item : d));
    reload();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Ngân hàng câu hỏi</h1>
          <p className="text-sm text-slate-500">
            {isPrincipal
              ? 'Câu BGH nhập là câu chung, giao cho mọi lớp. BGH ẩn câu thì không lớp nào được giao nữa; bài làm cũ vẫn giữ nguyên.'
              : 'Câu bạn nhập chỉ giao cho lớp của bạn. Bạn ẩn câu thì chỉ lớp của bạn không được giao nữa; bài làm cũ vẫn giữ nguyên.'}
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          <Button variant="secondary" onClick={downloadTemplate}>
            Tải file mẫu
          </Button>
          <Button onClick={() => fileInput.current?.click()} disabled={importing?.checking}>
            Nhập từ Excel
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            aria-label="Chọn file Excel"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void chooseFile(f);
            }}
          />
        </div>
      </div>

      {notice && (
        <p
          role="status"
          className={`rounded-lg px-4 py-2 text-sm ${notice.kind === 'ok' ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-800'}`}
        >
          {notice.text}
        </p>
      )}

      {importing && (
        <ImportPanel
          state={importing}
          onCancel={() => setImporting(undefined)}
          onImported={(count) => {
            setImporting(undefined);
            setNotice({ kind: 'ok', text: `Đã nhập ${count} câu hỏi vào ngân hàng.` });
            reload();
            topics.reload();
          }}
        />
      )}

      <Card className="flex flex-wrap items-center gap-3 !py-3">
        <label className="flex items-center gap-1.5 text-sm text-slate-600">
          Nguồn
          <select
            aria-label="Lọc theo nguồn"
            className={selectClass}
            value={sourceValue(filter)}
            onChange={(e) => setFilter((f) => applySource(f, e.target.value))}
          >
            <option value="all">Tất cả</option>
            <option value="shared">Câu chung</option>
            {!isPrincipal && <option value="mine">Câu của tôi</option>}
            {(teachers.data ?? []).map((t) => (
              <option key={t.id} value={`owner:${t.id}`}>
                {t.fullName}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-sm text-slate-600">
          Chủ đề
          <select
            aria-label="Lọc theo chủ đề"
            className={selectClass}
            value={filter.topic ?? ''}
            onChange={(e) => setFilter((f) => ({ ...f, topic: e.target.value || undefined }))}
          >
            <option value="">Tất cả</option>
            {(topics.data ?? []).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-sm text-slate-600">
          Kỹ năng
          <select
            aria-label="Lọc theo kỹ năng"
            className={selectClass}
            value={filter.skill ?? ''}
            onChange={(e) => setFilter((f) => ({ ...f, skill: (e.target.value || undefined) as SkillCode | undefined }))}
          >
            <option value="">Tất cả</option>
            {SKILL_CODES.map((s) => (
              <option key={s} value={s}>
                {SKILL_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-sm text-slate-600">
          Bậc
          <select
            aria-label="Lọc theo bậc"
            className={selectClass}
            value={filter.level ?? ''}
            onChange={(e) => setFilter((f) => ({ ...f, level: e.target.value ? (Number(e.target.value) as Level) : undefined }))}
          >
            <option value="">Tất cả</option>
            {[1, 2, 3].map((l) => (
              <option key={l} value={l}>
                Bậc {l}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-sm text-slate-600">
          Loại
          <select
            aria-label="Lọc theo loại câu"
            className={selectClass}
            value={filter.type ?? ''}
            onChange={(e) => setFilter((f) => ({ ...f, type: (e.target.value || undefined) as QuestionType | undefined }))}
          >
            <option value="">Tất cả</option>
            {QUESTION_TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_NAMES[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={!!filter.includeHidden}
            onChange={(e) => setFilter((f) => ({ ...f, includeHidden: e.target.checked || undefined }))}
          />
          Hiện cả câu đã ẩn
        </label>
        {data && <span className="ml-auto text-sm text-slate-500">{data.length} câu</span>}
      </Card>

      {error ? (
        <ErrorBox message={error} />
      ) : loading || !data ? (
        <Loading />
      ) : (
        <Card className="!p-0">
          {data.length === 0 ? (
            <p className="p-5 text-slate-500">Không có câu hỏi nào khớp bộ lọc.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Chủ đề</th>
                  <th className="px-4 py-3">Loại</th>
                  <th className="px-4 py-3">Kỹ năng</th>
                  <th className="px-4 py-3">Bậc</th>
                  <th className="px-4 py-3">Câu hỏi</th>
                  <th className="px-4 py-3">Nguồn</th>
                  <th className="px-4 py-3 text-right">Lượt làm</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.map((item) => (
                  <QuestionRow
                    key={item.question.id}
                    item={item}
                    viewer={user}
                    onOpen={() => setDetail(item)}
                    onChanged={updateItem}
                    onError={(text) => setNotice({ kind: 'error', text })}
                  />
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {detail && (
        <QuestionDetail
          item={detail}
          viewer={user}
          onClose={() => setDetail(undefined)}
          onChanged={updateItem}
          onError={(text) => setNotice({ kind: 'error', text })}
        />
      )}
    </div>
  );
}

function HideButton({
  item,
  viewer,
  onChanged,
  onError,
}: {
  item: QuestionBankItem;
  viewer: User | null | undefined;
  onChanged: (item: QuestionBankItem) => void;
  onError: (text: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  // BGH đã ẩn toàn trường: giáo viên không bỏ ẩn được.
  if (viewer?.role === 'TEACHER' && item.hiddenBySchool) {
    return <span className="px-2 text-xs text-slate-500">BGH đã ẩn</span>;
  }
  return (
    <Button
      variant="ghost"
      className={item.hidden ? '' : '!text-red-700'}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          onChanged(await api.questions.setHidden(item.question.id, !item.hidden));
        } catch (e) {
          onError(errorText(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      {item.hidden ? 'Hiện lại' : 'Ẩn'}
    </Button>
  );
}

function HiddenBadge({ item }: { item: QuestionBankItem }) {
  return (
    <span className="mt-1 inline-block rounded bg-slate-100 px-1.5 text-xs text-slate-600">
      {item.hiddenBySchool ? 'BGH đã ẩn' : 'Đã ẩn'}
    </span>
  );
}

function QuestionRow({
  item,
  viewer,
  onOpen,
  onChanged,
  onError,
}: {
  item: QuestionBankItem;
  viewer: User | null | undefined;
  onOpen: () => void;
  onChanged: (item: QuestionBankItem) => void;
  onError: (text: string) => void;
}) {
  const q = item.question;
  return (
    <tr className={`hover:bg-slate-50 ${item.hidden ? 'text-slate-400' : ''}`}>
      <td className="px-4 py-3">{q.topic ?? '–'}</td>
      <td className="whitespace-nowrap px-4 py-3">{TYPE_NAMES[q.type]}</td>
      <td className="px-4 py-3" title={SKILL_LABELS[q.skill]}>
        {q.skill}
      </td>
      <td className="px-4 py-3 tabular-nums">{q.level}</td>
      <td className="max-w-md px-4 py-3">
        <button type="button" className="line-clamp-2 text-left hover:text-sky-800 hover:underline" onClick={onOpen}>
          {q.prompt}
        </button>
        {item.hidden && <HiddenBadge item={item} />}
      </td>
      <td className="whitespace-nowrap px-4 py-3">{sourceLabel(item, viewer)}</td>
      <td className="px-4 py-3 text-right tabular-nums">{item.attemptCount}</td>
      <td className="whitespace-nowrap px-4 py-3 text-right">
        <Button variant="ghost" onClick={onOpen}>
          Xem
        </Button>
        <HideButton item={item} viewer={viewer} onChanged={onChanged} onError={onError} />
      </td>
    </tr>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <div className="mt-0.5 text-sm text-slate-800">{children}</div>
    </div>
  );
}

function QuestionBody({ q }: { q: Question }) {
  return (
    <div className="space-y-3">
      <Field label="Câu hỏi">
        <p className="whitespace-pre-wrap">{q.prompt}</p>
      </Field>
      {q.passage && (
        <Field label="Đoạn đọc">
          <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3">{q.passage}</p>
        </Field>
      )}
      {q.type === 'MCQ' && (
        <Field label="Đáp án">
          <ul className="space-y-1">
            {q.options?.map((o) => (
              <li key={o.id} className={o.id === q.correctOptionId ? 'font-medium text-emerald-800' : ''}>
                {o.id.toUpperCase()}. {o.text}{' '}
                {o.id === q.correctOptionId ? (
                  <span className="text-xs">(đúng)</span>
                ) : (
                  o.errorCode && (
                    <span className="text-xs text-slate-500">
                      · {o.errorCode} {ERROR_LABELS[o.errorCode]}
                    </span>
                  )
                )}
              </li>
            ))}
          </ul>
        </Field>
      )}
      {q.type === 'ORDER' && (
        <Field label="Thứ tự đúng">
          <ol className="list-decimal space-y-1 pl-5">
            {(q.correctOrder ?? []).map((id) => (
              <li key={id}>{q.items?.find((i) => i.id === id)?.text ?? id}</li>
            ))}
          </ol>
        </Field>
      )}
      {(q.type === 'WRITE' || q.type === 'SPEAK') && (
        <>
          <Field label="Ý chính">
            <ul className="list-disc space-y-1 pl-5">
              {q.keyPoints?.map((k) => (
                <li key={k}>{k}</li>
              ))}
            </ul>
          </Field>
          {q.sampleAnswer && (
            <Field label="Bài mẫu">
              <p className="whitespace-pre-wrap">{q.sampleAnswer}</p>
            </Field>
          )}
          {q.graderNote && <Field label="Ghi chú chấm">{q.graderNote}</Field>}
        </>
      )}
      {q.hint && <Field label="Gợi ý cho học sinh">{q.hint}</Field>}
    </div>
  );
}

function QuestionDetail({
  item,
  viewer,
  onClose,
  onChanged,
  onError,
}: {
  item: QuestionBankItem;
  viewer: User | null | undefined;
  onClose: () => void;
  onChanged: (item: QuestionBankItem) => void;
  onError: (text: string) => void;
}) {
  const q = item.question;
  return (
    <Modal title="Chi tiết câu hỏi" onClose={onClose} wide>
      <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
        <span>
          Mã: <span className="font-mono">{q.id}</span>
        </span>
        <span>Chủ đề: {q.topic ?? '–'}</span>
        <span>{TYPE_NAMES[q.type]}</span>
        <span>{SKILL_LABELS[q.skill]}</span>
        <span>Bậc {q.level}</span>
        <span>{item.attemptCount} lượt làm</span>
        <span>Nguồn: {sourceLabel(item, viewer)}{item.ownerId ? ' (câu riêng)' : ' (câu chung)'}</span>
        {item.hidden && (
          <span className="font-medium text-slate-800">{item.hiddenBySchool ? 'BGH đã ẩn toàn trường' : 'Đã ẩn'}</span>
        )}
      </div>
      <QuestionBody q={q} />
      <div className="mt-5 flex justify-end gap-2">
        <HideButton item={item} viewer={viewer} onChanged={onChanged} onError={onError} />
        <Button variant="secondary" onClick={onClose}>
          Đóng
        </Button>
      </div>
    </Modal>
  );
}

interface ImportState {
  fileName: string;
  checking: boolean;
  rows: ParsedQuestionRow[];
  fileErrors: string[];
}

function ImportPanel({
  state,
  onCancel,
  onImported,
}: {
  state: ImportState;
  onCancel: () => void;
  onImported: (count: number) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const bad = state.rows.filter((r) => r.errors.length > 0);
  const good = state.rows.filter((r) => r.question && r.errors.length === 0);
  const canImport = !state.checking && state.fileErrors.length === 0 && bad.length === 0 && good.length > 0;

  async function confirm() {
    setBusy(true);
    setError(undefined);
    try {
      const res = await api.questions.import(good.map((r) => r.question!), false);
      if (res.errors.length) {
        setError(`Có ${res.errors.length} lỗi khi nhập (dữ liệu vừa thay đổi?). Hãy chọn lại file để kiểm tra.`);
        setBusy(false);
        return;
      }
      onImported(res.created);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 className="text-lg font-semibold">Nhập từ Excel</h2>
        <span className="text-sm text-slate-500">{state.fileName}</span>
      </div>

      {state.checking ? (
        <p className="text-sm text-slate-500">Đang đọc và kiểm tra file…</p>
      ) : state.fileErrors.length > 0 ? (
        <ErrorBox message={state.fileErrors.join(' ')} />
      ) : (
        <>
          <p className="text-sm">
            <span className="font-medium text-emerald-800">{good.length} câu hợp lệ</span>
            {bad.length > 0 && (
              <>
                {' · '}
                <span className="font-medium text-red-700">{bad.length} dòng có lỗi</span> — sửa trong file rồi chọn lại file. Chỉ
                nhập được khi tất cả các dòng đều hợp lệ.
              </>
            )}
          </p>

          {bad.length > 0 && (
            <div className="max-h-72 overflow-y-auto rounded-lg ring-1 ring-red-200">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-red-50 text-xs uppercase tracking-wide text-red-800">
                  <tr>
                    <th className="px-3 py-2">Dòng</th>
                    <th className="px-3 py-2">Lỗi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-red-100">
                  {bad.map((r) => (
                    <tr key={r.row}>
                      <td className="px-3 py-2 align-top tabular-nums">{r.row}</td>
                      <td className="px-3 py-2">
                        <ul className="list-disc pl-4">
                          {r.errors.map((m) => (
                            <li key={m}>{m}</li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {good.length > 0 && (
            <div className="max-h-80 overflow-y-auto rounded-lg ring-1 ring-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Dòng</th>
                    <th className="px-3 py-2">Chủ đề</th>
                    <th className="px-3 py-2">Loại</th>
                    <th className="px-3 py-2">Kỹ năng</th>
                    <th className="px-3 py-2">Bậc</th>
                    <th className="px-3 py-2">Câu hỏi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {good.map((r) => (
                    <tr key={r.row}>
                      <td className="px-3 py-2 tabular-nums">{r.row}</td>
                      <td className="px-3 py-2">{r.question!.topic}</td>
                      <td className="whitespace-nowrap px-3 py-2">{TYPE_NAMES[r.question!.type]}</td>
                      <td className="px-3 py-2">{r.question!.skill}</td>
                      <td className="px-3 py-2">{r.question!.level}</td>
                      <td className="px-3 py-2">{r.question!.prompt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Huỷ
        </Button>
        <Button onClick={confirm} disabled={!canImport || busy}>
          {busy ? 'Đang nhập…' : `Nhập ${good.length} câu`}
        </Button>
      </div>
    </Card>
  );
}
