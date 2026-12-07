'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import type { PortalUser } from '@/app/lib/auth/types';

export default function AccountMenu() {
  const [user, setUser] = useState<PortalUser | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const controller = new AbortController();
    const loadSession = async () => {
      try {
        const response = await fetch('/auth/session/api', {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (response.status === 401) {
          setUser(null);
          return;
        }
        if (response.ok) setUser((await response.json()).data);
      } catch {
        /* Keep the current identity on a temporary network failure. */
      }
    };
    void loadSession();
    window.addEventListener('focus', loadSession);
    return () => {
      controller.abort();
      window.removeEventListener('focus', loadSession);
    };
  }, [pathname]);

  async function logout() {
    setPending(true);
    setError('');
    try {
      const response = await fetch('/auth/logout/api', { method: 'POST' });
      if (!response.ok) throw new Error('Logout failed');
      setUser(null);
      router.replace('/auth/login');
      router.refresh();
    } catch {
      setError('Não foi possível sair. Tente novamente.');
    } finally {
      setPending(false);
    }
  }

  if (!user)
    return (
      <Link
        href='/auth/login'
        className='rounded-lg bg-red-600 px-4 py-2 font-bold hover:bg-red-700'
      >
        Entrar
      </Link>
    );

  return (
    <div className='flex flex-col items-end justify-center gap-1'>
      <span className='flex items-center justify-center h-9 w-9 truncate rounded-full bg-blue-500 text-center text-sm font-bold text-gray-300'>
        {user.name[0].toUpperCase()}
      </span>
      <button
        type='button'
        onClick={logout}
        disabled={pending}
        className='text-sm font-bold hover:text-red-400 disabled:opacity-60'
      >
        {pending ? 'Saindo...' : 'Sair'}
      </button>
      {error && (
        <p role='alert' className='max-w-48 text-sm text-red-400'>
          {error}
        </p>
      )}
    </div>
  );
}
