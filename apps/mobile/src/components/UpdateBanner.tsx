import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font } from '../theme/theme';

/**
 * Cập nhật OTA (EAS Update):
 * - expo-updates tự kiểm tra khi mở app; bản mới tải về được áp dụng ở lần mở sau.
 * - Thêm: mỗi khi app quay lại màn hình chính (foreground) thì kiểm tra và tải bản mới.
 * - Khi đã tải xong, hiện dòng báo để học sinh tự bấm cập nhật (không tự khởi động lại giữa lúc làm bài).
 * Không chạy trong Expo Go / chế độ dev (Updates.isEnabled = false).
 */
async function checkAndFetch() {
  if (!Updates.isEnabled || __DEV__) return;
  try {
    const check = await Updates.checkForUpdateAsync();
    if (check.isAvailable) await Updates.fetchUpdateAsync();
  } catch {
    // Mất mạng hoặc máy chủ cập nhật lỗi: bỏ qua, lần sau thử lại.
  }
}

export function UpdateBanner() {
  const { isUpdatePending } = Updates.useUpdates();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void checkAndFetch();
    });
    return () => sub.remove();
  }, []);

  if (!isUpdatePending) return null;
  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        paddingBottom: 10 + insets.bottom,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        paddingHorizontal: 16,
        paddingTop: 10,
        backgroundColor: colors.card,
        borderTopWidth: 1,
        borderTopColor: colors.primary,
      }}
    >
      <Text style={{ flex: 1, fontSize: font.body }}>Đã có bản cập nhật mới của ứng dụng.</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => void Updates.reloadAsync()}
        style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, backgroundColor: colors.primary }}
      >
        <Text style={{ color: '#fff', fontSize: font.body, fontWeight: '700' }}>Cập nhật</Text>
      </Pressable>
    </View>
  );
}
