/** @jest-environment node */
import { NextRequest } from 'next/server';
import { POST as login } from '@/app/auth/login/api/route';
import { POST as register } from '@/app/auth/register/api/route';
import { POST as logout } from '@/app/auth/logout/api/route';
import { GET as session } from '@/app/auth/session/api/route';
import { PATCH as updateAccount } from '@/app/account/api/route';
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

const accountInput = {
  name: user.name,
  email: user.email,
  current_password: credentials.password,
  password: '',
  confirm_password: '',
};
function accountRequest(
  body: unknown = accountInput,
  token = 'api-token',
  origin = 'http://localhost:3002'
) {
  return new NextRequest('http://localhost:3002/account/api', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      origin,
      ...(token ? { cookie: `${AUTH_COOKIE}=${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

it('updates only the authenticated account and renews its HttpOnly session', async () => {
  upstream({ user, access_token: 'renewed-token', expires_in: 3600 });
  const response = await updateAccount(accountRequest());
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ data: user });
  expect(response.cookies.get(AUTH_COOKIE)?.value).toBe('renewed-token');
  expect(response.headers.get('set-cookie')).toMatch(/HttpOnly/i);
  expect(fetchMock).toHaveBeenCalledWith(
    'http://codeflix-api:3000/auth/me',
    expect.objectContaining({
      method: 'PATCH',
      headers: expect.objectContaining({ Authorization: 'Bearer api-token' }),
      body: JSON.stringify({
        name: user.name,
        email: user.email,
        current_password: credentials.password,
      }),
    })
  );
});

it('forwards a new password without forwarding its confirmation', async () => {
  upstream({ user, access_token: 'renewed-token', expires_in: 3600 });
  const response = await updateAccount(
    accountRequest({
      ...accountInput,
      password: 'nova-senha-123',
      confirm_password: 'nova-senha-123',
    })
  );
  expect(response.status).toBe(200);
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
    name: user.name,
    email: user.email,
    current_password: credentials.password,
    password: 'nova-senha-123',
  });
});

it.each([
  { ...accountInput, role: 'admin' },
  { ...accountInput, user_id: 'another-client' },
  { ...accountInput, current_password: null },
  {
    ...accountInput,
    current_password: '',
    password: 'nova-senha-123',
    confirm_password: 'nova-senha-123',
  },
  { ...accountInput, password: 'short', confirm_password: 'short' },
  {
    ...accountInput,
    password: 'nova-senha-123',
    confirm_password: 'different',
  },
])('rejects invalid account edits before calling the API %#', async (input) => {
  expect((await updateAccount(accountRequest(input))).status).toBe(422);
  expect(fetchMock).not.toHaveBeenCalled();
});

it.each([undefined, ''])(
  'forwards name-only edits without a current password (%s)',
  async (current_password) => {
    upstream({ user, access_token: 'renewed-token', expires_in: 3600 });
    const response = await updateAccount(
      accountRequest({ ...accountInput, name: 'Novo nome', current_password })
    );
    expect(response.status).toBe(200);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      name: 'Novo nome',
      email: user.email,
    });
    expect(response.cookies.get(AUTH_COOKIE)?.value).toBe('renewed-token');
  }
);

it('requires a session and checks origin for account edits', async () => {
  expect((await updateAccount(accountRequest(accountInput, ''))).status).toBe(
    401
  );
  expect(
    (
      await updateAccount(
        accountRequest(accountInput, 'token', 'https://other.example')
      )
    ).status
  ).toBe(403);
  expect(fetchMock).not.toHaveBeenCalled();
});

it('preserves field errors for an incorrect current password', async () => {
  fetchMock.mockResolvedValue(
    new Response(
      JSON.stringify({
        message: 'Confira os campos informados.',
        errors: { current_password: 'Senha atual incorreta.' },
      }),
      { status: 422 }
    )
  );
  const response = await updateAccount(accountRequest());
  expect(response.status).toBe(422);
  expect(await response.json()).toMatchObject({
    errors: { current_password: 'Senha atual incorreta.' },
  });
  expect(response.headers.get('set-cookie')).toBeNull();
});

it.each([401, 403, 409, 500])(
  'handles an account update failure (%s) without renewing the session',
  async (status) => {
    upstream(null, status);
    const response = await updateAccount(accountRequest());
    expect(response.status).toBe(status === 500 ? 503 : status);
    if (status === 401 || status === 403)
      expect(response.headers.get('set-cookie')).toMatch(/Max-Age=0/i);
    else expect(response.headers.get('set-cookie')).toBeNull();
    if (status === 409)
      expect(await response.json()).toMatchObject({
        errors: { email: 'Este email já está cadastrado.' },
      });
  }
);
