import { cache } from 'react';
import type { Category, PaginationMeta } from '../types/movie.interface';
import { apiRequest } from './api-request';

// React memoizes only within the server render; authenticated data is not shared between sessions.
export const getCategories = cache(async (): Promise<Category[]> => {
  const categories: Category[] = [];
  let page = 1;
  let lastPage = 1;
  do {
    const response = await apiRequest<{
      data: Category[];
      meta: PaginationMeta;
    }>(
      'catalog/categories',
      {},
      {
        page,
        per_page: 100,
        sort: 'name',
        sort_dir: 'asc',
      }
    );
    categories.push(...response.data);
    lastPage = response.meta.last_page;
    page++;
  } while (page <= lastPage);
  return categories;
});
