/** @jest-environment node */
import { NextRequest } from 'next/server';
import { GET } from '@/app/api/favorites/route';
import { PUT, DELETE } from '@/app/api/favorites/[videoId]/route';
import { AUTH_COOKIE } from '@/app/lib/auth/server';

const fetchMock = jest.fn();
const id = '3da5fd64-a908-5173-b653-5220cef62e03';
const context = { params: Promise.resolve({ videoId: id }) };
beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  process.env.API_URL = 'http://system-api:3000/';
});
function request(
  method = 'GET',
  token = 'client-token',
  origin = 'http://localhost:3002'
) {
  return new NextRequest('http://localhost:3002/api/favorites', {
    method,
    headers: {
      ...(token ? { cookie: `${AUTH_COOKIE}=${token}` } : {}),
      origin,
    },
  });
}

it('loads every page of IDs with server-side Bearer authentication', async () => {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify({ data: [id], meta: { last_page: 2 } }))
  );
  fetchMock.mockResolvedValueOnce(
    new Response(
      JSON.stringify({ data: ['second-id'], meta: { last_page: 2 } })
    )
  );
  const response = await GET(request());
  expect(await response.json()).toEqual({ data: [id, 'second-id'] });
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(fetchMock).toHaveBeenLastCalledWith(
    'http://system-api:3000/me/favorites/ids?page=2&per_page=100',
    expect.objectContaining({
      headers: { Authorization: 'Bearer client-token' },
      cache: 'no-store',
    })
  );
});

it.each([PUT, DELETE])(
  'forwards a mutation without returning the JWT %#',
  async (handler) => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    const method = handler === PUT ? 'PUT' : 'DELETE';
    const response = await handler(request(method), context);
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    expect(fetchMock).toHaveBeenCalledWith(
      `http://system-api:3000/me/favorites/${id}`,
      expect.objectContaining({
        method,
        headers: { Authorization: 'Bearer client-token' },
      })
    );
  }
);

it.each([PUT, DELETE])('rejects cross-origin changes %#', async (handler) => {
  const response = await handler(
    request('PUT', 'token', 'https://other.example'),
    context
  );
  expect(response.status).toBe(403);
  expect(response.headers.get('set-cookie')).toBeNull();
  expect(fetchMock).not.toHaveBeenCalled();
});

it('does not contact the API without a session', async () => {
  expect((await GET(request('GET', ''))).status).toBe(401);
  expect(fetchMock).not.toHaveBeenCalled();
});

it.each([401, 403])(
  'clears an invalid or non-client session (%s)',
  async (status) => {
    fetchMock.mockResolvedValue(new Response('', { status }));
    const response = await GET(request());
    expect(response.status).toBe(status);
    expect(response.headers.get('set-cookie')).toContain('Max-Age=0');
  }
);

it('rejects malformed movie IDs before making requests', async () => {
  expect(
    (await PUT(request('PUT'), { params: Promise.resolve({ videoId: '103' }) }))
      .status
  ).toBe(422);
  expect(fetchMock).not.toHaveBeenCalled();
});

it('returns an actionable message for an unavailable movie', async () => {
  fetchMock.mockResolvedValue(new Response('', { status: 404 }));
  const response = await PUT(request('PUT'), context);
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({
    message: 'Filme não encontrado ou indisponível.',
  });
});

it('reports API unavailability without clearing a valid cookie', async () => {
  fetchMock.mockRejectedValue(new TypeError('offline'));
  const response = await GET(request());
  expect(response.status).toBe(503);
  expect(response.headers.get('set-cookie')).toBeNull();
});
