#!/bin/sh
set -eu

case "${KEYCLOAK_AUTO_SETUP:-true}" in
  true) node scripts/setup-keycloak.cjs ;;
  false) echo "Automatic Keycloak setup disabled" ;;
  *) echo "KEYCLOAK_AUTO_SETUP must be true or false" >&2; exit 1 ;;
esac

# Bootstrap credentials belong only to provisioning, never to the API process.
unset KEYCLOAK_BOOTSTRAP_ADMIN KEYCLOAK_BOOTSTRAP_PASSWORD
unset SMTP_HOST SMTP_PORT SMTP_FROM SMTP_USER SMTP_PASSWORD SMTP_SSL SMTP_STARTTLS
exec "$@"
