import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const binary = process.env.COMPOSE_BINARY || 'docker';
const baseArgs = process.env.COMPOSE_BINARY ? [] : ['compose'];
const result = spawnSync(binary, [...baseArgs, '--env-file', '.env.production.example', '--profile', 'bot', '-f', 'compose.yaml', '-f', 'compose.production.yaml', 'config', '--format', 'json'], {
  cwd: root, encoding: 'utf8', env: { ...process.env, OASIS_SETTINGS_FILE: '.env.production.example', RELEASE_TAG: 'v1.2.3' },
});
if (result.error) throw result.error;
if (result.status !== 0) { console.error(result.stderr); process.exit(result.status ?? 1); }
const config = JSON.parse(result.stdout);
assert.deepEqual(Object.keys(config.services).sort(), ['bot', 'db', 'migrate', 'proxy', 'web']);
for (const name of ['bot', 'db', 'migrate', 'web']) assert.equal(config.services[name].ports?.length ?? 0, 0, `${name} must not publish ports in production`);
for (const name of ['bot', 'migrate', 'web']) {
  const service = config.services[name];
  assert.equal(service.build, undefined);
  assert.equal(service.image, `ghcr.io/oasis-of-reason/oasis-${name}:v1.2.3`);
  assert.equal(service.read_only, true);
  assert.ok(service.cap_drop.includes('ALL'));
  assert.ok(service.security_opt.includes('no-new-privileges:true'));
  assert.ok(!service.privileged);
  assert.ok(service.mem_limit > 0);
}
assert.equal(config.networks.database.internal, true);
assert.equal(config.services.migrate.environment.ALLOW_DATABASE_MIGRATIONS, '0');
assert.equal(config.services.web.depends_on.migrate.condition, 'service_completed_successfully');
const webSecrets = config.services.web.secrets.map(secret => secret.source);
assert.ok(!webSecrets.includes('discord_bot_token'));
assert.ok(!webSecrets.includes('migrate_database_url'));
assert.ok(!JSON.stringify(config).includes('/var/run/docker.sock'));
const ignore = readFileSync(path.join(root, '.dockerignore'), 'utf8');
for (const pattern of ['**/.env', '**/.env.*', 'secrets', 'backups', '**/googleBotCalendar.json']) assert.ok(ignore.includes(pattern));
console.log('Compose configuration passed: isolated database, no application ports, restricted app privileges, separate secrets and migration gating.');

const localResult = spawnSync(binary, [...baseArgs, '--project-name', 'oasis-test', '--env-file', '.env.test.example', '-f', 'compose.yaml', '-f', 'compose.local.yaml', 'config', '--format', 'json'], {
  cwd: root, encoding: 'utf8', env: { ...process.env, OASIS_TEST_SETTINGS_FILE: '.env.test.example' },
});
if (localResult.error) throw localResult.error;
if (localResult.status !== 0) { console.error(localResult.stderr); process.exit(localResult.status ?? 1); }
const local = JSON.parse(localResult.stdout);
assert.equal(local.name, 'oasis-test');
for (const name of ['web', 'migrate']) assert.equal(local.services[name].build.target, name);
assert.equal(local.services.web.environment.APP_URL, 'http://localhost:3100');
assert.equal(local.services.web.environment.OASIS_LOCAL_TEST, '1');
assert.equal(local.services.web.ports.length, 1);
assert.equal(local.services.web.ports[0].host_ip, '127.0.0.1');
assert.equal(String(local.services.web.ports[0].published), '3100');
assert.equal(local.services.db.ports?.length ?? 0, 0);
assert.equal(local.services.proxy, undefined);
console.log('Local test configuration passed: separate project, loopback-only web port, private database, no public proxy.');

const publicResult = spawnSync(binary, [...baseArgs, '--project-name', 'oasis-test', '--env-file', '.env.test.example', '-f', 'compose.yaml', '-f', 'compose.local.yaml', '-f', 'compose.public-test.yaml', 'config', '--format', 'json'], {
  cwd: root, encoding: 'utf8', env: { ...process.env, OASIS_TEST_SETTINGS_FILE: '.env.test.example', OASIS_PUBLIC_URL: 'https://test.example.com', OASIS_TEST_MEMBER_ROLE_ID: '100000000000000000' },
});
if (publicResult.error) throw publicResult.error;
if (publicResult.status !== 0) { console.error(publicResult.stderr); process.exit(publicResult.status ?? 1); }
const publicTest = JSON.parse(publicResult.stdout);
assert.equal(publicTest.name, 'oasis-test');
assert.equal(publicTest.services.web.environment.OASIS_LOCAL_TEST, '0');
assert.equal(publicTest.services.web.environment.OASIS_PUBLIC_TEST, '1');
assert.equal(publicTest.services.web.environment.APP_URL, 'https://test.example.com');
assert.equal(publicTest.services.web.ports[0].host_ip, '127.0.0.1');
assert.equal(publicTest.services.db.ports?.length ?? 0, 0);
console.log('Public test configuration passed: HTTPS origin, explicit public test mode, loopback web port and private database.');
