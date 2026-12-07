import '@testing-library/jest-dom';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { FavoritesProvider } from '@/app/lib/favorites/favorites-provider';
import FavoriteButton from '@/app/components/favorite-button';

let pathname = '/';
const router = { replace: jest.fn(), refresh: jest.fn() };
jest.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => pathname,
}));
const fetchMock = jest.fn();
const id = '3da5fd64-a908-5173-b653-5220cef62e03';
const props = { movieId: id, title: 'Filme' };
const response = (data: string[] = []) => ({
  ok: true,
  status: 200,
  json: async () => ({ data }),
});

beforeEach(() => {
  jest.clearAllMocks();
  fetchMock.mockReset();
  global.fetch = fetchMock;
  pathname = '/';
  Object.defineProperty(AbortSignal, 'timeout', {
    configurable: true,
    value: () => new AbortController().signal,
  });
});
function ui(count = 1) {
  return (
    <FavoritesProvider>
      {Array.from({ length: count }, (_, index) => (
        <FavoriteButton key={index} {...props} />
      ))}
    </FavoritesProvider>
  );
}

it('loads saved state once and synchronizes duplicate buttons when adding/removing', async () => {
  fetchMock.mockResolvedValueOnce(response());
  fetchMock.mockResolvedValue({ ok: true, status: 204 });
  render(ui(2));
  const buttons = screen.getAllByRole('button', {
    name: 'Adicionar Filme aos favoritos',
  });
  await waitFor(() => expect(buttons[0]).toBeEnabled());
  fireEvent.click(buttons[0]);
  await waitFor(() =>
    expect(
      screen.getAllByRole('button', { name: 'Remover Filme dos favoritos' })
    ).toHaveLength(2)
  );
  expect(fetchMock).toHaveBeenCalledWith(
    `/api/favorites/${id}`,
    expect.objectContaining({ method: 'PUT' })
  );
  fireEvent.click(
    screen.getAllByRole('button', { name: 'Remover Filme dos favoritos' })[1]
  );
  await waitFor(() =>
    expect(
      screen.getAllByRole('button', { name: 'Adicionar Filme aos favoritos' })
    ).toHaveLength(2)
  );
  expect(fetchMock).toHaveBeenLastCalledWith(
    `/api/favorites/${id}`,
    expect.objectContaining({ method: 'DELETE' })
  );
  expect(
    fetchMock.mock.calls.filter(([url]) => url === '/api/favorites')
  ).toHaveLength(1);
});

it('restores persisted state after reload and refreshes the favorites page after removing', async () => {
  pathname = '/favorites';
  fetchMock
    .mockResolvedValueOnce(response([id]))
    .mockResolvedValueOnce({ ok: true, status: 204 });
  render(ui());
  const button = await screen.findByRole('button', {
    name: 'Remover Filme dos favoritos',
  });
  expect(button).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(button);
  await waitFor(() => expect(router.refresh).toHaveBeenCalled());
});

it('blocks duplicate clicks while saving', async () => {
  let finish!: (value: unknown) => void;
  fetchMock.mockResolvedValueOnce(response()).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  render(ui());
  const button = screen.getByRole('button');
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  fireEvent.click(button);
  expect(button).toBeDisabled();
  expect(fetchMock).toHaveBeenCalledTimes(2);
  await act(async () => {
    finish({ ok: true, status: 204 });
  });
  expect(button).toBeEnabled();
});

it('keeps the previous state and allows retry on a failed mutation', async () => {
  fetchMock
    .mockResolvedValueOnce(response([id]))
    .mockRejectedValueOnce(new TypeError('offline'));
  render(ui());
  fireEvent.click(
    await screen.findByRole('button', { name: 'Remover Filme dos favoritos' })
  );
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Não foi possível atualizar os favoritos'
  );
  expect(
    screen.getByRole('button', { name: 'Remover Filme dos favoritos' })
  ).toBeEnabled();
});

it('shows one retry message when initial loading fails', async () => {
  fetchMock
    .mockRejectedValueOnce(new TypeError('offline'))
    .mockResolvedValueOnce(response());
  render(ui(2));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Não foi possível carregar seus favoritos.'
  );
  fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
  await waitFor(() =>
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  );
  expect(
    screen.getAllByRole('button', { name: 'Adicionar Filme aos favoritos' })[0]
  ).toBeEnabled();
});

it('redirects to login when the session expires', async () => {
  fetchMock.mockResolvedValueOnce({ status: 401 });
  render(ui());
  await waitFor(() =>
    expect(router.replace).toHaveBeenCalledWith('/auth/login')
  );
});

it('drops account state on auth pages and reloads it for the next account', async () => {
  fetchMock
    .mockResolvedValueOnce(response([id]))
    .mockResolvedValueOnce(response());
  const { rerender } = render(ui());
  await screen.findByRole('button', { name: 'Remover Filme dos favoritos' });
  pathname = '/auth/login';
  rerender(
    <FavoritesProvider>
      <p>Login</p>
    </FavoritesProvider>
  );
  pathname = '/';
  rerender(ui());
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Adicionar Filme aos favoritos' })
    ).toBeEnabled()
  );
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('ignores a stale background refresh after a successful change', async () => {
  let finish!: (value: unknown) => void;
  fetchMock
    .mockResolvedValueOnce(response())
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    )
    .mockResolvedValueOnce({ ok: true, status: 204 });
  render(ui());
  await waitFor(() => expect(screen.getByRole('button')).toBeEnabled());
  fireEvent(window, new Event('focus'));
  fireEvent.click(screen.getByRole('button'));
  await screen.findByRole('button', { name: 'Remover Filme dos favoritos' });
  await act(async () => {
    finish(response());
  });
  expect(
    screen.getByRole('button', { name: 'Remover Filme dos favoritos' })
  ).toBeInTheDocument();
});

it('ignores a mutation response from an account that has already signed out', async () => {
  let finish!: (value: unknown) => void;
  fetchMock
    .mockResolvedValueOnce(response())
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    )
    .mockResolvedValueOnce(response());
  const { rerender } = render(ui());
  await waitFor(() => expect(screen.getByRole('button')).toBeEnabled());
  fireEvent.click(screen.getByRole('button'));
  pathname = '/auth/login';
  rerender(
    <FavoritesProvider>
      <p>Login</p>
    </FavoritesProvider>
  );
  pathname = '/';
  rerender(ui());
  await waitFor(() => expect(screen.getByRole('button')).toBeEnabled());
  await act(async () => {
    finish({ status: 401 });
  });
  expect(router.replace).not.toHaveBeenCalled();
});
