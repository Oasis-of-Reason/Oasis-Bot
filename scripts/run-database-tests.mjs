import { spawnSync } from 'node:child_process';
import path from 'node:path';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';

assert.equal(process.env.ALLOW_DISPOSABLE_DATABASE_TESTS, '1', 'Explicit disposable-database opt-in required');
const databaseUrl = process.env.OASIS_TEST_DATABASE_URL;
assert.ok(databaseUrl, 'Set OASIS_TEST_DATABASE_URL to a disposable MySQL instance');
const url = new URL(databaseUrl);
assert.ok(['localhost', '127.0.0.1'].includes(url.hostname), 'Tests require loopback');
assert.ok(url.port && url.port !== '3306', 'Tests refuse the normal MySQL port');
assert.equal(url.pathname, '/oasisbot');
const root = path.resolve(import.meta.dirname, '..');
const adminUrl = new URL(url); adminUrl.pathname = '/mysql';
const db = new PrismaClient({ datasourceUrl: adminUrl.toString() });
try {
  const rows = await db.$queryRaw`SELECT @@lower_case_table_names AS mode`;
  assert.equal(Number(rows[0].mode), 1, 'Historical migrations require lower_case_table_names=1');
  const existing = await db.$queryRaw`SELECT COUNT(*) AS count FROM information_schema.tables WHERE table_schema = 'oasisbot'`;
  assert.equal(Number(existing[0].count), 0, 'Refusing to run setup on a nonempty database. Use a new disposable instance.');
  await db.$executeRawUnsafe('CREATE DATABASE IF NOT EXISTS oasisbot CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
  await db.$executeRawUnsafe("CREATE USER IF NOT EXISTS 'oasis_web'@'%'");
  await db.$executeRawUnsafe("CREATE USER IF NOT EXISTS 'oasis_bot'@'%'");
} finally { await db.$disconnect(); }
const env = { ...process.env, DATABASE_URL: databaseUrl, ALLOW_DATABASE_MIGRATIONS: '1' };
delete env.DATABASE_URL_FILE;
function run(args) {
  const result = spawnSync(process.execPath, args, { cwd: root, env, stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
run(['scripts/migrate.mjs']);
run(['node_modules/prisma/build/index.js', 'migrate', 'diff', '--from-url', databaseUrl, '--to-schema-datamodel', 'packages/database/prisma/schema.prisma', '--exit-code']);
run(['--conditions=react-server', '--import', 'tsx', '--test', 'tests/database.integration.test.ts', 'tests/session.integration.test.ts', 'tests/vrchat-publishing.test.ts']);
