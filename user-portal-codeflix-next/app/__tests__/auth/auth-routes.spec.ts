/** @jest-environment node */
import { NextRequest } from 'next/server';
import { POST as login } from '@/app/auth/login/api/route';
import { POST as register } from '@/app/auth/register/api/route';
import { POST as logout } from '@/app/auth/logout/api/route';
import { GET as session } from '@/app/auth/session/api/route';
import { AUTH_COOKIE } from '@/app/lib/auth/server';

const fetchMock = jest.fn();
const user = {
  user_id: 'client-id',
  name: 'Cliente',
  email: 'cliente@example.com',
  role: 'cliente',
};
const credentials = { email: user.email, password: 'senha-de-teste-123' };
const registration = {
  ...credentials,
  name: 'Cliente',
  confirm_password: credentials.password,
};

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  process.env.AUTH_API_URL = 'http://codeflix-api:3000/';
});

function request(
  path: string,
  body: unknown,
  origin = 'http://localhost:3002'
) {
  return new NextRequest(`http://localhost:3002/auth/${path}/api`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin },
    body: JSON.stringify(body),
  });
}
function sessionRequest(token?: string) {
  return new NextRequest('http://localhost:3002/auth/session/api', {
    headers: token ? { cookie: `${AUTH_COOKIE}=${token}` } : {},
  });
}
function upstream(data: unknown, status = 200) {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify({ data }), { status })
  );
}

it('logs in using the real API contract and keeps the token only in an HttpOnly cookie', async () => {
  upstream({ user, access_token: 'api-token', expires_in: 3600 });
  const response = await login(request('login', credentials));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ data: user });
  expect(response.cookies.get(AUTH_COOKIE)?.value).toBe('api-token');
  expect(response.headers.get('set-cookie')).toMatch(/HttpOnly/i);
  expect(response.headers.get('set-cookie')).toMatch(/SameSite=lax/i);
  expect(response.headers.get('set-cookie')).toMatch(/Max-Age=3600/i);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(fetchMock).toHaveBeenCalledWith(
    'http://codeflix-api:3000/auth/login',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify(credentials),
      cache: 'no-store',
    })
  );
});

it('rejects administrator login in the customer portal', async () => {
  upstream({
    user: { ...user, role: 'admin' },
    access_token: 'admin-token',
    expires_in: 3600,
  });
  const response = await login(request('login', credentials));
  expect(response.status).toBe(403);
  expect(response.cookies.get(AUTH_COOKIE)).toBeUndefined();
});

it.each([401, 429, 500])(
  'handles API login failure %s without creating a cookie',
  async (status) => {
    upstream(null, status);
    const response = await login(request('login', credentials));
    expect(response.status).toBe(status === 500 ? 503 : status);
    expect(response.cookies.get(AUTH_COOKIE)).toBeUndefined();
  }
);

it('registers without forwarding confirmation or a role', async () => {
  upstream(user, 201);
  const response = await register(request('register', registration));
  expect(response.status).toBe(201);
  expect(fetchMock).toHaveBeenCalledWith(
    'http://codeflix-api:3000/auth/register',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ name: 'Cliente', ...credentials }),
    })
  );
});

it.each([
  { ...registration, password: 'short' },
  { ...registration, confirm_password: 'different' },
  { ...registration, role: 'admin' },
])('validates registration before contacting the API %#', async (body) => {
  expect((await register(request('register', body))).status).toBe(422);
  expect(fetchMock).not.toHaveBeenCalled();
});

it('maps duplicate email to the email field', async () => {
  upstream(null, 409);
  const response = await register(request('register', registration));
  expect(response.status).toBe(409);
  expect(await response.json()).toMatchObject({
    errors: { email: 'Este email já está cadastrado.' },
  });
});

it.each([login, register, logout])(
  'rejects cross-origin mutations %#',
  async (handler) => {
    const response = await handler(
      request('login', credentials, 'https://other-site.example')
    );
    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  }
);

it('returns a validation error for malformed JSON', async () => {
  const response = await login(
    new NextRequest('http://localhost:3002/auth/login/api', {
      method: 'POST',
      body: '{',
    })
  );
  expect(response.status).toBe(400);
});

it('accepts the public Host when Next uses an internal container URL', async () => {
  upstream({ user, access_token: 'api-token', expires_in: 3600 });
  const response = await login(
    new NextRequest('http://localhost:3000/auth/login/api', {
      method: 'POST',
      headers: { host: 'localhost:3002', origin: 'http://localhost:3002' },
      body: JSON.stringify(credentials),
    })
  );
  expect(response.status).toBe(200);
});

it('validates the cookie token against /auth/me', async () => {
  upstream(user);
  const response = await session(sessionRequest('api-token'));
  expect(await response.json()).toEqual({ data: user });
  expect(fetchMock).toHaveBeenCalledWith(
    'http://codeflix-api:3000/auth/me',
    expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer api-token' }),
      cache: 'no-store',
    })
  );
});

it('returns unauthenticated without a cookie', async () => {
  expect((await session(sessionRequest())).status).toBe(401);
  expect(fetchMock).not.toHaveBeenCalled();
});

it.each([401, 403])(
  'clears expired, revoked or unauthorized sessions (%s)',
  async (status) => {
    upstream(null, status);
    const response = await session(sessionRequest('old-token'));
    expect(response.status).toBe(401);
    expect(response.headers.get('set-cookie')).toMatch(/Max-Age=0/i);
  }
);

it('rejects a session whose role has changed to administrator', async () => {
  upstream({ ...user, role: 'admin' });
  const response = await session(sessionRequest('api-token'));
  expect(response.status).toBe(401);
  expect(response.headers.get('set-cookie')).toMatch(/Max-Age=0/i);
});

it('preserves the session on temporary API unavailability', async () => {
  fetchMock.mockRejectedValue(new TypeError('offline'));
  const response = await session(sessionRequest('api-token'));
  expect(response.status).toBe(503);
  expect(response.headers.get('set-cookie')).toBeNull();
});

it('logs out by clearing the cookie', async () => {
  const response = await logout(request('logout', {}));
  expect(response.status).toBe(200);
  expect(response.headers.get('set-cookie')).toMatch(/Max-Age=0/i);
});
