import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class CatalogPaginationDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  per_page = 15;

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sort_dir?: 'asc' | 'desc';
}

class CatalogVideoFilterDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(255)
  title?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  categories_id?: string[];
}

export class CatalogVideosDto extends CatalogPaginationDto {
  @IsOptional()
  @IsIn(['title', 'created_at'])
  sort?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CatalogVideoFilterDto)
  filter?: CatalogVideoFilterDto;
}

export class CatalogCategoriesDto extends CatalogPaginationDto {
  @IsOptional()
  @IsIn(['name', 'created_at'])
  sort?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  filter?: string;
}
