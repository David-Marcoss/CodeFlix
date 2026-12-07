import type {
  ApiVideo,
  PaginationMeta,
  PaginatedMovies,
} from '../types/movie.interface';
import { apiRequest } from './api-request';
import { toMovie } from './movie.service';

export async function getFavorites(page = 1): Promise<PaginatedMovies> {
  const response = await apiRequest<{ data: ApiVideo[]; meta: PaginationMeta }>(
    'me/favorites',
    {},
    { page, per_page: 15, sort: 'created_at', sort_dir: 'desc' }
  );
  return { data: response.data.map(toMovie), meta: response.meta };
}
