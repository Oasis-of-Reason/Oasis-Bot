# Oasis website and container deployment plan

Last updated: 23 December 2026

## Purpose and current status

On 23 December 2026 the dashboard calendar became My Signups. It includes active published events the user signed up for, hosts or co-hosts, with one row per event. The web account needs SELECT on CohostsOnEvent.eventId and userId, included in scripts/migrate.mjs and applied to the test database. The separate My Events hosting menu still manages owned events. My cookies shows a personal rank and a top 10 leaderboard using the same bot helper as /cookie-leaderboard. Ties use ascending Discord user ID. The private bot endpoint only returns display labels, counts and a flag for the current member.

On 23 December 2026 Calendar and Dashboard gained a shared event details dialog. Members can sign up, join the waiting list or withdraw. The website uses the signed-in identity and calls the bot over its private authenticated service. The bot checks server membership, thread access and event availability. Discord and the website share attendance logic, reminder defaults, thread membership and message refreshes. Attendees are ordered by signup time and row ID. Zero capacity means unlimited places. Hosts and co-hosts do not need to sign up. No additional web database grants are needed.

On 23 December 2026 the event form gained co-host search and removal. The bot looks up names, nicknames, usernames, mentions or IDs, checks the primary host and the 25-person limit, saves the list with the event and invites new co-hosts to applicable threads. Removal leaves Discord thread membership intact like the bot command. Existing co-hosts are preserved when the list is unchanged. Discord edits now update the event version.

The cookies page chooses one of 20 Shion lines per page render. Community buttons use local Discord and VRChat SVGs, with the VRChat mark from Simple Icons. Only the VRChat community link appears on the dashboard. The homepage retains both. Event links to Discord still work.

On 23 December 2026 the Event Hosting menu order became Create New Event, My Events, Guide. My Events supports duplicating an owned draft or published event into a new draft, optionally changing title and local start time. It excludes signups and cohosts. Website deletion requires a current Moderator or Admin role for both states, matching the implemented slash command check, plus ownership, the event version and explicit confirmation. The bot removes event data, attached Discord threads and announcement replies, then refreshes published calendars. A cleanup warning indicates that some Discord items may remain. Only disposable MySQL and simulated Discord data were used to exercise destructive operations.

On 23 December 2026 My Events was added under Event Hosting. It lists drafts and published events where the signed-in Discord user is the primary host for the configured guild. Dashboard still lists signups. Editing uses the event form and preserves the current poster unless replaced. Publishing requires confirmation, posts through the bot to Discord and updates the calendar. It does not trigger the separate VRChat publish command. Website and bot validate ownership, and the bot rechecks roles and rejects stale edits. Publication and editing were tested against disposable MySQL and simulated Discord channels. No live announcements were sent.

On 23 December 2026 the member Settings page gained the three personal preferences from the 36 slash command files. The settings apply across the bot by Discord ID, including personal reminders. Zero minutes disables advance reminders. As of 23 December 2026, start-time DMs are optional and independent of event cookies. The bot commits the unique START record and cookie increment together before attempting any DM. START now marks processing, including muted users and failed DMs. A failed start DM is not retried. Hosts earn 2 plus the signup count and other recipients earn 1. Settings is the rightmost navigation item, after the hosting guide on wide screens. The worker now loads preferences for hosts and cohosts without signups. The web database account can select and insert the four User columns and update only the three preference columns. The settings endpoint checks origin, session and fields. The new grant is in scripts/migrate.mjs and was applied to the test database. Personal reminder messages remain private to the bot.

