# FootConnect

Competitive amateur football infrastructure, piloting in Algiers. Teams publish when they can play, get explainable opponent recommendations, agree on a match through Captain-controlled challenges, book a fixed-price Pitch slot, verify the result with both Captains and the Pitch Owner, and build Elo and booking reliability.

> Create a Team → publish availability → find an opponent → agree to play → book a Pitch → play → verify the result → update Elo and reliability → play again.

- **Players** use the mobile app (Expo).
- **Pitch Owners** and **Admins** use the web dashboard (Next.js). Admins create Pitch Owner accounts; there's no public owner sign-up.
- Payment happens at the venue. The social feed and online payments are out of scope.

## Documentation

- [Product design](docs/design.md): rules, lifecycles, formulas and experiences
- [Architecture](docs/architecture.md): system shape, modules, runtime and current status
- [Glossary](GLOSSARY.md) and [ADRs](docs/adr/): vocabulary and decisions
- [Observability](docs/operations/observability.md) and [QA checklists](docs/qa/)
- [Desktop install guide](docs/operations/desktop-install.md): installing the Dashboard on a venue PC
- Current work: spec issues #10–#14 and #92 on GitHub

## Stack

- **Monorepo:** Turborepo + pnpm
- **API (`apps/api`):** Express + TypeScript modular monolith, Prisma, PostgreSQL (Supabase), Redis (Upstash), BullMQ worker
- **Dashboard (`apps/web`):** Next.js 16
- **Player app (`apps/mobile`):** Expo 58 / React Native 0.88
- **Marketing site (`apps/landing`):** Vite 8 + React 19, static, no API calls
- **Packages:** `shared` (Zod contracts), `api-client`, `ui` (tokens), `config`

## Prerequisites

- Node.js 22+
- pnpm 11+
- A Supabase PostgreSQL database and an Upstash Redis instance (no Docker needed)

## Getting started

```bash
pnpm install
cp .env.example .env                              # fill in Supabase + Upstash credentials
pnpm --filter @footconnect/api prisma:migrate     # apply migrations
pnpm --filter @footconnect/api prisma:seed --confirm   # WIPES the database, then rebuilds the dev world
pnpm dev                                          # API, web and mobile
pnpm --filter @footconnect/api worker:dev         # lifecycle worker (deadlines, reminders)
```

The seed command empties every table and the lifecycle queue before rebuilding, so only run it against a development database. Without `--confirm` it only prints the target database and what it would delete. All seeded accounts use the password `password123`, for example `admin@footconnect.local`, `owner@footconnect.local` and `captain.a@footconnect.local`. The full list is in [`docs/seed-accounts.md`](docs/seed-accounts.md).

API health: `GET http://localhost:4000/health`

On a physical phone, set `EXPO_PUBLIC_API_URL` in `.env` to your computer's LAN address (for example `http://192.168.1.20:4000`) and restart Expo. The Android Emulator uses `http://10.0.2.2:4000`.

## Verification

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm --filter @footconnect/api test:integration   # needs Docker; starts local RAM-backed Postgres + Redis, parallel
pnpm --filter @footconnect/api test:integration:changed   # only files affected by uncommitted changes
pnpm gate:client                                  # web build + mobile typecheck
```
