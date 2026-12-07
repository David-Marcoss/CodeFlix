import 'reflect-metadata';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { SequelizeModule } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { ConfigModule } from '../nest-modules/config-module/config.module';
import { DatabaseModule } from '../nest-modules/database-module/database.module';
import { CATALOG_SEED_MODELS } from '../seeds/catalog.models';
import { seedCatalog } from '../seeds/catalog.seed';

@Module({
  imports: [
    ConfigModule.forRoot(),
    DatabaseModule,
    SequelizeModule.forFeature(CATALOG_SEED_MODELS),
  ],
})
class SeedCatalogModule {}

async function main() {
  const args = new Set(process.argv.slice(2));
  const known = ['--reset', '--clear-users', '--drafts'];
  for (const arg of args)
    if (!known.includes(arg)) throw new Error(`Argumento desconhecido: ${arg}`);
  const path = resolve(
    process.env.CATALOG_SEED_SOURCE || 'src/seeds/data/catalog.json',
  );
  const source: unknown = JSON.parse(await readFile(path, 'utf8'));
  const app = await NestFactory.createApplicationContext(SeedCatalogModule, {
    logger: ['error'],
  });
  try {
    const config = app.get(ConfigService);
    if (process.env.NODE_ENV === 'production')
      throw new Error(
        'Este seed de demonstração não deve ser executado em produção.',
      );
    console.log(
      `Destino: ${config.get<string>('DB_VENDOR')}://${config.get<string>('DB_HOST')}:${config.get<number>('DB_PORT')}/${config.get<string>('DB_DATABASE')}`,
    );
    console.log(`Fonte: ${path}`);
    console.log(
      await seedCatalog(app.get(Sequelize), source, {
        reset: args.has('--reset'),
        clearUsers: args.has('--clear-users'),
        published: !args.has('--drafts'),
      }),
    );
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Falha ao aplicar seed.',
  );
  process.exitCode = 1;
});
