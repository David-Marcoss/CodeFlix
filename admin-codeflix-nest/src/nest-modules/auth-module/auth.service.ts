import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PasswordHasher } from '../../core/user/application/password-hasher';
import { USER_REPOSITORY } from '../../core/user/domain/user.repository';
import type { IUserRepository } from '../../core/user/domain/user.repository';
import { LoginDto } from '../users-module/users.dto';

@Injectable()
export class AuthService {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: IUserRepository,
    private readonly passwords: PasswordHasher,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async login(input: LoginDto) {
    const user = await this.users.findByEmail(input.email);
    // Derive a password on both valid-account and unknown-account paths.
    const hash =
      user?.props.password_hash ??
      `scrypt$131072$8$1$${'0'.repeat(32)}$${'0'.repeat(128)}`;
    const valid = await this.passwords.verify(input.password, hash);
    if (!user || !valid)
      throw new UnauthorizedException('E-mail ou senha inválidos.');
    return {
      access_token: await this.jwt.signAsync({
        sub: user.props.user_id,
        credential_version: user.props.credential_version,
      }),
      token_type: 'Bearer',
      expires_in: this.config.get<number>('JWT_ACCESS_TTL_SECONDS', 3600),
      user: user.toJSON(),
    };
  }
}
