/** @jest-environment node */
import { getCategories } from '@/app/services/category.service';
import { apiRequest } from '@/app/services/api-request';

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  cache: (fn: unknown) => fn,
}));
jest.mock('@/app/services/api-request', () => ({ apiRequest: jest.fn() }));
const apiMock = jest.mocked(apiRequest);

it('loads all category pages without truncating the menu at the API default', async () => {
  apiMock.mockResolvedValueOnce({
    data: [{ category_id: '1', name: 'Categoria 1' }],
    meta: { last_page: 2 },
  });
  apiMock.mockResolvedValueOnce({
    data: [{ category_id: '2', name: 'Categoria 2' }],
    meta: { last_page: 2 },
  });
  expect(await getCategories()).toHaveLength(2);
  expect(apiMock).toHaveBeenLastCalledWith(
    'catalog/categories',
    {},
    { page: 2, per_page: 100, sort: 'name', sort_dir: 'asc' }
  );
});
