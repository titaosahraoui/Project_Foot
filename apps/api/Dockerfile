# FootConnect API and lifecycle worker (Spec 13, #157). Build from the repository root:
#   docker build -f apps/api/Dockerfile -t footconnect-api .
# The default command starts the API (scripts/start.sh, which can migrate first). The worker runs
# either inside the API (RUN_WORKER_IN_PROCESS=true, the Render pilot) or as `node dist/worker.js`.

FROM node:22-slim AS build
# OpenSSL lets Prisma detect the right query engine; the build tools cover native modules
# (argon2) if no prebuilt binary matches.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@11.2.2
WORKDIR /app

# Manifests first, so the dependency layer is cached until they change. Every workspace
# manifest is copied so the frozen lockfile matches; only the API's dependency graph is installed.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/desktop/package.json apps/desktop/
COPY apps/landing/package.json apps/landing/
COPY apps/mobile/package.json apps/mobile/
COPY packages/api-client/package.json packages/api-client/
COPY packages/config/package.json packages/config/
COPY packages/shared/package.json packages/shared/
COPY packages/ui/package.json packages/ui/
# The API's postinstall runs `prisma generate`, which needs the schema.
COPY apps/api/prisma apps/api/prisma
RUN pnpm install --frozen-lockfile --filter "@footconnect/api..."

COPY packages/config packages/config
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter "@footconnect/api..." run build

FROM node:22-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app
# The whole build tree: dist/, prisma/ and scripts/, with the Prisma CLI (migrations at start)
# and tsx (create-admin) still installed.
COPY --from=build /app /app
WORKDIR /app/apps/api
USER node
EXPOSE 4000
CMD ["sh", "scripts/start.sh"]
