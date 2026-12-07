import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';

import { AUTH_FIXTURE_IDS } from '../src/nest-modules/shared-module/testing/auth-fixtures';

process.env.NODE_ENV = 'e2e';

Object.assign(request.Test.prototype, {
  authenticate(this: request.Test, app: INestApplication, forceAdmin = true) {
    const jwtService = app.get(JwtService);
    const token = jwtService.sign({
      sub: forceAdmin ? AUTH_FIXTURE_IDS.admin : AUTH_FIXTURE_IDS.cliente,
      credential_version: 1,
    });

    return this.set('Authorization', `Bearer ${token}`);
  },
});
