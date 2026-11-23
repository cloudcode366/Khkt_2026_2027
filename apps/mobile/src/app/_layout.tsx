import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OnlineBadge } from '../components/ui';
import { UpdateBanner } from '../components/UpdateBanner';
import { startNetworkMonitor } from '../net/network';
import { SessionProvider, useSession } from '../state/session';
import { StudentDataProvider } from '../state/studentData';
import { colors, font } from '../theme/theme';

function RootStack() {
  const { ready } = useSession();
  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.card },
        headerTitleStyle: { fontSize: font.body, fontWeight: '700' },
        headerRight: () => <OnlineBadge />,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="login" options={{ title: 'Đăng nhập' }} />
      <Stack.Screen name="change-password" options={{ title: 'Đổi mật khẩu', headerBackVisible: false }} />
      <Stack.Screen name="home" options={{ title: 'Học tập thích ứng', headerBackVisible: false }} />
      <Stack.Screen name="assessment" options={{ title: 'Bài đánh giá đầu vào' }} />
      <Stack.Screen name="practice" options={{ title: 'Luyện tập' }} />
      <Stack.Screen name="summary" options={{ title: 'Kết quả', headerBackVisible: false }} />
      <Stack.Screen name="profile" options={{ title: 'Hồ sơ năng lực' }} />
    </Stack>
  );
}

export default function RootLayout() {
  useEffect(() => {
    startNetworkMonitor();
  }, []);
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StudentDataProvider>
          <StatusBar style="dark" />
          <RootStack />
          <UpdateBanner />
        </StudentDataProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
