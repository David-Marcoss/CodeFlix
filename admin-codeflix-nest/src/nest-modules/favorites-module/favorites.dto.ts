import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { CatalogPaginationDto } from '../catalog-module/catalog.dto';

export class SearchFavoritesDto extends CatalogPaginationDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  filter?: string;

  @IsOptional()
  @IsIn(['created_at', 'title'])
  sort?: 'created_at' | 'title';
}
