import { router } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';
import { RequireStudent } from '../components/RequireStudent';
import { BigButton, Body, Card, Notice, Screen, Title } from '../components/ui';
import type { Attempt } from '../domain/types';
import { useOnline } from '../net/network';
import { useStudentData } from '../state/studentData';
import { colors, font } from '../theme/theme';

const RESULT_TEXT: Record<NonNullable<Attempt['result']>, string> = {
  PASS: 'Đạt ✅',
  PARTIAL: 'Đạt một phần 🔶',
  FAIL: 'Cố gắng thêm nhé 💪',
};

function Summary() {
  const { assessment, attempts, unsyncedCount } = useStudentData();
  const online = useOnline();
  if (!assessment) return null;

  const questionIds = new Set(assessment.questions.map((q) => q.id));
  const mine = attempts.filter((a) => questionIds.has(a.questionId));
  const byQuestion = new Map(assessment.questions.map((q) => [q.id, q]));
  const objective = mine.filter((a) => {
    const t = byQuestion.get(a.questionId)?.type;
    return t === 'MCQ' || t === 'ORDER';
  });
  const correct = objective.filter((a) => a.correct).length;
  const openEnded = mine.filter((a) => {
    const t = byQuestion.get(a.questionId)?.type;
    return t === 'WRITE' || t === 'SPEAK';
  });

  return (
    <Screen>
      <Title>Em đã hoàn thành bài! 🎉</Title>
      <Card>
        <Text style={{ fontSize: font.heading, fontWeight: '700', color: colors.text }}>
          Trắc nghiệm và sắp xếp: đúng {correct}/{objective.length} câu
        </Text>
        <Body muted>Cảm ơn em đã cố gắng làm bài!</Body>
      </Card>

      {openEnded.map((a) => {
        const q = byQuestion.get(a.questionId);
        if (!q) return null;
        const pending = a.gradingStatus === 'PENDING';
        const review = a.gradingStatus === 'NEEDS_REVIEW';
        return (
          <Card key={a.id}>
            <Text style={{ fontSize: font.body, fontWeight: '700', color: colors.text }}>{q.type === 'WRITE' ? '✍️ Câu viết' : '🎤 Câu nói'}</Text>
            <Body muted>{q.prompt}</Body>
            {pending ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <ActivityIndicator color={colors.primary} />
                <Body>{a.synced ? 'Đang chấm…' : 'Đang chờ gửi bài khi có mạng…'}</Body>
              </View>
            ) : review ? (
              <Body>Thầy cô sẽ nghe lại bài của em và chấm sau nhé.</Body>
            ) : a.rubric && a.result ? (
              <Body>
                {a.rubric.total.toLocaleString('vi-VN')}/10 · {RESULT_TEXT[a.result]}
              </Body>
            ) : (
              <Body muted>Em đã bỏ qua câu này.</Body>
            )}
          </Card>
        );
      })}

      {unsyncedCount > 0 && !online ? <Notice text="Máy đang mất mạng. Bài làm đã lưu an toàn trên máy và sẽ tự gửi khi có mạng." /> : null}

      <BigButton label="📊 Xem hồ sơ năng lực" onPress={() => router.push('/profile')} />
      <BigButton label="Về trang chính" variant="secondary" onPress={() => router.replace('/home')} />
    </Screen>
  );
}

export default function SummaryRoute() {
  return (
    <RequireStudent>
      <Summary />
    </RequireStudent>
  );
}
