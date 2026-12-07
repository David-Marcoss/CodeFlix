import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Header } from '../components/header';
import { MovieCard } from '../components/MovieCard';
import { getFavorites } from '../services/favorites.service';

export default async function FavoritesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const params = await searchParams;
  const requestedPage = Number(params.page);
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;
  const { data: movies, meta } = await getFavorites(page);
  if (page > 1 && movies.length === 0)
    redirect(`/favorites?page=${Math.max(meta.last_page, 1)}`);

  return (
    <main className='min-h-screen overflow-x-hidden bg-[#141414] font-sans text-white'>
      <Header />
      <div className='mx-auto w-full max-w-480 px-4 pt-32 pb-16 sm:px-8 lg:px-10 xl:px-4'>
        <div className='mb-10 border-b border-white/10 pb-5'>
          <h1 className='text-2xl font-semibold text-gray-200'>
            Meus favoritos
          </h1>
          <p className='mt-2 text-sm text-gray-400'>
            Os filmes que você salvou para assistir.
          </p>
        </div>
        {movies.length ? (
          <div className='flex flex-wrap items-start gap-4'>
            {movies.map((movie, index) => (
              <MovieCard key={movie.id} movie={movie} index={index} />
            ))}
          </div>
        ) : (
          <div className='flex min-h-64 flex-col items-center justify-center gap-6 text-center'>
            <p className='text-xl text-gray-300'>
              Sua lista de favoritos está vazia.
            </p>
            <Link
              href='/'
              className='rounded-lg bg-red-600 px-6 py-3 font-bold hover:bg-red-700'
            >
              Explorar filmes
            </Link>
          </div>
        )}
        {meta.last_page > 0 && (
          <nav
            aria-label='Paginação dos favoritos'
            className='mt-10 flex flex-wrap items-center justify-center gap-6 text-gray-300'
          >
            {page > 1 && (
              <Link
                href={`/favorites?page=${page - 1}`}
                className='rounded-lg border border-gray-600 px-4 py-2 hover:border-red-600'
              >
                Anterior
              </Link>
            )}
            <span>
              {meta.total} {meta.total === 1 ? 'filme' : 'filmes'} · Página{' '}
              {meta.current_page} de {meta.last_page}
            </span>
            {page < meta.last_page && (
              <Link
                href={`/favorites?page=${page + 1}`}
                className='rounded-lg border border-gray-600 px-4 py-2 hover:border-red-600'
              >
                Próxima
              </Link>
            )}
          </nav>
        )}
      </div>
    </main>
  );
}
