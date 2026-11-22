/**
 * Bản web: bản ghi là blob URL (MediaRecorder của trình duyệt), chỉ sống trong phiên trang hiện tại.
 * Registry trong bộ nhớ ghi lại các bản ghi đang chờ gửi; tải lại trang thì registry rỗng →
 * audioFileExists = false → hàng đợi bỏ bản ghi và chuyển câu sang NEEDS_REVIEW (như khi file trên máy bị mất).
 */
const kept = new Set<string>();

export function deleteAudioFile(uri: string): void {
  kept.delete(uri);
  if (uri.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(uri);
    } catch {
      // bỏ qua
    }
  }
}

export function audioFileExists(uri: string): boolean {
  return kept.has(uri);
}

export async function keepAudioFile(uri: string): Promise<string> {
  kept.add(uri);
  return uri;
}
