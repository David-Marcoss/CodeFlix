import { CategoryModel } from '../core/category/infra/db/sequelize/category.model';
import { CastMemberModel } from '../core/cast-member/infra/db/sequelize/cast-member.model';
import {
  GenreCategoryModel,
  GenreModel,
} from '../core/genre/infra/db/sequelize/genre-model';
import { AudioVideoMediaModel } from '../core/video/infra/sequelize/audio-video.model';
import { ImageMediaModel } from '../core/video/infra/sequelize/image-media.model';
import {
  VideoCastMemberModel,
  VideoCategoryModel,
  VideoGenresModel,
  VideoModel,
} from '../core/video/infra/sequelize/video-model';

export const CATALOG_SEED_MODELS = [
  CategoryModel,
  CastMemberModel,
  GenreModel,
  GenreCategoryModel,
  VideoModel,
  VideoCategoryModel,
  VideoGenresModel,
  VideoCastMemberModel,
  AudioVideoMediaModel,
  ImageMediaModel,
];
