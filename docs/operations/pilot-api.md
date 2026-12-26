# Pilot API

For the maintainer. The pilot API is what the Dashboard on venue PCs signs in to (Spec 13, #156). It runs entirely on free plans, with no card on file anywhere.

## What runs where

| Piece                      | Where                                                            | Notes                                                                      |
| -------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------- |
| API + lifecycle worker     | Render web service `footconnect-api`, free plan, Frankfurt       | One process (`RUN_WORKER_IN_PROCESS=true`). Its URL is `VITE_API_URL`      |
| Redis (BullMQ, rate limit) | Render Key Value `footconnect-pilot-redis`, free plan, Frankfurt | In-memory, internal only, `noeviction`                                     |
| PostgreSQL                 | Supabase project `FootConnect`, free plan, Ireland (`eu-west-1`) | **Shared with local development**: see [Shared database](#shared-database) |
| Keep-alive                 | GitHub Actions `pilot-keepalive.yml`, every 5 minutes            | Pings `$VITE_API_URL/health`                                               |

Everything on Render is described by `render.yaml` at the repository root and built from `apps/api/Dockerfile`. `NODE_ENV=production` makes the API refuse to start with the development JWT secrets or the shared test Redis, and makes the seed refuse to run.

## Shared database

The pilot first had its own Supabase project, `footconnect-pilot`. It was deleted in December 2026, and since 2026-12-22 the pilot uses `FootConnect`, the project the maintainer's `.env` points at. So, from any machine whose `.env` points at Supabase:

- `prisma:seed` refuses to run, even with `--confirm`: it accepts only a database and Redis on the same computer. Use `pnpm local-world` for a private seeded world.
- `prisma:migrate` applies migrations to the live pilot, including ones not merged yet.
- A local API or worker reads and writes the pilot's data.
- The database holds the seeded accounts, Admin included, and their shared password is in `docs/seed-accounts.md`. Remove them, or change their passwords, before real venues sign in.

To separate them again, create a new Supabase project and follow [Changing the database](#changing-the-database).

## What the free plans mean

- **Sleep.** Render stops a free web service after 15 minutes without traffic and takes about a minute to wake it. The keep-alive ping prevents that; one service running all month uses 744 of the 750 free hours. GitHub can delay scheduled runs, and it disables them after 60 days without a commit, so if a venue reports a slow first sign-in, check the workflow first.
- **Actions minutes.** The repository is private, so every keep-alive run uses the GitHub plan's monthly Actions minutes, rounded up to a whole minute. If CI stops for lack of minutes, look here first.
- **Restarts.** Render may restart a free service at any time, and the Key Value keeps nothing across restarts. This is safe: PostgreSQL owns every lifecycle state, and the worker rebuilds its jobs from it on start (`reconcileLifecycleDeadlines`).
- **Size.** 0.1 CPU and 512 MB. A sign-in (password hashing) takes about a second.
- **Supabase** pauses a free project after 7 days without activity. The keep-alive's `/health` query counts as activity.

## First setup

1. **Supabase.** The project `FootConnect`. Keep its database password in the password manager. From **Connect**, take the transaction pooler URI (port 6543, add `?pgbouncer=true&sslmode=require`) and the session pooler URI (port 5432, add `?sslmode=require`).
2. **Render.** Sign in to <https://dashboard.render.com> with GitHub (no card), then **New → Blueprint**, pick this repository and branch `main`. Render reads `render.yaml`, creates the web service and the Key Value, generates the JWT secrets, and asks for `DATABASE_URL` and `DIRECT_URL`: paste the two URIs from step 1. The first deploy applies any pending migrations.
3. **Check.** `curl https://<service>.onrender.com/health` reports `postgres`, `redis` and `worker` all `ok`.
4. **First Admin.** Free services have no shell, so run `create-admin` from your machine against the pilot database (it only needs `DATABASE_URL`):

   ```bash
   DATABASE_URL='<transaction pooler URI>' DIRECT_URL='<session pooler URI>' \
     pnpm --filter @footconnect/api create-admin --email <email> --name "<name>" --password '<password>'
   ```

   The variables you set win over `.env`. Keep the password in the password manager.

5. **Desktop URL.** `gh variable set VITE_API_URL --body https://<service>.onrender.com`. The release workflow builds it into the installer and the keep-alive starts pinging it.

## Deploy

A merge to `main` deploys, normally once CI passes (`autoDeployTrigger: checksPass`). [A merge that changes `render.yaml` may not wait](#when-renderyaml-changes). Merging to `dev` deploys nothing.

1. The merge starts CI on `main`. If a check fails, or none runs, Render doesn't deploy.
2. Once CI passes, Render builds `apps/api/Dockerfile` from that commit.
3. The container runs `prisma migrate deploy`, which applies only the migrations the database doesn't have yet, then starts the API.
4. Render sends traffic to the new version once `/health` answers. If a migration fails, the new version never starts and the old one keeps serving.

The old version runs against the migrated database until step 4, so migrations must stay backwards compatible for one deploy.

To deploy without a merge: Render dashboard → `footconnect-api` → **Manual Deploy → Deploy latest commit**.

### When `render.yaml` changes

**A merge to `main` that changes `render.yaml` can deploy before CI finishes.** The Blueprint `footconnect-pilot` syncs on every push that changes the file, and the sync deploys the services it affects from that commit, code and migrations included. The v1.1.0 release went live this way: its deploy started 7 seconds after the merge, while CI was still running.

- Before merging, check that CI passed on the release pull request and that it's up to date with `main`. Nothing else stops a bad commit from deploying, except a failed build, migration or `/health` check.
- To make it wait, set **Auto Sync** to **No** in the Blueprint's **Settings** before merging. Once CI passes on `main`, click **Manual sync** on the Blueprint's page.

## Health and logs

- `GET /health` reports `postgres`, `redis` and the worker heartbeat. `degraded` (Redis or worker) still returns 200; only `down` returns 503, which is what Render's health check acts on.
- Logs: Render dashboard → `footconnect-api` → **Logs**.

## Secrets

- `DATABASE_URL` and `DIRECT_URL` are set in the Render dashboard (service → **Environment**). `REDIS_URL` comes from the Key Value. The JWT secrets were generated by Render.
- **Changing `JWT_ACCESS_SECRET` or `JWT_REFRESH_SECRET` signs everyone out**: every Pitch Owner signs in again on their next launch.

## Opening a city

Without `OPEN_CITIES`, the API opens Algiers only, and `render.yaml` doesn't set it. Before opening Blida or Oran, check that it has active Pitches: Teams matched there would have nowhere to book.

In Render: `footconnect-api` → **Environment**, set `OPEN_CITIES` to every open city, for example `ALGIERS,ORAN`, then save and deploy. The app needs no new build. The API refuses to start with a name it doesn't know, and the old version keeps serving.

## Changing the database

1. In Supabase, open the project → **Connect** and copy the transaction pooler URI (port 6543, add `?pgbouncer=true&sslmode=require`) and the session pooler URI (port 5432, add `?sslmode=require`). Don't use the direct `db.<ref>.supabase.co` host: it's IPv6 only.
2. In Render: `footconnect-api` → **Environment**, set `DATABASE_URL` to the first and `DIRECT_URL` to the second, then save and deploy.
3. Check `/health`.

Do the same after changing the database password, and update `.env` too. If the logs say `(ENOTFOUND) tenant/user postgres.<ref> not found`, the project these variables name was deleted or paused.

## Rebuilding Player ratings

Results verified before Players were rated moved Team Elo only. `rebuild-player-ratings` replays every Verified Result and works out each Player's Elo, Division and history from it. It never changes Team ratings, and running it again gives the same numbers.

```bash
DATABASE_URL='<session pooler URI>' DIRECT_URL='<session pooler URI>' \
  pnpm --filter @footconnect/api rebuild-player-ratings
```

That only prints the database host and how many Players and Verified Results it would cover. Adding `--confirm` replaces every Player rating in that database, in one transaction: results verified meanwhile wait for it. Every match then counts as seen, so a Promotion a Player hasn't opened the app for is never shown, and nobody is notified.

**Only the owner decides to run it with `--confirm` against the pilot database.** Deploy the version that rates Players first.

## Changing the URL or the host

The API URL is built into each desktop installer. To move: bring up the new URL, set `VITE_API_URL`, ship a desktop release, and **keep the old URL working** until every venue has launched the Dashboard and taken the update.

## Never

- Never point the integration tests at the pilot database, or work around the seed's refusal to run against it.
- Never commit its credentials. They belong in Render, the password manager and your own `.env`, which git ignores.
