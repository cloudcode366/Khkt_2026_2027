import type { AudioPart } from './http';

/** React Native: fetch đọc file từ { uri, name, type }. */
export async function makeAudioPart(uri: string, name: string, type: string): Promise<AudioPart> {
  return { uri, name, type };
}
