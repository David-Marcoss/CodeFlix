import { NextRequest } from 'next/server';
import {
  AUTH_COOKIE,
  AuthApiError,
  authApi,
  authError,
  authResponse,
  clearSession,
} from '@/app/lib/auth/server';
import type { PortalUser, LoginResult } from '@/app/lib/auth/types';

export async function GET(request: NextRequest) {
  const token = request.cookies.get(AUTH_COOKIE)?.value;
  if (!token) return authResponse({ data: null }, 401);
  try {
    const user = await authApi<LoginResult['user']>('me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (user.role !== 'cliente')
      throw new AuthApiError(403, 'Acesso permitido apenas para clientes.');
    return authResponse({ data: user satisfies PortalUser });
  } catch (error) {
    if (error instanceof AuthApiError && [401, 403].includes(error.status)) {
      return clearSession(authResponse({ data: null }, 401));
    }
    return authError(error);
  }
}
