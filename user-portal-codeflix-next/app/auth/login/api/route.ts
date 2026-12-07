import { LoginSchema } from '@/app/lib/validations/loginSchema';
import { NextRequest } from 'next/server';
import {
  AUTH_COOKIE,
  AuthApiError,
  authApi,
  authError,
  authResponse,
  checkOrigin,
  cookieOptions,
  readAuthInput,
} from '@/app/lib/auth/server';
import type { LoginResult } from '@/app/lib/auth/types';

export async function POST(req: NextRequest) {
  try {
    checkOrigin(req);
    const { email, password } = LoginSchema.parse(await readAuthInput(req));
    const result = await authApi<LoginResult>('login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (result.user.role !== 'cliente') {
      throw new AuthApiError(403, 'Acesso permitido apenas para clientes.');
    }
    if (
      !result.access_token ||
      !Number.isFinite(result.expires_in) ||
      result.expires_in <= 0
    ) {
      throw new Error('Invalid API session');
    }
    const response = authResponse({ data: result.user });
    response.cookies.set(AUTH_COOKIE, result.access_token, {
      ...cookieOptions,
      maxAge: result.expires_in,
    });
    return response;
  } catch (error) {
    return authError(error);
  }
}
