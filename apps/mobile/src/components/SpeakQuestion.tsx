import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, font } from '../theme/theme';
import type { QuestionProps } from './questions';
import { BigButton, Card, Notice } from './ui';

/** K9: tối đa 2 bản ghi, nghe lại, chọn 1 bản; bản không chọn xoá khỏi máy ngay. */
export const MAX_TAKES = 2;

function deleteFile(uri: string) {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // bỏ qua: file có thể đã bị hệ thống dọn
  }
}

/** Chuyển bản được chọn từ thư mục cache sang thư mục tài liệu để không bị hệ thống xoá khi còn chờ gửi. */
async function keepChosen(uri: string): Promise<string> {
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

function formatSeconds(ms: number): string {
  const sec = Math.floor(ms / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

export function SpeakQuestion({ question, onSubmit, submitting }: QuestionProps) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recState = useAudioRecorderState(recorder);
  const player = useAudioPlayer(null);
  const playerStatus = useAudioPlayerStatus(player);

  const [takes, setTakes] = useState<string[]>([]);
  const [chosen, setChosen] = useState<number | null>(null);
  const [playingIdx, setPlayingIdx] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Đã nộp/bỏ qua chưa (chống bấm 2 lần) + danh sách bản ghi mới nhất cho bước dọn dẹp khi rời màn hình
  const doneRef = useRef(false);
  const takesRef = useRef<string[]>([]);
  useEffect(() => {
    takesRef.current = takes;
  }, [takes]);

  // Rời màn hình mà chưa nộp (ví dụ bấm quay lại): xoá mọi bản ghi để không còn file thừa trên máy (K9)
  useEffect(
    () => () => {
      if (!doneRef.current) takesRef.current.forEach(deleteFile);
    },
    [],
  );

  const start = async () => {
    setError(null);
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setError('Em cần cho phép ứng dụng dùng micro để ghi âm nhé.');
        return;
      }
      player.pause();
      setPlayingIdx(null);
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch {
      setError('Chưa ghi âm được. Em thử lại nhé.');
    }
  };

  const stop = async () => {
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      const uri = recorder.uri;
      if (uri) {
        setTakes((t) => [...t, uri]);
        setChosen(takes.length); // chọn sẵn bản vừa ghi
      }
    } catch {
      setError('Chưa lưu được bản ghi. Em thử lại nhé.');
    }
  };

  const play = (idx: number) => {
    if (playingIdx === idx && playerStatus.playing) {
      player.pause();
      setPlayingIdx(null);
      return;
    }
    player.replace({ uri: takes[idx] });
    player.play();
    setPlayingIdx(idx);
  };

  const submit = async () => {
    if (chosen === null || doneRef.current) return;
    doneRef.current = true;
    player.pause();
    // Bản không chọn bị xoá ngay khỏi máy (K9)
    takes.forEach((uri, i) => {
      if (i !== chosen) deleteFile(uri);
    });
    const audioUri = await keepChosen(takes[chosen]);
    onSubmit({ audioUri });
  };

  const skip = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    player.pause();
    takes.forEach(deleteFile);
    onSubmit({});
  };

  const isRecording = recState.isRecording;
  const canRecordMore = takes.length < MAX_TAKES;

  return (
    <View style={{ gap: 12 }}>
      {question.hint ? <Text style={st.helper}>Gợi ý: {question.hint}</Text> : null}
      <Text style={st.helper}>Em được ghi âm tối đa {MAX_TAKES} lần, nghe lại rồi chọn một bản để nộp.</Text>
      {error ? <Notice text={error} tone="error" /> : null}

      {isRecording ? (
        <Card style={{ alignItems: 'center' }}>
          <Text style={st.recording}>● Đang ghi âm… {formatSeconds(recState.durationMillis)}</Text>
          <BigButton label="Dừng ghi âm" onPress={stop} />
        </Card>
      ) : canRecordMore ? (
        <BigButton label={takes.length === 0 ? '🎤 Bắt đầu ghi âm' : '🎤 Ghi âm lại (lần 2)'} onPress={start} variant={takes.length === 0 ? 'primary' : 'secondary'} />
      ) : null}

      {takes.map((_, i) => (
        <Card key={i} style={chosen === i ? { borderColor: colors.primary, borderWidth: 2 } : undefined}>
          <Text style={st.takeTitle}>Bản ghi {i + 1}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <BigButton label={playingIdx === i && playerStatus.playing ? '⏸ Dừng' : '▶ Nghe lại'} variant="secondary" onPress={() => play(i)} disabled={isRecording} />
            </View>
            <View style={{ flex: 1 }}>
              <BigButton label={chosen === i ? '✓ Đã chọn' : 'Chọn bản này'} variant={chosen === i ? 'primary' : 'secondary'} onPress={() => setChosen(i)} disabled={isRecording} />
            </View>
          </View>
        </Card>
      ))}

      <BigButton label="Nộp bản đã chọn" onPress={submit} disabled={chosen === null || isRecording} loading={submitting} />
      <BigButton label="Bỏ qua câu này" variant="ghost" onPress={skip} disabled={isRecording || submitting} />
    </View>
  );
}

const st = StyleSheet.create({
  helper: { fontSize: font.small, color: colors.muted, lineHeight: font.small * 1.4 },
  recording: { fontSize: font.heading, color: colors.offline, fontWeight: '700' },
  takeTitle: { fontSize: font.body, fontWeight: '700', color: colors.text },
});
