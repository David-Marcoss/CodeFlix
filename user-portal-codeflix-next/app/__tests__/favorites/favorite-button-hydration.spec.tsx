/** @jest-environment-options {"customExportConditions": ["node", "node-addons"]} */
import '@testing-library/jest-dom';
import { act } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot, type Root } from 'react-dom/client';
import { FavoritesProvider } from '@/app/lib/favorites/favorites-provider';
import FavoriteButton from '@/app/components/favorite-button';

const router = { replace: jest.fn(), refresh: jest.fn() };
jest.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/',
}));
const id = '3da5fd64-a908-5173-b653-5220cef62e03';
const fetchMock = jest.fn();

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  Object.defineProperty(AbortSignal, 'timeout', {
    configurable: true,
    value: () => new AbortController().signal,
  });
});

it.each(['icon', 'banner'] as const)(
  'opts out of Firefox state restoration in the server HTML for %s buttons',
  (variant) => {
    const container = document.createElement('div');
    container.innerHTML = renderToString(
      <FavoritesProvider>
        <FavoriteButton movieId={id} title='Filme' variant={variant} />
      </FavoritesProvider>
    );
    const button = container.querySelector('button');
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('autocomplete', 'off');
    expect(fetchMock).not.toHaveBeenCalled();
  }
);

it('hydrates the server HTML and then applies favorites loaded from the API', async () => {
  let finish!: (value: unknown) => void;
  fetchMock.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  const ui = (
    <FavoritesProvider>
      <FavoriteButton movieId={id} title='Filme' variant='banner' />
    </FavoritesProvider>
  );
  const container = document.createElement('div');
  container.innerHTML = renderToString(ui);
  document.body.appendChild(container);
  const recoverableError = jest.fn();
  const consoleError = jest
    .spyOn(console, 'error')
    .mockImplementation(() => undefined);
  let root: Root | undefined;
  try {
    expect(container.querySelector('button')).toBeDisabled();
    await act(async () => {
      root = hydrateRoot(container, ui, {
        onRecoverableError: recoverableError,
      });
    });
    expect(container.querySelector('button')).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish({ ok: true, status: 200, json: async () => ({ data: [id] }) });
    });
    expect(container.querySelector('button')).toBeEnabled();
    expect(container.querySelector('button')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(container.querySelector('button')).toHaveAccessibleName(
      'Remover Filme dos favoritos'
    );
    expect(recoverableError).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
  } finally {
    await act(async () => {
      root?.unmount();
    });
    container.remove();
    consoleError.mockRestore();
  }
});
