const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { spawn } = require('node:child_process');
const { resolve } = require('node:path');
const cwd = resolve(__dirname, '..');
const defaults = {
  ...process.env,
  KEYCLOAK_AUTO_SETUP: 'true',
  KEYCLOAK_SETUP_TIMEOUT_SECONDS: '5',
  KEYCLOAK_BASE_URL: 'http://127.0.0.1:1',
  KEYCLOAK_REALM: 'startup-test',
  KEYCLOAK_ISSUER: 'http://localhost:8080/realms/startup-test',
  KEYCLOAK_SERVICE_CLIENT_ID: 'service',
  KEYCLOAK_SERVICE_CLIENT_SECRET: 'test-secret',
  KEYCLOAK_PASSWORD_CLIENT_ID: 'password',
  KEYCLOAK_AUDIENCE: 'api',
  KEYCLOAK_EMAIL_CLIENT_ID: 'email',
  KEYCLOAK_EMAIL_REDIRECT_URI: 'http://localhost/return',
  KEYCLOAK_BOOTSTRAP_ADMIN: 'test',
  KEYCLOAK_BOOTSTRAP_PASSWORD: 'test',
};
function start(
  env = {},
  command = [process.execPath, '-e', "console.log('API_STARTED')"],
) {
  return new Promise((resolve, reject) => {
    const child = spawn('sh', ['.docker/api-entrypoint.sh', ...command], {
      cwd,
      env: { ...defaults, ...env },
    });
    let out = '',
      err = '';
    child.stdout.on('data', (data) => (out += data));
    child.stderr.on('data', (data) => (err += data));
    child.on('error', reject);
    child.on('exit', (code) => resolve({ code, out, err }));
  });
}
async function provider(t, status) {
  let attempts = 0;
  const server = createServer((_req, res) => {
    res.writeHead(status(++attempts));
    res.end('{}');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    attempts: () => attempts,
  };
}

test('waits for Keycloak, but rejects invalid credentials without starting the API', async (t) => {
  const server = await provider(t, (attempt) => (attempt === 1 ? 503 : 401));
  const result = await start({ KEYCLOAK_BASE_URL: server.url });
  assert.equal(result.code, 1);
  assert.match(result.out, /Waiting for Keycloak/);
  assert.match(result.err, /Bootstrap authentication failed \(401\)/);
  assert.equal(server.attempts(), 2);
  assert.doesNotMatch(result.out, /API_STARTED/);
});
test('stops startup when Keycloak remains unavailable past the deadline', async (t) => {
  const server = await provider(t, () => 503);
  const result = await start({
    KEYCLOAK_BASE_URL: server.url,
    KEYCLOAK_SETUP_TIMEOUT_SECONDS: '0.2',
  });
  assert.equal(result.code, 1);
  assert.match(result.err, /setup timeout exceeded/);
  assert.doesNotMatch(result.out, /API_STARTED/);
});
test('does not start the API if a required provision variable is missing', async () => {
  const result = await start({ KEYCLOAK_REALM: '' });
  assert.equal(result.code, 1);
  assert.match(result.err, /Missing KEYCLOAK_REALM/);
  assert.doesNotMatch(result.out, /API_STARTED/);
});
test('external provisioning can be selected, and bootstrap credentials are stripped', async () => {
  const result = await start(
    { KEYCLOAK_AUTO_SETUP: 'false', SMTP_PASSWORD: 'test-only' },
    [
      process.execPath,
      '-e',
      "if (process.env.KEYCLOAK_BOOTSTRAP_ADMIN || process.env.KEYCLOAK_BOOTSTRAP_PASSWORD || process.env.SMTP_PASSWORD) process.exit(1); console.log('API_STARTED');",
    ],
  );
  assert.equal(result.code, 0);
  assert.match(result.out, /API_STARTED/);
});
test('rejects an invalid setup flag and preserves the API exit code', async () => {
  assert.equal((await start({ KEYCLOAK_AUTO_SETUP: 'invalid' })).code, 1);
  assert.equal(
    (
      await start({ KEYCLOAK_AUTO_SETUP: 'false' }, [
        process.execPath,
        '-e',
        'process.exit(42)',
      ])
    ).code,
    42,
  );
});
