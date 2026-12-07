import { Sequelize } from 'sequelize-typescript';
import { createHash } from 'node:crypto';
import { CategoryModel } from '../core/category/infra/db/sequelize/category.model';
import {
  CastMemberModel,
  CastMemberTypeEnum,
} from '../core/cast-member/infra/db/sequelize/cast-member.model';
import {
  GenreCategoryModel,
  GenreModel,
} from '../core/genre/infra/db/sequelize/genre-model';
import {
  VideoCastMemberModel,
  VideoCategoryModel,
  VideoGenresModel,
  VideoModel,
} from '../core/video/infra/sequelize/video-model';
import { RatingValues } from '../core/video/domain/rating.vo';

type SourceMovie = {
  id: string;
  title: string;
  description: string;
  year: number;
  genres: string[];
  cast: string[];
  rating: RatingValues;
};

const ratings: Record<string, RatingValues> = {
  g: RatingValues.RL,
  pg: RatingValues.R10,
  'pg-13': RatingValues.R14,
  r: RatingValues.R16,
  'nc-17': RatingValues.R18,
  L: RatingValues.RL,
  '10': RatingValues.R10,
  '12': RatingValues.R12,
  '14': RatingValues.R14,
  '16': RatingValues.R16,
  '18': RatingValues.R18,
};

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Registro inválido no catálogo.');
  return value as Record<string, unknown>;
}

function text(value: unknown, field: string, max = 255): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max)
    throw new Error(`Campo inválido no catálogo: ${field}.`);
  return value;
}

function names(value: unknown, field: string): string[] {
  if (!Array.isArray(value))
    throw new Error(`Lista inválida no catálogo: ${field}.`);
  return [...new Set(value.map((item) => text(item, field)))];
}

export function parseCatalog(source: unknown): SourceMovie[] {
  const input = record(source);
  if (!Array.isArray(input.movies) || !input.movies.length)
    throw new Error('O catálogo deve conter uma lista movies não vazia.');
  if (input.featured !== undefined && !Array.isArray(input.featured))
    throw new Error('Lista featured inválida.');
  const movies = new Map<string, SourceMovie>();
  for (const value of [
    ...input.movies,
    ...((input.featured as unknown[]) ?? []),
  ]) {
    const item = record(value);
    const id =
      typeof item.id === 'number' &&
      Number.isSafeInteger(item.id) &&
      item.id > 0
        ? String(item.id)
        : text(item.id, 'id');
    const yearText =
      typeof item.yearLaunched === 'number'
        ? String(item.yearLaunched)
        : text(item.yearLaunched, 'yearLaunched');
    const year = /\b(\d{4})\b/.exec(yearText)?.[1];
    if (!year) throw new Error(`Ano inválido no filme ${id}.`);
    const rating = ratings[text(item.rating, 'rating')];
    if (!rating || !Object.values(RatingValues).includes(rating))
      throw new Error(`Classificação inválida no filme ${id}.`);
    const movie: SourceMovie = {
      id,
      title: text(item.title, 'title'),
      description: text(item.description, 'description', 65535),
      year: Number(year),
      genres: names(item.genres, 'genres'),
      cast: names(item.castMembers, 'castMembers'),
      rating,
    };
    if (!movie.genres.length)
      throw new Error(`Filme ${id} sem gênero para derivar a categoria.`);
    const existing = movies.get(id);
    if (existing && JSON.stringify(existing) !== JSON.stringify(movie))
      throw new Error(`Dados conflitantes para o filme ${id}.`);
    movies.set(id, movie);
  }
  return [...movies.values()];
}

