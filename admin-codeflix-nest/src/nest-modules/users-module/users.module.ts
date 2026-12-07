import { Module } from '@nestjs/common';
import { AuthModule } from '../auth-module/auth.module';
import { UsersDataModule } from './users-data.module';
import { UsersController } from './users.controller';

@Module({
  imports: [UsersDataModule, AuthModule],
  controllers: [UsersController],
})
export class UsersModule {}
