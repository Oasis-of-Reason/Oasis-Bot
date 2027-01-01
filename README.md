# Oasis

The Oasis Discord bot and community website, sharing the existing MySQL database through Prisma.

- `apps/bot`: Discord commands, events, reminders and integrations.
- `apps/web`: Next.js website with Discord login, community calendar and personal cookie balance.
- `packages/database`: Prisma schema, preserved migration history and server-side queries.
- `packages/shared`: role precedence, event timing and presentation types.
- `deploy` and `compose*.yaml`: Linux container builds, private MySQL and HTTPS proxy.
- `memory/website-plan.md`: requirements, decisions, security considerations and implementation status.

## Public calendar for VRChat

`GET /api/public/calendar` returns JSON without login or an API key. The feed includes up to 500 ongoing and upcoming published events across all categories, ordered by start time. Responses are cached for up to 30 seconds. The member calendar at `/api/calendar` still requires login.

Use `https://community.virtual-oasis.co.uk/api/public/calendar` with `VRCStringDownloader.LoadUrl` and parse the result with `VRCJson.TryDeserializeFromJson`. The root object contains `updatedAt` (UTC) and an `events` array. Each event includes:

- `id`, `title`, `type`, `subtype`, `activity`, `platforms`, `requirements`, `signupCount` and `capacity`.
- `startTime` in ISO 8601 UTC, `startUnix` and `endUnix` in Unix seconds, and `lengthMinutes`. An unknown duration has no end timestamp. Use plain text for host-supplied titles and activities.

The community domain requires **Allow Untrusted URLs** under [VRChat's string loading rules](https://creators.vrchat.com/worlds/udon/string-loading/). For local testing, open [the local JSON feed](http://localhost:3100/api/public/calendar).

## Local development on Windows

Use Node.js 22.12+ (22 or 24 LTS) and npm. Docker is optional for editing and running the website directly; a local/test MySQL instance is needed for authenticated pages.

```powershell
npm ci
npm run build:packages
Copy-Item apps/web/.env.example apps/web/.env.local
# Fill apps/web/.env.local with a separate test Discord app/guild and database.
npm run dev
```

The homepage works before Discord is configured. A login attempt shows a clear setup notice until the required settings are present. The application deliberately has no demo-login or authentication-bypass mode.

Register `http://localhost:3000/auth/callback` in the test Discord application. Production uses `https://community.<your-domain>/auth/callback`. The domain has not yet been chosen; `community` is the proposed subdomain. The website requires one of the configured Oasis roles and displays the highest: Member, Event Host, Community Guide, Moderator, Admin.

The root `.env` supplied for the original bot remains ignored and unchanged. Next.js uses `apps/web/.env.local` instead. To run the bot with a **test** token and guild, use `npm run dev:bot`; do not start a second instance with the production token.

## Verification

```powershell
npm run build
npm run typecheck
npm test
npm run check:bot
npm run check:deploy    # Requires Docker Compose CLI, no running engine needed
```

`npm test` runs unit/security tests; database integration tests skip unless explicitly configured. For a new disposable MySQL instance on a nonstandard loopback port, see [deployment and test instructions](docs/DEPLOYMENT.md). The GitHub Actions workflow tests migrations, database permissions, sessions and container builds without production credentials.

## Deployment

Use Docker Compose with Linux containers. Windows 10/11 development can use Docker Desktop with WSL2. Docker Desktop does not support Windows Server; use a supported Linux VM/host for these Linux images if that is the eventual server OS.

Read [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) before deployment or importing data. It covers secrets, role IDs, HTTPS, migration review, backups, restore and rollback. Docker Desktop and the local test-server website/database stack have now been verified at http://localhost:3100. Production cutover has not been performed.