export function catalogSeedId(kind: string, key: string) {
  const namespace = Buffer.from('6ba7b8119dad11d180b400c04fd430c8', 'hex');
  const bytes = createHash('sha1')
    .update(namespace)
    .update(`codeflix:catalog:${kind}:${key}`)
    .digest()
    .subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export type SeedCatalogOptions = {
  reset?: boolean;
  clearUsers?: boolean;
  published?: boolean;
};

export async function seedCatalog(
  sequelize: Sequelize,
  source: unknown,
  options: SeedCatalogOptions = {},
) {
  // Validate and map everything before any deletion. Reset and insert share one transaction.
  const movies = parseCatalog(source);
  const genres = [...new Set(movies.flatMap((movie) => movie.genres))];
  const cast = [...new Set(movies.flatMap((movie) => movie.cast))];
  const createdAt = new Date();
  if (options.clearUsers && !options.reset)
    throw new Error('Remover contas exige --reset.');

  await sequelize.transaction(async (transaction) => {
    if (options.reset) {
      const query = sequelize.getQueryInterface();
      const tables = new Set(
        (await query.showAllTables({ transaction })).map((table) =>
          typeof table === 'string' ? table : String(table),
        ),
      );
      const resetTables = [
        'favorites',
        'audio_video_medias',
        'image_medias',
        'cast_member_video',
        'genre_video',
        'category_video',
        'genre_category',
        'video_publication_repairs',
        'videos',
        'genres',
        'cast_members',
        'categories',
        ...(options.clearUsers ? ['auth_rate_limits', 'users'] : []),
      ];
      for (const table of resetTables) {
        if (tables.has(table))
          await query.bulkDelete(table, {}, { transaction });
      }
    }
    const insertOptions = { transaction, ignoreDuplicates: true };
    await CategoryModel.bulkCreate(
      genres.map((name) => ({
        category_id: catalogSeedId('category', name),
        name,
        is_active: true,
        description: null,
        created_at: createdAt,
      })),
      insertOptions,
    );
    await GenreModel.bulkCreate(
      genres.map((name) => ({
        genre_id: catalogSeedId('genre', name),
        name,
        is_active: true,
        created_at: createdAt,
      })),
      insertOptions,
    );
    await GenreCategoryModel.bulkCreate(
      genres.map((name) => ({
        genre_id: catalogSeedId('genre', name),
        category_id: catalogSeedId('category', name),
      })),
      insertOptions,
    );
    await CastMemberModel.bulkCreate(
      cast.map((name) => ({
        cast_member_id: catalogSeedId('cast', name),
        name,
        type: CastMemberTypeEnum.ACTOR,
        created_at: createdAt,
      })),
      insertOptions,
    );
    await VideoModel.bulkCreate(
      movies.map((movie, index) => ({
        video_id: catalogSeedId('video', movie.id),
        title: movie.title,
        description: movie.description,
        year_launched: movie.year,
        rating: movie.rating,
        duration: 0,
        is_opened: true,
        is_published: options.published ?? true,
        created_at: new Date(createdAt.getTime() + index),
      })),
      insertOptions,
    );
    await VideoCategoryModel.bulkCreate(
      movies.flatMap((movie) =>
        movie.genres.map((name) => ({
          video_id: catalogSeedId('video', movie.id),
          category_id: catalogSeedId('category', name),
        })),
      ),
      insertOptions,
    );
    await VideoGenresModel.bulkCreate(
      movies.flatMap((movie) =>
        movie.genres.map((name) => ({
          video_id: catalogSeedId('video', movie.id),
          genre_id: catalogSeedId('genre', name),
        })),
      ),
      insertOptions,
    );
    await VideoCastMemberModel.bulkCreate(
      movies.flatMap((movie) =>
        movie.cast.map((name) => ({
          video_id: catalogSeedId('video', movie.id),
          cast_member_id: catalogSeedId('cast', name),
        })),
      ),
      insertOptions,
    );
  });

  return {
    videos: movies.length,
    categories: genres.length,
    genres: genres.length,
    cast_members: cast.length,
    media: 0,
    published: options.published ?? true,
    reset: options.reset ?? false,
    users_preserved: !options.clearUsers,
  };
}
