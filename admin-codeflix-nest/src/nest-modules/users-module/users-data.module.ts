import { Module } from '@nestjs/common';
import { getModelToken, SequelizeModule } from '@nestjs/sequelize';
import { UserUseCases } from '../../core/user/application/user.use-cases';
import { PasswordHasher } from '../../core/user/application/password-hasher';
import { USER_REPOSITORY } from '../../core/user/domain/user.repository';
import type { IUserRepository } from '../../core/user/domain/user.repository';
import { UserModel } from '../../core/user/infra/db/sequelize/user.model';
import { UserSequelizeRepository } from '../../core/user/infra/db/sequelize/user-sequelize.repository';
import { ScryptPasswordHasher } from '../../core/user/infra/passwords/scrypt-password-hasher';

@Module({
  imports: [SequelizeModule.forFeature([UserModel])],
  providers: [
    {
      provide: USER_REPOSITORY,
      useFactory: (model: typeof UserModel) =>
        new UserSequelizeRepository(model),
      inject: [getModelToken(UserModel)],
    },
    { provide: PasswordHasher, useClass: ScryptPasswordHasher },
    {
      provide: UserUseCases,
      useFactory: (repository: IUserRepository, passwords: PasswordHasher) =>
        new UserUseCases(repository, passwords),
      inject: [USER_REPOSITORY, PasswordHasher],
    },
  ],
  exports: [USER_REPOSITORY, PasswordHasher, UserUseCases],
})
export class UsersDataModule {}
