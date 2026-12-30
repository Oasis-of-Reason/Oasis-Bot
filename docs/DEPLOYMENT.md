# Deployment and operations

## Scope and prerequisites

The target is one Docker Compose stack with Linux containers for MySQL, the website, a one-off migration job, an optional bot service, and Caddy for HTTPS. Docker Desktop's Linux engine is now installed and verified on the Windows 11 Pro development PC. A local test-server deployment runs at http://localhost:3100; a production domain is not yet chosen. Use `community.<your-domain>` for the later public website; the bot needs no public subdomain or inbound application port.

On Windows 10/11, install supported Docker Desktop with WSL2 and select Linux containers when ready. On Windows Server, run these images in a supported Linux VM/host; Docker Desktop is not supported there. Do not point these Linux images at the Windows-containers engine. Use Compose 2.24.4+ (`!reset` support) and verify `docker compose version` and `docker info`.

Official references: [Windows prerequisites](https://docs.docker.com/desktop/setup/install/windows-install/), [Compose startup order](https://docs.docker.com/compose/how-tos/startup-order/), [network/firewall behaviour](https://docs.docker.com/engine/network/packet-filtering-firewalls/).

## Configure without exposing credentials

### Admin → Bot Health

Only the configured Discord Admin role can open `/admin/health`. The bot rechecks this role before reporting its status or signing in. The page refreshes every minute while visible. The bot checks its saved VRChat session with VRChat and caches that result for up to 30 seconds. If signed out, choose **Log in to VRChat** and enter the bot account's email or authenticator code when prompted. The challenge expires after five minutes and is tied to the admin who started it. Credentials stay on the bot.

CI embeds the Git commit or release tag in each image. For automated Railway deployments, **Last deployed** records when the workflow requested deployment of that revision, separately for each service. Manual redeploys of the same image do not change this timestamp. Local containers and images without matching deployment metadata show **Last started** instead. An unreachable bot cannot report its version or timestamps.

### Dashboard VRChat instances

The dashboard uses the Discord bot's existing VRChat session for the configured Discord server. The bot account must be a member of Virtual Oasis. Keep `VRC_USERNAME` and `VRC_PASSWORD` on the bot. No VRChat credentials or additional database permissions are needed on the web service.

Run `/vrc-login` in the corresponding Discord server to establish or renew the bot session. If prompted, supply the verification code using the command's `otp_code` option. Local and production sessions use separate databases. The feed uses Virtual Oasis (`grp_0e886959-871b-4ce2-bc9f-d84987eba6fe`) and refuses to display a different configured group.

For local testing only (`OASIS_LOCAL_TEST=1`), set `VRC_TEST_GROUP_ID` in `.env.test` and recreate the bot to override the dashboard group without changing calendar publishing. Otherwise local testing uses the Discord server's configured VRChat group, falling back to Virtual Oasis.

The Join button sends the selected group instance to the local VRChat client using `vrchat://launch` with `attach=1`. Browsers can ask for permission to open the app. VRChat checks access to the instance. The bot disables direct links for locations with private nonces or unrecognized parameters.

Allow up to a minute for the bot's cached result to expire, then refresh the panel. An empty list means there are no visible instances. An unavailable feed can indicate a missing session, a group mismatch or an API failure. Check the bot logs for HTTP 401 (renew the bot session), 403 (check group membership) or 429 (the bot backs off for at least five minutes). The count is group members in that instance, not total world occupancy.

### Local test server on this Windows PC

For an existing local database, double-click **Oasis Local.cmd** in the repository root. Press Enter to start Docker Desktop, MySQL, the website and the bot, then open the site. Choose 2, 3 or 4 after code changes to rebuild the website, bot or both. Choose 6 for read-only prerequisite checks and recommended actions, or 7 to stop the stack. Choose 0 to exit. Closing the menu leaves the containers running. The launcher skips migrations and refuses to create a missing database volume.

For direct use, run `./scripts/local.ps1 start` in PowerShell. Other actions are `web`, `bot`, `both`, `status`, `check` and `stop`. The checker runs even without Docker or local settings. It checks local files and formats without printing secrets or validating them against external services. Checks that require an unavailable Docker engine are skipped. Add `-NoBrowser` to skip opening the site.

Docker Desktop is now installed and its Linux engine has been verified. The first run targets the user's test Discord server, not the Oasis production server. Use `compose.local.yaml` with project `oasis-test`, which keeps its database volume separate from production and exposes only `http://localhost:3100` on loopback.

Copy `.env.test.example` to `.env.test` and fill the test application/guild IDs. Map existing roles only; the current test server has an existing `Admin` role and does not have the full community hierarchy. Local test mode permits missing role mappings, but users must still have a configured role. No roles are assigned or created automatically. `OASIS_LOCAL_TEST=1` is accepted only with a loopback APP_URL, enables local HTTP cookies, and cannot be used on a public domain. Production continues to require HTTPS and all five role mappings.

Register `http://localhost:3100/auth/callback` under OAuth2 Redirects in the test Discord application, and put its OAuth2 client secret in `secrets/discord_client_secret`. This is different from the bot token. Keep the value out of chat and Git.

If Discord shows `Invalid OAuth2 redirect_uri`, check the OAuth2 settings of the application whose ID is in `.env.test`. Add the exact callback above and click **Save Changes**. `localhost` and `127.0.0.1`, HTTP and HTTPS, different ports, and a trailing slash are different redirect values. Once saved, restart login from the site's homepage; an old authorization link can have expired state.

If sign-in returns an error, begin again from the configured site origin in the same browser. Server diagnostics report only the login stage and allowlisted error identifiers; do not log authorization URLs, codes, tokens, response bodies or raw provider errors. Error redirects use `APP_URL`, so an internal address such as `0.0.0.0:3000` should never be a user-facing redirect. The callback validates native search parameters from NextRequest's URL wrapper for compatibility with the OAuth library; do not bypass state or PKCE checks to resolve callback errors.

The local Docker stack uses a new database. Existing bot events and cookie balances appear only after restoring the appropriate test database or pointing the test bot at the new database. Do not import production data just to test the interface. Keep the bot profile off until its test guild/channel configuration is checked and any existing test bot process is stopped.

For a fresh local test database, after configuration:

```powershell
$env:ALLOW_DATABASE_MIGRATIONS = '1'
try {
  .\scripts\deploy.ps1 -LocalTest
} finally {
  Remove-Item Env:ALLOW_DATABASE_MIGRATIONS -ErrorAction SilentlyContinue
}
```

Use `-LocalTest -IncludeBot` only after checking the bot configuration and avoiding duplicate instances. Production deployment uses the original commands below with no `-LocalTest` flag.

The current local bot has now been started and its 36 commands registered in the test guild. It shares the website's MySQL database. Test a balance change using `/cookie-give-admin` and check the Cookies page; create and publish a test event with `/create-event` and `/publish-event`, then refresh Calendar. Drafts currently use the original configured default, `general`; use `/setup-event-channels` to select different existing text channels if desired. A fresh deployment needs its guild channel configuration established before creating events. Google Calendar synchronisation is skipped unless both draft and live Google calendar IDs are configured, so local Discord/website tests work independently of that integration.

### Production configuration

1. Copy `.env.production.example` to `.env.production`. This file contains nonsecret settings only.
2. Run `node scripts/setup-secrets.mjs` once. It creates ignored `secrets/` files with random database passwords and a 32-byte encryption key. It refuses to overwrite existing files.
3. Fill the empty Discord bot token, Discord OAuth client secret, VRChat username/password, and Google service-account JSON files locally. The website never receives the bot, VRChat or Google credentials. Google credentials are required only if using that integration.
4. Fill application/guild/role IDs and channel/calendar IDs in `.env.production`. Do not set `isDev` for the production bot. Each of the five community role IDs must be distinct.
5. Set `SITE_ADDRESS=community.<your-domain>`, `APP_URL=https://community.<your-domain>` and an ACME contact email. These must use the actual domain before production sign-in can work. Register exactly `${APP_URL}/auth/callback` in the Discord developer application. OAuth requests `identify guilds.members.read`.
6. Set `RELEASE_TAG` in `.env.production` to the exact published tag, including any leading `v`. Use a new tag for each release.

`node scripts/prepare-deployment.mjs --discover-discord` can prepare missing files, copy existing bot settings from the ignored root `.env`, and identify an unambiguous Oasis guild through read-only Discord requests. It preserves populated settings and does not change remote Discord configuration. Keep Windows ACLs restricted on `secrets/` before copying real credentials. The existing root `.env` is never modified.

The generated database URLs reference `db:3306` and schema `oasisbot`. Keep each URL/password pair consistent. Do not paste real credentials into commands, Git, chat, logs or documentation. On Windows, restrict `secrets/` with NTFS ACLs; POSIX mode bits alone do not protect files there. Back up the secrets securely alongside the operational configuration. Changing the encryption key invalidates access to stored OAuth tokens; perform a deliberate session reset/key rotation.

Compose secrets mount files; they are not an encrypted secrets vault. `.dockerignore` excludes all `.env` files, secrets and service-account files from image builds. The build requires no production credentials. Caddy intentionally has no access log because OAuth callback URLs contain authorization codes.

## Database migration strategy

All eight historical migration files were moved unchanged to `packages/database/prisma/migrations`. New migrations:

- `20261212000000_reconcile_bot_schema`: adds missing reminder/calendar/publication objects only when absent and widens the reminder message field to 500 characters.
- `20261212000100_website_sessions`: introduces the separate website session table.
- `20261212000200_event_types_and_index`: reconciles event enums under strict SQL mode and adds the calendar query index.

The original migrations mix upper/lower-case table references. MySQL is configured with `lower_case_table_names=1` **when the new data directory is initialised**. That setting cannot simply be changed on an existing data directory. Use a logical dump/restore into a fresh compatible instance when moving the current database; do not copy an existing Windows MySQL data directory into the Linux volume.

Before touching production:

1. Take a logical backup of the existing database, including `_prisma_migrations`, using the current server's MySQL tools. Use `mysqldump --result-file=...` to avoid shell redirection/encoding problems on Windows. Keep credentials in a local login path or a protected option file.
2. Restore it to an isolated staging database with the same case setting. Keep production unchanged.
3. Inspect migration status and actual schema. Check existing event values before enum conversion:

   ```sql
   SELECT DISTINCT type FROM Event;
   SELECT DISTINCT subtype FROM Event;
   SELECT @@lower_case_table_names;
   ```

   Expected types: `DISCORD`, `VRCHAT`. Expected subtypes: `CINEMA`, `GAMING`, `WELLNESS`, `ART`, `SOCIAL`. Unexpected data causes the strict enum migration to fail rather than silently convert values.
4. Apply the new migrations to the restored copy, check reminder data and existing event/cookie records, and compare schema using `prisma migrate diff`. If the migration history is missing or differs from the committed files, investigate and baseline/resolve only after comparing the real schema; do not reset the database or mark migrations applied blindly.
5. Verify account grants and perform a restore rehearsal. Only then enable the production migration job.

Fresh replay and data/session/permission tests were performed against a disposable MySQL 8.4 instance. This does not substitute for checking a real production backup.

The MySQL init script creates distinct bot, website and migration accounts. It runs only on an empty volume. The migration account receives schema privileges with grant option so the migration job can assign table-level application grants after tables exist. The website gets SELECT on Event, EventSignUps and CookiesUser and CRUD on WebSession. For member settings it can read and insert the Discord ID and three notification columns on User, and update only those three preferences. It cannot delete users or access personal reminder messages. Existing deployments need the column grant from scripts/migrate.mjs before enabling Settings. The bot gets DML permissions on its own tables and cannot access WebSession; it has no schema-changing privileges. If restoring user accounts separately, reconcile credentials/grants explicitly. These grants assume new service accounts: remove any pre-existing broad grants deliberately before reusing old accounts.

## Railway runtime configuration

Use images built from a release containing these changes. The initial `v1.0.0.0` images require Docker secret files and the Compose hostname. Compose users can keep their existing settings.

Create services named `mysql`, `migrate`, `bot` and `web` in the same new Railway environment. Only expose `web` publicly. Use the image defaults for the three application start commands. Disable sleeping for the bot, keep one bot replica and stop the old bot before the final export and cutover.

| Service | Variables |
| --- | --- |
| Web and bot | Share one `DRAFT_KEY` (64 random hexadecimal characters), `OASIS_GUILD_ID`, `DISCORD_CLIENT_ID` and all five role IDs from the production example. |
| Web | Set `BOT_INTERNAL_URL=http://bot.railway.internal:3210`, `HOSTNAME=0.0.0.0`, `PORT=3000`, HTTPS `APP_URL`, `DISCORD_CLIENT_SECRET` and an independent 64-hex-character `TOKEN_ENCRYPTION_KEY`. Use `/api/health` and register `APP_URL` plus `/auth/callback` in Discord. |
| Bot | Set `DISCORD_TOKEN`, the five default channel IDs, calendar IDs, VRChat credentials and `TZ=Europe/London`. For Google Calendar, set `GOOGLE_CREDENTIALS_JSON` to the complete service account JSON object, preserving JSON newline escapes. Leave `isDev` unset. |
| Migrate | Set `ALLOW_DATABASE_MIGRATIONS=1` for an intentional migration, restart policy Never. Wait for a successful exit before starting the apps. |

Give each application its own `DATABASE_URL` using `mysql://USER:PASSWORD@mysql.railway.internal:3306/oasisbot` with its matching `oasis_web`, `oasis_bot` or `oasis_migrate` account. Initialize MySQL 8.4 with `--lower-case-table-names=1` on a fresh volume at `/var/lib/mysql`. Restore the full backup before running migrations. Railway doesn't run the Compose initialization script, so create those three accounts with separate passwords and grant only the migration account `ALL PRIVILEGES ON oasisbot.* WITH GRANT OPTION` before running the job. The migration job grants the runtime accounts their table permissions.

Store secrets in the deployment platform. Leave file paths unset on Railway. Docker's `DRAFT_KEY_FILE` and `GOOGLE_APPLICATION_CREDENTIALS` take precedence over their inline equivalents. Without an explicit bot URL the web image uses `http://bot:3210`. The health endpoint checks configuration and MySQL. Also test the signed-in Events page and cookie leaderboard to verify private bot connectivity.

## Automatic Railway updates

Push to `main` to run **Verify Oasis**. After the tests and disposable database checks pass, the deploy job compares each Railway service with the code in its running image. It builds the selected images, smoke-tests the web image when selected, pushes them to GHCR as `sha-<full commit hash>`, and updates Railway. No GitHub release is required. Pull requests and other branches cannot deploy.

| Changed inputs | Production services |
| --- | --- |
| `apps/web/` | web |
| `apps/bot/`, bot entrypoint | bot |
| Shared code, database client, root dependencies or Docker build configuration | bot and web |
| Migration SQL or migration script | migrate |
| Prisma schema | migrate, bot and web |
| Tests, documentation or workflow edits alone | none |

The production environment needs a Railway project token saved as the GitHub environment secret `RAILWAY_TOKEN` under `railway-production`. Restrict that environment to the branch `main`. Keep the Railway services named `migrate`, `bot` and `web`, with GHCR pull access configured. Keep automatic image updates off in Railway. The migration service needs `ALLOW_DATABASE_MIGRATIONS=1` and restart policy Never. The web healthcheck must use `/api/health`.

Migrations run before the bot and web. A migration must exit successfully and report completed grants, and the bot must report worker startup. Write backward-compatible migrations because existing instances keep running during the change. Keep current backups. A failed rollout stops at that service. Check the job summary and Railway logs, then retry the latest main workflow or push a fix. Resolve failed Prisma migrations before retrying. Rolling back an app image does not undo a database change.

Only numeric release tags such as `v1.0.0.2` and `sha-<full commit hash>` are recognized as baselines. Keep those commits and tags accessible. Superseded pushes skip deployment and the latest push includes any undeployed changes. To roll back an app, select its previous working image in Railway and revert the offending change on main before the next push.

## Publish images from GitHub

1. Choose a reviewed commit containing `.github/workflows/release.yml`. Check the Verify Oasis results before releasing. The release workflow reruns Verify Oasis on the release commit. All checks must pass before the image publishing job starts.
2. In GitHub, open Releases, draft a new release, choose the target commit and create a Docker-compatible tag such as `v1.0.0`. Publish the release. Published prereleases also trigger the workflow. Saving a draft or pushing a Git tag alone does not.
3. Check **Actions → Publish release images**. The workflow uses the built-in GitHub token with package write access. The organization must allow package creation and the repository must have write access to any existing packages. Verify all three packages are private and linked to the repository.
4. Confirm the successful run lists all three images under `ghcr.io/oasis-of-reason/` with the same release tag. A failed push can leave a partial set. Resolve the issue and rerun for the same commit before deploying.

Publishing does not restart the server. On the deployment host, run `docker login ghcr.io -u YOUR_GITHUB_USERNAME` as the deployment user. At the password prompt enter a dedicated classic personal access token with `read:packages` and access to the private packages. Authorize organization SSO if required. Keep credentials out of Git and use a Docker credential helper.

**Database readiness** — Rehearse the migration on an isolated restore of the production backup before deploying. Verification starts with an empty database, so it cannot detect unexpected values or schema changes in production.

## Release procedure

Keep the old bot stopped during final cutover; reminders and hourly rewards are not safe to run in two bot replicas. A separate test application/guild should be used during staging.

After the staging migration/restore rehearsal and final backup, configure the host and start the new empty MySQL service for restore as required. Copy the logical dump into the container and import it into the `oasisbot` schema using MySQL tools; preserve migration history. A dump produced without `--databases` can be imported into the configured target schema without carrying a source `USE` statement. Do not restore the source server's `mysql` system schema over the new service accounts.

For a fresh installation or an already-prepared/restored target, run from the repository root in PowerShell:

```powershell
# Explicitly enable reviewed migrations for this deployment invocation.
$env:ALLOW_DATABASE_MIGRATIONS = '1'
try {
  docker compose --env-file .env.production -f compose.yaml -f compose.production.yaml --profile bot config --quiet
  docker compose --env-file .env.production -f compose.yaml -f compose.production.yaml --profile bot pull web bot migrate
  docker compose --env-file .env.production -f compose.yaml -f compose.production.yaml up -d --wait db
  docker compose --env-file .env.production -f compose.yaml -f compose.production.yaml up --no-deps --force-recreate --exit-code-from migrate migrate
  # Continue only if every preceding command succeeded.
  docker compose --env-file .env.production -f compose.yaml -f compose.production.yaml --profile bot up -d web bot proxy
} finally {
  Remove-Item Env:ALLOW_DATABASE_MIGRATIONS -ErrorAction SilentlyContinue
}
```

PowerShell does not automatically stop on nonzero native exit codes. Check `$LASTEXITCODE` after each command, or run the checked helper `scripts/deploy.ps1 -IncludeBot` with `ALLOW_DATABASE_MIGRATIONS=1` set for the invocation. Omit the bot profile/service while first bringing up the website if the original bot still runs. The migration job is deliberately blocked by default.

Create DNS records for the chosen hostname and route only required HTTP/HTTPS traffic to the proxy. On a Windows development PC behind a router, public DNS alone does not provide inbound connectivity; configure the eventual host appropriately. Do not expose MySQL, the Node port, Docker API, or Docker socket. Docker-published ports can bypass UFW on Linux: verify reachability from outside the server.

The base Compose file publishes the web port only to `127.0.0.1:3000` for local inspection. The production override removes it and exposes only the proxy's ports. A production build requires HTTPS for login; use `npm run dev` with its separate local config when testing OAuth over localhost HTTP.

## Verification and health

### Routine checks

- The website health endpoint checks configuration and MySQL without returning internal details.
- The bot heartbeat reflects its Discord gateway connection. Compose health status is diagnostic; Docker does not automatically restart a container just because it becomes unhealthy. Restart policies cover process exits. Monitor and alert on persistent unhealthy states.
- Check homepage, Discord consent/callback, member-only access, highest-role display, calendar, cookie balance and logout.
- Confirm drafts/other guilds are absent and website credentials cannot modify event/cookie tables.
- Confirm data survives container recreation and backups restore successfully.
- App containers run as non-root, with read-only filesystems, dropped Linux capabilities, no privilege escalation, bounded memory/CPU and rotating logs. Do not add privileged mode, host filesystem mounts or Docker socket access.

## Backup and recovery

The named MySQL volume holds the data; it is not a backup. Take regular logical dumps with the installed MySQL tools or `mysqldump` inside the db container. Write dumps to a file with `--result-file`, copy them out using `docker compose cp`, encrypt/protect them, and keep an off-server copy. Check exit codes, retention and available disk space. Test restoration on an isolated instance.

Never use `docker compose down -v` on a database whose data you need. Recreating app containers is separate from deleting database volumes. Keep the old server database intact until cutover and restoration are verified.

For application rollback, select the previous release's image tag and recreate only the affected app. Do not blindly reverse database migrations or restore an older backup over newer live data. Schema changes here are additive/compatible apart from the explicit event-enum reconciliation; verify older bot compatibility during staging. Retain the old images until the new release is verified.

Keep Docker, the host OS and application dependencies patched. Base image digests are pinned as of 12 December 2026; update them deliberately and rebuild for later security fixes. `npm audit`/image scans inform release review; a pinned digest does not update itself.

The npm overrides for `@prisma/config` select patched `deepmerge-ts` 8.0.2 and Effect 3.22.1 while retaining Prisma 6.19.3. These address tooling advisories without changing the Prisma database/client major version. Recheck or remove the overrides when upgrading Prisma; validate generation, migrations and schema comparison after updates.

## Automated disposable-database tests

The CI workflow starts MySQL on loopback port 33079 with `lower_case_table_names=1`, replays migrations, verifies no schema drift, and checks data access and sessions. It then builds all three application/migration images and checks the website image starts without bundled credentials. CI execution is pending until this branch is run in GitHub Actions. The three Linux images and live MySQL/migration/website stack were also verified locally after Docker Desktop was installed, including schema consistency, restricted account permissions and bot module loading without logging in.

To run the same database tests locally, create a new **disposable** MySQL instance on a nonstandard loopback port, then:

```powershell
$env:ALLOW_DISPOSABLE_DATABASE_TESTS = '1'
$env:OASIS_TEST_DATABASE_URL = 'mysql://root:test-only@127.0.0.1:33079/oasisbot'
npm run test:database
```

The setup script refuses normal port 3306 and a nonempty database. The sample password is only for an isolated test instance, never production. `npm test` alone runs unit tests and skips the opt-in database integration cases. No test loads the root `.env` as an implicit database target.

## Event Hosting

The website calls the bot over the private Compose network at http://bot:3210/drafts. Do not publish this port. Both containers mount the same random 32-byte hex key from `secrets/draft_key`. New installs generate it with setup-secrets. For existing installs create only this missing file with `node -e "require('fs').writeFileSync('secrets/draft_key',require('crypto').randomBytes(32).toString('hex'),{flag:'wx',mode:384})"` before recreating both services. Keep the key private. The bot needs the same guild and host, guide, moderator and admin role IDs as the website and the configured Discord drafting channel. The website never receives the Discord bot token. No schema migration is needed for this feature.

My Events uses the same private draft service for editing and publishing. Keep one active bot process per guild so Discord and website requests share the same in-process event lock. The configured bot needs access to the draft threads, publishing channels and calendar messages. The website reads only the current host’s events and delegates mutations to the bot. Publishing posts to Discord. Separate VRChat publishing remains in Discord.
