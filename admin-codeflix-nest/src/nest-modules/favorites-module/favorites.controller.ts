import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { AuthGuard } from '../auth-module/auth.guard';
import { CheckIsClientGuard } from '../auth-module/check-is-client.guard';
import type { AuthenticatedRequest } from '../auth-module/user-model';
import { CollectionPresenter } from '../shared-module/collection.presenter';
import { VideoCollectionPresenter } from '../video-module/video.presenter';
import { FavoritesService } from './favorites.service';
import { SearchFavoritesDto } from './favorites.dto';

class FavoriteIdsPresenter extends CollectionPresenter {
  data: string[];
  constructor(output: Awaited<ReturnType<FavoritesService['ids']>>) {
    super(output);
    this.data = output.items;
  }
}

@Controller('me/favorites')
@UseGuards(AuthGuard, CheckIsClientGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
    errorHttpStatusCode: 422,
  }),
)
export class FavoritesController {
  constructor(private readonly favorites: FavoritesService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(
    @Req() request: AuthenticatedRequest,
    @Query() input: SearchFavoritesDto,
  ) {
    return new VideoCollectionPresenter(
      await this.favorites.list(request.user.user_id, input),
    );
  }

  @Get('ids')
  @Header('Cache-Control', 'private, no-store')
  async ids(
    @Req() request: AuthenticatedRequest,
    @Query() input: SearchFavoritesDto,
  ) {
    return new FavoriteIdsPresenter(
      await this.favorites.ids(request.user.user_id, input),
    );
  }

  @Put(':videoId')
  @HttpCode(204)
  add(
    @Req() request: AuthenticatedRequest,
    @Param('videoId', new ParseUUIDPipe()) videoId: string,
  ) {
    return this.favorites.add(request.user.user_id, videoId);
  }

  @Delete(':videoId')
  @HttpCode(204)
  remove(
    @Req() request: AuthenticatedRequest,
    @Param('videoId', new ParseUUIDPipe()) videoId: string,
  ) {
    return this.favorites.remove(request.user.user_id, videoId);
  }
}
