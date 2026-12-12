import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { parse } from 'dotenv';

const root = path.resolve(import.meta.dirname, '..');
const settingsPath = path.join(root, '.env.production');
const source = existsSync(path.join(root, '.env')) ? parse(readFileSync(path.join(root, '.env'))) : {};
if (!existsSync(settingsPath)) {
  writeFileSync(settingsPath, readFileSync(path.join(root, '.env.production.example')), { flag: 'wx', mode: 0o600 });
}
const secretsPath = path.join(root, 'secrets');
if (!existsSync(secretsPath) || readdirSync(secretsPath).length === 0) {
  const result = spawnSync(process.execPath, [path.join(root, 'scripts/setup-secrets.mjs')], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
let settings = readFileSync(settingsPath, 'utf8');
const updates = [];
function fillSetting(name, value) {
  if (!value) return;
  const current = parse(settings)[name];
  if (current) return;
  if (!/^\d{17,20}$/.test(value)) return;
  const pattern = new RegExp(`^${name}=.*$`, 'm');
  settings = pattern.test(settings) ? settings.replace(pattern, `${name}=${value}`) : `${settings}\n${name}=${value}\n`;
  updates.push(name);
}
for (const key of ['DISCORD_CLIENT_ID', 'DEFAULT_EVENT_DRAFT_CHANNEL_ID', 'DEFAULT_EVENT_PUBLISHING_DISCORD_CHANNEL_ID', 'DEFAULT_EVENT_PUBLISHING_VRC_CHANNEL_ID', 'DEFAULT_EVENT_UPCOMING_EVENTS_CHANNEL_ID', 'DEFAULT_EVENT_COOKIE_CHANNEL_ID', 'OASIS_GUILD_ID', 'ROLE_MEMBER_ID', 'ROLE_EVENT_HOST_ID', 'ROLE_COMMUNITY_GUIDE_ID', 'ROLE_MODERATOR_ID', 'ROLE_ADMIN_ID']) fillSetting(key, source[key]);
for (const [key, file] of [['DISCORD_TOKEN', 'discord_bot_token'], ['DISCORD_CLIENT_SECRET', 'discord_client_secret'], ['VRC_USERNAME', 'vrc_username'], ['VRC_PASSWORD', 'vrc_password']]) {
  const destination = path.join(secretsPath, file);
  if (source[key] && existsSync(destination) && !readFileSync(destination, 'utf8').trim()) writeFileSync(destination, source[key] + '\n', { mode: 0o600 });
}
for (const candidate of ['apps/bot/src/utils/googleBotCalendar.json', 'src/utils/googleBotCalendar.json']) {
  const location = path.join(root, candidate); const destination = path.join(secretsPath, 'google_calendar_credentials.json');
  if (existsSync(location) && existsSync(destination) && readFileSync(destination, 'utf8').trim() === '{}') {
    const content = readFileSync(location, 'utf8'); JSON.parse(content); writeFileSync(destination, content, { mode: 0o600 }); break;
  }
}

if (process.argv.includes('--discover-discord')) {
  const tokenPath = path.join(secretsPath, 'discord_bot_token');
  const token = existsSync(tokenPath) ? readFileSync(tokenPath, 'utf8').trim() : '';
  if (token) {
    const get = async endpoint => {
      const response = await fetch(`https://discord.com/api/v10${endpoint}`, { headers: { Authorization: `Bot ${token}` }, signal: AbortSignal.timeout(10_000) });
      if (!response.ok) throw new Error(`Discord returned HTTP ${response.status}`);
      return response.json();
    };
    try {
      const guilds = await get('/users/@me/guilds');
      if (!Array.isArray(guilds)) throw new Error('Discord did not return a guild list');
      const configuredId = parse(settings).OASIS_GUILD_ID;
      const possible = guilds.filter(guild => configuredId ? guild.id === configuredId : /oasis/i.test(guild.name)).slice(0, 5);
      const mapping = { ROLE_MEMBER_ID: ['members', 'member'], ROLE_EVENT_HOST_ID: ['event host'], ROLE_COMMUNITY_GUIDE_ID: ['community guide'], ROLE_MODERATOR_ID: ['moderator'], ROLE_ADMIN_ID: ['admin'] };
      const candidates = [];
      for (const guild of possible) {
        const roles = await get(`/guilds/${guild.id}/roles`);
        const matched = {};
        for (const [key, names] of Object.entries(mapping)) {
          const found = roles.filter(role => names.includes(role.name.trim().toLowerCase()));
          if (found.length === 1) matched[key] = found[0].id;
        }
        if (Object.keys(matched).length === 5) candidates.push({ guild, matched });
      }
      if (candidates.length === 1) {
        fillSetting('OASIS_GUILD_ID', candidates[0].guild.id);
        for (const [key, id] of Object.entries(candidates[0].matched)) fillSetting(key, id);
        console.log('Identified one eligible Oasis guild and all five role IDs through read-only Discord requests.');
      } else {
        console.log(`Discord discovery found ${candidates.length} unambiguous matching guilds; existing guild/role settings were left unchanged.`);
      }
    } catch (error) {
      console.log(error instanceof Error && /^Discord returned HTTP \d+$/.test(error.message) ? `${error.message}; guild and roles need manual configuration.` : 'Discord discovery was unavailable; guild and roles need manual configuration.');
    }
  }
}

writeFileSync(settingsPath, settings, { mode: 0o600 });
const configured = parse(settings);
const needed = ['DISCORD_CLIENT_ID', 'OASIS_GUILD_ID', 'ROLE_MEMBER_ID', 'ROLE_EVENT_HOST_ID', 'ROLE_COMMUNITY_GUIDE_ID', 'ROLE_MODERATOR_ID', 'ROLE_ADMIN_ID'];
const missingSettings = needed.filter(key => !configured[key]);
const missingSecrets = ['discord_bot_token', 'discord_client_secret', 'vrc_username', 'vrc_password'].filter(file => !existsSync(path.join(secretsPath, file)) || !readFileSync(path.join(secretsPath, file), 'utf8').trim());
console.log(JSON.stringify({
  settingsFile: '.env.production', secretDirectory: 'secrets/', filledSettings: updates,
  missingSettings, missingSecretFiles: missingSecrets,
  hostnameNeedsReplacing: !configured.SITE_ADDRESS || configured.SITE_ADDRESS.endsWith('.example.com'),
  googleCredentialsNeedConfiguring: existsSync(path.join(secretsPath, 'google_calendar_credentials.json')) && readFileSync(path.join(secretsPath, 'google_calendar_credentials.json'), 'utf8').trim() === '{}',
  migrationsEnabled: configured.ALLOW_DATABASE_MIGRATIONS === '1',
}, null, 2));
console.log('Existing populated settings/secrets and the original .env were preserved. No database or Discord settings were changed remotely.');
