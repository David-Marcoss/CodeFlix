const assert = require('node:assert/strict');
const { createServer } = require('node:net');
const { spawn } = require('node:child_process');
const { ConfigService } = require(
  process.cwd() + '/node_modules/@nestjs/config',
);
const { KeycloakAdminService } = require(
  process.cwd() + '/dist/src/nest-modules/users-module/keycloak-admin.service',
);
const { UsersService } = require(
  process.cwd() + '/dist/src/nest-modules/users-module/users.service',
);
const { KeycloakTokenService } = require(
  process.cwd() + '/dist/src/nest-modules/auth-module/keycloak-token.service',
);
const realm = `codeflix-test-${Date.now()}`;
const base = process.env.KEYCLOAK_BASE_URL ?? 'http://localhost:8080';
const bootstrapUser = process.env.KEYCLOAK_BOOTSTRAP_ADMIN;
const bootstrapPassword = process.env.KEYCLOAK_BOOTSTRAP_PASSWORD;
if (!bootstrapUser || !bootstrapPassword)
  throw new Error(
    'Provide KEYCLOAK_BOOTSTRAP_ADMIN and KEYCLOAK_BOOTSTRAP_PASSWORD',
  );
let adminToken, smtp;
async function admin(path, method = 'GET', data) {
  const res = await fetch(`${base}/admin${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    ...(data && { body: JSON.stringify(data) }),
  });
  if (!res.ok)
    throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
  const text = await res.text();
  return text ? JSON.parse(text) : undefined;
}
(async () => {
  const login = await fetch(
    `${base}/realms/master/protocol/openid-connect/token`,
    {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'password',
        client_id: 'admin-cli',
        username: bootstrapUser,
        password: bootstrapPassword,
      }),
    },
  );
  if (!login.ok) throw new Error('Local bootstrap login failed');
  adminToken = (await login.json()).access_token;
  let mails = 0;
  smtp = createServer((socket) => {
    socket.write('220 localhost test smtp\r\n');
    let data = false,
      buffer = '';
    socket.on('data', (chunk) => {
      buffer += chunk;
      while (buffer.includes('\r\n')) {
        const index = buffer.indexOf('\r\n');
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        if (data) {
          if (line === '.') {
            data = false;
            mails++;
            socket.write('250 queued\r\n');
          }
          continue;
        }
        if (/^EHLO|^HELO/i.test(line)) socket.write('250 localhost\r\n');
        else if (/^DATA/i.test(line)) {
          data = true;
          socket.write('354 go ahead\r\n');
        } else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n');
        else socket.write('250 ok\r\n');
      }
    });
  });
  await new Promise((resolve) => smtp.listen(0, '0.0.0.0', resolve));
  const smtpPort = String(smtp.address().port);
  const env = {
    ...process.env,
    KEYCLOAK_BASE_URL: base,
    KEYCLOAK_REALM: realm,
    KEYCLOAK_ISSUER: `${base}/realms/${realm}`,
    KEYCLOAK_AUDIENCE: 'codeflix-api',
    KEYCLOAK_SERVICE_CLIENT_ID: 'codeflix-service',
    KEYCLOAK_SERVICE_CLIENT_SECRET: 'test-only-service-secret',
    KEYCLOAK_PASSWORD_CLIENT_ID: 'password-client',
    KEYCLOAK_PASSWORD_CLIENT_SECRET: 'test-only-password-secret',
    KEYCLOAK_EMAIL_CLIENT_ID: 'portal-client',
    KEYCLOAK_EMAIL_REDIRECT_URI: 'http://localhost:3002/auth/login',
    KEYCLOAK_BOOTSTRAP_ADMIN: bootstrapUser,
    KEYCLOAK_BOOTSTRAP_PASSWORD: bootstrapPassword,
    SMTP_HOST: process.env.KEYCLOAK_TEST_SMTP_HOST ?? '127.0.0.1',
    SMTP_PORT: smtpPort,
    SMTP_FROM: 'test@codeflix.local',
  };
  const runSetup = (overrides = {}) =>
    new Promise((resolve, reject) => {
      let output = '';
      const proc = spawn(
        'sh',
        [
          '.docker/api-entrypoint.sh',
          process.execPath,
          '-e',
          "if (process.env.KEYCLOAK_BOOTSTRAP_ADMIN || process.env.KEYCLOAK_BOOTSTRAP_PASSWORD || process.env.SMTP_HOST) process.exit(1); console.log('API command started after provisioning; bootstrap environment removed');",
        ],
        {
          env: { ...env, ...overrides, KEYCLOAK_AUTO_SETUP: 'true' },
          stdio: ['ignore', 'pipe', 'inherit'],
        },
      );
      proc.stdout.on('data', (data) => {
        output += data;
        process.stdout.write(data);
      });
      proc.on('error', reject);
      proc.on('exit', (code) =>
        code === 0
          ? resolve(output)
          : reject(new Error(`Setup exited ${code}`)),
      );
    });
  await runSetup();
  assert.match(await runSetup(), /0 changes; 0 legacy administrators migrated/);
  const adapter = new KeycloakAdminService(new ConfigService(env));
  const id = await adapter.create({
    username: 'test@codeflix.local',
    email: 'test@codeflix.local',
    firstName: 'Test',
    enabled: true,
    emailVerified: true,
    credentials: [
      { type: 'password', value: 'secure-password-123', temporary: false },
    ],
  });
  console.log('created user lookup', (await adapter.user(id)).id === id);
  const legacy = await adapter.create({
    username: 'legacy@codeflix.local',
    email: 'legacy@codeflix.local',
    requiredActions: ['VERIFY_EMAIL', 'UPDATE_PASSWORD'],
    enabled: true,
    emailVerified: true,
  });
  const legacyRole = await adapter.request('/roles/admin-catalog');
  await adapter.request(`/users/${legacy}/role-mappings/realm`, 'POST', [
    legacyRole,
  ]);
  const previousConfig = await admin(`/realms/${realm}`);
  await admin(`/realms/${realm}`, 'PUT', {
    ...previousConfig,
    verifyEmail: true,
    passwordPolicy: 'length(12) and digits(1)',
  });
  await runSetup();
  const migratedConfig = await admin(`/realms/${realm}`);
  assert.equal(migratedConfig.verifyEmail, false);
  assert.equal(migratedConfig.passwordPolicy, 'digits(1) and length(6)');
  assert.deepEqual((await adapter.user(legacy)).requiredActions, [
    'UPDATE_PASSWORD',
  ]);
  const emailAction = (
    await admin(`/realms/${realm}/authentication/required-actions`)
  ).find((action) => action.alias === 'VERIFY_EMAIL');
  assert.equal(emailAction.enabled, false);
  assert.equal(emailAction.defaultAction, false);
  const migratedRoles = await adapter.roles(legacy);
  assert(migratedRoles.some((role) => role.name === 'admin'));
  assert(migratedRoles.some((role) => role.name === 'admin-catalog'));
  console.log('Legacy administrator migration preserved compatibility');
  // Customizations must survive restarts, while missing required resources are repaired.
  const prefix = `/realms/${realm}`;
  const [portal] = await admin(`${prefix}/clients?clientId=portal-client`);
  const customOrigins = [...portal.webOrigins, 'http://localhost:9999'];
  const customRedirects = [
    ...portal.redirectUris,
    'http://localhost:9999/return',
  ];
  await admin(`${prefix}/clients/${portal.id}`, 'PUT', {
    ...portal,
    webOrigins: customOrigins,
    redirectUris: customRedirects,
  });
  const config = await admin(prefix);
  const customSmtp = {
    ...config.smtpServer,
    fromDisplayName: 'Preserved SMTP',
  };
  await admin(prefix, 'PUT', { ...config, smtpServer: customSmtp });
  assert.match(
    await runSetup({ SMTP_HOST: 'must-not-replace-existing-smtp' }),
    /0 changes; 0 legacy administrators migrated/,
  );
  const after = await admin(`${prefix}/clients/${portal.id}`);
  assert.deepEqual([...after.webOrigins].sort(), [...customOrigins].sort());
  assert.deepEqual([...after.redirectUris].sort(), [...customRedirects].sort());
  assert.deepEqual((await admin(prefix)).smtpServer, customSmtp);
  // Existing clients with origins from a previous port must accept the current site too.
  const requiredOrigin = 'http://localhost:5173';
  await admin(`${prefix}/clients/${portal.id}`, 'PUT', {
    ...after,
    webOrigins: ['http://localhost:5174'],
  });
  await runSetup();
  const repaired = await admin(`${prefix}/clients/${portal.id}`);
  assert(repaired.webOrigins.includes(requiredOrigin));
  assert(repaired.webOrigins.includes('http://localhost:5174'));
  assert.match(await runSetup(), /0 changes; 0 legacy administrators migrated/);
  const mapper = (
    await admin(`${prefix}/clients/${portal.id}/protocol-mappers/models`)
  ).find((item) => item.name === 'codeflix-api-audience');
  await admin(
    `${prefix}/clients/${portal.id}/protocol-mappers/models/${mapper.id}`,
    'DELETE',
  );
  await runSetup();
  assert(
    (
      await admin(`${prefix}/clients/${portal.id}/protocol-mappers/models`)
    ).some((item) => item.name === 'codeflix-api-audience'),
  );
  console.log(
    'Repeated startup preserved SMTP, origins, redirects and repaired a missing mapper',
  );
  await adapter.setRole(id, 'cliente');
  await adapter.verifyPassword(await adapter.user(id), 'secure-password-123');
  const service = new UsersService(adapter, { run: (work) => work() });
  const previousMailCount = mails;
  await assert.rejects(() =>
    adapter.create({
      username: 'short@codeflix.local',
      email: 'short@codeflix.local',
      enabled: true,
      credentials: [{ type: 'password', value: '12345', temporary: false }],
    }),
  );
  const registered = await service.create(
    {
      first_name: 'Registered',
      email: 'registered@codeflix.local',
      password: 'abc123',
    },
    true,
  );
  assert.equal(registered.role, 'cliente');
  assert.equal(registered.email_verified, false);
  await service.update(registered.id, { email: 'new-address@codeflix.local' });
  assert.equal((await adapter.user(registered.id)).emailVerified, false);
  assert.equal(mails, previousMailCount);
  assert.deepEqual((await adapter.user(registered.id)).requiredActions, []);
  const registeredLogin = await fetch(
    `${adapter.realm()}/protocol/openid-connect/token`,
    {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'password',
        client_id: 'portal-client',
        username: 'new-address@codeflix.local',
        password: 'abc123',
      }),
    },
  );
  assert.equal(
    registeredLogin.status,
    200,
    'Six-character password must allow login without email verification',
  );
  const known = await service.forgot('new-address@codeflix.local');
  const unknown = await service.forgot('unknown@codeflix.local');
  assert.deepEqual(known, unknown);
  assert.equal(mails, previousMailCount + 1);
  console.log(
    'Six-character passwords and login without email verification validated; recovery still sends email',
  );
  const response = await fetch(
    `${adapter.realm()}/protocol/openid-connect/token`,
    {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'password',
        client_id: 'portal-client',
        username: 'test@codeflix.local',
        password: 'secure-password-123',
      }),
    },
  );
  const tokens = await response.json();
  assert.equal(response.status, 200, JSON.stringify(tokens));
  const verifier = new KeycloakTokenService(new ConfigService(env));
  assert.equal((await verifier.verify(tokens.access_token)).sub, id);
  const backchannel = new URL(base);
  if (backchannel.hostname === 'localhost') backchannel.hostname = '127.0.0.1';
  const internalVerifier = new KeycloakTokenService(
    new ConfigService({
      ...env,
      KEYCLOAK_BASE_URL:
        process.env.KEYCLOAK_TEST_BACKCHANNEL_URL ??
        backchannel.toString().replace(/\/$/, ''),
    }),
  );
  assert.equal((await internalVerifier.verify(tokens.access_token)).sub, id);
  console.log(
    'Real JWKS, audience and introspection validated through public and backchannel hostnames',
  );
  assert.match(await runSetup(), /0 changes; 0 legacy administrators migrated/);
  assert.equal((await verifier.verify(tokens.access_token)).sub, id);
  console.log('Repeated startup preserved an active session');
  await adapter.logout(id);
  await assert.rejects(() => verifier.verify(tokens.access_token));
  console.log('Previously issued token rejected after logout');
})()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (adminToken)
      try {
        await admin(`/realms/${realm}`, 'DELETE');
        console.log('Temporary realm removed');
      } catch (e) {
        console.error(e.message);
      }
    if (smtp) smtp.close();
  });
