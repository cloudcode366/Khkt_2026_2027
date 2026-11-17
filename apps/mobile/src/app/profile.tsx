import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { RequireStudent } from '../components/RequireStudent';
import { Body, Card, Notice, ProgressBar, Screen, Title } from '../components/ui';
import { averageScore, temporarySkillScorer } from '../domain/als';
import { encouragement } from '../domain/encouragement';
import { SKILL_CODES, SKILL_LABELS, SkillScores } from '../domain/types';
import { useStudentData } from '../state/studentData';
import { colors, font } from '../theme/theme';

function barColor(score: number): string {
  if (score >= 70) return colors.success;
  if (score >= 50) return colors.primary;
  return '#E08A00';
}

function Profile() {
  const { assessment, attempts, pendingGradingCount, snapshot } = useStudentData();

  // Ưu tiên điểm tính từ bài làm trên máy (ALS tạm). Chưa làm bài thì hiện điểm tuần gần nhất từ server (nếu có).
  const { scores, source } = useMemo((): { scores: SkillScores | null; source: 'local' | 'server' | null } => {
    const graded = attempts.filter((a) => a.result);
    if (assessment && graded.length > 0) return { scores: temporarySkillScorer.score(graded, assessment.questions), source: 'local' };
    if (snapshot) return { scores: snapshot.scores, source: 'server' };
    return { scores: null, source: null };
  }, [attempts, assessment, snapshot]);

  if (!scores) {
    return (
      <Screen>
        <Title>Hồ sơ năng lực</Title>
        <Notice text="Em hãy làm bài đánh giá đầu vào để xem hồ sơ năng lực của mình nhé!" />
      </Screen>
    );
  }

  const avg = averageScore(scores);
  return (
    <Screen>
      <Title>Hồ sơ năng lực</Title>
      <Card style={{ backgroundColor: colors.successBg, borderColor: colors.successBg }}>
        <Body style={{ color: colors.success, fontWeight: '600' }}>{encouragement(scores)}</Body>
      </Card>
      {avg !== null ? <Body muted>Điểm trung bình: {Math.round(avg)}/100</Body> : null}
      {source === 'server' ? <Body muted>Kết quả tuần gần nhất do thầy cô cập nhật.</Body> : null}
      {pendingGradingCount > 0 ? <Body muted>Có {pendingGradingCount} câu đang chấm, điểm sẽ cập nhật sau.</Body> : null}

      <Card>
        {SKILL_CODES.map((code) => {
          const v = scores[code];
          return (
            <View key={code} style={{ gap: 6, marginBottom: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontSize: font.body, color: colors.text, fontWeight: '600', flex: 1 }}>{SKILL_LABELS[code]}</Text>
                <Text style={{ fontSize: font.body, color: colors.text, fontWeight: '700' }}>{v === null ? 'Chưa có' : v}</Text>
              </View>
              <ProgressBar value={v ?? 0} color={v === null ? colors.border : barColor(v)} />
            </View>
          );
        })}
      </Card>
    </Screen>
  );
}

export default function ProfileRoute() {
  return (
    <RequireStudent>
      <Profile />
    </RequireStudent>
  );
}
