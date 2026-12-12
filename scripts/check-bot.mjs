import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
process.chdir(path.join(root, 'apps/bot'));
// Never use the user's local .env or connect a bot during module smoke checks.
for (const key of ['DISCORD_TOKEN', 'DISCORD_CLIENT_ID', 'DEFAULT_EVENT_DRAFT_CHANNEL_ID', 'DEFAULT_EVENT_PUBLISHING_DISCORD_CHANNEL_ID', 'DEFAULT_EVENT_PUBLISHING_VRC_CHANNEL_ID', 'DEFAULT_EVENT_UPCOMING_EVENTS_CHANNEL_ID', 'DEFAULT_EVENT_COOKIE_CHANNEL_ID']) process.env[key] = '123456789012345678';
process.env.DATABASE_URL = 'mysql://smoke:smoke@127.0.0.1:1/smoke';
delete process.env.DISCORD_TOKEN_FILE; delete process.env.DATABASE_URL_FILE;
const require = createRequire(import.meta.url);
const { Client, REST } = require('discord.js');
Client.prototype.login = () => { throw new Error('Smoke test must not log in'); };
REST.prototype.put = () => { throw new Error('Smoke test must not publish commands'); };
globalThis.fetch = () => { throw new Error('Smoke test must not make HTTP requests'); };
let commands = 0; let events = 0;
for (const kind of ['commands', 'events']) {
  const source = readdirSync(`src/${kind}`).filter(file => file.endsWith('.ts'));
  for (const file of source) {
    const loaded = require(path.join(process.cwd(), 'dist', kind, file.replace(/\.ts$/, '.js')));
    const module = loaded.default ?? loaded;
    if (kind === 'commands') {
      assert.equal(typeof module.data?.toJSON, 'function', `${file} must expose slash-command data`);
      assert.equal(typeof module.execute, 'function', `${file} must expose execute`);
      module.data.toJSON(); commands++;
    } else {
      assert.equal(typeof module.name, 'string', `${file} must expose an event name`);
      assert.equal(typeof module.execute, 'function', `${file} must expose execute`); events++;
    }
  }
}
const google = require(path.join(process.cwd(), 'dist/commands/googleCalendarBot.js'));
assert.equal(typeof google.runGoogleCalendarSync, 'function', 'Mixed CommonJS/named export must remain available to hourly worker');
console.log(`Verified ${commands} commands and ${events} events load without credentials, network calls or Discord login.`);
