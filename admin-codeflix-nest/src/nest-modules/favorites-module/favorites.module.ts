import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { FavoriteModel } from '../../core/favorite/infra/db/sequelize/favorite.model';
import { VideoModel } from '../../core/video/infra/sequelize/video-model';
import { AuthModule } from '../auth-module/auth.module';
import { VideosModule } from '../video-module/video.module';
import { FavoritesController } from './favorites.controller';
import { FavoritesService } from './favorites.service';

@Module({
  imports: [
    AuthModule,
    VideosModule,
    SequelizeModule.forFeature([FavoriteModel, VideoModel]),
  ],
  controllers: [FavoritesController],
  providers: [FavoritesService],
})
export class FavoritesModule {}
