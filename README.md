# FootConnect

Competitive amateur football infrastructure, piloting in Algiers. Teams publish when they can play, get explainable opponent recommendations, agree on a match through Captain-controlled challenges, book a fixed-price Pitch slot, verify the result with both Captains and the Pitch Owner, and build Elo and booking reliability.

> Create a Team → publish availability → find an opponent → agree to play → book a Pitch → play → verify the result → update Elo and reliability → play again.

- **Players** use the mobile app (Expo).
- **Pitch Owners** and **Admins** use the dashboard: the Windows desktop app (Tauri, [ADR 0004](docs/adr/0004-owner-dashboard-is-a-tauri-desktop-app.md)). Admins create Pitch Owner accounts; there's no public owner sign-up.
- Payment happens at the venue. The social feed and online payments are out of scope.

## Documentation

- [Product design](docs/design.md): rules, lifecycles, formulas and experiences
- [Architecture](docs/architecture.md): system shape, modules, runtime and current status
- [Glossary](GLOSSARY.md) and [ADRs](docs/adr/): vocabulary and decisions
- [Observability](docs/operations/observability.md) and [QA checklists](docs/qa/)
- [Desktop install guide](docs/operations/desktop-install.md): installing the Dashboard on a venue PC
- Current work: the spec issues on GitHub (#10–#14, #92). Read `CLAUDE.md` before contributing; it is the agent and contributor guide

## Stack

- **Monorepo:** Turborepo + pnpm
- **API (`apps/api`):** Express + TypeScript modular monolith, Prisma, PostgreSQL (Supabase), Redis (Upstash), BullMQ worker
- **Desktop dashboard (`apps/desktop`):** Tauri 2 + Vite 8 + React 19, TanStack Router and Query, shadcn/ui on Base UI, Tailwind 4. Windows only; the refresh token lives in Windows Credential Manager
- **Player app (`apps/mobile`):** Expo 58 / React Native 0.88
- **Marketing site (`apps/landing`):** Vite 8 + React 19, static, no API calls
- **Packages:** `shared` (Zod contracts), `api-client`, `ui` (tokens), `config`

## Prerequisites

- Node.js 22+
- pnpm 11+
- A Supabase PostgreSQL database and an Upstash Redis instance for development (Docker is only needed for the integration tests)
- For the desktop app: Rust and the MSVC build tools (Windows)

## Getting started

```bash
pnpm install
cp .env.example .env                              # fill in Supabase + Upstash credentials
pnpm --filter @footconnect/api prisma:migrate     # apply migrations
pnpm --filter @footconnect/api prisma:seed --confirm   # WIPES the database, then rebuilds the dev world
pnpm dev                                          # all apps except the desktop shell
pnpm --filter @footconnect/api worker:dev         # lifecycle worker (deadlines, reminders)
pnpm --filter @footconnect/desktop tauri dev      # desktop app (needs Rust + MSVC, see apps/desktop/AGENTS.md)
```

The seed command empties every table and the lifecycle queue before rebuilding, so only run it against a development database. Without `--confirm` it only prints the target database and what it would delete. All seeded accounts use the password `password123`, for example `admin@footconnect.local`, `owner@footconnect.local` and `captain.a@footconnect.local`. The full list is in [`docs/seed-accounts.md`](docs/seed-accounts.md).

API health: `GET http://localhost:4000/health`

The desktop app reads `VITE_API_URL` (default `http://localhost:4000` in `tauri dev`; `tauri build` fails without it). The API must allow its origin: `http://tauri.localhost` in an installed build, `http://localhost:1420` in development. To create the first Admin on a fresh environment: `pnpm --filter @footconnect/api create-admin --email <email> --name <name> --password <password>`.

On a physical phone, set `EXPO_PUBLIC_API_URL` in `.env` to your computer's LAN address (for example `http://192.168.1.20:4000`) and restart Expo. The Android Emulator uses `http://10.0.2.2:4000`.

## Verification

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm --filter @footconnect/api test:integration   # needs Docker; starts local RAM-backed Postgres + Redis, parallel
pnpm --filter @footconnect/api test:integration:changed   # only files affected by uncommitted changes
pnpm gate:client                                  # desktop frontend build + landing build + mobile typecheck
(cd apps/desktop/src-tauri && cargo test)         # desktop Rust tests (credentials)
pnpm --filter @footconnect/desktop test:e2e       # desktop end-to-end smoke suite (Windows, Docker, Rust); not in CI
```
