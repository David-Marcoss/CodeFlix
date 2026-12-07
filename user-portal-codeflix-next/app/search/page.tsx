import { Header } from '../components/header';
import { MovieCard } from '../components/MovieCard';
import { searchMovies } from '../services/movie.service';
import { getCategories } from '../services/category.service';
import Link from 'next/link';

type SearchParams = {
  title?: string;
  category?: string;
  page?: string;
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const title =
    typeof params.title === 'string' ? params.title.trim().slice(0, 255) : '';
  const categoryId =
    typeof params.category === 'string' ? params.category : undefined;
  const requestedPage = Number(params.page);
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;
  const categories = await getCategories();
  const category = categories.find((item) => item.category_id === categoryId);
  const { data: movies, meta } =
    categoryId && !category
      ? {
          data: [],
          meta: { current_page: page, per_page: 15, last_page: 0, total: 0 },
        }
      : await searchMovies(
          { title, category: categoryId },
          { page, per_page: 15 }
        );
  function pageLink(target: number) {
    const query = new URLSearchParams();
    if (title) query.set('title', title);
    if (categoryId) query.set('category', categoryId);
    query.set('page', String(target));
    return `/search?${query.toString()}`;
  }

  return (
    <main className='min-h-screen overflow-x-hidden bg-[#141414] font-sans text-white'>
      <Header />

      <div className='mx-auto w-full max-w-480 px-4 pt-32 pb-16 sm:px-8 lg:px-10 xl:px-4'>
        <div className='mb-10 flex flex-wrap items-baseline gap-x-2 gap-y-1 border-b border-white/10 pb-5'>
          <h1 className='text-xl font-medium tracking-tight text-gray-200 sm:text-2xl'>
            Resultados para a busca:
          </h1>
          <h1 className='text-xl font-semibold break-all text-red-500 sm:text-2xl'>
            {[
              title,
              category?.name ?? (categoryId ? 'Categoria não encontrada' : ''),
            ]
              .filter(Boolean)
              .join(' — ') || 'Todos os filmes'}
          </h1>
        </div>

        {movies.length > 0 ? (
          <div className='flex flex-wrap items-start gap-4'>
            {movies.map((movie, index) => (
              <MovieCard key={movie.id} movie={movie} index={index} />
            ))}
          </div>
        ) : (
          <div className='flex items-center justify-center text-5xl'>
            Nenhum título encontrado
          </div>
        )}
        {meta.last_page > 0 && (
          <nav
            aria-label='Paginação dos filmes'
            className='mt-10 flex flex-wrap items-center justify-center gap-6 text-gray-300'
          >
            {page > 1 && (
              <Link
                href={pageLink(Math.min(page - 1, meta.last_page))}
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
                href={pageLink(page + 1)}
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
