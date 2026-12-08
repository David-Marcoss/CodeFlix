import Image from 'next/image';
import { Movie } from '../types/movie.interface';
import { MovieInfo } from './MovieInfo';
import FavoriteButton from './favorite-button';

type MovieCardProps = {
  movie: Movie;
  index: number;
};

export function MovieCard({ movie, index }: MovieCardProps) {
  return (
    <div className='group relative z-0 w-75 shrink-0 hover:z-40'>
      <div className='absolute top-2 right-2 z-20'>
        <FavoriteButton movieId={movie.id} title={movie.title} />
      </div>
      <div className='relative z-10 aspect-video w-full transform rounded-lg bg-linear-to-t from-transparent to-black'>
        <Image
          src={movie.thumbFileURL}
          preload
          alt={movie.title}
          fill
          sizes='300px'
          className='rounded-lg object-cover'
        />
      </div>

      <MovieInfo movie={movie} index={index} />
    </div>
  );
}
