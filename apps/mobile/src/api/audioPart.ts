import { File } from 'expo-file-system';

import type { AudioPart } from './http';

/**
 * Android/iOS: trả về File của expo-file-system (implements Blob, có name/type/bytes()).
 * Từ Expo SDK 5x, fetch toàn cục là expo/fetch: FormData KHÔNG nhận kiểu React Native { uri, name, type }
 * nữa (lỗi "Unsupported FormDataPart implementation"), chỉ nhận string, Blob hoặc đối tượng có bytes().
 * Tên file (kèm đuôi .m4a) lấy từ File.name để server nhận đúng định dạng.
 */
export async function makeAudioPart(uri: string, _name: string, _type: string): Promise<AudioPart> {
  return new File(uri) as unknown as AudioPart;
}
