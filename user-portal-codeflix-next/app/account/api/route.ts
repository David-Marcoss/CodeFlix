import { NextRequest } from 'next/server';
import {
  AUTH_COOKIE,
  AuthApiError,
  authApi,
  authError,
  authResponse,
  checkOrigin,
  clearSession,
  cookieOptions,
  readAuthInput,
} from '@/app/lib/auth/server';
import type { LoginResult } from '@/app/lib/auth/types';
import { AccountSchema } from '@/app/lib/validations/accountSchema';

export async function PATCH(request: NextRequest) {
  try {
    checkOrigin(request);
    const token = request.cookies.get(AUTH_COOKIE)?.value;
    if (!token)
      return authResponse({ message: 'Entre para editar sua conta.' }, 401);
    const { name, email, current_password, password } = AccountSchema.parse(
      await readAuthInput(request)
    );
    const result = await authApi<LoginResult>('me', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name,
        email,
        ...(current_password ? { current_password } : {}),
        ...(password ? { password } : {}),
      }),
    });
    if (result.user.role !== 'cliente')
      throw new AuthApiError(403, 'Acesso permitido apenas para clientes.');
    if (
      !result.access_token ||
      !Number.isFinite(result.expires_in) ||
      result.expires_in <= 0
    )
      throw new Error('Invalid API session');
    const response = authResponse({ data: result.user });
    response.cookies.set(AUTH_COOKIE, result.access_token, {
      ...cookieOptions,
      maxAge: result.expires_in,
    });
    return response;
  } catch (error) {
    const response = authError(error);
    if (error instanceof AuthApiError && [401, 403].includes(error.status))
      return clearSession(response);
    return response;
  }
}
