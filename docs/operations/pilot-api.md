# Pilot API

For the maintainer. The pilot API is what the Dashboard on venue PCs signs in to (Spec 13, #156).

## What runs where

| Piece                      | Where                                                    | Notes                                                                |
| -------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------- |
| API (`web`)                | Fly.io app, region `cdg` (Paris), one machine, always on | `https://<app>.fly.dev`, the URL in the `VITE_API_URL` repo variable |
| Lifecycle worker           | Same Fly app, process group `worker`, one machine        | Same image, `node dist/worker.js`                                    |
| PostgreSQL                 | Supabase project `footconnect-pilot`, EU region          | **Not** the test project. Never seeded                               |
| Redis (BullMQ, rate limit) | Upstash database `footconnect-pilot`, Frankfurt          | **Not** the test database                                            |

Both processes are built from `apps/api/Dockerfile` and configured by `apps/api/fly.toml`. Connection settings and JWT secrets are Fly secrets (`fly secrets list`). `NODE_ENV=production` makes the API refuse to start with the development JWT secrets or the test Upstash URL, and makes the seed refuse to run.

## First setup

Run the wizard from the repository root in Git Bash:

```bash
scripts/pilot-setup.sh
```

It creates the pilot Supabase project and Upstash database (you click, it tells you what), the Fly app and its secrets, deploys, creates the first Admin and sets `VITE_API_URL`. No value it captures is written to disk or to `.env`.

## Deploy

From the repository root, after merging to `dev`:

```bash
fly deploy --config apps/api/fly.toml --dockerfile apps/api/Dockerfile
```

Fly builds the image, runs the release command `prisma migrate deploy` against `DIRECT_URL`, and only then replaces the machines. If a migration fails, the deploy stops and the old version keeps running. Migrations must stay backwards compatible for one deploy, because the old `web` serves traffic while they run.

## Health and logs

- `curl https://<app>.fly.dev/health` reports `postgres`, `redis` and the worker heartbeat. `degraded` (Redis or worker) still returns 200; only `down` returns 503, which is also what Fly's health check acts on.
- `fly logs` streams both process groups. `fly status` shows machines per group.
- If the worker heartbeat is `missing`, check `fly logs` for the worker, then `fly machine restart <id>`. The worker re-reads lifecycle state from PostgreSQL on start, so restarting is always safe.

## Accounts

Create an Admin (idempotent):

```bash
fly ssh console --process-group web -C './node_modules/.bin/tsx scripts/create-admin.ts --email <email> --name "<name>" --password "<password>"'
```

Pitch Owners are then provisioned from the Dashboard's Admin section.

## Secrets

- Change one with `fly secrets set NAME=value` (redeploys the machines). Prefer `fly secrets import` from stdin for anything sensitive, so it stays off your shell history.
- **Rotating `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` signs everyone out**: every Pitch Owner signs in again on their next launch.
- The Supabase database password and the Admin password live in the maintainer's password manager.

## Changing the URL

The API URL is built into each desktop installer. To move hosts or add a domain: bring up the new URL, set `VITE_API_URL`, ship a desktop release, and **keep the old URL working** until every venue has launched the Dashboard and taken the update.

## Never

- Never run `prisma:seed` or the integration tests against the pilot database. The seed refuses `NODE_ENV=production`; the guard is there, but do not lean on it.
- Never put pilot credentials in the repository's `.env`. That file points at the test environment.
