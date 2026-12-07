import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { SequelizeModule } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { AuthModule } from '../auth-module/auth.module';
import { applyGlobalConfig } from '../global-config';
import { FavoritesController } from './favorites.controller';
import { FavoritesService } from './favorites.service';
import { FavoriteModel } from '../../core/favorite/infra/db/sequelize/favorite.model';
import { User } from '../../core/user/domain/user';
import { UserModel } from '../../core/user/infra/db/sequelize/user.model';
import { VideoModel } from '../../core/video/infra/sequelize/video-model';
import { VideoSequelizeRepository } from '../../core/video/infra/sequelize/video-sequelize.repository';
import { FindVideoUseCase } from '../../core/video/application/use-cases/find-video/find-video.use-case';
import { CategoryModel } from '../../core/category/infra/db/sequelize/category.model';
import { CategorySequelizeRepository } from '../../core/category/infra/db/sequelize/category-sequelize.repository';
import { GenreModel } from '../../core/genre/infra/db/sequelize/genre-model';
import { GenreSequelizeRepository } from '../../core/genre/infra/db/sequelize/genre-sequelize.repository';
import { CastMemberModel } from '../../core/cast-member/infra/db/sequelize/cast-member.model';
import { CastMemberSequelizeRepository } from '../../core/cast-member/infra/db/sequelize/cast-member-sequelize.repository';
import { CATALOG_SEED_MODELS } from '../../seeds/catalog.models';
import { catalogSeedId, seedCatalog } from '../../seeds/catalog.seed';
import {
  up,
  down,
} from '../../core/favorite/infra/db/sequelize/migrations/2026.12.07T01.00.00.create-favorites-table';

const source = {
  movies: [1, 2, 3].map((id) => ({
    id,
    title: `Filme ${id}`,
    description: 'Descrição',
    yearLaunched: '2026',
    genres: ['Drama'],
    castMembers: ['Ator'],
    rating: 'pg',
  })),
};
const [first, second, draft] = [1, 2, 3].map((id) =>
  catalogSeedId('video', String(id)),
);

