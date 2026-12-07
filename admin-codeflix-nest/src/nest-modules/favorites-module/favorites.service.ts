import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, Order } from 'sequelize';
import { FavoriteModel } from '../../core/favorite/infra/db/sequelize/favorite.model';
import { VideoModel } from '../../core/video/infra/sequelize/video-model';
import { FindVideoUseCase } from '../../core/video/application/use-cases/find-video/find-video.use-case';
import { SearchFavoritesDto } from './favorites.dto';
import type { VideoOutput } from '../../core/video/application/use-cases/common/video.output';

@Injectable()
export class FavoritesService {
  constructor(
    @InjectModel(FavoriteModel)
    private readonly favorites: typeof FavoriteModel,
    @InjectModel(VideoModel) private readonly videos: typeof VideoModel,
    private readonly findVideo: FindVideoUseCase,
  ) {}

  async add(userId: string, videoId: string) {
    const video = await this.videos.findOne({
      attributes: ['video_id'],
      where: { video_id: videoId, is_published: true },
    });
    if (!video)
      throw new NotFoundException('Filme não encontrado ou indisponível.');
    await this.favorites.findOrCreate({
      where: { user_id: userId, video_id: videoId },
      defaults: { user_id: userId, video_id: videoId, created_at: new Date() },
    });
  }

  async remove(userId: string, videoId: string) {
    await this.favorites.destroy({
      where: { user_id: userId, video_id: videoId },
    });
  }

  async ids(userId: string, input: SearchFavoritesDto) {
    const order: Order =
      input.sort === 'title'
        ? [
            [
              { model: VideoModel, as: 'video' },
              'title',
              input.sort_dir ?? 'asc',
            ],
            ['video_id', 'asc'],
          ]
        : [
            ['created_at', input.sort_dir ?? 'desc'],
            ['video_id', 'asc'],
          ];
    const { rows, count } = await this.favorites.findAndCountAll({
      where: { user_id: userId },
      include: [
        {
          model: VideoModel,
          as: 'video',
          attributes: [],
          required: true,
          where: {
            is_published: true,
            ...(input.filter
              ? { title: { [Op.like]: `%${input.filter}%` } }
              : {}),
          },
        },
      ],
      order,
      limit: input.per_page,
      offset: (input.page - 1) * input.per_page,
    });
    return {
      items: rows.map((row) => row.video_id),
      total: count,
      current_page: input.page,
      per_page: input.per_page,
      last_page: Math.ceil(count / input.per_page),
    };
  }

  async list(userId: string, input: SearchFavoritesDto) {
    const result = await this.ids(userId, input);
    const videos = await Promise.all(
      result.items.map((video_id) => this.findVideo.execute({ video_id })),
    );
    return {
      ...result,
      items: videos.filter(
        (video): video is VideoOutput => video !== null && video.is_published,
      ),
    };
  }
}
