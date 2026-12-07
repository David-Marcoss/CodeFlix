import { cache } from 'react';
import { z } from 'zod';
import type {
  ApiVideo,
  Movie,
  PaginatedMovies,
  PaginationMeta,
} from '../types/movie.interface';
import {
  apiRequest,
  CatalogApiError,
  type RequestOptions,
} from './api-request';
import { getCategories } from './category.service';

export function toMovie(video: ApiVideo): Movie {
  return {
    id: video.id,
    title: video.title,
    description: video.description,
    yearLaunched: String(video.year_launched),
    link: `/movie/watch/${video.id}`,
    castMembers: video.cast_members.map((member) => member.name),
    genres: video.genres.map((genre) => genre.name),
    categories: video.categories,
    thumbFileURL:
      video.thumbnail ??
      video.thumbnail_half ??
      video.banner ??
      '/movie-placeholder.svg',
    bannerFileURL:
      video.banner ??
      video.thumbnail ??
      video.thumbnail_half ??
      '/movie-placeholder.svg',
    videoFileURL: video.video ?? '',
    trailerFileURL: video.trailer ?? undefined,
    rating: video.rating,
  };
}

export const getMovieById = cache(async (id: string): Promise<Movie | null> => {
  if (!z.uuid().safeParse(id).success) return null;
  try {
    const response = await apiRequest<{ data: ApiVideo }>(
      `catalog/videos/${id}`
    );
    return toMovie(response.data);
  } catch (error) {
    if (error instanceof CatalogApiError && error.status === 404) return null;
    throw error;
  }
});

export async function searchMovies(
  filters: { title?: string; category?: string } = {},
  options: RequestOptions = {}
): Promise<PaginatedMovies> {
  const response = await apiRequest<{ data: ApiVideo[]; meta: PaginationMeta }>(
    'catalog/videos',
    {
      'filter[title]': filters.title || undefined,
      'filter[categories_id]': filters.category
        ? [filters.category]
        : undefined,
    },
    { sort: 'created_at', sort_dir: 'desc', ...options }
  );
  return { ...response, data: response.data.map(toMovie) };
}

export async function getHomeCatalog() {
  const [categories, recent] = await Promise.all([
    getCategories(),
    searchMovies({}, { per_page: 10 }),
  ]);
  const rows = await Promise.all(
    categories.map(async (category) => ({
      category,
      movies: (
        await searchMovies({ category: category.category_id }, { per_page: 10 })
      ).data,
    }))
  );
  return {
    banner: recent.data.length ? recent.data[0] : null,
    recent: recent.data,
    rows: rows.filter((row) => row.movies.length > 0),
  };
}
