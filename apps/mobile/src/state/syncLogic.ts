// Logic thuần của hàng đợi đồng bộ (không đụng React / bộ nhớ máy) để unit test được.
import type { GradingUpdate, SubmitResult } from '../api/types';
import type { Attempt } from '../domain/types';

/**
 * File ghi âm câu SPEAK chờ gửi lên server. File được giữ trên máy tới khi gửi xong, gửi xong thì xoá ngay
 * (server đã lưu 30 ngày, K9).
 */
export interface AudioUpload {
  attemptId: string;
  fileUri: string;
  /**
   * ISO, lúc server đã nhận file. Có trường này nghĩa là file trên máy được phép xoá
   * (bản cũ giữ thêm 30 ngày; bản mới đánh dấu rồi xoá ngay, phòng app bị tắt giữa chừng).
   */
  uploadedAt?: string;
}

/**
 * Áp kết quả gửi lô vào danh sách bài làm.
 * - ACCEPTED / DUPLICATE: đã gửi thành công.
 * - REJECTED: server không nhận (lỗi dữ liệu, gửi lại cũng vậy) → thôi gửi; câu đang chờ chấm chuyển NEEDS_REVIEW
 *   để màn hình không treo ở "Đang chấm…".
 */
export function applySubmitResults(attempts: Attempt[], results: SubmitResult[]): Attempt[] {
  const byId = new Map(results.map((r) => [r.id, r]));
  return attempts.map((a) => {
    const r = byId.get(a.id);
    if (!r) return a;
    if (r.status === 'REJECTED') {
      return { ...a, synced: true, gradingStatus: a.gradingStatus === 'PENDING' ? 'NEEDS_REVIEW' : a.gradingStatus };
    }
    return { ...a, synced: true };
  });
}

/** Áp kết quả chấm (SignalR hoặc hỏi lại). Trường không có trong update giữ nguyên (server không gửi mã lỗi cho học sinh). */
export function applyGradingUpdates(attempts: Attempt[], updates: GradingUpdate[]): Attempt[] {
  if (updates.length === 0) return attempts;
  const byId = new Map(updates.map((u) => [u.id, u]));
  let changed = false;
  const next = attempts.map((a) => {
    const u = byId.get(a.id);
    if (!u) return a;
    changed = true;
    return {
      ...a,
      gradingStatus: u.gradingStatus,
      ...(u.rubric ? { rubric: u.rubric } : {}),
      ...(u.result ? { result: u.result } : {}),
    };
  });
  return changed ? next : attempts;
}

/** Bài viết/nói đã gửi lên và còn chờ chấm. */
export function pendingGradingIds(attempts: Attempt[]): string[] {
  return attempts.filter((a) => a.synced && a.gradingStatus === 'PENDING').map((a) => a.id);
}

/** File ghi âm cần gửi: bài đã lên server, file chưa gửi. */
export function audioToUpload(queue: AudioUpload[], attempts: Attempt[]): AudioUpload[] {
  const synced = new Set(attempts.filter((a) => a.synced).map((a) => a.id));
  return queue.filter((e) => !e.uploadedAt && synced.has(e.attemptId));
}

/** File đã gửi xong (server đã nhận) → xoá khỏi máy. File chưa gửi không bao giờ nằm trong danh sách này. */
export function uploadedAudio(queue: AudioUpload[]): AudioUpload[] {
  return queue.filter((e) => Boolean(e.uploadedAt));
}
