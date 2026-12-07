import type { Request } from 'express';
import type { User } from '../../core/user/domain/user';

export type PayloadUser = {
  sub: string;
  credential_version: number;
  iat: number;
  exp: number;
};
export type AuthenticatedUser = ReturnType<User['toJSON']>;
export type AuthenticatedRequest = Request & { user: AuthenticatedUser };
