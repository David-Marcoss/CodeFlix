/** @jest-environment node */
import {
  getHomeCatalog,
  getMovieById,
  searchMovies,
  toMovie,
} from '@/app/services/movie.service';
import { apiRequest, CatalogApiError } from '@/app/services/api-request';
import { getCategories } from '@/app/services/category.service';
import type { ApiVideo } from '@/app/types/movie.interface';

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  cache: (fn: unknown) => fn,
}));
jest.mock('@/app/services/api-request', () => ({
  ...jest.requireActual('@/app/services/api-request'),
  apiRequest: jest.fn(),
}));
jest.mock('@/app/services/category.service', () => ({
  getCategories: jest.fn(),
}));
const apiMock = jest.mocked(apiRequest);
const categoryMock = jest.mocked(getCategories);
const id = '616a64fa-cb1e-4d5d-9ea1-3c86514ec103';
const video: ApiVideo = {
  id,
  title: 'Filme real',
  description: 'Descrição',
  year_launched: 2026,
  rating: '12',
  categories: [{ id: 'category-id', name: 'Filmes' }],
  genres: [{ id: 'genre-id', name: 'Aventura' }],
  cast_members: [{ id: 'cast-id', name: 'Ator' }],
  thumbnail: 'https://res.cloudinary.com/codeflix/thumbnail.jpg',
  thumbnail_half: null,
  banner: 'https://res.cloudinary.com/codeflix/banner.jpg',
  video: 'https://res.cloudinary.com/codeflix/video.mp4',
  trailer: 'https://res.cloudinary.com/codeflix/trailer.mp4',
};
const meta = { current_page: 1, per_page: 15, last_page: 1, total: 1 };

beforeEach(() => {
  jest.clearAllMocks();
});

it('adapts UUIDs, media URLs and related objects at the API boundary', () => {
  expect(toMovie(video)).toMatchObject({
    id,
    yearLaunched: '2026',
    categories: video.categories,
    genres: ['Aventura'],
    castMembers: ['Ator'],
    thumbFileURL: video.thumbnail,
    bannerFileURL: video.banner,
    videoFileURL: video.video,
    trailerFileURL: video.trailer,
    link: `/movie/watch/${id}`,
  });
});

it('uses local image placeholders and no fabricated video for missing media', () => {
  expect(
    toMovie({
      ...video,
      thumbnail: null,
      banner: null,
      video: null,
      trailer: null,
    })
  ).toMatchObject({
    thumbFileURL: '/movie-placeholder.svg',
    bannerFileURL: '/movie-placeholder.svg',
    videoFileURL: '',
    trailerFileURL: undefined,
  });
  expect(
    toMovie({
      ...video,
      thumbnail: null,
      thumbnail_half: 'https://res.cloudinary.com/codeflix/half.jpg',
    }).thumbFileURL
  ).toContain('half.jpg');
});

it('combines title/category filters and preserves API pagination metadata', async () => {
  apiMock.mockResolvedValueOnce({ data: [video], meta });
  const response = await searchMovies(
    { title: 'Filme', category: 'category-id' },
    { page: 2, per_page: 10 }
  );
  expect(apiMock).toHaveBeenCalledWith(
    'catalog/videos',
    { 'filter[title]': 'Filme', 'filter[categories_id]': ['category-id'] },
    { sort: 'created_at', sort_dir: 'desc', page: 2, per_page: 10 }
  );
  expect(response.data[0].id).toBe(id);
  expect(response.meta).toEqual(meta);
});

it('loads video details from the data envelope', async () => {
  apiMock.mockResolvedValueOnce({ data: video });
  expect((await getMovieById(id))?.videoFileURL).toBe(video.video);
  expect(apiMock).toHaveBeenCalledWith(`catalog/videos/${id}`);
});

it('treats missing videos as not found and propagates API outages', async () => {
  apiMock.mockRejectedValueOnce(new CatalogApiError(404));
  expect(await getMovieById(id)).toBeNull();
  apiMock.mockRejectedValueOnce(new CatalogApiError(503));
  await expect(getMovieById(id)).rejects.toMatchObject({ status: 503 });
});

it('does not send legacy numeric or invalid IDs to the API', async () => {
  expect(await getMovieById('103')).toBeNull();
  expect(apiMock).not.toHaveBeenCalled();
});

it('builds category rows and chooses a real recent movie for the banner', async () => {
  categoryMock.mockResolvedValue([
    { category_id: 'category-id', name: 'Filmes' },
    { category_id: 'empty-id', name: 'Sem filmes' },
  ]);
  apiMock
    .mockResolvedValueOnce({ data: [video], meta })
    .mockResolvedValueOnce({ data: [video], meta })
    .mockResolvedValueOnce({ data: [], meta: { ...meta, total: 0 } });
  const home = await getHomeCatalog();
  expect(home.banner?.id).toBe(id);
  expect(home.rows.map((row) => row.category.name)).toEqual(['Filmes']);
});

it('supports an empty catalog without a fixed banner or fake movies', async () => {
  categoryMock.mockResolvedValue([]);
  apiMock.mockResolvedValueOnce({ data: [], meta: { ...meta, total: 0 } });
  expect(await getHomeCatalog()).toEqual({
    banner: null,
    recent: [],
    rows: [],
  });
});
