import { ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOnline } from '../net/network';
import { colors, font, radius, spacing } from '../theme/theme';

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  return (
    <SafeAreaView style={styles.safe} edges={['bottom', 'left', 'right']}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, { flex: 1 }]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return <Text style={styles.title}>{children}</Text>;
}

export function Body({ children, muted, style }: { children: ReactNode; muted?: boolean; style?: object }) {
  return <Text style={[styles.body, muted && { color: colors.muted }, style]}>{children}</Text>;
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost';

export function BigButton({
  label,
  onPress,
  disabled,
  loading,
  variant = 'primary',
}: {
  label: string;
  onPress(): void;
  disabled?: boolean;
  loading?: boolean;
  variant?: ButtonVariant;
}) {
  const isPrimary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        isPrimary ? styles.buttonPrimary : variant === 'secondary' ? styles.buttonSecondary : styles.buttonGhost,
        (disabled || loading) && { opacity: 0.5 },
        pressed && { opacity: 0.8 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={isPrimary ? '#fff' : colors.primary} />
      ) : (
        <Text style={[styles.buttonText, { color: isPrimary ? '#fff' : colors.primary }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label: string }) {
  const { label, style, ...rest } = props;
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.muted} style={[styles.input, style]} {...rest} />
    </View>
  );
}

export function Notice({ text, tone = 'hint' }: { text: string; tone?: 'hint' | 'success' | 'error' }) {
  const bg = tone === 'success' ? colors.successBg : tone === 'error' ? colors.offlineBg : colors.hintBg;
  const fg = tone === 'success' ? colors.success : tone === 'error' ? colors.offline : colors.hint;
  return (
    <View style={[styles.notice, { backgroundColor: bg }]}>
      <Text style={[styles.body, { color: fg }]}>{text}</Text>
    </View>
  );
}

export function OnlineBadge() {
  const online = useOnline();
  return (
    <View style={[styles.badge, { backgroundColor: online ? colors.successBg : colors.offlineBg }]}>
      <View style={[styles.dot, { backgroundColor: online ? colors.success : colors.offline }]} />
      <Text style={{ fontSize: font.small, color: online ? colors.success : colors.offline, fontWeight: '600' }}>
        {online ? 'Có mạng' : 'Mất mạng'}
      </Text>
    </View>
  );
}

export function ProgressBar({ value, color = colors.primary }: { value: number; color?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${pct}%`, backgroundColor: color }]} />
    </View>
  );
}

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: {
    padding: spacing,
    gap: spacing,
    paddingBottom: spacing * 3,
    // Web trên màn hình rộng: giữ nội dung ~600px ở giữa, không kéo giãn hết bề ngang
    ...Platform.select({ web: { width: '100%', maxWidth: 600, alignSelf: 'center' } as const, default: {} }),
  },
  title: { fontSize: font.title, fontWeight: '700', color: colors.text },
  body: { fontSize: font.body, color: colors.text, lineHeight: font.body * 1.4 },
  label: { fontSize: font.small, color: colors.muted, fontWeight: '600' },
  card: { backgroundColor: colors.card, borderRadius: radius, padding: spacing, gap: 12, borderWidth: 1, borderColor: colors.border },
  button: { minHeight: 58, borderRadius: radius, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonSecondary: { backgroundColor: colors.card, borderWidth: 2, borderColor: colors.primary },
  buttonGhost: { backgroundColor: 'transparent' },
  buttonText: { fontSize: font.body, fontWeight: '700' },
  input: {
    minHeight: 56,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radius,
    paddingHorizontal: spacing,
    fontSize: font.body,
    backgroundColor: colors.card,
    color: colors.text,
  },
  notice: { borderRadius: radius, padding: spacing },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  track: { height: 14, borderRadius: 7, backgroundColor: colors.border, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 7 },
});
