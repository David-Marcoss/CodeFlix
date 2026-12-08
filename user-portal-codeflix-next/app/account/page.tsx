import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Header } from '../components/header';
import { AUTH_COOKIE, AuthApiError, authApi } from '../lib/auth/server';
import type { LoginResult } from '../lib/auth/types';
import AccountForm from './account-form';

export default async function AccountPage() {
  const token = (await cookies()).get(AUTH_COOKIE)?.value;
  if (!token) redirect('/auth/login');
  let user: LoginResult['user'];
  try {
    user = await authApi<LoginResult['user']>('me', {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch (error) {
    if (error instanceof AuthApiError && [401, 403].includes(error.status))
      redirect('/auth/login');
    throw error;
  }
  if (user.role !== 'cliente') redirect('/auth/login');

  return (
    <main className='min-h-screen bg-[#141414] font-sans text-white'>
      <Header />
      <div className='mx-auto max-w-3xl px-6 pt-32 pb-16'>
        <div className='mb-8 border-b border-white/10 pb-5'>
          <h1 className='text-3xl font-semibold'>Conta</h1>
          <p className='mt-2 text-gray-400'>Atualize seus dados e sua senha.</p>
        </div>
        <AccountForm user={user} />
      </div>
    </main>
  );
}
