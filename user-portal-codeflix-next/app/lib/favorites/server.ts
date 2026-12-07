import { NextRequest, NextResponse } from 'next/server';
import {
  AUTH_COOKIE,
  AuthApiError,
  authError,
  authResponse,
  checkOrigin,
  clearSession,
} from '../auth/server';
import type { PaginationMeta } from '../../types/movie.interface';
import { z } from 'zod';

async function requestFavorites(
  request: NextRequest,
  path: string,
  method = 'GET'
) {
  const token = request.cookies.get(AUTH_COOKIE)?.value;
  if (!token)
    throw new AuthApiError(401, 'Sua sessão expirou. Entre novamente.');
  const baseUrl =
    process.env.API_URL || process.env.AUTH_API_URL || 'http://localhost:3000';
  const response = await fetch(
    `${baseUrl.replace(/\/$/, '')}/me/favorites${path}`,
    {
      method,
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    }
  );
  if (!response.ok) {
    const messages: Record<number, string> = {
      401: 'Sua sessão expirou. Entre novamente.',
      403: 'Os favoritos estão disponíveis apenas para clientes.',
      404: 'Filme não encontrado ou indisponível.',
      429: 'Muitas tentativas. Aguarde e tente novamente.',
    };
    throw new AuthApiError(
      response.status >= 500 ? 503 : response.status,
      messages[response.status] ||
        'Não foi possível atualizar os favoritos. Tente novamente.'
    );
  }
  return response;
}

function favoritesError(error: unknown) {
  const response = authError(error);
  return error instanceof AuthApiError && [401, 403].includes(error.status)
    ? clearSession(response)
    : response;
}

export async function favoriteIds(request: NextRequest) {
  try {
    const ids: string[] = [];
    let page = 1;
    let lastPage = 1;
    do {
      const response = await requestFavorites(
        request,
        `/ids?page=${page}&per_page=100`
      );
      const output: { data: string[]; meta: PaginationMeta } =
        await response.json();
      ids.push(...output.data);
      lastPage = output.meta.last_page;
      page++;
    } while (page <= lastPage);
    return authResponse({ data: ids });
  } catch (error) {
    return favoritesError(error);
  }
}

export async function changeFavorite(
  request: NextRequest,
  videoId: string,
  method: 'PUT' | 'DELETE'
) {
  try {
    checkOrigin(request);
  } catch (error) {
    return authError(error);
  }
  try {
    if (!z.uuid().safeParse(videoId).success)
      throw new AuthApiError(422, 'Identificador de filme inválido.');
    await requestFavorites(request, `/${videoId}`, method);
    return new NextResponse(null, {
      status: 204,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return favoritesError(error);
  }
}
