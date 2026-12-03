/* Reconcile missing Keycloak configuration without resetting existing secrets or sessions. */
const { isDeepStrictEqual } = require('node:util');
const { setTimeout: delay } = require('node:timers/promises');
const required = (name) => {
  if (!process.env[name]) throw new Error(`Missing ${name}`);
  return process.env[name];
};
const base = required('KEYCLOAK_BASE_URL').replace(/\/$/, '');
const realm = required('KEYCLOAK_REALM');
const issuer = required('KEYCLOAK_ISSUER');
const realmSuffix = `/realms/${encodeURIComponent(realm)}`;
if (!issuer.endsWith(realmSuffix))
  throw new Error('KEYCLOAK_ISSUER must end with /realms/KEYCLOAK_REALM');
const frontendUrl = new URL(issuer.slice(0, -realmSuffix.length))
  .toString()
  .replace(/\/$/, '');
const serviceClient = required('KEYCLOAK_SERVICE_CLIENT_ID');
const serviceSecret = required('KEYCLOAK_SERVICE_CLIENT_SECRET');
const audience = required('KEYCLOAK_AUDIENCE');
const passwordClient = required('KEYCLOAK_PASSWORD_CLIENT_ID');
const emailClient = required('KEYCLOAK_EMAIL_CLIENT_ID');
const emailRedirect = required('KEYCLOAK_EMAIL_REDIRECT_URI');

