import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { SequelizeModule } from '@nestjs/sequelize';
import { Test } from '@nestjs/testing';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { AuthModule } from '../auth-module/auth.module';
import { CategoriesModule } from '../categories-module/categories.module';
import { applyGlobalConfig } from '../global-config';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';
import { User } from '../../core/user/domain/user';
import { UserModel } from '../../core/user/infra/db/sequelize/user.model';
import { Video } from '../../core/video/domain/video.aggregate';
import {
  VideoModel,
  VideoCategoryModel,
  VideoGenresModel,
  VideoCastMemberModel,
} from '../../core/video/infra/sequelize/video-model';
import { ImageMediaModel } from '../../core/video/infra/sequelize/image-media.model';
import { AudioVideoMediaModel } from '../../core/video/infra/sequelize/audio-video.model';
import { Category } from '../../core/category/domain/category.aggregate';
import { CategoryModel } from '../../core/category/infra/db/sequelize/category.model';
import { CategorySequelizeRepository } from '../../core/category/infra/db/sequelize/category-sequelize.repository';
import {
  GenreModel,
  GenreCategoryModel,
} from '../../core/genre/infra/db/sequelize/genre-model';
import { GenreSequelizeRepository } from '../../core/genre/infra/db/sequelize/genre-sequelize.repository';
import { GenreId } from '../../core/genre/domain/genre.aggregate';
import { CastMemberId } from '../../core/cast-member/domain/cast-member.aggregate';
import { CastMemberTypeEnum } from '../../core/cast-member/infra/db/sequelize/cast-member.model';
import { CastMemberModel } from '../../core/cast-member/infra/db/sequelize/cast-member.model';
import { CastMemberSequelizeRepository } from '../../core/cast-member/infra/db/sequelize/cast-member-sequelize.repository';
import { VideoSequelizeRepository } from '../../core/video/infra/sequelize/video-sequelize.repository';
import { ListVideosUseCase } from '../../core/video/application/use-cases/list-videos/list-videos.use-case';
import { FindVideoUseCase } from '../../core/video/application/use-cases/find-video/find-video.use-case';
import { VideoInMemoryRepository } from '../../core/video/infra/db/in-memory/video-in-memory.repsitory';
import { VideoSearchParams } from '../../core/video/domain/video.repository';
import {
  up,
  down,
} from '../../core/video/infra/db/sequelize/migrations/2026.12.07T00.00.00.repair-video-publication';
import { AudioVideoMediaStatus } from '../../core/shared/domain/value-objects/audio-video-media.vo';
import { AudioVideoRelatedField } from '../../core/video/infra/sequelize/audio-video.model';

