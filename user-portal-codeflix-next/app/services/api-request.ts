import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AUTH_COOKIE } from '../lib/auth/server';

export interface ApiQueryParams {
  [key: string]: string | number | boolean | string[] | undefined;
}

export interface RequestOptions {
  page?: number;
  per_page?: number;
  sort?: string;
  sort_dir?: 'asc' | 'desc';
}

export const defaultOptions: RequestOptions = {
  page: 1,
  per_page: 15,
};

export function buildQueryString(params: ApiQueryParams) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    if (Array.isArray(value))
      value.forEach((item) => query.append(`${key}[]`, item));
    else query.set(key, String(value));
  }
  return query.size ? `?${query.toString()}` : '';
}

export class CatalogApiError extends Error {
  constructor(public status: number) {
    super('Não foi possível carregar o catálogo. Tente novamente.');
  }
}

export async function apiRequest<T>(
  endpoint: string,
  query: ApiQueryParams = {},
  options?: RequestOptions
): Promise<T> {
  const token = (await cookies()).get(AUTH_COOKIE)?.value;
  if (!token) redirect('/auth/login');
  const baseUrl =
    process.env.API_URL || process.env.AUTH_API_URL || 'http://localhost:3000';
  const queryString = buildQueryString({
    ...(options ? { ...defaultOptions, ...options } : {}),
    ...query,
  });
  const response = await fetch(
    `${baseUrl.replace(/\/$/, '')}/${endpoint.replace(/^\//, '')}${queryString}`,
    {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    }
  );
  if (response.status === 401 || response.status === 403)
    redirect('/auth/login');
  if (!response.ok) {
    throw new CatalogApiError(response.status);
  }
  return response.json();
}