async function main() {
  let accessToken;
  let changes = 0;
  async function authenticate(wait = false) {
    const timeout = Number(process.env.KEYCLOAK_SETUP_TIMEOUT_SECONDS ?? 120);
    if (!Number.isFinite(timeout) || timeout <= 0)
      throw new Error('Invalid KEYCLOAK_SETUP_TIMEOUT_SECONDS');
    const deadline = Date.now() + timeout * 1000;
    const body = new URLSearchParams({
      grant_type: 'password',
      client_id: 'admin-cli',
      username: required('KEYCLOAK_BOOTSTRAP_ADMIN'),
      password: required('KEYCLOAK_BOOTSTRAP_PASSWORD'),
    });
    let announced = false;
    for (;;) {
      let response;
      try {
        response = await fetch(
          `${base}/realms/master/protocol/openid-connect/token`,
          {
            method: 'POST',
            body,
            signal: AbortSignal.timeout(
              Math.max(1, Math.min(5000, deadline - Date.now())),
            ),
          },
        );
      } catch {
        /* Keycloak may still be starting. */
      }
      if (response?.ok) {
        accessToken = (await response.json()).access_token;
        return;
      }
      if (response && response.status < 500 && response.status !== 429)
        throw new Error(
          `Bootstrap authentication failed (${response.status}); check bootstrap credentials`,
        );
      if (!wait || Date.now() >= deadline)
        throw new Error('Keycloak unavailable: setup timeout exceeded');
      if (!announced) {
        console.log('Waiting for Keycloak to become available...');
        announced = true;
      }
      await delay(Math.min(1000, Math.max(1, deadline - Date.now())));
    }
  }
  await authenticate(true);
  async function api(path, method = 'GET', data, allowConflict = false) {
    const send = () =>
      fetch(`${base}/admin${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        ...(data !== undefined && { body: JSON.stringify(data) }),
        signal: AbortSignal.timeout(10000),
      });
    let result = await send();
    if (result.status === 401) {
      await authenticate();
      result = await send();
    }
    if (allowConflict && result.status === 409) return;
    if (!result.ok) throw new Error(`${method} ${path}: ${result.status}`);
    if (method !== 'GET') changes++;
    const text = await result.text();
    return text ? JSON.parse(text) : undefined;
  }
  async function updateMissing(path, current, settings) {
    const changed = Object.entries(settings).some(
      ([key, value]) => !isDeepStrictEqual(current[key], value),
    );
    if (changed) {
      const update = { ...current, ...settings };
      // Representations may contain masked credentials; never write them back.
      delete update.secret;
      if (
        current.smtpServer &&
        isDeepStrictEqual(current.smtpServer, settings.smtpServer)
      )
        delete update.smtpServer;
      await api(path, 'PUT', update);
    }
  }
  async function addMissingRoles(path, expected) {
    const existing = await api(path);
    const missing = expected.filter(
      (role) => !existing.some((item) => item.id === role.id),
    );
    if (missing.length) await api(path, 'POST', missing);
  }
  const realms = await api('/realms');
  if (!realms.some((item) => item.realm === realm))
    await api('/realms', 'POST', { realm, enabled: true }, true);
  const prefix = `/realms/${encodeURIComponent(realm)}`;
  const config = await api(prefix);
  // Keep a configured SMTP server, including its credentials and TLS options.
  const smtp = config.smtpServer?.host
    ? config.smtpServer
    : process.env.SMTP_HOST
      ? {
          host: process.env.SMTP_HOST,
          port: process.env.SMTP_PORT ?? '1025',
          from: process.env.SMTP_FROM ?? 'no-reply@codeflix.local',
          auth: process.env.SMTP_USER ? 'true' : 'false',
          ...(process.env.SMTP_USER && {
            user: process.env.SMTP_USER,
            password: required('SMTP_PASSWORD'),
          }),
          ssl: process.env.SMTP_SSL ?? 'false',
          starttls: process.env.SMTP_STARTTLS ?? 'false',
        }
      : undefined;
  if (!smtp?.host) throw new Error('Configure SMTP_HOST before provisioning');
  await updateMissing(prefix, config, {
    // Keep a single issuer for browser logins and Docker backchannel introspection.
    attributes: { ...config.attributes, frontendUrl },
    verifyEmail: false,
    registrationAllowed: false,
    resetPasswordAllowed: true,
    bruteForceProtected: true,
    duplicateEmailsAllowed: false,
    loginWithEmailAllowed: true,
    editUsernameAllowed: false,
    smtpServer: smtp,
    passwordPolicy: [
      ...(config.passwordPolicy ?? '')
        .split(/\s+and\s+/)
        .map((rule) => rule.trim())
        .filter((rule) => rule && !/^length\s*\(/.test(rule)),
      'length(6)',
    ].join(' and '),
  });
  const verifyEmailAction = (
    await api(`${prefix}/authentication/required-actions`)
  ).find((action) => action.alias === 'VERIFY_EMAIL');
  if (verifyEmailAction)
    await updateMissing(
      `${prefix}/authentication/required-actions/VERIFY_EMAIL`,
      verifyEmailAction,
      { enabled: false, defaultAction: false },
    );
  // Remove only email verification from existing accounts; keep password/OTP actions.
  for (let first = 0; ; first += 100) {
    const users = await api(`${prefix}/users?first=${first}&max=100`);
    for (const user of users) {
      if (user.requiredActions?.includes('VERIFY_EMAIL'))
        await api(`${prefix}/users/${user.id}`, 'PUT', {
          requiredActions: user.requiredActions.filter(
            (action) => action !== 'VERIFY_EMAIL',
          ),
        });
    }
    if (users.length < 100) break;
  }
  let roles = await api(`${prefix}/roles`);
  for (const name of ['admin', 'cliente', 'admin-catalog']) {
    if (!roles.some((role) => role.name === name))
      await api(`${prefix}/roles`, 'POST', { name }, true);
  }
  roles = await api(`${prefix}/roles`);
  for (const role of roles.filter((item) => item.composite)) {
    const composite = await api(
      `${prefix}/roles/${encodeURIComponent(role.name)}/composites`,
    );
    if (
      composite.some((item) => ['admin', 'admin-catalog'].includes(item.name))
    )
      throw new Error(
        `Remove inherited administrator privileges from ${role.name} before setup`,
      );
  }
  async function client(clientId, settings, additions = {}, secret) {
    const search = `${prefix}/clients?clientId=${encodeURIComponent(clientId)}`;
    let [existing] = await api(search);
    if (!existing) {
      await api(
        `${prefix}/clients`,
        'POST',
        {
          clientId,
          protocol: 'openid-connect',
          ...settings,
          ...additions,
          ...(secret && { secret }),
        },
        true,
      );
      [existing] = await api(search);
    }
    // Validate secrets before changing existing clients: restarts must never rotate them.
    if (secret) {
      const stored = await api(
        `${prefix}/clients/${existing.id}/client-secret`,
      );
      if (stored.value !== secret)
        throw new Error(
          `Configured secret for ${clientId} differs from Keycloak; update the environment to match the existing client`,
        );
    }
    const merged = { ...settings };
    for (const [key, values] of Object.entries(additions))
      merged[key] = [...new Set([...(existing[key] ?? []), ...values])];
    await updateMissing(`${prefix}/clients/${existing.id}`, existing, merged);
    return existing;
  }
  const service = await client(
    serviceClient,
    {
      publicClient: false,
      serviceAccountsEnabled: true,
      standardFlowEnabled: false,
      directAccessGrantsEnabled: false,
      fullScopeAllowed: false,
    },
    {},
    serviceSecret,
  );
  await client(
    passwordClient,
    {
      publicClient: !process.env.KEYCLOAK_PASSWORD_CLIENT_SECRET,
      directAccessGrantsEnabled: true,
      standardFlowEnabled: false,
    },
    {},
    process.env.KEYCLOAK_PASSWORD_CLIENT_SECRET,
  );
  await client(
    emailClient,
    {
      publicClient: true,
      standardFlowEnabled: true,
      directAccessGrantsEnabled: true,
    },
    {
      redirectUris: [emailRedirect],
      webOrigins: [new URL(emailRedirect).origin],
    },
  );
  const browserClients = (
    process.env.KEYCLOAK_BROWSER_CLIENT_IDS ?? emailClient
  )
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  for (const id of new Set([...browserClients, passwordClient])) {
    const search = `${prefix}/clients?clientId=${encodeURIComponent(id)}`;
    let [existing] = await api(search);
    const origins = (
      process.env.KEYCLOAK_BROWSER_ORIGINS ?? 'http://localhost:5173'
    )
      .split(',')
      .map((origin) => new URL(origin.trim()).origin);
    if (!existing) {
      existing = await client(
        id,
        {
          publicClient: true,
          directAccessGrantsEnabled: true,
          standardFlowEnabled: false,
        },
        { webOrigins: origins },
      );
    } else if (browserClients.includes(id)) {
      // A pre-existing client still needs the origin used by the current site.
      existing = await client(id, {}, { webOrigins: origins });
    }
    await addMissingRoles(
      `${prefix}/clients/${existing.id}/scope-mappings/realm`,
      roles.filter((role) =>
        ['admin', 'cliente', 'admin-catalog'].includes(role.name),
      ),
    );
    const path = `${prefix}/clients/${existing.id}/protocol-mappers/models`;
    const mappers = await api(path);
    const mapper = {
      name: 'codeflix-api-audience',
      protocol: 'openid-connect',
      protocolMapper: 'oidc-audience-mapper',
      config: {
        'included.custom.audience': audience,
        'access.token.claim': 'true',
        'id.token.claim': 'false',
      },
    };
    const mapped = mappers.find((item) => item.name === mapper.name);
    if (!mapped) await api(path, 'POST', mapper, true);
    else
      await updateMissing(`${path}/${mapped.id}`, mapped, {
        ...mapper,
        config: { ...mapped.config, ...mapper.config },
      });
  }
  const account = await api(
    `${prefix}/clients/${service.id}/service-account-user`,
  );
  const [management] = await api(`${prefix}/clients?clientId=realm-management`);
  const managementRoles = (
    await api(`${prefix}/clients/${management.id}/roles`)
  ).filter((role) =>
    ['manage-users', 'view-users', 'query-users', 'view-realm'].includes(
      role.name,
    ),
  );
  await addMissingRoles(
    `${prefix}/users/${account.id}/role-mappings/clients/${management.id}`,
    managementRoles,
  );
  await addMissingRoles(
    `${prefix}/clients/${service.id}/scope-mappings/clients/${management.id}`,
    managementRoles,
  );
  const adminRole = roles.find((role) => role.name === 'admin');
  let migrated = 0;
  for (let first = 0; ; first += 100) {
    const users = await api(
      `${prefix}/roles/admin-catalog/users?first=${first}&max=100`,
    );
    for (const user of users) {
      const path = `${prefix}/users/${user.id}/role-mappings/realm`;
      if ((await api(path)).some((role) => role.name === 'admin')) continue;
      await api(path, 'POST', [adminRole]);
      await api(`${prefix}/users/${user.id}/logout`, 'POST');
      migrated++;
    }
    if (users.length < 100) break;
  }
  console.log(
    `Keycloak configured; ${changes} changes; ${migrated} legacy administrators migrated. Legacy role retained.`,
  );
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
