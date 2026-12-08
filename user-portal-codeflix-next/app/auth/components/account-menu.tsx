'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import type { PortalUser } from '@/app/lib/auth/types';
import { ChevronDown, LogOut, Smile, UserRound } from 'lucide-react';

export default function AccountMenu() {
  const [user, setUser] = useState<PortalUser | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();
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
    window.addEventListener('codeflix:account-updated', loadSession);
    return () => {
      controller.abort();
      window.removeEventListener('focus', loadSession);
      window.removeEventListener('codeflix:account-updated', loadSession);
    };
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  async function logout() {
    setPending(true);
    setError('');
    try {
      const response = await fetch('/auth/logout/api', { method: 'POST' });
      if (!response.ok) throw new Error('Logout failed');
      setUser(null);
      setOpen(false);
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
    <div
      ref={container}
      className='relative'
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type='button'
        aria-label={`Menu da conta de ${user.name}`}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen(!open)}
        className='flex items-center gap-2 rounded-md p-1 outline-none focus-visible:ring-2 focus-visible:ring-white'
      >
        <span className='flex h-9 w-9 items-center justify-center rounded-md bg-blue-600 text-white'>
          <Smile aria-hidden='true' className='h-7 w-7' strokeWidth={1.5} />
        </span>
        <ChevronDown
          aria-hidden='true'
          className={`h-4 w-4 text-gray-300 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <nav
          id={menuId}
          aria-label='Menu da conta'
          className='absolute top-full right-0 z-10 mt-3 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-white/10 bg-[#222] py-2 text-white shadow-2xl'
        >
          <div className='border-b border-white/10 px-4 py-3'>
            <p className='truncate font-medium'>{user.name}</p>
            <p className='mt-1 truncate text-sm text-gray-400'>{user.email}</p>
          </div>
          <Link
            href='/account'
            onClick={() => setOpen(false)}
            className='flex items-center gap-3 px-4 py-4 hover:bg-white/5 focus-visible:bg-white/5'
          >
            <UserRound aria-hidden='true' className='h-6 w-6 text-gray-400' />
            Conta
          </Link>
          <div className='border-t border-white/10 pt-2'>
            <button
              type='button'
              onClick={logout}
              disabled={pending}
              className='flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-white/5 focus-visible:bg-white/5 disabled:cursor-wait disabled:opacity-60'
            >
              <LogOut aria-hidden='true' className='h-6 w-6 text-gray-400' />
              {pending ? 'Saindo...' : 'Sair'}
            </button>
          </div>
          {error && (
            <p role='alert' className='px-4 py-2 text-sm text-red-400'>
              {error}
            </p>
          )}
        </nav>
      )}
    </div>
  );
}
