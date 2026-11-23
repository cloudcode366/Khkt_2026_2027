// Kiểm tra cấu trúc câu hỏi — bản TS của backend Domain/QuestionValidator.cs (dùng cho bản mock và kiểm tra trước
// khi gửi file Excel). Giữ hai bên cùng quy tắc (design.md task 11-22-question-bank-practice).
import type { ErrorCode, Option, Question, QuestionType, SkillCode } from '../domain/types';

export const MAX_PROMPT = 500;
export const MAX_PASSAGE = 1500;
export const MAX_HINT = 300;
export const MAX_TOPIC = 200;

/** Mã lỗi được gắn cho đáp án sai trắc nghiệm / thứ tự sai (không dùng D1, D2, OTHER). */
export const CHOICE_ERROR_CODES: ErrorCode[] = ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3', 'C4'];

const TYPES: QuestionType[] = ['MCQ', 'ORDER', 'WRITE', 'SPEAK'];
const SKILLS: SkillCode[] = ['NB', 'YC', 'NN', 'SX', 'DD', 'LN'];
const ID_RE = /^[a-z0-9-]+$/;

export const isValidQuestionId = (id: string | undefined): boolean => !!id && id.length <= 100 && ID_RE.test(id);

const blank = (s: string | undefined | null) => !s || !s.trim();
const distinct = (ids: string[]) => new Set(ids).size === ids.length;

/** Danh sách lỗi (tiếng Việt), rỗng = hợp lệ. Câu nội dung mới bắt buộc có chủ đề. */
export function validateQuestion(q: Question, { requireTopic = true } = {}): string[] {
  const errs: string[] = [];
  if (!isValidQuestionId(q.id)) errs.push('Mã câu chỉ gồm chữ thường không dấu, số và dấu gạch ngang (a-z, 0-9, -).');
  if (!TYPES.includes(q.type)) errs.push('Loại câu không hợp lệ.');
  if (!SKILLS.includes(q.skill)) errs.push('Kỹ năng không hợp lệ.');
  if (![1, 2, 3].includes(q.level)) errs.push('Bậc phải là 1, 2 hoặc 3.');
  if (requireTopic && blank(q.topic)) errs.push('Thiếu chủ đề.');
  if ((q.topic?.length ?? 0) > MAX_TOPIC) errs.push(`Chủ đề dài quá ${MAX_TOPIC} ký tự.`);
  if (blank(q.prompt)) errs.push('Thiếu nội dung câu hỏi.');
  else if (q.prompt.length > MAX_PROMPT) errs.push(`Câu hỏi dài quá ${MAX_PROMPT} ký tự.`);
  if ((q.passage?.length ?? 0) > MAX_PASSAGE) errs.push(`Đoạn đọc dài quá ${MAX_PASSAGE} ký tự.`);
  if ((q.hint?.length ?? 0) > MAX_HINT) errs.push(`Gợi ý dài quá ${MAX_HINT} ký tự.`);

  if (q.type === 'MCQ') {
    const opts = q.options ?? [];
    const ids = opts.map((o) => o.id);
    if (opts.length < 3 || opts.length > 4 || !distinct(ids)) errs.push('Câu trắc nghiệm cần 3–4 đáp án, mã đáp án khác nhau.');
    if (!q.correctOptionId || !ids.includes(q.correctOptionId)) errs.push('Đáp án đúng không nằm trong các đáp án.');
    for (const o of opts) {
      if (blank(o.text)) errs.push(`Đáp án ${o.id} để trống.`);
      if (o.id === q.correctOptionId) {
        if (o.errorCode) errs.push('Đáp án đúng không được có mã lỗi.');
      } else if (!o.errorCode || !CHOICE_ERROR_CODES.includes(o.errorCode)) {
        errs.push(`Đáp án sai ${o.id} thiếu mã lỗi hoặc mã lỗi không hợp lệ (dùng ${CHOICE_ERROR_CODES.join(', ')}).`);
      }
    }
  } else if (q.type === 'ORDER') {
    const items = q.items ?? [];
    const ids = items.map((i) => i.id);
    if (items.length < 3 || items.length > 5 || !distinct(ids)) errs.push('Câu sắp xếp cần 3–5 sự kiện, mã sự kiện khác nhau.');
    for (const i of items) if (blank(i.text)) errs.push(`Sự kiện ${i.id} để trống.`);
    const order = [...(q.correctOrder ?? [])].sort();
    const sortedIds = [...ids].sort();
    if (order.length !== sortedIds.length || order.some((id, k) => id !== sortedIds[k]))
      errs.push('Thứ tự đúng phải gồm đủ và đúng các sự kiện.');
    if (!CHOICE_ERROR_CODES.includes(q.orderErrorCode ?? 'B4')) errs.push('Mã lỗi sắp xếp không hợp lệ.');
  } else if (q.type === 'WRITE' || q.type === 'SPEAK') {
    const kp = q.keyPoints ?? [];
    if (kp.length < 1 || kp.length > 3 || kp.some(blank)) errs.push('Cần 1–3 ý chính (không để trống).');
    if (blank(q.sampleAnswer)) errs.push('Thiếu bài mẫu.');
  }
  return errs;
}

const t = (s: string | undefined) => (s && s.trim() ? s.trim() : undefined);

/**
 * Chuẩn hoá như server: cắt khoảng trắng, bỏ trường không thuộc loại câu, gán mặc định
 * (đáp án sai chưa có mã lỗi → A1; ORDER chưa có thứ tự → theo thứ tự sự kiện, mã lỗi → B4).
 */
export function normalizeQuestion(q: Question): Question {
  const base: Question = {
    id: q.id?.trim() ?? '',
    type: q.type,
    skill: q.skill,
    level: q.level,
    topic: t(q.topic),
    prompt: q.prompt?.trim() ?? '',
    passage: t(q.passage),
    hint: t(q.hint),
  };
  if (q.type === 'MCQ') {
    const correct = t(q.correctOptionId);
    return {
      ...base,
      correctOptionId: correct,
      options: q.options?.map((o): Option => {
        const id = o.id.trim();
        return { id, text: o.text.trim(), errorCode: id === correct ? undefined : (o.errorCode ?? 'A1') };
      }),
    };
  }
  if (q.type === 'ORDER') {
    const items = q.items?.map((i): Option => ({ id: i.id.trim(), text: i.text.trim() }));
    return {
      ...base,
      items,
      correctOrder: q.correctOrder?.length ? q.correctOrder.map((s) => s.trim()) : items?.map((i) => i.id),
      orderErrorCode: q.orderErrorCode ?? 'B4',
    };
  }
  return {
    ...base,
    keyPoints: q.keyPoints?.filter((k) => !blank(k)).map((k) => k.trim()),
    sampleAnswer: t(q.sampleAnswer),
    graderNote: t(q.graderNote),
  };
}

/** Bỏ các trường undefined (để so sánh / gửi JSON gọn). */
export function compactQuestion(q: Question): Question {
  return Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined)) as unknown as Question;
}