describe('Customer catalog (real guards, database and pagination)', () => {
  let app: INestApplication;
  let sequelize: Sequelize;
  let token: string;
  let category: Category;
  let hiddenCategory: Category;
  let published: Video;
  let draft: Video;
  let second: Video;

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
          models: [
            UserModel,
            VideoModel,
            VideoCategoryModel,
            VideoGenresModel,
            VideoCastMemberModel,
            CategoryModel,
            GenreModel,
            GenreCategoryModel,
            CastMemberModel,
            ImageMediaModel,
            AudioVideoMediaModel,
          ],
        }),
        SequelizeModule.forFeature([CategoryModel]),
        AuthModule,
        CategoriesModule,
      ],
      controllers: [CatalogController],
      providers: [
        CatalogService,
        {
          provide: VideoSequelizeRepository,
          useFactory: () => new VideoSequelizeRepository(VideoModel),
        },
        {
          provide: FindVideoUseCase,
          useFactory: (repo: VideoSequelizeRepository) =>
            new FindVideoUseCase(
              repo,
              new CategorySequelizeRepository(CategoryModel),
              new GenreSequelizeRepository(GenreModel),
              new CastMemberSequelizeRepository(CastMemberModel),
            ),
          inject: [VideoSequelizeRepository],
        },
        {
          provide: ListVideosUseCase,
          useFactory: (
            repo: VideoSequelizeRepository,
            find: FindVideoUseCase,
          ) => new ListVideosUseCase(repo, find),
          inject: [VideoSequelizeRepository, FindVideoUseCase],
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
    const user = User.create({
      name: 'Cliente',
      email: 'cliente@example.com',
      password_hash: 'unused-by-token-validation',
      role: 'cliente',
    });
    await UserModel.create(user.props);
    token = app
      .get(JwtService)
      .sign({ sub: user.props.user_id, credential_version: 1 });
    category = Category.create({ name: 'Filmes', is_active: true });
    hiddenCategory = Category.create({ name: 'Oculta', is_active: false });
    await CategoryModel.bulkCreate([
      category.toJSON(),
      hiddenCategory.toJSON(),
    ]);
    const genreId = new GenreId();
    const castId = new CastMemberId();
    await GenreModel.create({
      genre_id: genreId.id,
      name: 'Aventura',
      is_active: true,
      created_at: new Date(),
    });
    await GenreCategoryModel.create({
      genre_id: genreId.id,
      category_id: category.category_id.id,
    });
    await CastMemberModel.create({
      cast_member_id: castId.id,
      name: 'Ator',
      type: CastMemberTypeEnum.ACTOR,
      created_at: new Date(),
    });
    published = Video.fake()
      .aVideoWithoutMedias()
      .withTitle('Aventura publicada')
      .addGenreId(genreId)
      .addCastMemberId(castId)
      .withCreatedAt(new Date('2026-12-01'))
      .addCategoryId(category.category_id)
      .build();
    published.is_published = true;
    second = Video.fake()
      .aVideoWithoutMedias()
      .withTitle('Drama publicado')
      .addCategoryId(hiddenCategory.category_id)
      .addGenreId(genreId)
      .addCastMemberId(castId)
      .withCreatedAt(new Date('2026-12-02'))
      .build();
    second.is_published = true;
    draft = Video.fake()
      .aVideoWithoutMedias()
      .withTitle('Rascunho privado')
      .addGenreId(genreId)
      .addCastMemberId(castId)
      .withCreatedAt(new Date('2026-12-03'))
      .addCategoryId(category.category_id)
      .build();
    await app
      .get(VideoSequelizeRepository)
      .createMany([published, second, draft]);
  });

  afterAll(async () => {
    await app?.close();
  });
  const get = (path: string) =>
    request(app.getHttpServer()).get(path).auth(token, { type: 'bearer' });

  it('requires authentication while keeping administrative routes protected', async () => {
    for (const path of [
      '/catalog/videos',
      '/catalog/categories',
      `/catalog/videos/${published.video_id.id}`,
    ]) {
      await request(app.getHttpServer()).get(path).expect(401);
    }
    await get('/categories').expect(403);
    await request(app.getHttpServer())
      .post('/catalog/videos')
      .auth(token, { type: 'bearer' })
      .send({ title: 'not allowed' })
      .expect(404);
  });

  it('filters published videos before counting and paginating', async () => {
    const first = await get('/catalog/videos?per_page=1').expect(200);
    expect(first.body.meta).toEqual({
      total: 2,
      current_page: 1,
      per_page: 1,
      last_page: 2,
    });
    expect(first.body.data.map((item: { id: string }) => item.id)).toEqual([
      second.video_id.id,
    ]);
    const next = await get('/catalog/videos?per_page=1&page=2').expect(200);
    expect(next.body.data[0].id).toBe(published.video_id.id);
    const beyond = await get('/catalog/videos?per_page=1&page=3').expect(200);
    expect(beyond.body.data).toEqual([]);
  });

  it('combines title and category filters using the API collection contract', async () => {
    const response = await get(
      `/catalog/videos?filter[title]=Aventura&filter[categories_id][]=${category.category_id.id}`,
    ).expect(200);
    expect(response.body.meta.total).toBe(1);
    expect(response.body.data[0]).toMatchObject({
      id: published.video_id.id,
      categories: [{ id: category.category_id.id, name: 'Filmes' }],
    });
    expect(response.body.data[0].thumbnail).toBeNull();
    const empty = await get(
      `/catalog/videos?filter[title]=Drama&filter[categories_id][]=${category.category_id.id}`,
    ).expect(200);
    expect(empty.body.meta.total).toBe(0);
  });

  it('returns empty results for inactive or unknown category filters', async () => {
    for (const id of [hiddenCategory.category_id.id, randomUUID()]) {
      const response = await get(
        `/catalog/videos?filter[categories_id][]=${id}`,
      ).expect(200);
      expect(response.body.data).toEqual([]);
      expect(response.body.meta.total).toBe(0);
    }
  });

  it('exposes published details and returns 404 for drafts or missing videos', async () => {
    const response = await get(
      `/catalog/videos/${published.video_id.id}`,
    ).expect(200);
    expect(response.body.data.id).toBe(published.video_id.id);
    await get(`/catalog/videos/${draft.video_id.id}`).expect(404);
    await get(`/catalog/videos/${randomUUID()}`).expect(404);
    await get('/catalog/videos/103').expect(400);
  });

  it('lists and filters active categories before pagination', async () => {
    const response = await get('/catalog/categories?per_page=1').expect(200);
    expect(response.body.meta).toEqual({
      total: 1,
      current_page: 1,
      per_page: 1,
      last_page: 1,
    });
    expect(response.body.data[0]).toMatchObject({
      category_id: category.category_id.id,
      name: 'Filmes',
      is_active: true,
    });
    const empty = await get('/catalog/categories?filter=Oculta').expect(200);
    expect(empty.body.meta.total).toBe(0);
  });

  it.each([
    'page=0',
    'per_page=101',
    'page=x',
    'sort=password_hash',
    'filter[is_published]=false',
    'filter[categories_id][]=103',
    'filter=wrong',
    'filter[title][]=wrong',
  ])('rejects invalid catalog queries: %s', async (query) => {
    await get(`/catalog/videos?${query}`).expect(422);
  });

  it('uses the same publication filter in the in-memory repository', async () => {
    const repo = new VideoInMemoryRepository();
    await repo.createMany([published, draft]);
    const visible = await repo.search(
      VideoSearchParams.create({ filter: { is_published: true } }),
    );
    const hidden = await repo.search(
      VideoSearchParams.create({ filter: { is_published: false } }),
    );
    expect(visible.items.map((video) => video.video_id.id)).toEqual([
      published.video_id.id,
    ]);
    expect(hidden.items.map((video) => video.video_id.id)).toEqual([
      draft.video_id.id,
    ]);
  });

  it('repairs only legacy completed uploads and rolls back only the repaired IDs', async () => {
    for (const field of [
      AudioVideoRelatedField.VIDEO,
      AudioVideoRelatedField.TRAILER,
    ]) {
      await AudioVideoMediaModel.create({
        audio_video_media_id: randomUUID(),
        video_id: draft.video_id.id,
        name: `${field}.mp4`,
        raw_location: 'uploads',
        encoded_location: null,
        url: `https://res.cloudinary.com/demo/${field}.mp4`,
        status: AudioVideoMediaStatus.COMPLETED,
        audio_video_related_field: field,
      });
    }
    await up({ context: sequelize } as never);
    expect((await VideoModel.findByPk(draft.video_id.id))!.is_published).toBe(
      true,
    );
    expect(
      (await VideoModel.findByPk(published.video_id.id))!.is_published,
    ).toBe(true);
    await down({ context: sequelize } as never);
    expect((await VideoModel.findByPk(draft.video_id.id))!.is_published).toBe(
      false,
    );
    expect(
      (await VideoModel.findByPk(published.video_id.id))!.is_published,
    ).toBe(true);
  });
});
