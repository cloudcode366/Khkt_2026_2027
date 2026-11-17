import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { ApiError } from '../api';
import { BigButton, Body, Card, Field, Notice, Screen, Title } from '../components/ui';
import { DEFAULT_PASSWORD } from '../mock/seed';
import { useOnline } from '../net/network';
import { useSession } from '../state/session';

const MIN_LENGTH = 6;

/** K13: bắt đổi mật khẩu ở lần đăng nhập đầu. */
export default function ChangePasswordScreen() {
  const { user, changePassword, logout } = useSession();
  const online = useOnline();
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) return <Redirect href="/login" />;

  const submit = async () => {
    setError(null);
    if (newPw.length < MIN_LENGTH) return setError(`Mật khẩu mới cần ít nhất ${MIN_LENGTH} ký tự.`);
    if (newPw === DEFAULT_PASSWORD || newPw === oldPw) return setError('Em hãy chọn mật khẩu khác mật khẩu cũ nhé.');
    if (newPw !== confirm) return setError('Hai lần nhập mật khẩu mới chưa giống nhau.');
    setLoading(true);
    try {
      await changePassword(oldPw, newPw);
      router.replace('/home');
    } catch (e) {
      if (e instanceof ApiError && e.kind === 'NETWORK') setError('Cần có mạng để đổi mật khẩu. Em thử lại khi có mạng nhé.');
      else setError(e instanceof Error ? e.message : 'Có lỗi xảy ra, em thử lại nhé.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <Title>Tạo mật khẩu của riêng em</Title>
      <Body muted>Đây là lần đầu em đăng nhập. Em hãy đổi mật khẩu để bạn khác không vào nhầm tài khoản của em nhé.</Body>
      {!online ? <Notice text="Máy đang mất mạng. Cần có mạng để đổi mật khẩu." tone="error" /> : null}
      <Card>
        <Field label="Mật khẩu hiện tại" value={oldPw} onChangeText={setOldPw} secureTextEntry placeholder="Mật khẩu thầy cô phát" />
        <Field label="Mật khẩu mới" value={newPw} onChangeText={setNewPw} secureTextEntry placeholder={`Ít nhất ${MIN_LENGTH} ký tự`} />
        <Field label="Nhập lại mật khẩu mới" value={confirm} onChangeText={setConfirm} secureTextEntry />
        {error ? <Notice text={error} tone="error" /> : null}
        <BigButton label="Lưu mật khẩu mới" onPress={submit} loading={loading} disabled={!oldPw || !newPw || !confirm} />
      </Card>
      <BigButton label="Đăng xuất" variant="ghost" onPress={() => void logout().then(() => router.replace('/login'))} />
    </Screen>
  );
}
