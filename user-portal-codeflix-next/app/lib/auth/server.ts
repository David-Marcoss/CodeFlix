import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { authFieldErrors } from '../validations/loginSchema';

export const AUTH_COOKIE = 'codeflix_portal_session';
export const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
};

export class AuthApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public errors?: Record<string, string>
  ) {
    super(message);
  }
}

export function checkOrigin(request: NextRequest) {
  const origin = request.headers.get('origin');
  // Next.js may reconstruct the URL with the container's internal port.
  const expectedOrigin = new URL(request.url);
  expectedOrigin.host = request.headers.get('host') || expectedOrigin.host;
  if (origin && origin !== expectedOrigin.origin) {
    throw new AuthApiError(403, 'Origem da requisição inválida.');
  }
}

export async function readAuthInput(request: NextRequest): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AuthApiError(400, 'Requisição inválida.');
  }
}

export function authResponse(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export function clearSession(response: NextResponse) {
  response.cookies.set(AUTH_COOKIE, '', { ...cookieOptions, maxAge: 0 });
  return response;
}

export function authError(error: unknown) {
  if (error instanceof ZodError) {
    return authResponse(
      {
        message: 'Confira os campos informados.',
        errors: authFieldErrors(error),
      },
      422
    );
  }
  if (error instanceof AuthApiError) {
    return authResponse(
      {
        message: error.message,
        ...(error.errors
          ? { errors: error.errors }
          : error.status === 409
            ? { errors: { email: error.message } }
            : {}),
      },
      error.status
    );
  }
  return authResponse(
    { message: 'Não foi possível conectar ao sistema. Tente novamente.' },
    503
  );
}

export async function authApi<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const baseUrl = process.env.AUTH_API_URL || 'http://localhost:3000';
  const response = await fetch(
    `${baseUrl.replace(/\/$/, '')}/auth/${endpoint}`,
    {
      ...options,
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json', ...options.headers },
    }
  );
  if (!response.ok) {
    let errors: Record<string, string> | undefined;
    if (response.status === 422) {
      const body = await response.json().catch(() => null);
      if (body?.errors && typeof body.errors === 'object') {
        errors = Object.fromEntries(
          Object.entries(body.errors).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string'
          )
        );
      }
    }
    const messages: Record<number, string> = {
      401: 'Email ou senha inválidos.',
      403: 'Acesso permitido apenas para clientes.',
      409: 'Este email já está cadastrado.',
      422: 'Confira os campos informados.',
      429: 'Muitas tentativas. Aguarde e tente novamente.',
    };
    throw new AuthApiError(
      response.status >= 500 ? 503 : response.status,
      messages[response.status] ||
        'Não foi possível concluir a solicitação. Tente novamente.',
      errors
    );
  }
  const result: { data: T } = await response.json();
  return result.data;
}
