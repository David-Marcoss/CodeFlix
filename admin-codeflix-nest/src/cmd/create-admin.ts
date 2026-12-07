import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ConfigModule } from '../nest-modules/config-module/config.module';
import { DatabaseModule } from '../nest-modules/database-module/database.module';
import { UsersDataModule } from '../nest-modules/users-module/users-data.module';
import { UserUseCases } from '../core/user/application/user.use-cases';
import { USER_REPOSITORY } from '../core/user/domain/user.repository';
import type { IUserRepository } from '../core/user/domain/user.repository';
import { User } from '../core/user/domain/user';
import { UserModel } from '../core/user/infra/db/sequelize/user.model';

@Module({ imports: [ConfigModule.forRoot(), DatabaseModule, UsersDataModule] })
class CreateAdminModule {}

async function main() {
  const app = await NestFactory.createApplicationContext(CreateAdminModule, {
    logger: ['error'],
  });
  try {
    const config = app.get(ConfigService);
    const name = config.getOrThrow<string>('ADMIN_NAME');
    const email = User.normalizeEmail(config.getOrThrow<string>('ADMIN_EMAIL'));
    const password = config.getOrThrow<string>('ADMIN_PASSWORD');
    const repository = app.get<IUserRepository>(USER_REPOSITORY);
    const existing = await repository.findByEmail(email);
    if (existing?.props.role === 'admin') {
      console.log('Administrador já existe; nenhum dado foi alterado.');
      return;
    }
    if (existing || (await UserModel.count({ where: { role: 'admin' } }))) {
      throw new Error(
        'Já existe uma conta com este e-mail ou um administrador. Use o painel para gerenciar usuários.',
      );
    }
    await app
      .get(UserUseCases)
      .create({ name, email, password, role: 'admin' });
    console.log('Administrador inicial criado.');
  } finally {
    await app.close();
  }
}

void main().catch(() => {
  console.error(
    'Não foi possível criar o administrador. Confira ADMIN_NAME, ADMIN_EMAIL e ADMIN_PASSWORD, as migrations e a existência de contas.',
  );
  process.exitCode = 1;
});
