import { DeleteVideoUseCase } from '../../core/video/application/use-cases/delete-video/delete-video.use-case';
import {
  InvalidMediaFileSizeError,
  InvalidMediaFileMimeTypeError,
} from '../../core/shared/domain/validators/media-file-validator';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { VideoController } from './video.controller';
import { AuthGuard } from '../auth-module/auth.guard';
import { CheckIsAdminGuard } from '../auth-module/check-is-admin.guard';
import { CreateVideoUseCase } from '../../core/video/application/use-cases/create-video/create-video.use-case';
import { FindVideoUseCase } from '../../core/video/application/use-cases/find-video/find-video.use-case';
import { ListVideosUseCase } from '../../core/video/application/use-cases/list-videos/list-videos.use-case';
import { UpdateVideoUseCase } from '../../core/video/application/use-cases/update-genre/update-genre.use-case';
import { UploadAudioVideoMediaUseCase } from '../../core/video/application/use-cases/upload-audio-video-media/upload-audio-video-media.use-case';
import { UploadImageMediaUseCase } from '../../core/video/application/use-cases/upload-image-media/upload-image-media.use-case';
import { applyGlobalConfig } from '../global-config';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { catalogSeedId } from '../../seeds/catalog.seed';

describe('VideoController UUID compatibility', () => {
  let app: INestApplication;
  const execute = jest.fn((input: unknown) => input);

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [VideoController],
      providers: [
        DeleteVideoUseCase,
        CreateVideoUseCase,
        FindVideoUseCase,
        ListVideosUseCase,
        UpdateVideoUseCase,
        UploadAudioVideoMediaUseCase,
        UploadImageMediaUseCase,
      ].map((provide) => ({ provide, useValue: { execute } })),
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(CheckIsAdminGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = module.createNestApplication();
    applyGlobalConfig(app);
    await app.init();
  });
  beforeEach(() => {
    execute.mockClear();
  });
  afterAll(async () => {
    await app?.close();
  });

  it.each(['v4', 'v5', 'mixed'])(
    'accepts %s relationships in POST and PATCH /videos',
    async (version) => {
      const ids =
        version === 'v4'
          ? [randomUUID()]
          : version === 'v5'
            ? [catalogSeedId('category', 'Drama')]
            : [randomUUID(), catalogSeedId('category', 'Drama')];
      const body = {
        title: 'Filme',
        description: 'Descrição',
        year_launched: 2026,
        duration: 90,
        rating: 'L',
        is_opened: true,
        categories_id: ids,
        genres_id: ids,
        cast_members_id: ids,
      };
      await request(app.getHttpServer()).post('/videos').send(body).expect(201);
      expect(execute).toHaveBeenLastCalledWith(expect.objectContaining(body));
      const videoId = catalogSeedId('video', '1');
      const response = await request(app.getHttpServer())
        .patch(`/videos/${videoId}`)
        .send(body)
        .expect(200);
      expect(response.body.data).toMatchObject({ ...body, video_id: videoId });
    },
  );

  it('still rejects invalid relationship IDs at the HTTP boundary', async () => {
    const response = await request(app.getHttpServer())
      .patch(`/videos/${catalogSeedId('video', '1')}`)
      .send({
        categories_id: ['103'],
        genres_id: ['invalid'],
        cast_members_id: ['invalid'],
      })
      .expect(400);
    expect(response.body.message).toEqual(
      expect.arrayContaining([
        'each value in categories_id must be a UUID',
        'each value in genres_id must be a UUID',
        'each value in cast_members_id must be a UUID',
      ]),
    );
    expect(execute).not.toHaveBeenCalled();
  });
});

