import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import Home from '@/app/page';
import SearchPage from '@/app/search/page';
import {
  getHomeCatalog,
  searchMovies,
  toMovie,
} from '@/app/services/movie.service';
import { getCategories } from '@/app/services/category.service';

jest.mock('@/app/components/header', () => ({
  Header: () => <header>Menu do portal</header>,
}));
jest.mock('@/app/services/movie.service', () => ({
  ...jest.requireActual('@/app/services/movie.service'),
  getHomeCatalog: jest.fn(),
  searchMovies: jest.fn(),
}));
jest.mock('@/app/services/category.service', () => ({
  getCategories: jest.fn(),
}));
jest.mock('@/app/services/api-request', () => ({ apiRequest: jest.fn() }));
jest.mock('@/app/components/favorite-button', () => ({
  __esModule: true,
  default: () => null,
}));
const homeMock = jest.mocked(getHomeCatalog);
const searchMock = jest.mocked(searchMovies);
const categoryMock = jest.mocked(getCategories);
const category = {
  category_id: '616a64fa-cb1e-4d5d-9ea1-3c86514ec104',
  name: 'Filmes cadastrados',
};
const movie = toMovie({
  id: '616a64fa-cb1e-4d5d-9ea1-3c86514ec103',
  title: 'Filme do sistema',
  description: 'Descrição',
  year_launched: 2026,
  rating: 'L',
  categories: [{ id: category.category_id, name: category.name }],
  genres: [],
  cast_members: [],
  thumbnail: null,
  thumbnail_half: null,
  banner: null,
  video: null,
  trailer: null,
});

beforeEach(() => {
  jest.clearAllMocks();
  categoryMock.mockResolvedValue([category]);
});

it('renders a real banner and category sections from the API result', async () => {
  homeMock.mockResolvedValue({
    banner: movie,
    recent: [movie],
    rows: [{ category, movies: [movie] }],
  });
  render(await Home());
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
    movie.title
  );
  expect(
    screen.getByRole('heading', { name: category.name })
  ).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Ver todos' })).toHaveAttribute(
    'href',
    `/search?category=${category.category_id}`
  );
  expect(screen.getAllByRole('link', { name: 'Assistir' })[0]).toHaveAttribute(
    'href',
    `/movie/watch/${movie.id}`
  );
});

it('renders the empty catalog state without fake titles', async () => {
  homeMock.mockResolvedValue({ banner: null, recent: [], rows: [] });
  render(await Home());
  expect(
    screen.getByText('Nenhum filme disponível no momento.')
  ).toBeInTheDocument();
});

it('searches by title and category and preserves both filters in pagination links', async () => {
  searchMock.mockResolvedValue({
    data: [movie],
    meta: { total: 45, current_page: 2, per_page: 15, last_page: 3 },
  });
  render(
    await SearchPage({
      searchParams: Promise.resolve({
        title: 'Filme',
        category: category.category_id,
        page: '2',
      }),
    })
  );
  expect(searchMock).toHaveBeenCalledWith(
    { title: 'Filme', category: category.category_id },
    { page: 2, per_page: 15 }
  );
  const next = new URL(
    screen.getByRole('link', { name: 'Próxima' }).getAttribute('href')!,
    'http://localhost'
  );
  expect(next.searchParams.get('title')).toBe('Filme');
  expect(next.searchParams.get('category')).toBe(category.category_id);
  expect(next.searchParams.get('page')).toBe('3');
  expect(
    screen.getByRole('navigation', { name: 'Paginação dos filmes' })
  ).toHaveTextContent('Página 2 de 3');
});

it('does not turn an unknown category into an unfiltered catalog request', async () => {
  render(
    await SearchPage({ searchParams: Promise.resolve({ category: 'unknown' }) })
  );
  expect(searchMock).not.toHaveBeenCalled();
  expect(screen.getByText('Nenhum título encontrado')).toBeInTheDocument();
});
