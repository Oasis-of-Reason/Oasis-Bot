import { readFileSync } from 'node:fs';
// Load file secrets before any module constructs its Prisma client or API helper.
for (const name of ['DATABASE_URL', 'DISCORD_TOKEN', 'VRC_USERNAME', 'VRC_PASSWORD']) {
  if (process.env[`${name}_FILE`]) process.env[name] = readFileSync(process.env[`${name}_FILE`], 'utf8').trim();
}
await import('../apps/bot/dist/index.js');