describe('VideoController GET /videos', () => {
  it.each([
    [],
    [{ id: 'video-id', video: 'https://res.cloudinary.com/demo/video.mp4' }],
  ])('wraps the list with data', async (...items) => {
    const meta = {
      total: items.length,
      current_page: 1,
      per_page: 15,
      last_page: items.length ? 1 : 0,
    };
    const execute = jest.fn().mockResolvedValue({ items, ...meta });
    const module = await Test.createTestingModule({
      controllers: [VideoController],
      providers: [
        DeleteVideoUseCase,
        CreateVideoUseCase,
        FindVideoUseCase,
        ListVideosUseCase,
        UpdateVideoUseCase,
        UploadAudioVideoMediaUseCase,
        UploadImageMediaUseCase,
      ].map((provide) => ({ provide, useValue: { execute } })),
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(CheckIsAdminGuard)
      .useValue({ canActivate: () => true })
      .compile();
    const app = module.createNestApplication();
    applyGlobalConfig(app);
    await app.init();
    try {
      await request(app.getHttpServer())
        .get('/videos')
        .expect(200)
        .expect({ data: items, meta });
      expect(execute).toHaveBeenCalledWith({ filter: {} });
      const category = '123e4567-e89b-42d3-a456-426614174000';
      await request(app.getHttpServer())
        .get(
          `/videos?page=2&per_page=5&sort=title&sort_dir=desc&filter[title]=test&filter[categories_id][]=${category}&filter[genres_id][]=${category}&filter[cast_members_id][]=${category}`,
        )
        .expect(200);
      const input = execute.mock.calls[1][0];
      expect(input).toMatchObject({
        page: '2',
        per_page: '5',
        sort: 'title',
        sort_dir: 'desc',
        filter: { title: 'test' },
      });
      for (const field of ['categories_id', 'genres_id', 'cast_members_id'])
        expect(input.filter[field][0].id).toBe(category);
    } finally {
      await app.close();
    }
  });
});

describe('VideoController invalid banner upload', () => {
  it.each([
    new InvalidMediaFileSizeError(3 * 1024 * 1024, 2 * 1024 * 1024),
    new InvalidMediaFileMimeTypeError('image/webp', [
      'image/jpeg',
      'image/png',
      'image/gif',
    ]),
  ])('returns 400 instead of 500 for %s', async (error) => {
    const module = await Test.createTestingModule({
      controllers: [VideoController],
      providers: [
        DeleteVideoUseCase,
        CreateVideoUseCase,
        FindVideoUseCase,
        ListVideosUseCase,
        UpdateVideoUseCase,
        UploadAudioVideoMediaUseCase,
        UploadImageMediaUseCase,
      ].map((provide) => ({
        provide,
        useValue: { execute: jest.fn().mockRejectedValue(error) },
      })),
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(CheckIsAdminGuard)
      .useValue({ canActivate: () => true })
      .compile();
    const app = module.createNestApplication();
    applyGlobalConfig(app);
    await app.init();
    try {
      await request(app.getHttpServer())
        .patch('/videos/123e4567-e89b-42d3-a456-426614174000')
        .attach('banner', Buffer.from('image'), {
          filename: 'banner.png',
          contentType: 'image/png',
        })
        .expect(400)
        .expect({
          statusCode: 400,
          error: 'Bad Request',
          message: error.message,
        });
    } finally {
      await app.close();
    }
  });
});

describe('VideoController DELETE /videos/:id', () => {
  it('removes a video and responds with 204', async () => {
    const execute = jest.fn().mockResolvedValue(undefined);
    const module = await Test.createTestingModule({
      controllers: [VideoController],
      providers: [
        DeleteVideoUseCase,
        CreateVideoUseCase,
        FindVideoUseCase,
        ListVideosUseCase,
        UpdateVideoUseCase,
        UploadAudioVideoMediaUseCase,
        UploadImageMediaUseCase,
      ].map((provide) => ({ provide, useValue: { execute } })),
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(CheckIsAdminGuard)
      .useValue({ canActivate: () => true })
      .compile();
    const app = module.createNestApplication();
    applyGlobalConfig(app);
    await app.init();
    try {
      const id = '123e4567-e89b-42d3-a456-426614174000';
      const response = await request(app.getHttpServer())
        .delete(`/videos/${id}`)
        .expect(204);
      expect(response.text).toBe('');
      expect(execute).toHaveBeenCalledWith({ video_id: id });
    } finally {
      await app.close();
    }
  });
});
