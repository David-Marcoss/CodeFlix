import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op } from 'sequelize';
import { CategoryModel } from '../../core/category/infra/db/sequelize/category.model';
import { CategoryId } from '../../core/category/domain/category.aggregate';
import { ListVideosUseCase } from '../../core/video/application/use-cases/list-videos/list-videos.use-case';
import { FindVideoUseCase } from '../../core/video/application/use-cases/find-video/find-video.use-case';
import { CatalogCategoriesDto, CatalogVideosDto } from './catalog.dto';

@Injectable()
export class CatalogService {
  constructor(
    private readonly listVideos: ListVideosUseCase,
    private readonly findVideo: FindVideoUseCase,
    @InjectModel(CategoryModel)
    private readonly categories: typeof CategoryModel,
  ) {}

  async videos(input: CatalogVideosDto) {
    let categoryIds = input.filter?.categories_id;
    if (categoryIds?.length) {
      const active = await this.categories.findAll({
        attributes: ['category_id'],
        where: { category_id: { [Op.in]: categoryIds }, is_active: true },
      });
      categoryIds = active.map((category) => category.category_id);
      if (!categoryIds.length)
        return {
          items: [],
          total: 0,
          current_page: input.page,
          per_page: input.per_page,
          last_page: 0,
        };
    }
    return this.listVideos.execute({
      page: input.page,
      per_page: input.per_page,
      sort: input.sort ?? 'created_at',
      sort_dir: input.sort_dir ?? 'desc',
      filter: {
        is_published: true,
        title: input.filter?.title,
        categories_id: categoryIds?.map((id) => new CategoryId(id)),
      },
    });
  }

  async video(id: string) {
    const video = await this.findVideo.execute({ video_id: id });
    if (!video?.is_published)
      throw new NotFoundException('Filme não encontrado.');
    return video;
  }

  async listCategories(input: CatalogCategoriesDto) {
    const { rows, count } = await this.categories.findAndCountAll({
      where: {
        is_active: true,
        ...(input.filter ? { name: { [Op.like]: `%${input.filter}%` } } : {}),
      },
      order: [
        [input.sort ?? 'name', input.sort_dir ?? 'asc'],
        ['category_id', 'asc'],
      ],
      limit: input.per_page,
      offset: (input.page - 1) * input.per_page,
    });
    return {
      items: rows.map((row) => row.get({ plain: true })),
      total: count,
      current_page: input.page,
      per_page: input.per_page,
      last_page: Math.ceil(count / input.per_page),
    };
  }
}
