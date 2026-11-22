import { Directory, File, Paths } from 'expo-file-system';

/** Xoá file ghi âm trên máy (bỏ qua nếu đã mất). */
export function deleteAudioFile(uri: string): void {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // bỏ qua: file có thể đã bị hệ thống dọn
  }
}

export function audioFileExists(uri: string): boolean {
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

/** Giữ bản ghi được chọn: chuyển từ thư mục cache sang thư mục tài liệu để không bị hệ thống xoá khi còn chờ gửi. */
export async function keepAudioFile(uri: string): Promise<string> {
  try {
    const dir = new Directory(Paths.document, 'recordings');
    dir.create({ intermediates: true, idempotent: true });
    const f = new File(uri);
    await f.move(dir);
    return f.uri;
  } catch {
    return uri;
  }
}