describe('Customer favorites (real authentication, database and isolation)', () => {
  let app: INestApplication;
  let sequelize: Sequelize;
  let alice: User;
  let bob: User;
  let aliceToken: string;
  let bobToken: string;
  let adminToken: string;

  beforeAll(async () => {
    const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              JWT_PRIVATE_KEY: keys.privateKey
                .export({ type: 'pkcs8', format: 'pem' })
                .toString(),
              JWT_PUBLIC_KEY: keys.publicKey
                .export({ type: 'spki', format: 'pem' })
                .toString(),
            }),
          ],
        }),
        SequelizeModule.forRoot({
          dialect: 'sqlite',
          storage: ':memory:',
          logging: false,
          models: [...CATALOG_SEED_MODELS, UserModel, FavoriteModel],
        }),
        SequelizeModule.forFeature([FavoriteModel, VideoModel]),
        AuthModule,
      ],
      controllers: [FavoritesController],
      providers: [
        FavoritesService,
        {
          provide: FindVideoUseCase,
          useFactory: () =>
            new FindVideoUseCase(
              new VideoSequelizeRepository(VideoModel),
              new CategorySequelizeRepository(CategoryModel),
              new GenreSequelizeRepository(GenreModel),
              new CastMemberSequelizeRepository(CastMemberModel),
            ),
        },
      ],
    }).compile();
    app = module.createNestApplication();
    applyGlobalConfig(app);
    await app.init();
    sequelize = app.get(Sequelize);
  });

  beforeEach(async () => {
    await sequelize.sync({ force: true });
    await seedCatalog(sequelize, source);
    await VideoModel.update(
      { is_published: false },
      { where: { video_id: draft } },
    );
    alice = User.create({
      name: 'Alice',
      email: 'alice@example.com',
      password_hash: 'unused',
      role: 'cliente',
    });
    bob = User.create({
      name: 'Bob',
      email: 'bob@example.com',
      password_hash: 'unused',
      role: 'cliente',
    });
    const admin = User.create({
      name: 'Admin',
      email: 'admin@example.com',
      password_hash: 'unused',
      role: 'admin',
    });
    await UserModel.bulkCreate([alice.props, bob.props, admin.props]);
    const token = (user: User) =>
      app
        .get(JwtService)
        .sign({ sub: user.props.user_id, credential_version: 1 });
    aliceToken = token(alice);
    bobToken = token(bob);
    adminToken = token(admin);
  });
  afterAll(async () => {
    await app?.close();
  });
  const get = (path = '/me/favorites', token = aliceToken) =>
    request(app.getHttpServer()).get(path).auth(token, { type: 'bearer' });
  const put = (video = first, token = aliceToken) =>
    request(app.getHttpServer())
      .put(`/me/favorites/${video}`)
      .auth(token, { type: 'bearer' });
  const remove = (video = first, token = aliceToken) =>
    request(app.getHttpServer())
      .delete(`/me/favorites/${video}`)
      .auth(token, { type: 'bearer' });

  it('requires a client session for listing, adding and removing', async () => {
    for (const token of [undefined, adminToken]) {
      for (const method of ['get', 'put', 'delete'] as const) {
        const req = request(app.getHttpServer())[method](
          method === 'get' ? '/me/favorites' : `/me/favorites/${first}`,
        );
        if (token) req.auth(token, { type: 'bearer' });
        await req.expect(token ? 403 : 401);
      }
    }
  });

  it('keeps each client list and removals isolated', async () => {
    await put(first, aliceToken).expect(204);
    await put(second, bobToken).expect(204);
    const a = await get().expect(200);
    const b = await get('/me/favorites', bobToken).expect(200);
    expect(a.body.data.map((v: { id: string }) => v.id)).toEqual([first]);
    expect(b.body.data.map((v: { id: string }) => v.id)).toEqual([second]);
    await remove(first, bobToken).expect(204);
    expect((await get().expect(200)).body.data[0].id).toBe(first);
    await get(`/me/favorites?user_id=${bob.props.user_id}`).expect(422);
  });

  it('ignores a supplied owner and always uses the authenticated client', async () => {
    await put(first).send({ user_id: bob.props.user_id }).expect(204);
    expect(
      await FavoriteModel.count({ where: { user_id: alice.props.user_id } }),
    ).toBe(1);
    expect(
      await FavoriteModel.count({ where: { user_id: bob.props.user_id } }),
    ).toBe(0);
  });

  it('adds and removes idempotently without changing the original save date', async () => {
    await put().expect(204);
    const saved = await FavoriteModel.findOne();
    await put().expect(204);
    expect(await FavoriteModel.count()).toBe(1);
    expect((await FavoriteModel.findOne())!.created_at).toEqual(
      saved!.created_at,
    );
    await remove().expect(204);
    await remove().expect(204);
    expect((await get().expect(200)).body).toEqual({
      data: [],
      meta: { total: 0, current_page: 1, per_page: 15, last_page: 0 },
    });
  });

  it('rejects unpublished or missing films and accepts seeded UUIDs', async () => {
    await put(draft).expect(404);
    await put(randomUUID()).expect(404);
    await put(first).expect(204);
    await put('103').expect(400);
  });

  it('filters publication before counting, paging and returning IDs', async () => {
    await FavoriteModel.bulkCreate(
      [first, second, draft].map((video_id, index) => ({
        user_id: alice.props.user_id,
        video_id,
        created_at: new Date(1000 + index),
      })),
    );
    const page = await get('/me/favorites?per_page=1').expect(200);
    expect(page.body.meta).toEqual({
      total: 2,
      per_page: 1,
      current_page: 1,
      last_page: 2,
    });
    expect(page.body.data[0].id).toBe(second);
    expect(page.body.data[0].categories[0].name).toBe('Drama');
    expect(
      (await get('/me/favorites?per_page=1&page=2').expect(200)).body.data[0]
        .id,
    ).toBe(first);
    const ids = await get('/me/favorites/ids?per_page=1').expect(200);
    expect(ids.body.data).toEqual([second]);
    expect(ids.body.meta.total).toBe(2);
    const filtered = await get(
      '/me/favorites?filter=Filme%201&sort=title&sort_dir=asc',
    ).expect(200);
    expect(filtered.body.data.map((v: { id: string }) => v.id)).toEqual([
      first,
    ]);
  });

  it('allows removing a favorite after a film is unpublished', async () => {
    await put().expect(204);
    await VideoModel.update(
      { is_published: false },
      { where: { video_id: first } },
    );
    expect((await get().expect(200)).body.meta.total).toBe(0);
    await remove().expect(204);
    expect(await FavoriteModel.count()).toBe(0);
  });

  it('cascades deleted users and videos', async () => {
    await put(first).expect(204);
    await put(second, bobToken).expect(204);
    await UserModel.destroy({ where: { user_id: alice.props.user_id } });
    expect(await FavoriteModel.count()).toBe(1);
    await VideoModel.destroy({ where: { video_id: second } });
    expect(await FavoriteModel.count()).toBe(0);
  });

  it('clears favorites during a catalog reset while preserving accounts', async () => {
    await put().expect(204);
    await seedCatalog(sequelize, source, { reset: true });
    expect(await FavoriteModel.count()).toBe(0);
    expect(await UserModel.count()).toBe(3);
  });

  it.each(['page=0', 'per_page=101', 'sort=password_hash', 'filter[]=bad'])(
    'validates collection queries: %s',
    async (query) => {
      await get(`/me/favorites?${query}`).expect(422);
    },
  );

  it('applies a reversible migration with uniqueness and delete cascades', async () => {
    await sequelize.getQueryInterface().dropTable('favorites');
    await up({ context: sequelize } as never);
    await put().expect(204);
    await put().expect(204);
    expect(await FavoriteModel.count()).toBe(1);
    await expect(
      FavoriteModel.create({
        user_id: alice.props.user_id,
        video_id: first,
        created_at: new Date(),
      }),
    ).rejects.toMatchObject({ name: 'SequelizeUniqueConstraintError' });
    await UserModel.destroy({ where: { user_id: alice.props.user_id } });
    expect(await FavoriteModel.count()).toBe(0);
    await down({ context: sequelize } as never);
    expect(await sequelize.getQueryInterface().showAllTables()).not.toContain(
      'favorites',
    );
  });
});
