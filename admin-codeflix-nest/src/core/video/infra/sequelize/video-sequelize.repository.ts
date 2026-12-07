import { Op, QueryTypes } from 'sequelize';
import { NotFoundError } from '../../../shared/domain/errors/notFoundError';
import { UnitOfWorkSequelize } from '../../../shared/infra/db/sequelize/unit-of-work-sequelize';
import { Video, VideoId } from '../../domain/video.aggregate';
import {
  IVideoRepository,
  VideoSearchParams,
  VideoSearchResult,
} from '../../domain/video.repository';
import { VideoModel } from './video-model';
import { VideoModelMapper } from './video-model-mapper';
import { SortDirection } from '../../../shared/domain/repository/search-params';
import { InvalidArgumentError } from '../../../shared/domain/errors/invalid-argument-error';
import {
  AudioVideoMediaModel,
  AudioVideoRelatedField,
} from './audio-video.model';
import { AudioVideoMediaStatus } from '../../../shared/domain/value-objects/audio-video-media.vo';

export class VideoSequelizeRepository implements IVideoRepository {
  sortableFields: string[] = ['title', 'created_at'];
  relations_include = [
    'categories_id',
    'cast_members_id',
    'genres_id',
    'image_medias',
    'audio_video_medias',
  ];

  constructor(
    private videoModel: typeof VideoModel,
    private unitOfWork?: UnitOfWorkSequelize,
  ) {}

  async create(entity: Video): Promise<void> {
    const data = VideoModelMapper.toModelProps(entity);

    await this.videoModel.create(data, {
      include: this.relations_include,
      transaction: this.unitOfWork?.getTransaction(),
    });

    this.unitOfWork?.addAggregateRoot(entity);
  }

  async createMany(entity: Video[]): Promise<void> {
    await this.videoModel.bulkCreate(
      entity.map((e) => VideoModelMapper.toModelProps(e)),
      {
        include: [
          'categories_id',
          'cast_members_id',
          'genres_id',
          'image_medias',
          'audio_video_medias',
        ],
        transaction: this.unitOfWork?.getTransaction(),
      },
    );

    entity.forEach((e) => this.unitOfWork?.addAggregateRoot(e));
  }

