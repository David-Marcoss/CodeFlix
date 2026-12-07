import {
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  validateSync,
} from 'class-validator';

export type CreateGenreInputConstructorProps = {
  name: string;
  categories_id: string[];
  is_active?: boolean;
};

export class CreateGenreInput {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsUUID(['4', '5'], { each: true })
  @IsArray()
  @IsNotEmpty()
  categories_id!: string[];

  @IsBoolean()
  @IsOptional()
  is_active?: boolean;

  constructor(props: CreateGenreInputConstructorProps) {
    if (!props) return;
    this.name = props.name;
    this.categories_id = props.categories_id;
    this.is_active = props.is_active;
  }
}

export class ValidateCreateGenreInput {
  static validate(input: CreateGenreInput) {
    return validateSync(input);
  }
}
