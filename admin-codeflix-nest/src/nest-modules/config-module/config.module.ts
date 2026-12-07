import { Module } from '@nestjs/common';
import {
  ConfigModuleOptions,
  ConfigModule as NestConfigModule,
} from '@nestjs/config';

import { join } from 'path';
import Joi from 'joi';

type DB_SCHEMA_TYPE = {
  DB_VENDOR: 'mysql' | 'sqlite';
  DB_HOST: string;
  DB_PORT: number;
  DB_USERNAME: string;
  DB_PASSWORD: string;
  DB_DATABASE: string;
  DB_LOGGING: boolean;
  DB_AUTO_LOAD_MODELS: boolean;
};

export const CONFIG_DB_SCHEMA: Joi.StrictSchemaMap<DB_SCHEMA_TYPE> = {
  DB_VENDOR: Joi.string().required().valid('mysql', 'sqlite'),
  DB_HOST: Joi.string().required(),
  DB_DATABASE: Joi.string().when('DB_VENDOR', {
    is: 'mysql',
    then: Joi.required(),
  }),
  DB_USERNAME: Joi.string().when('DB_VENDOR', {
    is: 'mysql',
    then: Joi.required(),
  }),
  DB_PASSWORD: Joi.string().when('DB_VENDOR', {
    is: 'mysql',
    then: Joi.required(),
  }),
  DB_PORT: Joi.number().integer().when('DB_VENDOR', {
    is: 'mysql',
    then: Joi.required(),
  }),
  DB_LOGGING: Joi.boolean().required(),
  DB_AUTO_LOAD_MODELS: Joi.boolean().required(),
};

export type CONFIG_DB_SCHEMA_TYPES = DB_SCHEMA_TYPE;

@Module({})
export class ConfigModule extends NestConfigModule {
  static forRoot(options: ConfigModuleOptions = {}) {
    const { envFilePath, ...otherOptions } = options;
    const envFilePaths = [
      ...(Array.isArray(envFilePath) ? envFilePath : [envFilePath]),
      process.env.NODE_ENV
        ? join(process.cwd(), 'envs', `.env.${process.env.NODE_ENV}`)
        : null,
      join(process.cwd(), 'envs', `.env`),
    ].filter((path): path is string => !!path);

    return super.forRoot({
      isGlobal: true,
      envFilePath: envFilePaths,
      ...otherOptions,
      validationSchema: Joi.object({
        ...CONFIG_DB_SCHEMA,
        JWT_ACCESS_TTL_SECONDS: Joi.number().integer().min(1).default(3600),
      }),
    });
  }
}
