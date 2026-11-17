import { router } from 'expo-router';
import { useState } from 'react';
import { ApiError } from '../api';
import { BigButton, Body, Card, Field, Notice, Screen, Title } from '../components/ui';
import { useOnline } from '../net/network';
import { useSession } from '../state/session';

export default function LoginScreen() {
  const { login } = useSession();
  const online = useOnline();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    setLoading(true);
    try {
      const u = await login(username, password);
      router.replace(u.mustChangePassword ? '/change-password' : '/home');
    } catch (e) {
      if (e instanceof ApiError && e.kind === 'NETWORK') setError('Lần đầu đăng nhập cần có mạng. Em kết nối mạng rồi thử lại nhé.');
      else setError(e instanceof Error ? e.message : 'Có lỗi xảy ra, em thử lại nhé.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <Title>Chào em! 👋</Title>
      <Body muted>Em đăng nhập bằng tài khoản thầy cô đã phát nhé.</Body>
      {!online ? <Notice text="Máy đang mất mạng. Lần đầu đăng nhập cần có mạng." tone="error" /> : null}
      <Card>
        <Field
          label="Tên đăng nhập"
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="ví dụ: an.150313"
        />
        <Field label="Mật khẩu" value={password} onChangeText={setPassword} secureTextEntry placeholder="Mật khẩu" onSubmitEditing={submit} />
        {error ? <Notice text={error} tone="error" /> : null}
        <BigButton label="Đăng nhập" onPress={submit} loading={loading} disabled={!username || !password} />
      </Card>
    </Screen>
  );
}
