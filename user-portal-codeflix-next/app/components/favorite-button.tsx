'use client';

import { Heart, LoaderCircle } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useFavorites } from '../lib/favorites/favorites-provider';

// Firefox can restore an old disabled state before React hydrates the button.
const firefoxButtonProps = { autoComplete: 'off' };

export default function FavoriteButton({
  movieId,
  title,
  variant = 'icon',
}: {
  movieId: string;
  title: string;
  variant?: 'icon' | 'banner';
}) {
  const { ids, pending, ready, toggle } = useFavorites();
  const [error, setError] = useState('');
  const router = useRouter();
  const pathname = usePathname();
  const selected = ids.has(movieId);
  const saving = pending.has(movieId);

  async function onClick() {
    setError('');
    try {
      await toggle(movieId);
      if (pathname === '/favorites') router.refresh();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Não foi possível atualizar os favoritos.'
      );
    }
  }

  return (
    <div className='relative inline-flex'>
      <button
        {...firefoxButtonProps}
        type='button'
        onClick={onClick}
        aria-pressed={selected}
        aria-label={
          selected
            ? `Remover ${title} dos favoritos`
            : `Adicionar ${title} aos favoritos`
        }
        title={selected ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
        disabled={!ready || saving}
        className={
          variant === 'banner'
            ? 'inline-flex min-h-12 items-center justify-center gap-2.5 rounded-lg bg-white/15 px-7 py-3 text-base font-semibold text-white ring-1 ring-white/20 backdrop-blur-md hover:bg-white/25 disabled:cursor-wait disabled:opacity-60'
            : 'flex h-10 w-10 items-center justify-center rounded-full border border-gray-600 bg-gray-900/90 text-white hover:border-red-500 hover:text-red-400 disabled:cursor-wait disabled:opacity-60'
        }
      >
        {saving ? (
          <LoaderCircle aria-hidden='true' className='h-5 w-5 animate-spin' />
        ) : (
          <Heart
            aria-hidden='true'
            className={`h-5 w-5 ${selected ? 'fill-red-600 text-red-500' : ''}`}
          />
        )}
        {variant === 'banner' &&
          (saving
            ? 'Salvando...'
            : selected
              ? 'Remover dos favoritos'
              : 'Adicionar aos favoritos')}
      </button>
      {error && (
        <p
          role='alert'
          className='absolute top-full right-0 z-50 mt-2 w-64 rounded-lg border border-red-600 bg-[#1d1d1d] p-3 text-sm text-red-400'
        >
          {error}
        </p>
      )}
    </div>
  );
}
