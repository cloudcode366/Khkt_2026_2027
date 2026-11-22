import type { AudioPart } from './http';

/** Đuôi file theo kiểu MIME của MediaRecorder (Chrome: audio/webm, Safari: audio/mp4). */
function extensionOf(mime: string): string {
  const base = mime.split(';')[0].trim().toLowerCase();
  if (base === 'audio/webm' || base === 'video/webm') return 'webm';
  if (base === 'audio/mp4' || base === 'video/mp4' || base === 'audio/x-m4a' || base === 'audio/aac') return 'm4a';
  if (base === 'audio/ogg') return 'ogg';
  if (base === 'audio/wav' || base === 'audio/x-wav') return 'wav';
  return 'webm';
}

/** Web: bản ghi là blob URL → đọc ra Blob, đặt tên/kiểu theo blob.type (tên trong URL không có đuôi). */
export async function makeAudioPart(uri: string, _name: string, fallbackType: string): Promise<AudioPart> {
  const blob = await (await fetch(uri)).blob();
  const type = (blob.type || fallbackType).split(';')[0].trim();
  return new File([blob], `audio.${extensionOf(type)}`, { type });
}
