# syntax=docker/dockerfile:1
# Official Node 22 image resolved 2026-12-12; refresh digests with security updates.
FROM node:22-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070 AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
ENV PRISMA_SKIP_POSTINSTALL_GENERATE=true NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
COPY apps/bot/package.json apps/bot/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/database/package.json packages/database/package.json
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build:packages

FROM build AS bot-build
RUN npm run build --workspace=@oasis/bot
RUN npm prune --omit=dev --no-audit --no-fund

FROM build AS web-build
RUN npm run build --workspace=@oasis/web

FROM node:22-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070 AS runtime
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
ARG OASIS_VERSION=local
ENV OASIS_VERSION=${OASIS_VERSION}
USER node

FROM runtime AS bot
COPY --from=bot-build --chown=node:node /app/apps/web/public/images/logo.png ./apps/web/public/images/logo.png
COPY --from=bot-build --chown=node:node /app/node_modules ./node_modules
COPY --from=bot-build --chown=node:node /app/packages ./packages
COPY --from=bot-build --chown=node:node /app/apps/bot/dist ./apps/bot/dist
COPY --from=bot-build --chown=node:node /app/apps/bot/package.json ./apps/bot/package.json
COPY --from=bot-build --chown=node:node /app/scripts/bot-entrypoint.mjs ./scripts/bot-entrypoint.mjs
WORKDIR /app/apps/bot
CMD ["node", "../../scripts/bot-entrypoint.mjs"]

FROM runtime AS web
COPY --from=web-build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=web-build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=web-build --chown=node:node /app/apps/web/public ./apps/web/public
# Include native Prisma engine and workspace package explicitly: NFT may not
# follow an external package's generated client or workspace symlink on its own.
COPY --from=web-build --chown=node:node /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=web-build --chown=node:node /app/node_modules/@prisma/client ./node_modules/@prisma/client
COPY --from=web-build --chown=node:node /app/packages/database ./packages/database
COPY --from=web-build --chown=node:node /app/packages/shared ./packages/shared
ENV HOSTNAME=0.0.0.0 PORT=3000
EXPOSE 3000
CMD ["node", "apps/web/server.js"]

FROM runtime AS migrate
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/packages ./packages
COPY --from=build --chown=node:node /app/scripts/migrate.mjs ./scripts/migrate.mjs
CMD ["node", "scripts/migrate.mjs"]
