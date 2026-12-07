import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Sequelize } from 'sequelize-typescript';
import { CategoryModel } from '../core/category/infra/db/sequelize/category.model';
import { CastMemberModel } from '../core/cast-member/infra/db/sequelize/cast-member.model';
import { GenreModel } from '../core/genre/infra/db/sequelize/genre-model';
import { User } from '../core/user/domain/user';
import { UserModel } from '../core/user/infra/db/sequelize/user.model';
import { AudioVideoMediaModel } from '../core/video/infra/sequelize/audio-video.model';
import { ImageMediaModel } from '../core/video/infra/sequelize/image-media.model';
import {
  VideoCategoryModel,
  VideoCastMemberModel,
  VideoGenresModel,
  VideoModel,
} from '../core/video/infra/sequelize/video-model';
import { CATALOG_SEED_MODELS } from './catalog.models';
import { catalogSeedId, parseCatalog, seedCatalog } from './catalog.seed';

const first = {
  id: 1,
  title: 'Filme original',
  description: 'Descrição original.',
  yearLaunched: 'I (2019)',
  genres: ['Drama', 'Mystery'],
  castMembers: ['Ator A', 'Ator B'],
  rating: 'pg-13',
  videoFileURL: 'https://example.com/ignored.mp4',
};
const second = {
  ...first,
  id: 2,
  title: 'Segundo filme',
  yearLaunched: '2020',
  genres: ['Drama'],
  castMembers: ['Ator A'],
  rating: 'r',
};
const source = { movies: [first, second], featured: [first] };

describe('Catalog seed', () => {
  let sequelize: Sequelize;
  const admin = User.create({
    name: 'Admin existente',
    email: 'admin@example.com',
    password_hash: 'existing-hash',
    role: 'admin',
  });
  beforeAll(() => {
    sequelize = new Sequelize({
      dialect: 'sqlite',
      storage: ':memory:',
      logging: false,
      models: [...CATALOG_SEED_MODELS, UserModel],
    });
  });
  beforeEach(async () => {
    await sequelize.sync({ force: true });
    await UserModel.create(admin.props);
    await CategoryModel.create({
      category_id: catalogSeedId('old', 'category'),
      name: 'Categoria antiga',
      is_active: true,
      created_at: new Date(),
    });
  });
  afterAll(async () => {
    await sequelize.close();
  });

  it('maps source metadata, deduplicates featured and ignores old media URLs', () => {
    expect(parseCatalog(source)).toEqual([
      {
        id: '1',
        title: first.title,
        description: first.description,
        year: 2019,
        genres: first.genres,
        cast: first.castMembers,
        rating: '14',
      },
      {
        id: '2',
        title: second.title,
        description: second.description,
        year: 2020,
        genres: second.genres,
        cast: second.castMembers,
        rating: '16',
      },
    ]);
  });

  it('cleans the catalog, creates relations without media and preserves account credentials', async () => {
    const output = await seedCatalog(sequelize, source, { reset: true });
    expect(output).toMatchObject({
      videos: 2,
      categories: 2,
      genres: 2,
      cast_members: 2,
      media: 0,
      users_preserved: true,
    });
    expect(await CategoryModel.count()).toBe(2);
    expect(await VideoCategoryModel.count()).toBe(3);
    expect(await VideoGenresModel.count()).toBe(3);
    expect(await VideoCastMemberModel.count()).toBe(3);
    expect(await AudioVideoMediaModel.count()).toBe(0);
    expect(await ImageMediaModel.count()).toBe(0);
    expect((await UserModel.findByPk(admin.props.user_id))!.password_hash).toBe(
      'existing-hash',
    );
    expect(await VideoModel.count({ where: { is_published: true } })).toBe(2);
  });

  it('is idempotent and keeps existing metadata on a non-reset rerun', async () => {
    await seedCatalog(sequelize, source, { reset: true });
    await VideoModel.update(
      { title: 'Editado no painel' },
      { where: { video_id: catalogSeedId('video', '1') } },
    );
    await seedCatalog(sequelize, source);
    expect(await VideoModel.count()).toBe(2);
    expect(await CategoryModel.count()).toBe(2);
    expect(await VideoCategoryModel.count()).toBe(3);
    expect(
      (await VideoModel.findByPk(catalogSeedId('video', '1')))!.title,
    ).toBe('Editado no painel');
  });

  it('supports drafts and explicit removal of accounts', async () => {
    await seedCatalog(sequelize, source, {
      reset: true,
      clearUsers: true,
      published: false,
    });
    expect(await UserModel.count()).toBe(0);
    expect(await VideoModel.count({ where: { is_published: false } })).toBe(2);
  });

  it.each([
    { movies: [] },
    { movies: [{ ...first, yearLaunched: 'unknown' }] },
    { movies: [{ ...first, rating: 'unknown' }] },
    { movies: [{ ...first, genres: [] }] },
    {
      movies: [first],
      featured: [{ ...first, title: 'Conflicting duplicate' }],
    },
  ])(
    'rejects invalid source before deleting existing data %#',
    async (input) => {
      await expect(
        seedCatalog(sequelize, input, { reset: true }),
      ).rejects.toThrow();
      expect(await CategoryModel.count()).toBe(1);
      expect(await UserModel.count()).toBe(1);
    },
  );

  it('rolls back cleanup and inserted records if a database operation fails', async () => {
    const create = jest
      .spyOn(VideoModel, 'bulkCreate')
      .mockRejectedValueOnce(new Error('Database failure'));
    try {
      await expect(
        seedCatalog(sequelize, source, { reset: true }),
      ).rejects.toThrow('Database failure');
    } finally {
      create.mockRestore();
    }
    expect(await CategoryModel.count()).toBe(1);
    expect(await GenreModel.count()).toBe(0);
    expect(await CastMemberModel.count()).toBe(0);
  });

  it('loads the full db.json metadata snapshot with the expected counts', async () => {
    const input: unknown = JSON.parse(
      readFileSync(resolve('src/seeds/data/catalog.json'), 'utf8'),
    );
    expect(await seedCatalog(sequelize, input, { reset: true })).toMatchObject({
      videos: 106,
      categories: 20,
      genres: 20,
      cast_members: 263,
    });
    expect(await VideoModel.count()).toBe(106);
    expect(await ImageMediaModel.count()).toBe(0);
    expect(await AudioVideoMediaModel.count()).toBe(0);
  });
});