  // Uploads persist only their own field, preserving concurrent media updates.
  async updateMedia(
    entity: Video,
    field: 'banner' | 'thumbnail' | 'thumbnail_half' | 'video' | 'trailer',
  ): Promise<void> {
    const data = VideoModelMapper.toModelProps(entity);
    const isImage = ['banner', 'thumbnail', 'thumbnail_half'].includes(field);
    const relation = isImage ? 'image_medias' : 'audio_video_medias';
    const fieldColumn = isImage
      ? 'image_media_related_field'
      : 'audio_video_related_field';
    const fieldValue = field === 'thumbnail_half' ? 'thumbnail_HALF' : field;
    const media = data[relation].find(
      (item) => item.get(fieldColumn) === fieldValue,
    )!;
    const mediaModel = this.videoModel.associations[relation].target;
    const transaction = this.unitOfWork?.getTransaction();
    if (!isImage && transaction) {
      // Serialize audio/video updates so publication sees both committed media fields.
      await this.videoModel.findByPk(entity.video_id.id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
    }
    await mediaModel.destroy({
      where: { video_id: entity.video_id.id, [fieldColumn]: fieldValue },
      transaction,
    });
    await media.save({ transaction });
    if (!isImage) {
      const completed = await AudioVideoMediaModel.findAll({
        attributes: ['audio_video_related_field'],
        where: {
          video_id: entity.video_id.id,
          status: AudioVideoMediaStatus.COMPLETED,
        },
        transaction,
        ...(transaction ? { lock: transaction.LOCK.UPDATE } : {}),
      });
      const fields = new Set(
        completed.map((item) => item.audio_video_related_field),
      );
      if (
        fields.has(AudioVideoRelatedField.VIDEO) &&
        fields.has(AudioVideoRelatedField.TRAILER)
      ) {
        await this.videoModel.update(
          { is_published: true },
          {
            where: { video_id: entity.video_id.id },
            transaction,
          },
        );
      }
    }
    this.unitOfWork?.addAggregateRoot(entity);
  }

  async update(entity: Video): Promise<void> {
    const id = entity.video_id.id;
    const model = await this._get(id);

    if (!model) {
      throw new NotFoundError(id, Video);
    }

    const data = VideoModelMapper.toModelProps(entity);

    // limpa os relacionamentos
    await Promise.all([
      ...model.image_medias.map((i) =>
        i.destroy({ transaction: this.unitOfWork?.getTransaction() }),
      ),
      ...model.audio_video_medias.map((i) =>
        i.destroy({
          transaction: this.unitOfWork?.getTransaction(),
        }),
      ),
      model.$remove(
        'categories',
        model.categories_id.map((item) => item.category_id),
        {
          transaction: this.unitOfWork?.getTransaction(),
        },
      ),

      model.$remove(
        'genres',
        model.genres_id.map((item) => item.genre_id),
        {
          transaction: this.unitOfWork?.getTransaction(),
        },
      ),

      model.$remove(
        'cast_members',
        model.cast_members_id.map((item) => item.cast_member_id),
        {
          transaction: this.unitOfWork?.getTransaction(),
        },
      ),
    ]);

    const {
      categories_id,
      cast_members_id,
      genres_id,
      audio_video_medias,
      image_medias,
      ...updateData
    } = data;

    await this.videoModel.update(updateData, {
      where: { video_id: entity.video_id.id },
      transaction: this.unitOfWork?.getTransaction(),
    });

    // cria novos
    await Promise.all([
      ...image_medias.map((i) =>
        model.$create('image_media', i.toJSON(), {
          transaction: this.unitOfWork?.getTransaction(),
        }),
      ),
      ...audio_video_medias.map((i) =>
        model.$create('audio_video_media', i.toJSON(), {
          transaction: this.unitOfWork?.getTransaction(),
        }),
      ),
      model.$add(
        'categories',
        categories_id?.map((item) => item.category_id),
        {
          transaction: this.unitOfWork?.getTransaction(),
        },
      ),

      model.$add(
        'genres',
        genres_id?.map((item) => item.genre_id),
        {
          transaction: this.unitOfWork?.getTransaction(),
        },
      ),

      model.$add(
        'cast_members',
        cast_members_id?.map((item) => item.cast_member_id),
        {
          transaction: this.unitOfWork?.getTransaction(),
        },
      ),
    ]);

    this.unitOfWork?.addAggregateRoot(entity);
  }

  async delete(entity_id: VideoId): Promise<void> {
    const id = entity_id.id;
    const model = await this._get(id);

    if (!model) {
      throw new NotFoundError(id, Video);
    }

    // obtem o model associado ao Video
    const videoCategoryModel =
      this.videoModel.associations.categories_id.target;

    // obtem o model associado ao Video
    const videoCastMemberModel =
      this.videoModel.associations.cast_members_id.target;

    const videoGenresModel = this.videoModel.associations.genres_id.target;
    const audioVideoMediaModel =
      this.videoModel.associations.audio_video_medias.target;

    const imageMediaModel = this.videoModel.associations.image_medias.target;

    // remove todos items associados ao video]
    await Promise.all([
      videoCategoryModel.destroy({
        where: { video_id: entity_id.id },
        transaction: this.unitOfWork?.getTransaction(),
      }),
      videoCastMemberModel.destroy({
        where: { video_id: entity_id.id },
        transaction: this.unitOfWork?.getTransaction(),
      }),
      videoGenresModel.destroy({
        where: { video_id: entity_id.id },
        transaction: this.unitOfWork?.getTransaction(),
      }),
      audioVideoMediaModel.destroy({
        where: { video_id: entity_id.id },
        transaction: this.unitOfWork?.getTransaction(),
      }),

      imageMediaModel.destroy({
        where: { video_id: entity_id.id },
        transaction: this.unitOfWork?.getTransaction(),
      }),
    ]);

    await this.videoModel.destroy({
      where: { video_id: entity_id.id },
      transaction: this.unitOfWork?.getTransaction(),
    });
  }

  async getById(entity_id: VideoId): Promise<Video | null> {
    const model = await this._get(entity_id.id);

    return model ? VideoModelMapper.toEntity(model) : null;
  }

  private async _get(video_id: string): Promise<VideoModel | null> {
    return await this.videoModel.findByPk(video_id, {
      include: this.relations_include,
      transaction: this.unitOfWork?.getTransaction(),
    });
  }

  async findByIds(ids: VideoId[]): Promise<Video[]> {
    const models = await this.videoModel.findAll({
      where: {
        video_id: {
          [Op.in]: ids.map((id) => id.id),
        },
      },
      include: this.relations_include,
      transaction: this.unitOfWork?.getTransaction(),
    });
    return models.map((m) => VideoModelMapper.toEntity(m));
  }

  async existsById(
    ids: VideoId[],
  ): Promise<{ exists: VideoId[]; not_exists: VideoId[] }> {
    if (!ids.length) {
      throw new InvalidArgumentError(
        'ids must be an array with at least one element',
      );
    }

    const existsVideoModels = await this.videoModel.findAll({
      attributes: ['video_id'],
      where: {
        video_id: {
          [Op.in]: ids.map((id) => id.id),
        },
      },
      transaction: this.unitOfWork?.getTransaction(),
    });
    const existsVideoIds = existsVideoModels.map(
      (m) => new VideoId(m.video_id),
    );
    const notExistsVideoIds = ids.filter(
      (id) => !existsVideoIds.some((e) => e.equals(id)),
    );
    return {
      exists: existsVideoIds,
      not_exists: notExistsVideoIds,
    };
  }

  async getAll(): Promise<Video[]> {
    const models = await this.videoModel.findAll({
      include: this.relations_include,
      transaction: this.unitOfWork?.getTransaction(),
    });

    return models.map((model) => VideoModelMapper.toEntity(model));
  }

  getEntity(): new (...args: any[]) => Video {
    throw new Error('Method not implemented.');
  }

  async search(props: VideoSearchParams): Promise<VideoSearchResult> {
    const offset = (props.page - 1) * props.per_page;
    const limit = props.per_page;
    const videoTableName = this.videoModel.getTableName() as string;
    const videoAlias = this.videoModel.name;
    const wheres: {
      field: string;
      value: string | string[] | boolean;
      rawCondition: string;
    }[] = [];
    if (typeof props.filter?.is_published === 'boolean') {
      wheres.push({
        field: 'is_published',
        value: props.filter.is_published,
        rawCondition: `${videoAlias}.is_published = :is_published`,
      });
    }
    if (props.filter?.title) {
      wheres.push({
        field: 'title',
        value: `%${props.filter.title}%`,
        rawCondition: `${videoAlias}.title LIKE :title`,
      });
    }
    const relations = [
      { field: 'categories_id', column: 'category_id' },
      { field: 'genres_id', column: 'genre_id' },
      { field: 'cast_members_id', column: 'cast_member_id' },
    ] as const;
    for (const { field, column } of relations) {
      const ids = props.filter?.[field];
      if (!ids?.length) continue;
      const table = this.videoModel.associations[
        field
      ].target.getTableName() as string;
      wheres.push({
        field,
        value: ids.map((id) => id.id),
        rawCondition: `EXISTS (SELECT 1 FROM ${table} AS related WHERE related.video_id = ${videoAlias}.video_id AND related.${column} IN (:${field}))`,
      });
    }
    const orderBy = this.formatSort(props.sort, props.sort_dir, videoAlias);
    const where = wheres.length
      ? `WHERE ${wheres.map((w) => w.rawCondition).join(' AND ')}`
      : '';
    const replacements = wheres.reduce(
      (acc, w) => ({ ...acc, [w.field]: w.value }),
      {},
    );

    const [countResult] = await this.videoModel.sequelize!.query<{
      total: number;
    }>(
      [
        `SELECT COUNT(DISTINCT ${videoAlias}.\`video_id\`) as total`,
        `FROM ${videoTableName} as ${videoAlias}`,
        where,
      ].join(' '),
      {
        replacements,
        transaction: this.unitOfWork?.getTransaction(),
        type: QueryTypes.SELECT,
      },
    );

    const idsResult = await this.videoModel.sequelize!.query<{
      video_id: string;
    }>(
      [
        'SELECT',
        `DISTINCT ${videoAlias}.\`video_id\`, ${orderBy.column} as order_column`,
        `FROM ${videoTableName} as ${videoAlias}`,
        where,
        `ORDER BY ${orderBy.expression}`,
        `LIMIT ${limit}`,
        `OFFSET ${offset}`,
      ].join(' '),
      {
        replacements,
        transaction: this.unitOfWork?.getTransaction(),
        type: QueryTypes.SELECT,
      },
    );
    const ids = idsResult.map((item) => item.video_id);

    const models = ids.length
      ? await this.videoModel.findAll({
          where: {
            video_id: {
              [Op.in]: ids,
            },
          },
          include: this.relations_include,
          transaction: this.unitOfWork?.getTransaction(),
        })
      : [];
    const modelsMap = new Map(models.map((model) => [model.video_id, model]));
    const sortedModels = ids
      .map((id) => modelsMap.get(id))
      .filter((model): model is VideoModel => !!model);

    return new VideoSearchResult({
      items: sortedModels.map((m) => VideoModelMapper.toEntity(m)),
      current_page: props.page,
      per_page: props.per_page,
      total: Number(countResult?.total ?? 0),
    });
  }

  private formatSort(
    sort: string | null,
    sort_dir: SortDirection | null,
    videoAlias: string,
  ) {
    if (!sort || !this.sortableFields.includes(sort)) {
      return {
        column: `${videoAlias}.\`created_at\``,
        expression: `${videoAlias}.\`created_at\` DESC`,
      };
    }

    const direction = sort_dir === 'desc' ? 'DESC' : 'ASC';
    const column = `${videoAlias}.\`${sort}\``;

    if (sort === 'title') {
      const dialect = this.videoModel.sequelize!.getDialect();

      return {
        column,
        expression:
          dialect === 'mysql'
            ? `binary ${column} ${direction}`
            : `${column} COLLATE BINARY ${direction}`,
      };
    }

    return {
      column,
      expression: `${column} ${direction}`,
    };
  }
}
