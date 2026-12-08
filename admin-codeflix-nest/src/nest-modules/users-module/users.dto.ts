import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { OmitType, PartialType } from '@nestjs/mapped-types';
import type { UserRole } from '../../core/user/domain/user';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const email = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class CreateUserDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;
  @Transform(email)
  @IsEmail()
  @MaxLength(255)
  email: string;
  @IsString()
  @Length(8, 128)
  password: string;
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(['admin', 'cliente'])
  role?: UserRole;
}

export class UpdateUserDto extends PartialType(CreateUserDto, {
  skipNullProperties: false,
}) {}

export class RegisterUserDto extends OmitType(CreateUserDto, [
  'role',
] as const) {}

export class LoginDto {
  @Transform(email)
  @IsEmail()
  @MaxLength(255)
  email: string;
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password: string;
}

export class UpdateAccountDto extends OmitType(CreateUserDto, [
  'role',
  'password',
] as const) {
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(128)
  current_password?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @Length(8, 128)
  password?: string;
}

export class SearchUsersDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  per_page?: number;
  @IsOptional()
  @IsString()
  @MaxLength(255)
  filter?: string;
  @IsOptional()
  @IsIn(['name', 'email', 'role', 'created_at'])
  sort?: string;
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sort_dir?: 'asc' | 'desc';
}
