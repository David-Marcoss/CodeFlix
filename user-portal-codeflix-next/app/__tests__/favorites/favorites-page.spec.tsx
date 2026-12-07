import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import FavoritesPage from '@/app/favorites/page';
import { getFavorites } from '@/app/services/favorites.service';
import type { Movie } from '@/app/types/movie.interface';

jest.mock('@/app/components/header', () => ({
  Header: () => <header>Menu</header>,
}));
jest.mock('@/app/components/favorite-button', () => ({
  __esModule: true,
  default: () => <button>Remover dos favoritos</button>,
}));
jest.mock('@/app/services/favorites.service', () => ({
  getFavorites: jest.fn(),
}));
jest.mock('next/navigation', () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));
const getMock = jest.mocked(getFavorites);
const movie: Movie = {
  id: 'id',
  title: 'Filme favorito',
  description: 'Descrição',
  yearLaunched: '2026',
  link: '/movie/watch/id',
  castMembers: [],
  genres: [],
  categories: [],
  thumbFileURL: '/movie-placeholder.svg',
  bannerFileURL: '/movie-placeholder.svg',
  videoFileURL: '',
  rating: 'L',
};
beforeEach(() => {
  getMock.mockReset();
});

it('renders an empty state and a link to explore the catalog', async () => {
  getMock.mockResolvedValue({
    data: [],
    meta: { total: 0, current_page: 1, per_page: 15, last_page: 0 },
  });
  render(await FavoritesPage({ searchParams: Promise.resolve({}) }));
  expect(
    screen.getByRole('heading', { name: 'Meus favoritos' })
  ).toBeInTheDocument();
  expect(
    screen.getByText('Sua lista de favoritos está vazia.')
  ).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Explorar filmes' })).toHaveAttribute(
    'href',
    '/'
  );
});

it('renders saved movies and pagination using API metadata', async () => {
  getMock.mockResolvedValue({
    data: [movie],
    meta: { total: 31, current_page: 2, per_page: 15, last_page: 3 },
  });
  render(await FavoritesPage({ searchParams: Promise.resolve({ page: '2' }) }));
  expect(getMock).toHaveBeenCalledWith(2);
  expect(screen.getByRole('img', { name: movie.title })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Próxima' })).toHaveAttribute(
    'href',
    '/favorites?page=3'
  );
  expect(
    screen.getByRole('navigation', { name: 'Paginação dos favoritos' })
  ).toHaveTextContent('31 filmes');
});

it('returns to the last valid page when its last favorite is removed', async () => {
  getMock.mockResolvedValue({
    data: [],
    meta: { total: 15, current_page: 2, per_page: 15, last_page: 1 },
  });
  await expect(
    FavoritesPage({ searchParams: Promise.resolve({ page: '2' }) })
  ).rejects.toThrow('redirect:/favorites?page=1');
});
