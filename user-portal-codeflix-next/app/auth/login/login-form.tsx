'use client';
import AuthForm from '../components/auth-form';

export default function LoginForm({
  registered = false,
}: {
  registered?: boolean;
}) {
  return <AuthForm type='login' registered={registered} />;
}
