import { Movie } from '../types/movie.interface';
import { MovieCard } from './MovieCard';
import Link from 'next/link';

type MovieRowProps = {
  title: string;
  movies: Movie[];
  categoryId?: string;
};

export function MovieRow({ title, movies, categoryId }: MovieRowProps) {
  return (
    <div className='my-10 px-8'>
      <div className='mb-5 flex items-center justify-between gap-4'>
        <h2 className='text-2xl font-bold'>{title}</h2>
        {categoryId && (
          <Link
            href={`/search?category=${categoryId}`}
            className='text-sm text-gray-300 hover:text-red-400'
          >
            Ver todos
          </Link>
        )}
      </div>

      <div className='flex scrollbar-none items-start gap-4 py-6'>
        {movies.map((movie, index) => (
          <MovieCard key={movie.id} movie={movie} index={index} />
        ))}
      </div>
    </div>
  );
}
