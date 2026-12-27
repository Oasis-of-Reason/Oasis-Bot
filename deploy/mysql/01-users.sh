#!/bin/sh
set -eu
# setup-secrets generates hex passwords; reject unsafe SQL interpolation.
for role in bot web migrate; do
  password="$(cat "/run/secrets/mysql_${role}_password")"
  case "$password" in ''|*[!0-9a-fA-F]*) echo 'Expected generated hex database password' >&2; exit 1;; esac
  MYSQL_PWD="$(cat /run/secrets/mysql_root_password)" mysql --protocol=socket -uroot <<SQL
CREATE USER IF NOT EXISTS 'oasis_${role}'@'%' IDENTIFIED BY '${password}';
SQL
done
MYSQL_PWD="$(cat /run/secrets/mysql_root_password)" mysql --protocol=socket -uroot <<'SQL'
GRANT ALL PRIVILEGES ON oasisbot.* TO 'oasis_migrate'@'%' WITH GRANT OPTION;
SQL
# Application table grants are applied after migrations by scripts/migrate.mjs,
# because the tables do not exist when this initialisation script runs.
