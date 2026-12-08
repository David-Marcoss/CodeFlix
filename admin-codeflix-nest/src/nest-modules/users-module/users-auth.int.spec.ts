import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { SequelizeModule } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { AuthModule } from '../auth-module/auth.module';
import { UsersModule } from './users.module';
import { CategoriesModule } from '../categories-module/categories.module';
import { applyGlobalConfig } from '../global-config';
import { UserModel } from '../../core/user/infra/db/sequelize/user.model';
import { User } from '../../core/user/domain/user';
import { CategoryModel } from '../../core/category/infra/db/sequelize/category.model';
import { ScryptPasswordHasher } from '../../core/user/infra/passwords/scrypt-password-hasher';
import {
  up,
  down,
} from '../../core/user/infra/db/sequelize/migrations/2026.12.03T00.00.00.create-users-table';

describe('Own authentication and users (real guards, database and password hashing)', () => {
  let app: INestApplication;
  let sequelize: Sequelize;
  let jwt: JwtService;
  let passwordHash: string;
  let admin: User;
  let adminToken: string;
  const password = 'senha-de-teste-123';
  const input = { name: 'Cliente', email: 'cliente@example.com', password };

  beforeAll(async () => {
    const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              JWT_PRIVATE_KEY: keys.privateKey
                .export({ type: 'pkcs8', format: 'pem' })
                .toString(),
              JWT_PUBLIC_KEY: keys.publicKey
                .export({ type: 'spki', format: 'pem' })
                .toString(),
              JWT_ACCESS_TTL_SECONDS: 3600,
            }),
          ],
        }),
        SequelizeModule.forRoot({
          dialect: 'sqlite',
          storage: ':memory:',
          models: [UserModel, CategoryModel],
          logging: false,
        }),
        AuthModule,
        UsersModule,
        CategoriesModule,
      ],
    }).compile();
    app = module.createNestApplication();
    applyGlobalConfig(app);
    await app.init();
    sequelize = app.get(Sequelize);
    await up({ context: sequelize } as any);
    await CategoryModel.sync();
    jwt = app.get(JwtService);
    passwordHash = await new ScryptPasswordHasher().hash(password);
  });

  beforeEach(async () => {
    await UserModel.destroy({ where: {} });
    admin = User.create({
      name: 'Admin',
      email: 'admin@example.com',
      password_hash: passwordHash,
      role: 'admin',
    });
    await UserModel.create(admin.props);
    adminToken = tokenFor(admin);
  });

  afterAll(async () => {
    if (sequelize) await down({ context: sequelize } as any);
    await app?.close();
  });

  const tokenFor = (user: User, extra: Record<string, unknown> = {}) =>
    jwt.sign({
      sub: user.props.user_id,
      credential_version: user.props.credential_version,
      ...extra,
    });
  const client = () => request(app.getHttpServer());
  const create = (body: object = input) =>
    client().post('/users').auth(adminToken, { type: 'bearer' }).send(body);

  async function persist(role: 'cliente' | 'admin' = 'cliente') {
    const user = User.create({
      name: 'Outro',
      email: `${randomUUID()}@example.com`,
      role,
      password_hash: passwordHash,
    });
    await UserModel.create(user.props);
    return user;
  }

  it('registers a public client, hashes the password and authenticates against the API', async () => {
    const response = await client()
      .post('/auth/register')
      .send({ ...input, name: ' Cliente ', email: ' CLIENTE@EXAMPLE.COM ' })
      .expect(201);
    expect(response.body.data).toMatchObject({
      name: 'Cliente',
      email: 'cliente@example.com',
      role: 'cliente',
    });
    expect(response.text).not.toContain('password');
    const stored = await UserModel.findByPk(response.body.data.user_id);
    expect(
      await new ScryptPasswordHasher().verify(password, stored!.password_hash),
    ).toBe(true);
    const login = await client()
      .post('/auth/login')
      .send({ email: input.email, password })
      .expect(200);
    const token = login.body.data.access_token;
    const me = await client()
      .get('/auth/me')
      .auth(token, { type: 'bearer' })
      .expect(200);
    expect(me.body.data.user_id).toBe(response.body.data.user_id);
    await client().get('/users').auth(token, { type: 'bearer' }).expect(403);
    await client()
      .post('/auth/register')
      .send({ ...input, email: ' CLIENTE@EXAMPLE.COM ' })
      .expect(409);
  });

  it.each([
    { ...input, name: ' ' },
    { ...input, email: 'invalid' },
    { ...input, password: 'short' },
    { ...input, password: 'x'.repeat(129) },
    { ...input, role: 'admin' },
    { ...input, role: 'cliente' },
    { ...input, credential_version: 99 },
  ])('rejects invalid or privileged public registration %#', async (body) => {
    await client().post('/auth/register').send(body).expect(422);
    expect(await UserModel.count()).toBe(1);
  });

  it('logs in, returns safe identity and validates the same token', async () => {
    const response = await client()
      .post('/auth/login')
      .send({ email: ' ADMIN@EXAMPLE.COM ', password })
      .expect(200);
    expect(response.body.data).toMatchObject({
      expires_in: 3600,
      token_type: 'Bearer',
      user: { user_id: admin.props.user_id, role: 'admin' },
    });
    const payload = jwt.verify(response.body.data.access_token);
    expect(payload.exp - payload.iat).toBe(3600);
    expect(payload).toMatchObject({
      sub: admin.props.user_id,
      credential_version: 1,
      iss: 'codeflix-api',
      aud: 'codeflix',
    });
    expect(response.text).not.toContain('password');
    expect(response.text).not.toContain('credential_version');
    await client()
      .get('/auth')
      .auth(response.body.data.access_token, { type: 'bearer' })
      .expect(200, { data: { isValid: true } });
    const me = await client()
      .get('/auth/me')
      .auth(response.body.data.access_token, { type: 'bearer' })
      .expect(200);
    expect(me.body.data.email).toBe('admin@example.com');
  });

  it('allows customers to edit only their own account and preserves an omitted password', async () => {
    const user = await persist();
    const other = await persist();
    const response = await client()
      .patch('/auth/me')
      .auth(tokenFor(user), { type: 'bearer' })
      .send({
        name: ' Novo nome ',
        email: ' NOVO@EXAMPLE.COM ',
        current_password: password,
      })
      .expect(200);
    expect(response.body.data.user).toMatchObject({
      user_id: user.props.user_id,
      name: 'Novo nome',
      email: 'novo@example.com',
      role: 'cliente',
    });
    expect(response.text).not.toContain('password');
    expect(response.text).not.toContain('credential_version');
    expect((await UserModel.findByPk(user.props.user_id))!.password_hash).toBe(
      passwordHash,
    );
    expect((await UserModel.findByPk(other.props.user_id))!.name).toBe(
      other.props.name,
    );
    expect((await UserModel.findByPk(admin.props.user_id))!.email).toBe(
      admin.props.email,
    );
    await client()
      .get('/auth/me')
      .auth(response.body.data.access_token, { type: 'bearer' })
      .expect(200);
    await client()
      .post('/auth/login')
      .send({ email: 'novo@example.com', password })
      .expect(200);
    await client()
      .post('/auth/login')
      .send({ email: user.props.email, password })
      .expect(401);
  });

  it.each([undefined, ''])(
    'allows name-only edits without the current password (%s)',
    async (current_password) => {
      const user = await persist();
      const response = await client()
        .patch('/auth/me')
        .auth(tokenFor(user), { type: 'bearer' })
        .send({
          name: 'Novo nome',
          email: user.props.email.toUpperCase(),
          current_password,
        })
        .expect(200);
      expect(response.body.data.user).toMatchObject({
        user_id: user.props.user_id,
        name: 'Novo nome',
        email: user.props.email,
      });
      const stored = (await UserModel.findByPk(user.props.user_id))!;
      expect(stored.password_hash).toBe(passwordHash);
      expect(stored.credential_version).toBe(user.props.credential_version);
      await client()
        .get('/auth/me')
        .auth(response.body.data.access_token, { type: 'bearer' })
        .expect(200);
    },
  );

  it.each([{ email: 'novo@example.com' }, { password: 'nova-senha-123' }])(
    'requires the current password for credential changes %#',
    async (changes) => {
      const user = await persist();
      const response = await client()
        .patch('/auth/me')
        .auth(tokenFor(user), { type: 'bearer' })
        .send({ name: user.props.name, email: user.props.email, ...changes })
        .expect(422);
      expect(response.body.errors).toEqual({
        current_password:
          'Informe sua senha atual para alterar o email ou a senha.',
      });
      const stored = (await UserModel.findByPk(user.props.user_id))!;
      expect(stored.email).toBe(user.props.email);
      expect(stored.password_hash).toBe(passwordHash);
    },
  );

  it('requires authentication, the client role and rejects an incorrect supplied password', async () => {
    const user = await persist();
    const body = {
      name: user.props.name,
      email: user.props.email,
      current_password: password,
    };
    await client().patch('/auth/me').send(body).expect(401);
    await client()
      .patch('/auth/me')
      .auth(adminToken, { type: 'bearer' })
      .send(body)
      .expect(403);
    const response = await client()
      .patch('/auth/me')
      .auth(tokenFor(user), { type: 'bearer' })
      .send({ ...body, name: 'Não deve salvar', current_password: 'wrong' })
      .expect(422);
    expect(response.body.errors).toEqual({
      current_password: 'Senha atual incorreta.',
    });
    expect((await UserModel.findByPk(user.props.user_id))!.name).toBe(
      user.props.name,
    );
  });

  it.each([
    { role: 'admin' },
    { user_id: randomUUID() },
    { credential_version: 99 },
    { name: '' },
    { email: 'invalid' },
    { current_password: null },
    { password: null },
    { password: 'short' },
  ])('rejects invalid or privileged self edits %#', async (extra) => {
    const user = await persist();
    await client()
      .patch('/auth/me')
      .auth(tokenFor(user), { type: 'bearer' })
      .send({
        name: user.props.name,
        email: user.props.email,
        current_password: password,
        ...extra,
      })
      .expect(422);
    expect((await UserModel.findByPk(user.props.user_id))!.role).toBe(
      'cliente',
    );
  });

  it('rejects an email already used by another account', async () => {
    const user = await persist();
    await client()
      .patch('/auth/me')
      .auth(tokenFor(user), { type: 'bearer' })
      .send({
        name: user.props.name,
        email: admin.props.email,
        current_password: password,
      })
      .expect(409);
    expect((await UserModel.findByPk(user.props.user_id))!.email).toBe(
      user.props.email,
    );
  });

  it('rotates the customer password and returns a valid session while invalidating old tokens', async () => {
    const user = await persist();
    const oldToken = tokenFor(user);
    const response = await client()
      .patch('/auth/me')
      .auth(oldToken, { type: 'bearer' })
      .send({
        name: user.props.name,
        email: user.props.email,
        current_password: password,
        password: 'nova-senha-123',
      })
      .expect(200);
    await client()
      .get('/auth/me')
      .auth(oldToken, { type: 'bearer' })
      .expect(401);
    await client()
      .get('/auth/me')
      .auth(response.body.data.access_token, { type: 'bearer' })
      .expect(200);
    await client()
      .post('/auth/login')
      .send({ email: user.props.email, password })
      .expect(401);
    await client()
      .post('/auth/login')
      .send({ email: user.props.email, password: 'nova-senha-123' })
      .expect(200);
  });

  it.each([
    { email: 'admin@example.com', password: 'wrong' },
    { email: 'unknown@example.com', password },
  ])('uses a generic error for invalid credentials: $email', async (body) => {
    const response = await client().post('/auth/login').send(body).expect(401);
    expect(response.body.message).toBe('E-mail ou senha inválidos.');
  });

  it('rejects missing, malformed, forged, expired, legacy and unknown-user tokens', async () => {
    const foreignKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const foreignJwt = new JwtService({
      privateKey: foreignKeys.privateKey
        .export({ type: 'pkcs8', format: 'pem' })
        .toString(),
      signOptions: { algorithm: 'RS256' },
    });
    const tokens = [
      undefined,
      'bad-token',
      foreignJwt.sign({ sub: admin.props.user_id }),
      jwt.sign(
        { sub: admin.props.user_id, credential_version: 1 },
        { expiresIn: -1 },
      ),
      jwt.sign({ realm_access: { roles: ['admin-catalog'] } }),
      jwt.sign({ sub: randomUUID(), credential_version: 1 }),
      tokenFor(admin, { credential_version: 0 }),
    ];
    for (const token of tokens) {
      const req = client().get('/auth/me');
      if (token) req.auth(token, { type: 'bearer' });
      await req.expect(401);
    }
    const withoutExpiry = new JwtService({
      privateKey: app.get(ConfigService).get('JWT_PRIVATE_KEY'),
      signOptions: {
        algorithm: 'RS256',
        issuer: 'codeflix-api',
        audience: 'codeflix',
      },
    }).sign({ sub: admin.props.user_id, credential_version: 1 });
    await client()
      .get('/auth/me')
      .auth(withoutExpiry, { type: 'bearer' })
      .expect(401);
  });

  it('allows client login and identity but denies all administrative controllers', async () => {
    const user = await persist();
    const response = await client()
      .post('/auth/login')
      .send({ email: user.props.email, password })
      .expect(200);
    const token = response.body.data.access_token;
    await client().get('/auth/me').auth(token, { type: 'bearer' }).expect(200);
    for (const path of ['/users', '/categories']) {
      await client().get(path).auth(token, { type: 'bearer' }).expect(403);
    }
    await client().post('/users').send(input).expect(401);
    await client()
      .post('/users')
      .auth(token, { type: 'bearer' })
      .send(input)
      .expect(403);
  });

  it('creates both roles, hashes the password and returns only public fields', async () => {
    const response = await create({
      ...input,
      name: ' Cliente ',
      email: ' CLIENTE@EXAMPLE.COM ',
    }).expect(201);
    expect(response.body.data).toMatchObject({
      name: 'Cliente',
      email: 'cliente@example.com',
      role: 'cliente',
    });
    expect(Object.keys(response.body.data).sort()).toEqual(
      ['user_id', 'name', 'email', 'role', 'created_at', 'updated_at'].sort(),
    );
    const stored = await UserModel.findByPk(response.body.data.user_id);
    expect(stored!.password_hash).not.toBe(password);
    expect(
      await new ScryptPasswordHasher().verify(password, stored!.password_hash),
    ).toBe(true);
    await create({
      ...input,
      email: 'newadmin@example.com',
      role: 'admin',
    }).expect(201);
    const single = await client()
      .get(`/users/${stored!.user_id}`)
      .auth(adminToken, { type: 'bearer' })
      .expect(200);
    expect(single.text).not.toContain('password');
  });

  it.each([
    { ...input, name: ' ' },
    { ...input, email: 'invalid' },
    { ...input, password: 'short' },
    { ...input, password: 'x'.repeat(129) },
    { ...input, role: 'root' },
    { ...input, role: null },
    { ...input, credential_version: 99 },
  ])('validates user input %#', async (body) => {
    await create(body).expect(422);
  });

  it('rejects null updates and blank passwords', async () => {
    for (const body of [
      { name: null },
      { email: null },
      { password: '' },
      { password: null },
      { role: null },
    ]) {
      await client()
        .patch(`/users/${admin.props.user_id}`)
        .auth(adminToken, { type: 'bearer' })
        .send(body)
        .expect(422);
    }
  });

  it('enforces normalized email uniqueness on create and update', async () => {
    await create({ ...input, email: ' ADMIN@EXAMPLE.COM ' }).expect(409);
    const user = await persist();
    await client()
      .patch(`/users/${user.props.user_id}`)
      .auth(adminToken, { type: 'bearer' })
      .send({ email: ' ADMIN@EXAMPLE.COM ' })
      .expect(409);
  });

  it('searches name/email with pagination, metadata and safe sorting', async () => {
    const user = await persist();
    const response = await client()
      .get('/users')
      .query({
        filter: user.props.email,
        page: 1,
        per_page: 1,
        sort: 'name',
        sort_dir: 'asc',
      })
      .auth(adminToken, { type: 'bearer' })
      .expect(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].user_id).toBe(user.props.user_id);
    expect(response.body.meta).toMatchObject({
      current_page: 1,
      per_page: 1,
      total: 1,
      last_page: 1,
    });
    expect(response.text).not.toContain('password');
    const byName = await client()
      .get('/users')
      .query({ filter: 'Admin' })
      .auth(adminToken, { type: 'bearer' })
      .expect(200);
    expect(byName.body.data[0].user_id).toBe(admin.props.user_id);
    await client()
      .get('/users?sort=password_hash')
      .auth(adminToken, { type: 'bearer' })
      .expect(422);
    await client()
      .get('/users?per_page=1000')
      .auth(adminToken, { type: 'bearer' })
      .expect(422);
  });

  it('preserves the password when omitted and invalidates tokens when it changes', async () => {
    await client()
      .patch(`/users/${admin.props.user_id}`)
      .auth(adminToken, { type: 'bearer' })
      .send({ name: 'Nome alterado' })
      .expect(200);
    expect((await UserModel.findByPk(admin.props.user_id))!.password_hash).toBe(
      passwordHash,
    );
    await client()
      .get('/auth/me')
      .auth(adminToken, { type: 'bearer' })
      .expect(200);
    await client()
      .patch(`/users/${admin.props.user_id}`)
      .auth(adminToken, { type: 'bearer' })
      .send({ password: 'outra-senha-123' })
      .expect(200);
    await client()
      .get('/auth/me')
      .auth(adminToken, { type: 'bearer' })
      .expect(401);
    await client()
      .post('/auth/login')
      .send({ email: admin.props.email, password })
      .expect(401);
    await client()
      .post('/auth/login')
      .send({ email: admin.props.email, password: 'outra-senha-123' })
      .expect(200);
  });

  it('protects self-deletion and the last administrator', async () => {
    await client()
      .delete(`/users/${admin.props.user_id}`)
      .auth(adminToken, { type: 'bearer' })
      .expect(409);
    await client()
      .patch(`/users/${admin.props.user_id}`)
      .auth(adminToken, { type: 'bearer' })
      .send({ role: 'cliente' })
      .expect(409);
  });

  it('uses the current database role and rejects deleted users', async () => {
    const other = await persist('admin');
    const token = tokenFor(other);
    await client()
      .patch(`/users/${other.props.user_id}`)
      .auth(adminToken, { type: 'bearer' })
      .send({ role: 'cliente' })
      .expect(200);
    await client().get('/users').auth(token, { type: 'bearer' }).expect(403);
    await client().get('/auth/me').auth(token, { type: 'bearer' }).expect(200);
    await client()
      .delete(`/users/${other.props.user_id}`)
      .auth(adminToken, { type: 'bearer' })
      .expect(204);
    await client().get('/auth/me').auth(token, { type: 'bearer' }).expect(401);
    await client()
      .get(`/users/${other.props.user_id}`)
      .auth(adminToken, { type: 'bearer' })
      .expect(404);
    await client()
      .delete(`/users/${other.props.user_id}`)
      .auth(adminToken, { type: 'bearer' })
      .expect(404);
  });
});
