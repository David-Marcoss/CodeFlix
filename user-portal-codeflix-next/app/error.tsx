'use client';

import Link from 'next/link';

export default function CatalogError({ reset }: { reset: () => void }) {
  return (
    <main className='flex min-h-screen flex-col items-center justify-center gap-6 bg-[#141414] px-6 text-center text-white'>
      <h1 className='text-2xl font-bold'>
        Não foi possível carregar o catálogo.
      </h1>
      <p className='text-gray-300'>Tente novamente em alguns instantes.</p>
      <button
        onClick={reset}
        className='rounded-lg bg-red-600 px-6 py-3 font-bold hover:bg-red-700'
      >
        Tentar novamente
      </button>
      <Link href='/auth/login' className='text-gray-300 underline'>
        Ir para o login
      </Link>
    </main>
  );
}
