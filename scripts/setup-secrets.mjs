import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const secrets = path.join(root, 'secrets');
await mkdir(secrets, { recursive: true, mode: 0o700 });
const write = async (name, value) => {
  try { await writeFile(path.join(secrets, name), value + '\n', { flag: 'wx', mode: 0o600 }); }
  catch (error) { if (error.code !== 'EEXIST') throw error; throw new Error(`Refusing to overwrite secrets/${name}; preserve existing credentials.`); }
};
// Stop before creating anything if this setup was already run.
const { readdir } = await import('node:fs/promises');
if ((await readdir(secrets)).length) throw new Error('secrets/ is not empty; existing credentials were left untouched.');
await write('mysql_root_password', randomBytes(32).toString('hex'));
for (const role of ['bot', 'web', 'migrate']) {
  const password = randomBytes(32).toString('hex');
  await write(`mysql_${role}_password`, password);
  await write(`${role}_database_url`, `mysql://oasis_${role}:${password}@db:3306/oasisbot?connection_limit=5&connect_timeout=10`);
}
await write('draft_key', randomBytes(32).toString('hex'));
await write('token_encryption_key', randomBytes(32).toString('hex'));
await write('discord_bot_token', '');
await write('discord_client_secret', '');
await write('vrc_username', '');
await write('vrc_password', '');
await write('google_calendar_credentials.json', '{}');
console.log('Created ignored secrets/ files. Fill Discord/Google credentials locally; never commit or paste them into chat.');
console.log('On Windows restrict this directory using NTFS permissions; POSIX mode bits do not enforce Windows ACLs.');
