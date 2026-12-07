import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { isUUID } from 'class-validator';
import { USER_REPOSITORY } from '../../core/user/domain/user.repository';
import type { IUserRepository } from '../../core/user/domain/user.repository';
import type { AuthenticatedRequest, PayloadUser } from './user-model';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    @Inject(USER_REPOSITORY) private readonly users: IUserRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const match = /^Bearer ([^\s]+)$/i.exec(
      request.headers.authorization ?? '',
    );
    if (!match) throw new UnauthorizedException();
    let payload: PayloadUser;
    try {
      payload = await this.jwt.verifyAsync<PayloadUser>(match[1]);
      if (
        typeof payload.sub !== 'string' ||
        !isUUID(payload.sub) ||
        !Number.isInteger(payload.credential_version) ||
        !Number.isFinite(payload.exp)
      )
        throw new Error('Invalid payload');
    } catch {
      throw new UnauthorizedException();
    }
    const user = await this.users.findById(payload.sub);
    if (!user || user.props.credential_version !== payload.credential_version)
      throw new UnauthorizedException();
    request.user = user.toJSON();
    return true;
  }
}
