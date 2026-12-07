import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthGuard } from './auth.guard';
import { ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller';
import { CheckIsAdminGuard } from './check-is-admin.guard';
import { UsersDataModule } from '../users-module/users-data.module';
import { AuthService } from './auth.service';
import { CheckIsClientGuard } from './check-is-client.guard';

@Module({
  imports: [
    UsersDataModule,
    JwtModule.registerAsync({
      global: true,
      useFactory: (configService: ConfigService) => ({
        privateKey: configService
          .getOrThrow<string>('JWT_PRIVATE_KEY')
          .replace(/\\n/g, '\n'),
        publicKey: configService
          .getOrThrow<string>('JWT_PUBLIC_KEY')
          .replace(/\\n/g, '\n'),
        signOptions: {
          algorithm: 'RS256',
          expiresIn: configService.get<number>('JWT_ACCESS_TTL_SECONDS', 3600),
          issuer: 'codeflix-api',
          audience: 'codeflix',
        },
        verifyOptions: {
          algorithms: ['RS256'],
          issuer: 'codeflix-api',
          audience: 'codeflix',
        },
      }),
      inject: [ConfigService],
    }),
  ],
  providers: [AuthGuard, CheckIsAdminGuard, CheckIsClientGuard, AuthService],
  controllers: [AuthController],
  exports: [AuthGuard, CheckIsAdminGuard, CheckIsClientGuard, UsersDataModule],
})
export class AuthModule {}
