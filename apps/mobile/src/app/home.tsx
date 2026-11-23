import { router } from 'expo-router';
import { Switch, Text, View } from 'react-native';
import { RequireStudent } from '../components/RequireStudent';
import { BigButton, Body, Card, Notice, ProgressBar, Screen, Title } from '../components/ui';
import { setForcedOffline, useForcedOffline, useOnline } from '../net/network';
import { useSession } from '../state/session';
import { useStudentData } from '../state/studentData';
import { colors, font } from '../theme/theme';

function firstName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  return parts[parts.length - 1] ?? fullName;
}

/** Thẻ luyện tập (sau bài đầu vào): "Bài luyện tuần này: đã làm x / y" + Luyện tập / Luyện thêm. */
function PracticeCard() {
  const online = useOnline();
  const { practice, practiceCompleted: done, practiceLoading, practiceError, refreshPractice } = useStudentData();

  if (!practice) {
    return (
      <Card>
        <Text style={{ fontSize: font.heading, fontWeight: '700', color: colors.text }}>Luyện tập</Text>
        <Body muted>{online ? 'Đang tải bài luyện tập về máy…' : 'Em cần có mạng để tải bài luyện tập lần đầu.'}</Body>
        {practiceError ? <Notice text={practiceError} tone="error" /> : null}
        <BigButton label="Tải bài luyện tập" onPress={() => void refreshPractice()} loading={practiceLoading} disabled={!online} />
      </Card>
    );
  }

  const assigned = practice.session.assigned;
  const reached = done >= assigned;
  return (
    <Card>
      <Text style={{ fontSize: font.heading, fontWeight: '700', color: colors.text }}>
        Bài luyện tuần này: đã làm {Math.min(done, assigned)} / {assigned}
      </Text>
      <ProgressBar value={assigned > 0 ? Math.min(100, (done / assigned) * 100) : 100} color={reached ? colors.success : undefined} />
      {reached ? (
        <>
          <Body>Em đã làm xong bài luyện của tuần này. Giỏi lắm! 🎉{done > assigned ? ` (đã làm ${done} bài)` : ''}</Body>
          <BigButton label="Luyện thêm" onPress={() => router.push('/practice')} />
        </>
      ) : (
        <BigButton label="Luyện tập" onPress={() => router.push('/practice')} />
      )}
    </Card>
  );
}

function Home() {
  const { user, logout } = useSession();
  const online = useOnline();
  const forcedOffline = useForcedOffline();
  const data = useStudentData();
  const { assessment, progress } = data;

  const total = assessment?.questions.length ?? 0;
  const answered = progress?.answeredIds.length ?? 0;
  const finished = !!progress?.finishedAt;

  return (
    <Screen>
      <Title>Chào em {user ? firstName(user.fullName) : ''}! 🌟</Title>

      <Card>
        <Text style={{ fontSize: font.heading, fontWeight: '700', color: colors.text }}>Bài đánh giá đầu vào</Text>
        {!data.loaded ? (
          <Body muted>Đang mở dữ liệu…</Body>
        ) : !assessment ? (
          <>
            <Body muted>{online ? 'Đang tải bài về máy…' : 'Em cần có mạng để tải bài về máy lần đầu. Tải xong rồi thì không cần mạng nữa.'}</Body>
            {data.downloadError ? <Notice text={data.downloadError} tone="error" /> : null}
            <BigButton label="Tải bài về máy" onPress={() => void data.downloadAssessment()} loading={data.downloading} disabled={!online} />
          </>
        ) : finished ? (
          <>
            <Body>Em đã làm xong bài. Giỏi lắm! 🎉</Body>
            <BigButton label="Xem kết quả" onPress={() => router.push('/summary')} />
          </>
        ) : (
          <>
            <Body muted>
              {answered === 0 ? `Bài đã có trên máy, gồm ${total} câu. Em làm được cả khi không có mạng.` : `Em đã làm ${answered}/${total} câu.`}
            </Body>
            {answered > 0 ? <ProgressBar value={(answered / total) * 100} /> : null}
            <BigButton label={answered === 0 ? 'Bắt đầu làm bài' : 'Làm tiếp'} onPress={() => router.push('/assessment')} />
          </>
        )}
      </Card>

      {finished ? <PracticeCard /> : null}

      <BigButton label="📊 Hồ sơ năng lực của em" variant="secondary" onPress={() => router.push('/profile')} />

      <Card>
        <Text style={{ fontSize: font.body, fontWeight: '700', color: colors.text }}>Gửi bài cho thầy cô</Text>
        {data.unsyncedCount > 0 ? (
          <Body muted>
            Còn {data.unsyncedCount} câu chưa gửi. {online ? 'Đang gửi…' : 'Máy sẽ tự gửi khi có mạng trở lại.'}
          </Body>
        ) : (
          <Body muted>Đã gửi hết bài làm. ✓</Body>
        )}
        {data.pendingGradingCount > 0 ? <Body muted>Có {data.pendingGradingCount} câu đang chấm…</Body> : null}
      </Card>

      {/* Công cụ demo: giả lập mất mạng mà không cần tắt Wi-Fi */}
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: font.body, fontWeight: '600', color: colors.text }}>Giả lập mất mạng (demo)</Text>
            <Text style={{ fontSize: font.small, color: colors.muted }}>Bật để thử làm bài khi không có mạng.</Text>
          </View>
          <Switch value={forcedOffline} onValueChange={setForcedOffline} />
        </View>
      </Card>

      <BigButton label="Đăng xuất" variant="ghost" onPress={() => void logout().then(() => router.replace('/login'))} />
    </Screen>
  );
}

export default function HomeRoute() {
  return (
    <RequireStudent>
      <Home />
    </RequireStudent>
  );
}
