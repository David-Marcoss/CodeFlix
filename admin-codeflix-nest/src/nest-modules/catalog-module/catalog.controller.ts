import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { AuthGuard } from '../auth-module/auth.guard';
import { CategoryCollectionPresenter } from '../categories-module/categories.presenter';
import { VideoCollectionPresenter } from '../video-module/video.presenter';
import { CatalogCategoriesDto, CatalogVideosDto } from './catalog.dto';
import { CatalogService } from './catalog.service';

@Controller('catalog')
@UseGuards(AuthGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
    errorHttpStatusCode: 422,
  }),
)
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('videos')
  async videos(@Query() input: CatalogVideosDto) {
    return new VideoCollectionPresenter(await this.catalog.videos(input));
  }

  @Get('videos/:id')
  video(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.catalog.video(id);
  }

  @Get('categories')
  async categories(@Query() input: CatalogCategoriesDto) {
    return new CategoryCollectionPresenter(
      await this.catalog.listCategories(input),
    );
  }
}
