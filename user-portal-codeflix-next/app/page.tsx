import { Header } from './components/header';
import { MovieRow } from './components/MovieRow';
import { Banner } from './components/Banner';
import { getHomeCatalog } from './services/movie.service';

export default async function Home() {
  const { banner, recent, rows } = await getHomeCatalog();

  return (
    <main className='min-h-screen overflow-x-hidden bg-[#141414] font-sans'>
      <Header />

      {banner ? (
        <Banner bannerMovie={banner} />
      ) : (
        <div className='flex min-h-screen items-center justify-center px-6 pt-32 text-center text-xl text-gray-300'>
          Nenhum filme disponível no momento.
        </div>
      )}
      {recent.length > 0 && (
        <MovieRow title='Adicionados recentemente' movies={recent} />
      )}
      {rows.map(({ category, movies }) => (
        <MovieRow
          key={category.category_id}
          title={category.name}
          movies={movies}
          categoryId={category.category_id}
        />
      ))}
    </main>
  );
}
