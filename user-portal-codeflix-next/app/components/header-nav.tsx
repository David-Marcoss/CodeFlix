'use client';
import Image from 'next/image';
import Link from 'next/link';
import { Suspense } from 'react';
import { useScroll } from '../hooks/useScroll';
import { SearchForm } from './searchForm';
import AccountMenu from '../auth/components/account-menu';
import type { Category } from '../types/movie.interface';

export default function HeaderNav({ categories }: { categories: Category[] }) {
  const isScroled = useScroll();

  return (
    <header
      className={`${isScroled && 'bg-black transition-all'} fixed top-0 z-50 flex w-full`}
    >
      <nav className='w-full'>
        <div className='mx-4 flex flex-row items-center justify-between gap-4 px-2 py-3 lg:mx-20 lg:px-10'>
          <div className='flex min-w-0 items-center overflow-x-auto'>
            <Link href='/' className='p-4' aria-label='Ir para o início'>
              <Image
                alt='codeflix-logo'
                src={'/codeflix-logo.png'}
                width={100}
                height={100}
              />
            </Link>
            <Link
              href='/'
              className='px-4 py-2 text-lg text-gray-300 hover:rounded-4xl hover:bg-gray-600 hover:font-bold hover:text-white hover:opacity-50'
            >
              Início
            </Link>
            {categories.slice(0, 5).map((category) => (
              <Link
                key={category.category_id}
                href={`/search?category=${category.category_id}`}
                className='shrink-0 px-4 py-2 text-lg whitespace-nowrap text-gray-300 hover:rounded-4xl hover:bg-gray-600 hover:font-bold hover:text-white hover:opacity-50'
              >
                {category.name}
              </Link>
            ))}
            <Link
              href='/favorites'
              className='shrink-0 px-4 py-2 text-lg whitespace-nowrap text-gray-300 hover:rounded-4xl hover:bg-gray-600 hover:font-bold hover:text-white hover:opacity-50'
            >
              Meus favoritos
            </Link>
          </div>

          <div className='flex shrink-0 items-center gap-4 lg:gap-8'>
            <div>
              <Suspense>
                <SearchForm />
              </Suspense>
            </div>
            <div>
              <AccountMenu />
            </div>
          </div>
        </div>
      </nav>
    </header>
  );
}