The Event Hosting dropdown contains Guide (https://docs.virtual-oasis.co.uk/event-hosting/) and Create New Event (/events/new) plus My Events (/events) for Event Host, Community Guide, Moderator and Admin only. On 23 December 2026 the website and slash command began using the same bot draft helper. The website uses local date and time, including repeated or skipped times, a 60-minute default length and an optional 8 MB poster. Submission creates an unpublished Discord draft. Both services share secrets/draft_key for the private draft service on port 3210. Keep that port unpublished. Admin is the only hosting tier currently present on the test server. Verified the live form and simulated Discord creation in disposable MySQL without posting a live draft. The external documentation site manages its own access.

On 23 December 2026 the shared layout gained a top-right login button for visitors, the member account header for signed-in users, a central panel and the same dated footer on all pages. Successful Discord login and signed-in visits to / lead to /dashboard. The dashboard shares the homepage community links and displays published active events with an EventSignUps record for the current session user. InterestedSignUps are excluded. The Calendar tab still shows all active community events. Only the test web container was redeployed.

Deployment warning recorded on 23 December 2026. The 11 migration folders in this checkout lack migration.sql files. Restore the original migration history before relying on a fresh migration deployment. The dashboard requires no schema changes.

Community links (23 December 2026): added VRChat group and Discord server buttons below the existing vertically stacked homepage buttons. They use the exact URLs supplied by the user: `https://vrchat.com/home/group/grp_0e886959-871b-4ce2-bc9f-d84987eba6fe/settings/roles` and `https://discord.gg/virtual-oasis`. Both open in a new tab with `noopener noreferrer`.

Homepage refinements (23 December 2026): stack Log in with Discord and Find out more vertically. Added a thin dark footer with only a last-updated date aligned to the right, initially 23 December 2026. This is the site's actual update date, not the visitor's current date; update it when making future website changes. The footer is shorter than the top banner and sits below the central panel without covering content.

Rebuilt and deployed this refinement to the existing test website; TypeScript and production Docker build passed, and the live homepage date/controls and service health were verified.

Latest homepage design (23 December 2026): the site name is **Virtual Oasis**, including the shared brand, homepage heading, browser titles, member footer and user-facing references. The top banner uses a darker solid background across its full width. Added a solid central homepage content panel (maximum 1100px) beneath the banner, with side gutters reserved for a future background image. A background added to `.landing-body` will show around the opaque `.landing-content` panel. No image has been selected or added yet; the user will supply it in `apps/web/public/images`.

This combined design update was rebuilt and deployed to `oasis-web:local-test`. TypeScript and the production container build passed; live HTTP checks confirmed Virtual Oasis branding, the new panel/banner markup, working navigation and a healthy service.

Homepage preference (23 December 2026): removed the entire darker lower About section and footer. The homepage ends after its main login/Find out more area and fills the viewport with one background. About content now lives at `/about`, linked from Find out more and the About header link, to retain the requested button functionality.

Rebuilt/deployed the web image in the existing public-test stack; TypeScript and Docker build passed. Live HTTP verification confirmed the absence of the lower section/footer, the retained login button, the working `/about` page, and a healthy service.

Latest visual preference (16 December 2026): remove decorative imagery. Removed the homepage landscape and image overlays, the decorative logo symbol, About illustrations, large cookie illustration/orbits/sparkles, and decorative empty/error-state artwork. Keep plain backgrounds and functional interface icons/account information. This supersedes the earlier request to retain the homepage background artwork.

The updated web image was built and deployed in the existing public-test configuration. Web TypeScript and production Docker build passed; live HTTP checks confirmed the homepage/buttons, healthy service, removed artwork references, and 404 for the old SVG asset. The optional static public directory is retained with `.gitkeep` for Docker builds. No database migrations were required.

Latest user direction (13 December 2026): keep hosting on their own Windows server; do not move to Railway or Coolify. Removed the promotional slogans/taglines from the website, including the logo caption, homepage hero/about/footer copy, member-page headings/footer, calendar loading/empty states, cookies afterword, error pages and default page title. Use plain functional copy for future additions. The homepage retains the background, Oasis heading, Discord login and Find out more buttons.

Rebuilt and deployed `oasis-web:local-test` in the existing public-test configuration; the website is healthy. Docker Desktop was stopped at the start of this task and was started through its CLI. The bot and database resumed under their existing restart policies. Web TypeScript and Docker production build passed. Updated the existing CI homepage smoke check to look for the functional Discord login button instead of a removed slogan. No new tests or database migrations were needed for this copy change.

This file preserves the website planning discussion and the findings from inspecting the existing bot. Read it before continuing this work.

The user initially requested a plan for review, then explicitly authorised implementation with "ok do it". The first implementation is now in the working tree. Production deployment and changes to the original database have not been performed.

### Implementation status (12 December 2026)

Current deployment state (supersedes earlier "Docker unavailable" notes below):

**Public test sharing (latest state, 12 December 2026):** The user installed ngrok, configured its agent token, and explicitly authorised the remaining setup. The existing `oasis-test` website is now configured for **https://banter-favoring-perpetual.ngrok-free.dev** through ngrok; its Docker port remains bound only to `127.0.0.1:3100`. Bot and MySQL remain running and healthy, and the original database was not touched. The prior localhost-only settings below describe the earlier stage.

- Added `OASIS_PUBLIC_TEST=1`: partial test-guild role mappings are allowed, but a public HTTPS origin is mandatory, local HTTP mode cannot be enabled simultaneously, and production `__Host-` Secure/HttpOnly cookies remain enabled. Normal production still requires all five roles. Authentication and guild/role checks are unchanged.
- `compose.public-test.yaml` is applied after `compose.local.yaml` with both `.env.test` and ignored `.env.public-test`. It changes only the website's origin/test mode/member role. Use the public Compose commands in `docs/DEPLOYMENT.md`; the local deployment helper would restore localhost configuration.
- Created the test guild's **Website Tester** role (`1581359070047248416`) with zero additional Discord permissions and mapped it to website Member access. It has not been assigned to anyone. The user should assign it to people they want testing; existing mapped Admin access still works. Testers must join the test guild. Do not grant Admin merely for website access.
- Used the already signed-in Discord Developer Portal to add and save **https://banter-favoring-perpetual.ngrok-free.dev/auth/callback** for application `1421447267641983106` (Test oasis). Retained the original localhost redirect. No secrets were reset or displayed.
- `scripts/test-tunnel.ps1` starts ngrok hidden using the existing host token configuration, with request inspection disabled. It validates the local application's OAuth redirect and secure cookie settings before opening access. Process PID/start time and operational logs live under ignored `.tools/`. Run it again to resume sharing after restart; `-Stop` stops the owned tunnel. Start/stop and duplicate-start handling were verified. The Store execution alias was inaccessible from automation, so the script resolves the installed package executable.
- Built and deployed only the website using `up --no-deps --wait web`; no migration or bot restart was needed. Verification: 18 unit tests passed, two opt-in database tests skipped, web TypeScript and production image build passed, production/local/public Compose checks passed, and 159 source-visible files passed the secret-copy scanner. Public HTTP checks confirmed homepage/health 200, unauthenticated calendar redirect, calendar/cookies API 401, Discord login redirect with the public callback and Secure/HttpOnly/SameSite=Lax host-only cookie, and callback errors returning to the public origin. A fresh real user sign-in on the public hostname remains a user check; real localhost OAuth was verified previously.
- Keep the PC awake and Docker/ngrok running. Free ngrok may show a visitor notice. No router port forwarding, MySQL exposure or Docker API exposure was introduced. Stop the tunnel before reverting to local HTTP mode. Production domain and backup/cutover work remain separate.

OAuth redirect issue resolved: the user initially reported **Invalid OAuth2 redirect_uri** because the redirect and secret were configured for the wrong bot. They corrected the application and updated the secret. Read-only Discord API verification now confirms application `1421447267641983106` ("Test oasis") matches `.env.test` and has `http://localhost:3100/auth/callback` registered. The website container was restarted to remount/read the updated secret. Start a fresh login from the homepage rather than reusing the old authorization URL. Browser authentication remains handed to the user until they return control; actual consent and callback verification are still pending.

Latest callback fix: the next real login failed and incorrectly redirected to `http://0.0.0.0:3000/?notice=login-failed`. Two code defects were fixed and deployed: (1) `NextRequest.nextUrl` is a `NextURL`, not a native URL, so oauth4webapi rejected it before token exchange; validation now receives its native `searchParams`. A regression test uses an actual `NextRequest`. (2) all login/error redirects now use validated `APP_URL` through `getPublicOrigin`, never the container request origin. Added bounded flow validation, a friendly expired-login notice, and sanitized stage/error-code diagnostics that never log authorization codes, tokens, response bodies or raw error messages. The rebuilt Docker website is healthy. A controlled deliberately invalid-code request now reaches Discord and returns the expected `invalid_grant` while redirecting to localhost; this diagnostic request is not a real user-login failure. Seventeen unit tests pass (the two database integration cases are opt-in and were not rerun for this web-only change). The user has been asked to retry a fresh real login; result pending.

Real login verification **completed successfully** after that fix: the user reported "Calendar opened". Browser verification confirmed the live calendar, account display name **Lazi**, highest mapped role **Admin**, and the cookies page showing **0** from the fresh test database. Returned to the calendar and left the authenticated tab open. The Docker website/database remain running. The earlier manual-authentication handoff is complete; no further login action is pending. Future work is test data/bot configuration or restoring the appropriate test database, not another OAuth setup round.

The user subsequently asked whether the bot was running so they could test. It has now been configured and started as **`oasis-test-bot-1`**, image **`oasis-bot:local-test`**, using the same MySQL database as the website. No other local bot process was found. Existing channel IDs from the supplied `.env` were verified against the selected test guild before copying nonsecret defaults into `.env.test`; `isDev` is set to that test guild to limit command registration. Added the existing unambiguous `publish-media` channel to the new test database configuration and ensured the empty guild cookie ledger exists, preserving any existing records. Drafts currently use **#general**, as specified by the original defaults. Bot logged in as **test oasis bot#2172**, deployed all **36 commands** to the test guild, restored zero existing event collectors/threads, and started the reminder/hourly workers. Google Calendar startup/hourly sync now skips cleanly when test draft/live calendar IDs are absent; production sync still runs when both IDs are configured. No events or cookie balances were invented or sent as test messages by the agent. User can test `/cookie-give-admin`, `/cookie-check`, `/create-event` and `/publish-event`, then refresh the website.

- The user installed Docker Desktop, restarted Windows, and authorised continuing. Windows 11 Pro and the Docker Linux engine were verified (Engine 29.10.1, Compose 5.8.1).
- The user explicitly chose the test Discord server for the first run. The supplied token exposes only "Lazulion's server". The website maps its existing, exactly named `Admin` role; absent community roles remain unmapped. No Discord roles or permissions were changed.
- Prepared ignored `.env.production`, `.env.test`, and `secrets/`, reusing supplied bot settings without changing the root `.env`. Restricted the Windows secrets directory ACL to the user, SYSTEM and local administrators. Credential values must never be written into this memory file. Google credential files are ignored at any source-tree depth.
- All three Linux images built successfully. The bot image smoke test loaded all 36 commands and four event handlers as UID 1000 with networking disabled; no bot login occurred.
- An isolated `oasis-container-check` stack successfully initialised MySQL, applied all eleven migrations, matched the Prisma schema exactly and enforced website read-only cookie permissions. The verification stack was then stopped/removed, retaining its test volume.
- The real local test stack is **`oasis-test`**, using `compose.yaml` plus **`compose.local.yaml`**, settings **`.env.test`**, and images `oasis-web:local-test` / `oasis-migrate:local-test`. Website and MySQL containers are healthy; migration job completed successfully. The website is available at **http://localhost:3100** and is published only on 127.0.0.1. MySQL is not published.
- `OASIS_LOCAL_TEST=1` permits HTTP cookies and partial role mappings only for a loopback APP_URL. Production still requires HTTPS and all five role IDs. This is configuration for real authentication on localhost, not a demo-login bypass. The additional local-mode unit test passes.
- The user confirmed they filled `secrets/discord_client_secret` and registered **http://localhost:3100/auth/callback** in the test Discord application. The site reaches Discord's actual login page. Real user sign-in/consent is the remaining interactive verification step; do not complete consent on the user's behalf.
- A read-only check could not reach the original `.env` database from this PC/container. It was not changed or restored. The current test database is new, so its calendar is empty and user cookie balances default to zero until appropriate test data is restored or the test bot is configured against it.
- The optional bot container has **not** been started. Its current test-guild/channel configuration and avoidance of duplicate bot instances must be checked first. No test-server messages were sent by the agent.
- `scripts/deploy.ps1 -LocalTest` targets the local project without a public proxy. The production path remains the default, and migration execution remains explicitly gated. The domain is still undecided for the later production deployment.

After the user completes Discord login, verify the callback, actual account name/role, calendar/cookies pages and logout through the live site. Keep the Docker test deployment running for the user. If the browser is awaiting manual authentication, respect takeover and do not operate it until the user returns control.

- Created npm workspaces for `apps/bot`, `apps/web`, `packages/database`, and `packages/shared`.
- Implemented the Next.js homepage with an original SVG background, Discord OAuth (state and S256 PKCE through oauth4webapi), encrypted server-side sessions, member/role checks, calendar, cookies page, account header, and logout. Membership is restricted to the configured community roles as proposed; no public-calendar or guest-account feature was added.
- The bot and website share active-event timing rules. Calendar queries include long-running ongoing events. Bot Prisma clients now share one connection pool.
- Removed bot token logging, moved Google credential loading to runtime, switched logs to stdout, added graceful shutdown and gateway heartbeat, and verified dynamic command/event loading.
- Preserved the original migrations unchanged and added three migrations for missing schema items, website sessions, strict event enums and a calendar query index.
- Added Dockerfiles, Compose configuration, separate secrets/accounts, private MySQL, a Caddy HTTPS proxy, resource limits, read-only non-root application containers, and migration gating. Official base images are pinned to digests resolved on 12 December 2026.
- Added tests, a Compose security validator, an isolated database test runner, GitHub Actions verification, and `docs/DEPLOYMENT.md` with setup, backup, restore and cutover instructions.
- Local verification includes TypeScript/build checks, 15 unit/integration tests, migration replay/schema comparison on disposable MySQL, website database-permission checks, and browser verification of homepage, calendar filters, mobile layout, cookie balance, logout and protected-route redirects. Browser QA used sample events and an expiring fixture session solely in the disposable database; the application contains no demo-login bypass.
- At initial implementation the PC had no Docker engine; this was subsequently resolved and the images/live local stack were tested as recorded above. GitHub Actions execution is still pending.
- Initial OAuth tests used mocks and fixture sessions; local test-server credentials/callback are now configured, with real sign-in/consent pending as recorded above. Production settings and domain remain separate future work.
- The packaged production server was also exercised with a module-resolution guard that rejects dependencies outside the package. It passed checks for CSP nonces (no production eval), secure OAuth cookies, protected APIs, current-user-only balance lookup, logout CSRF rejection and session invalidation.
- Dependency advisories were addressed with compatible upgrades and targeted Prisma tooling overrides; `npm audit` reported zero known vulnerabilities after the changes. All eleven migrations replayed on a fresh disposable instance with no schema difference. The deployment helper's command sequencing was checked with a mocked Docker command.
- The user clarified the current machine is a Windows development PC, Docker is not installed, and installation can happen on the deployment server later. The actual domain is undecided; use the proposed `community.<your-domain>` hostname. For Windows 10/11 use Linux containers via Docker Desktop/WSL2; if the eventual server is Windows Server, use a supported Linux VM/host.

See `README.md` and `docs/DEPLOYMENT.md` for current commands and operations. The planning material below is retained as decision history; references to old `src/` and `prisma/` locations describe the original checkout and now live under `apps/bot/src/` and `packages/database/prisma/`.

The repository was inspected on branch `main` at commit `045a94d`. The working tree was initially clean. The local repository is `C:\Dev\Oasis\OasisBot\Oasis-Bot`.

## Confirmed user requirements

- The public homepage has a background and two buttons: **Log in with Discord** and **Find out more**.
- Login uses Discord OAuth2.
- After login, the default page is the active calendar, read from the same database as the bot and presented similarly to the bot's calendar.
- A second authenticated page displays the logged-in user's cookie balance from the existing database.
- Authenticated pages have navigation at the top.
- The top-right account area shows the logged-in user's name and highest recognised community role.
- Role precedence, from lowest to highest: **Member, Event Host, Community Guide, Moderator, Admin**.
- These pages are sufficient for the first release.
- The bot and database currently run on the same server. Plan to host the website there as well.
- The user added a local `.env` file for inspection.
- After discussing PM2, systemd, and Podman alternatives, the user explicitly chose to proceed with **containers now**. Do not revert to a PM2-first recommendation unless the user changes direction.

## Recommended architecture

The proposal is **one repository**, with separate applications and Docker containers, plus one shared MySQL database. This was recommended in the discussion; a repository restructure has not yet been implemented.

```text
oasis/
  apps/
    bot/                 Existing Discord bot
    web/                 Website and server-side endpoints
  packages/
    database/            Shared Prisma schema, migrations and client
    shared/              Shared role ranking, calendar rules and types
  deploy/                Dockerfiles and HTTPS proxy configuration
  compose.yaml
  compose.production.yaml
  package.json           npm workspaces
  memory/
    website-plan.md
```

Repository boundaries and runtime boundaries are separate decisions. One repository allows coordinated schema, bot, and website changes, while separate images let each application be deployed independently. Three repositories are unnecessary for this first release. Reconsider separate repositories if ownership, access requirements, or release cycles diverge.

The database package contains schema and access code, not live database files. MySQL runs as its own service with persistent storage.

Implemented website framework: **Next.js with TypeScript**, including the frontend, OAuth callbacks, and server-side data access in one website application/container, following approval to implement the plan. No separate API container is needed for the initial scope.

```text
Browser --HTTPS--> Reverse proxy --> Website server --> MySQL
                                      |
                                      +--> Discord OAuth/member API

Discord bot -----------------------------------------> MySQL
     |
     +--> Discord, Google Calendar and VRChat integrations
```

The website reads MySQL through server-side Prisma code. Browser code must not receive database credentials, bot credentials, or unrestricted database records. The website should not depend on a running bot process to display stored events or cookies.

## First-release page plan

| Route/area | Behaviour |
| --- | --- |
| `/` | Public homepage, background, Discord login button, Find out more button |
| Homepage information section | Proposed destination of Find out more; avoids an additional page in the first pass |
| `/calendar` | Default post-login destination; active/upcoming published events |
| `/cookies` | Authenticated user's current cookie balance |
| Authenticated header | Calendar and Cookies links; account information on the right; logout |

Suggested account display: avatar, name, highest recognised role. Prefer guild nickname, then Discord global display name, then username.

Use the requested explicit role ranking, not Discord role position. Configure the real Discord role IDs. The current bot checks role names and calls the lowest recognised role `Members`; the website can display `Member`.

Event editing, signup actions, cookie transfers, leaderboards, draft management, and administration are outside the requested first pass. Link calendar entries to existing Discord threads/messages where available.

## Authentication and authorisation proposal

1. Start a Discord OAuth authorization-code flow using a maintained integration.
2. Validate `state` and use PKCE as supported by the chosen integration and Discord.
3. Exchange the authorization code on the website server.
4. Request `identify` and `guilds.members.read` for identity and membership in the configured Oasis guild.
5. Resolve the highest recognised role from the returned role IDs.
6. Establish a website session and redirect to `/calendar`.

Discord's current-user guild-member endpoint allows membership/role lookup using the user's OAuth token. The website therefore does not need the Discord bot token.

Implemented default access policy: Oasis members with at least one configured community role, as proposed in the approved plan. The user did not separately answer the earlier membership-policy question; this assumption was stated when implementation began. A guild member with no eligible configured role is denied rather than silently assigned Member. Users outside the allowed membership receive a clear explanation. Revise only if the user requests a different policy.

Use secure, HTTP-only session cookies, server-side session storage, encrypted server-side Discord tokens, expiry, refresh handling, and logout invalidation. Periodically recheck membership and roles with a bounded cache. Enforce access on every protected server operation, not only in navigation. Treat failed membership checks conservatively rather than granting access.

Configure the target guild on the server. Derive the cookie lookup's user ID from the authenticated session rather than accepting an arbitrary browser-supplied user ID.

## Existing bot: verified findings

### Runtime and database

- Node.js/TypeScript bot using Discord.js 14 and Prisma 6 dependency declarations.
- MySQL datasource in `prisma/schema.prisma`.
- Prisma binary targets include `native` and `debian-openssl-3.0.x`.
- Existing scripts include development startup, a `tsup` build, and PM2 deployment commands in `package.json`.
- Both `package-lock.json` and `yarn.lock` are committed. Recommendation: standardise on npm and a single lockfile when introducing workspaces.
- No Dockerfile or Compose configuration was found.
- No test script was found in `package.json`; do not describe the current bot as covered by automated tests.
- Many files construct their own `PrismaClient` (30 occurrences found). Consolidating instances is worth reviewing for connection-pool usage; avoid an unrelated large refactor.

### Calendar

Relevant files:

- `src/helpers/refreshPublishedCalender.ts`
- `src/helpers/buildCalenderEmbed.ts`
- `src/commands/calender.ts`
- `prisma/schema.prisma`, especially `Event` and the signup/cohost models

Existing published calendars:

- Filter by guild and `published: true`.
- Sort by start time.
- Use a two-hour start-time lookback.
- Have Discord, VRChat, Cinema/media, and combined views.
- Group entries by week and day, with a separate ongoing section.
- Display time, platform/subtype markers, newly published indicators, linked titles, relative time, and signup/capacity counts.
- Link to published Discord threads or messages.

The slash command differs from the public/published calendar: users with host-level roles can see drafts, and that branch limits results to 15. Do not accidentally copy draft visibility into the website.

Proposed website behaviour:

- Show published events only for the first pass, including for staff.
- Use a similar agenda layout, with ongoing events first and week/day groupings.
- Display browser-local time with a visible timezone.
- Refresh on page focus and approximately every minute while visible.
- Show useful empty, loading, and error states.
- Select only fields needed by the website; do not return complete Prisma records indiscriminately.

The two-hour lookback can omit an event that started earlier but is still running. Recommended definition of active: future events plus started events whose recorded duration has not ended. **Agree this rule before implementation**, including handling unknown durations, and align shared bot/website behaviour through deliberate, tested changes. The existing grouping uses process-local dates, so timezone and daylight-saving behaviour need explicit treatment.

### Cookies

- Balance is stored in `CookiesUser.cookies`.
- Records are identified by the unique `(guildId, userId)` pair, not just user ID.
- `src/commands/CookieCheck.ts` reads this pair and displays zero if no record exists.
- The website should reproduce that read behaviour without creating a record merely because someone views the page.
- Preserve the actual stored balance; do not invent recalculations or clamp values.

### Roles

- `src/helpers/securityHelpers.ts` contains role checks.
- Current recognised role names are `Members`, `Event Host`, `Community Guide`, `Moderator`, and `Admin`.
- Roles and profile names are not maintained as a website identity directory in the existing database.
- Use Discord membership as the source for the website's account display and access checks.

## Container and deployment plan

Target services:

| Service | Purpose |
| --- | --- |
| `web` | Website, OAuth callbacks and protected server endpoints |
| `bot` | Existing bot and its in-process background workers |
| `db` | MySQL with persistent storage |
| `proxy` | Public HTTPS entry point |
| `migrate` | One-off job applying reviewed Prisma migrations |

The final target is a fully containerised application on the existing server. During development and transition, the applications may connect to the existing host MySQL. Move production data through a tested backup-and-restore process; do not replace the live database with an empty container.

For a Compose-hosted database, startup order should be: **database healthy -> migration job succeeds -> applications start**. Readiness checks do not replace runtime reconnection/retry handling.

Application database addresses must suit their runtime: `localhost` inside a normal container refers to that container. Use an explicitly configured host connection while MySQL remains on the server host, or the Compose service name `db` once MySQL is containerised. Keep database access private.

Production requirements:

- Independently buildable bot and website images.
- Reproducible dependency installation, pinned compatible runtime/database versions, and versioned image tags.
- Linux image compatibility with generated Prisma binaries; do not combine an unplanned Prisma major upgrade with the restructure.
- Application code baked into images, with secrets provided at runtime.
- Separate service configuration and least-privilege credentials.
- Only the HTTPS proxy exposed publicly; no public MySQL port.
- MySQL persistent storage and backups outside the container, preferably off-server, with restoration tested.
- Automatic process recovery, useful logs with retention/rotation, graceful shutdown, and readiness checks.
- A documented release procedure and rollback to prior application image tags.
- Backward-compatible schema changes where possible; rolling back an image does not automatically reverse a database migration.
- One reviewed migration run per deployment using `prisma migrate deploy`; no production `migrate dev`, reset, or blind schema push.
- One bot instance. Stop the existing bot process before starting its replacement container.

Recommended database permissions: the bot retains the permissions it needs; the website can read the required event/signup/cookie data and write only its session/authentication tables. Use separate migration credentials for schema changes.

## Issues to resolve before production migration

1. **Schema and migration history appear incomplete.** `UserSelfReminder` exists in the schema but no creation migration was found. Other current fields, such as calendar media configuration and some event publication/Google fields, also lack matching entries in the searched migration history. Compare schema, committed migrations, and an actual restored production backup. Do not assume production is wrong or rewrite already-applied migration files casually.
2. **MySQL table-name casing differs across migration statements.** Initial migrations create tables such as `Event` and `GuildConfig`, while later migrations alter `event` and `guildconfig`. A fresh Linux MySQL instance can behave differently from Windows. Confirm the current MySQL version and `lower_case_table_names`, select a compatible initialisation/baseline strategy, and test fresh deployment and restored data.
3. **Production module loading needs verification.** `src/index.ts` discovers command and event modules dynamically from directories. The build script targets `src/index.ts` with `tsup`. Ensure all required compiled files are present and loaded in the image; this is a source-level concern, not a demonstrated runtime failure.
4. **Google service-account credentials are imported at build/source level.** `src/helpers/googleCalendarService.ts` imports an ignored `src/utils/googleBotCalendar.json`, absent from the clean clone. Change to runtime credential loading or a mounted secret before producing a portable image.
5. **The bot logs its token.** `src/config.ts` prints `DISCORD_TOKEN`. Remove secret logging before running with real credentials. No token value is recorded here.
6. **Workers run inside the bot process.** `src/events/ready.ts` starts reminder and hourly workers; multiple bot replicas or overlapping PM2/container instances risk duplicate reminders, cookie rewards, or integrations.
7. **Timezone behaviour is implicit.** Calendar grouping and hourly cookie night-time checks use the process timezone. Explicitly select the intended community timezone for bot behaviour and test local-time presentation in the website.

## Docker security risks and planned protections

The user explicitly asked to preserve the security discussion. Docker remains the recommended deployment approach. These are planned protections, not changes already implemented or evidence that the production server has been audited.

### Network exposure

- Keep MySQL on the private container network, with no publicly published database port.
- Publish only the reverse proxy's required web ports for application traffic. The bot needs no public inbound application port, and the website server should be reached through the proxy.
- On Linux, Docker-published ports can bypass UFW filtering. Verify actual external reachability rather than assuming the host firewall blocks a published port.
- Limit network connectivity to what each service needs; the bot and website still require outbound access to their relevant external APIs.

### Docker administration and container privileges

- Control of a normal rootful Docker daemon can effectively grant control of the host. Restrict Docker administration to trusted accounts and keep its management API private.
- Do not mount the Docker socket into the bot or website.
- Run application processes as non-root users. Avoid privileged containers, unnecessary Linux capabilities, broad host-directory mounts, and host networking unless a concrete requirement justifies them.
- Keep the default security protections enabled. Consider rootless Docker where compatible with the eventual server environment; the server OS is not yet confirmed.
- Containers provide useful isolation, but share their runtime host's kernel and are not an absolute boundary against host compromise. Patch the host OS and Docker as well as the applications.

### Secrets and build context

- Add a `.dockerignore` excluding `.env`, service-account credentials, and other secret files. `.gitignore` does not prevent Docker from copying files into a build context or image.
- Never bake credentials into image layers, Dockerfiles, build arguments, or tracked Compose files.
- Supply secrets at runtime, granting each service only the credentials it needs. Keep the bot token and Google/VRChat credentials out of the website container.
- Compose file-backed secrets are mounted files, not an encrypted secret vault. Protect the source files and backups on the host with appropriate permissions.
- Remove the existing `DISCORD_TOKEN` logging in `src/config.ts` before deployment. If production logs contain that token and were accessible to others, rotate it. Do not claim an exposure has been verified; production logs have not been inspected.

### Database and application access

- Give the website its own database account with read access only to the necessary event/signup/cookie data and write access to its own session/authentication tables.
- The website must not be able to modify event or cookie balances. Use separate bot and migration credentials with the permissions each requires.
- Continue to enforce OAuth validation, secure sessions, membership/role checks, and guild/user scoping in application code. Docker does not supply these controls.

### Updates, resource limits, and recovery

- Use trusted base images, record/pin compatible versions, and regularly rebuild with security fixes. Pinning an image does not keep it patched automatically.
- Check application dependencies and container images for known vulnerabilities as part of release maintenance.
- Set suitable memory/CPU limits and rotate logs so one service cannot easily exhaust the shared server. Also monitor disk usage, including logs and database storage.
- Maintain protected backups outside the containers, preferably off-server, and test restoration. Persistent volumes alone are not backups.

Security verification before release should include externally checking published ports, confirming non-root application users and absence of dangerous mounts/privileges, verifying secret exclusion from build inputs/images/logs, and checking the website database grants and user/guild access boundaries. Select actual limits and host-specific settings after confirming the server environment.

## Local environment inspection

The user supplied `.env` after the initial source review. Its values were inspected only through a redacted check; no secrets were printed, copied into this file, or used to connect to production.

- Git correctly ignores `.env`.
- Bot token, Discord client ID, channel defaults, VRChat credentials, and database URL are configured.
- The database URL uses MySQL and a loopback/localhost address.
- `isDev` is configured. Check intended deployment behaviour: this currently selects a test guild for command deployment. No guild ID is recorded here.
- The inspected file does not contain the additional website OAuth/session/role configuration yet.

Additional website configuration will include an OAuth client secret, public domain/callback URL, session/token-protection secrets, Oasis guild ID, the five role IDs, and dedicated database credentials. Obtain/configure these securely; do not put secret values in tracked documentation.

## Proposed implementation stages and acceptance checks

1. **Groundwork and plan review:** confirm server OS, Docker availability, database version/settings, role IDs, domain, and membership policy. Establish a restorable backup and reconcile migrations on isolated data.
2. **Repository and bot containers:** introduce workspaces and shared Prisma ownership, build the bot image, verify dynamic module loading, secrets, and worker behaviour. Preserve existing bot functionality.
3. **Website authentication:** implement homepage, Discord OAuth, membership checks, account header, role precedence, session expiry, and logout.
4. **Website pages:** implement the calendar and current-user cookie balance; compare against the existing bot and database.
5. **Complete deployment verification:** test the full Compose stack in staging, configure HTTPS/backups, document release and rollback, and perform an orderly production cutover.

Meaningful acceptance checks:

- Successful, cancelled, invalid-state, and expired OAuth/session flows.
- Correct ranking for users with multiple roles; no elevation from unrecognised roles.
- Membership removal and role changes take effect within the agreed recheck interval.
- Unauthenticated and ineligible users cannot access protected page data.
- Drafts do not appear in the first-release website calendar.
- Queries cannot expose another guild's data or another user's cookie balance.
- Missing cookie records display zero; existing balances match the bot.
- Calendar ordering, empty results, duration handling, long ongoing events, and daylight-saving boundaries.
- Bot command/event modules load from the image and only one worker instance runs.
- Migration/setup works on a fresh database and a restored copy of production data.
- Database data survives application/container recreation; backup restoration succeeds.

Use separate staging/test database and Discord application/guild configuration. Do not run an additional bot with production credentials merely to test startup.

## Questions still open

- The development PC is confirmed Windows 11 Pro with Docker Desktop's Linux engine working. Confirm the eventual production host and whether it has an existing reverse proxy when moving beyond this local test deployment.
- What actual domain will serve the website? The proposed subdomain is `community`.
- What are the configured guild and five role IDs? Supply through configuration, not hardcoded names.
- What background artwork and Find out more copy should be used?
- What MySQL version/settings and backup arrangements are currently in use?

The user confirmed shared hosting, the container direction, and implementation authorisation. Do not ask those questions again. Request outstanding deployment details when needed while continuing independent authorised implementation work. The original production database has not been inspected or altered; migration rehearsal on its real backup remains required before cutover.

## Official references checked during planning

- [Discord OAuth2](https://docs.discord.com/developers/topics/oauth2)
- [Discord current-user guild-member lookup](https://docs.discord.com/developers/resources/user#get-current-user-guild-member)
- [Next.js deployment](https://nextjs.org/docs/app/getting-started/deploying)
- [Next.js self-hosting](https://nextjs.org/docs/app/guides/self-hosting)
- [Docker Compose startup order](https://docs.docker.com/compose/how-tos/startup-order/)
- [Docker Compose production deployment](https://docs.docker.com/compose/how-tos/production/)
- [Docker Compose networking](https://docs.docker.com/compose/how-tos/networking/)
- [Docker Compose secrets](https://docs.docker.com/compose/how-tos/use-secrets/)
- [Docker Engine security](https://docs.docker.com/engine/security/)
- [Docker rootless mode](https://docs.docker.com/engine/security/rootless/)
- [Docker packet filtering and firewalls](https://docs.docker.com/engine/network/packet-filtering-firewalls/)
- [Protect access to the Docker daemon](https://docs.docker.com/engine/security/protect-access/)
- [Prisma 6 development and production migrations](https://www.prisma.io/docs/orm/v6/prisma-migrate/workflows/development-and-production)
- [MySQL identifier case sensitivity](https://dev.mysql.com/doc/refman/8.4/en/identifier-case-sensitivity.html)

PM2, systemd, and Podman were considered as alternatives. The latest user direction is containers, with Docker Compose recommended; the PM2-first alternative is superseded.
