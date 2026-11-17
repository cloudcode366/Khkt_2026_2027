import { Redirect } from 'expo-router';
import { useSession } from '../state/session';

export default function Index() {
  const { user } = useSession();
  if (!user) return <Redirect href="/login" />;
  if (user.mustChangePassword) return <Redirect href="/change-password" />;
  return <Redirect href="/home" />;
}
