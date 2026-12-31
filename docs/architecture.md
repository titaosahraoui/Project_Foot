# FootConnect Architecture

How the system is built. Product rules (lifecycle states, deadlines, formulas) live in [`design.md`](design.md). Vocabulary lives in [`../GLOSSARY.md`](../GLOSSARY.md), and decisions in [`adr/`](adr/).

## Status

The core competitive loop is implemented end to end and covered by integration and full-loop tests. The latest release is **v1.1.0**, and this document describes `dev`, which is ahead of it. The [changelog](../CHANGELOG.md) lists what each release includes, what is waiting under **Unreleased**, and the known limits.

Work is planned as spec issues on GitHub. [`CLAUDE.md`](../CLAUDE.md#where-the-project-is) lists them. The marketing site in `apps/landing` is a static build that never calls the API ([ADR 0003](adr/0003-marketing-site-is-static-and-isolated.md)), so it doesn't appear in the runtime diagram below.

## Runtime

```text
 Expo app (Players)        Tauri desktop dashboard (Pitch Owners, Admins)
        \                      /
         @footconnect/api-client   (typed REST, Zod contracts from @footconnect/shared)
                   |
           Express API (apps/api, one deployable)
              |                 |
     PostgreSQL (Supabase)   Redis (Upstash)
     source of truth         BullMQ queues, rate limits, worker heartbeat
                                |
                      Lifecycle worker (apps/api/src/worker.ts)
                      deadlines, expiries, reminders, notification delivery
                                |
                      Expo's push service, then Apple or Google
```

- **API** and **worker** are two processes built from the same `apps/api` package (`dev` / `worker:dev`).
- **PostgreSQL** owns every lifecycle transition. Redis and BullMQ only schedule work. Each job re-reads database state and is safe to retry, so a lost or late job never changes an outcome.
- **App surfaces:** sessions record which client they belong to (`ClientSurface`). The API rejects a Player on the desktop dashboard and a Pitch Owner or Admin on mobile with a specific error code. Every app holds its own refresh token and sends it in the request body; the API sets no cookies. Role checks in the API are the real enforcement; client checks are only for UX.
- **Player sessions:** the mobile app restores the saved session at launch. When a protected request returns 401, requests from that sign-in share one refresh and each retries once. Signing out or switching accounts cancels pending retries. A rejected refresh sends the Player to sign-in with an explanation. Network errors and rate limits keep the saved token so the Player can retry.
- The pilot API runs on Render (API and worker in one process, Render Key Value for Redis) and shares the Supabase project `FootConnect` with local development. Upstash is a **test** environment used only by local development. See `docs/operations/pilot-api.md`.

## Technology

| Concern             | Choice                                                        |
| ------------------- | ------------------------------------------------------------- |
| Monorepo            | Turborepo + pnpm workspaces, Node ≥ 22                        |
| Backend             | Express 4 + TypeScript modular monolith                       |
| Database / ORM      | PostgreSQL (Supabase) + Prisma 6                              |
| Background work     | BullMQ on Redis (Upstash)                                     |
| API contract        | REST + Zod schemas in `@footconnect/shared`                   |
| Player app          | Expo 58, React Native 0.88, React 19, React Navigation        |
| Owner/Admin desktop | Tauri 2 (Windows), Vite 8, React 19, TanStack Router          |
| Marketing site      | Vite 8, React 19, three.js (react-three-fiber), Motion, Lenis |
| Client server state | TanStack Query                                                |
| Design tokens       | `@footconnect/ui` ("Stadium at Night" visual language)        |
| Testing             | Vitest, Supertest, integration suites against real PostgreSQL |

## Monorepo

```text
apps/
  api/       Express API + lifecycle worker, Prisma schema and migrations
  desktop/   Pitch Owner dashboard and Admin queues (Tauri, Windows)
  mobile/    Player and Captain app
  landing/   Public marketing site (static, no API calls)
packages/
  shared/      Zod contracts + inferred types, one file per domain
  api-client/  Typed REST client
  ui/          Design tokens
  config/      TypeScript, ESLint, Prettier presets
supabase/      Supabase project config
```

## Modules

The API is one deployable split into bounded contexts under `apps/api/src/modules/<module>/`. Each module has routes, controller, service and repository layers, plus pure domain-logic files with their own unit tests.

| Module          | Owns                                                                                      |
| --------------- | ----------------------------------------------------------------------------------------- |
| `auth`          | Registration (Players only), login, Google and Apple sign-in, sessions, app surfaces      |
| `users`         | Profiles, the account's single Role, and account deletion across every module             |
| `cities`        | Which cities are open, from configuration. The list itself is in `packages/shared`        |
| `teams`         | Teams, memberships, invitations, Team links (`team-link/`), captaincy, lineups, formations and Strength |
| `pitches`       | Pitches, Game Options, Operating Hours, Closures, Buffer, Lead Time and Slot derivation   |
| `matchmaking`   | Team availability, opponent recommendations, challenges                                   |
| `bookings`      | Bookings, Direct Bookings (`direct-bookings/`), Weekly Bookings (`weekly-bookings/`), the Bookings of tournament matches (`tournament-bookings/`), Insights (`insights/`), collision prevention, offline payment state, booking outcomes, team reliability |
| `matches`       | Scheduled matches, Replies (`replies/`), lineup snapshots, hidden score submissions, consensus, result disputes |
| `tournaments`   | Tournaments, their proposed schedule, the time each match holds until it has a Booking, a Player's proposal and the offer for it (`proposals/`), Entries (`entries/`), the draw, scores and no-shows (`scores/`), moving a match (`moves/`), what Players read (`player-view/`), the Host and the Pitch Owner of a Player's tournament and what happens when its Host deletes their account, group tables, who goes through, and what FootConnect does when nobody acts |
| `ratings`       | Team Elo, Player Elo, Divisions, competitive records, rating history, leaderboards        |
| `notifications` | In-app notifications, the delivery outbox, and pushes to phones (`push/`)                  |
| `admin`         | Pitch Owner provisioning and audited resolution of outcome and result disputes            |
| `health`        | API, PostgreSQL, Redis and worker health                                                  |
| `social`        | Deferred `501` stub                                                                       |

### Boundary rule

A module calls another module only through its `*.service.ts`. It never imports another module's repository or touches another module's tables. This keeps a module such as `matches` extractable later without rework.

### Cross-cutting mechanisms (`apps/api/src/lib/`)

- **Transactions:** `withTransaction` opens one Prisma transaction. Services pass it into each owning module's repository. These transitions must be atomic:
  - Confirming a Booking creates its scheduled match.
  - Verifying a result applies both Teams' rating changes and every rated Player's.
  - Finalizing a team-fault outcome updates reliability.
  - Entering or correcting a tournament score, or a Team leaving, books the next round's matches it decides and awards the Walkovers.
- **Idempotency:** lifecycle commands take or derive an idempotency key, so a retry returns the earlier result instead of creating a duplicate.
- **Collision safety:** PostgreSQL enforces non-overlapping Blocking Booking ranges per Pitch, and the same for Direct Bookings and for tournament matches. Between the three, and with Closures, whoever takes time locks the Pitch's row before reading its calendar ([ADR 0011](adr/0011-a-lock-keeps-bookings-and-direct-bookings-apart.md), [ADR 0013](adr/0013-a-tournament-match-holds-its-time-until-its-teams-are-known.md)).
- **Customer details** on Direct and Weekly Bookings: the worker erases those that ended 12 months ago, when it starts and once a day.
- **Insights** are worked out from the Bookings, and the Entry Fees and Prices of tournaments, on each request, and nothing is stored, so they always agree with Schedule and a late payment shows at once. The numbers are pure functions. One rule decides which Bookings count, for the numbers and for the export.
- **Pushes** ([ADR 0010](adr/0010-pushes-go-through-expo.md)): `processOutbox` and `sendReminder` write each notification with one `PushDelivery` per phone, in one transaction. Every 5 seconds the worker takes the ones that are due, sends them through Expo and, 15 minutes later, asks for their receipts. Push is off unless `PUSH_PLATFORMS` names a platform.
- **Audit:** original reports, submissions and admin decisions are immutable. Corrections are new audited records.
- **Observability:** structured transition logs and metrics. See [`operations/observability.md`](operations/observability.md).

## Clients

- **Mobile:** tabs Home, Play, Team and Profile, with Notifications behind the bell on Home ([ADR 0006](adr/0006-player-app-draws-its-own-tab-bar.md)). The competitive loop is the home experience. Screens are flat in `src/screens/`, and components are grouped by feature in `src/components/`.
- **Desktop:** Pitch Owner operations (today's schedule, pending requests, outcome and score entry, pitch management) and Admin queues (Pitch Owners, disputes). It is organised into Today, Requests, Schedule, Tournaments, Pitches, Insights and Admin ([ADR 0004](adr/0004-owner-dashboard-is-a-tauri-desktop-app.md)).

## Deferred

Social feed, follows, chat, online payments, leagues, dynamic pricing, owner staff accounts, one search across several cities, cities other than Algiers, Blida and Oran, and full Arabic or French localization.
