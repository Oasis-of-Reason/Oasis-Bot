import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

if (process.env.ALLOW_DATABASE_MIGRATIONS !== '1') {
  console.error('Migrations disabled. First review a restored backup, then explicitly set ALLOW_DATABASE_MIGRATIONS=1 for the migration run.');
  process.exit(1);
}
if (process.env.DATABASE_URL_FILE) process.env.DATABASE_URL = readFileSync(process.env.DATABASE_URL_FILE, 'utf8').trim();
if (!process.env.DATABASE_URL) throw new Error('Missing migration database URL');
const root = path.resolve(import.meta.dirname, '..');
// Prisma can report success with an empty migration directory. Check the
// release baseline before applying any DDL or granting table privileges.
for (const migration of [
  '20251010162641_init', '20251013162207_init', '20251020085209_init',
  '20251026142156_init', '20251113154201_init', '20251203175453_init',
  '20251203211746_init', '20251210191901_init', '20261212000000_reconcile_bot_schema',
  '20261212000100_website_sessions', '20261212000200_event_types_and_index',
  '20261231110000_vrc_event_posters',
  '20270101000000_daily_lazu_cookies',
]) {
  const file = path.join(root, 'packages/database/prisma/migrations', migration, 'migration.sql');
  if (!readFileSync(file, 'utf8').trim()) throw new Error(`Empty migration file: ${file}`);
}
const result = spawnSync(process.execPath, [path.join(root, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy', '--schema', path.join(root, 'packages/database/prisma/schema.prisma')], { stdio: 'inherit' });
if (result.status !== 0) process.exit(result.status ?? 1);
// Grants are narrowly table-scoped. The migration account can grant only its own
// database privileges; CREATE USER is handled by the database initialisation.
const { PrismaClient } = await import('@prisma/client');
const db = new PrismaClient();
try {
  for (const table of ['GuildConfig', 'VrcEventPoster', 'temporary_voice_channels', 'User', 'UserEventReminder', 'UserSelfReminder', 'Cookies', 'CookiesUser', 'Event', 'CohostsOnEvent', 'EventSignUps', 'InterestedSignUps']) {
    await db.$executeRawUnsafe(`GRANT SELECT, INSERT, UPDATE, DELETE ON oasisbot.\`${table}\` TO 'oasis_bot'@'%'`);
  }
  for (const table of ['Event', 'EventSignUps', 'CookiesUser']) {
    await db.$executeRawUnsafe(`GRANT SELECT ON oasisbot.\`${table}\` TO 'oasis_web'@'%'`);
  }
  await db.$executeRawUnsafe("GRANT SELECT (eventId, userId) ON oasisbot.CohostsOnEvent TO 'oasis_web'@'%'");
  await db.$executeRawUnsafe("GRANT SELECT (id, reminderMinutesBefore, reminderNotifications, eventStartingNotifications), INSERT (id, reminderMinutesBefore, reminderNotifications, eventStartingNotifications), UPDATE (reminderMinutesBefore, reminderNotifications, eventStartingNotifications) ON oasisbot.`User` TO 'oasis_web'@'%'");
  await db.$executeRawUnsafe("GRANT SELECT, INSERT, UPDATE, DELETE ON oasisbot.`WebSession` TO 'oasis_web'@'%'");
} finally { await db.$disconnect(); }
console.log('Migrations and website table grants completed.');
