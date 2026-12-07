/** @jest-environment node */
import {
  apiRequest,
  buildQueryString,
  CatalogApiError,
} from '@/app/services/api-request';

const cookiesMock = jest.fn();
const redirectMock = jest.fn((path: string) => {
  throw new Error(`redirect:${path}`);
});
jest.mock('next/headers', () => ({ cookies: () => cookiesMock() }));
jest.mock('next/navigation', () => ({
  redirect: (path: string) => redirectMock(path),
}));
const fetchMock = jest.fn();

beforeEach(() => {
  fetchMock.mockReset();
  redirectMock.mockClear();
  global.fetch = fetchMock;
  cookiesMock.mockResolvedValue({ get: () => ({ value: 'customer-token' }) });
  process.env.API_URL = 'http://system-api:3000/';
});

it('serializes nested filters, arrays and pagination using the Nest contract', () => {
  const query = new URLSearchParams(
    buildQueryString({
      page: 2,
      per_page: 15,
      'filter[title]': 'Ação & aventura',
      'filter[categories_id]': ['category-1', 'category-2'],
      absent: undefined,
    })
  );
  expect(query.get('page')).toBe('2');
  expect(query.get('filter[title]')).toBe('Ação & aventura');
  expect(query.getAll('filter[categories_id][]')).toEqual([
    'category-1',
    'category-2',
  ]);
  expect(query.has('absent')).toBe(false);
});

it('sends the server-side cookie as Bearer and disables response caching', async () => {
  const output = { data: [], meta: { total: 0 } };
  fetchMock.mockResolvedValue(new Response(JSON.stringify(output)));
  expect(
    await apiRequest(
      '/catalog/videos',
      { 'filter[title]': 'Drama' },
      { page: 2 }
    )
  ).toEqual(output);
  const [url, options] = fetchMock.mock.calls[0];
  expect(url).toBe(
    'http://system-api:3000/catalog/videos?page=2&per_page=15&filter%5Btitle%5D=Drama'
  );
  expect(options).toMatchObject({
    headers: { Authorization: 'Bearer customer-token' },
    cache: 'no-store',
  });
});

it('does not append collection pagination to video details', async () => {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify({ data: { id: 'id' } }))
  );
  await apiRequest('catalog/videos/id');
  expect(fetchMock.mock.calls[0][0]).toBe(
    'http://system-api:3000/catalog/videos/id'
  );
});

it('redirects to login without requesting the API when there is no session', async () => {
  cookiesMock.mockResolvedValue({ get: () => undefined });
  await expect(apiRequest('catalog/videos')).rejects.toThrow(
    'redirect:/auth/login'
  );
  expect(fetchMock).not.toHaveBeenCalled();
});

it.each([401, 403])(
  'redirects on an expired or unauthorized API session (%s)',
  async (status) => {
    fetchMock.mockResolvedValue(new Response('', { status }));
    await expect(apiRequest('catalog/videos')).rejects.toThrow(
      'redirect:/auth/login'
    );
  }
);

it('keeps unavailable and missing API responses distinguishable', async () => {
  fetchMock.mockResolvedValue(new Response('', { status: 503 }));
  await expect(apiRequest('catalog/videos')).rejects.toMatchObject({
    status: 503,
  });
  fetchMock.mockResolvedValue(new Response('', { status: 404 }));
  await expect(apiRequest('catalog/videos/missing')).rejects.toBeInstanceOf(
    CatalogApiError
  );
});
