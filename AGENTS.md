# FootConnect — agent guide

`CLAUDE.md` and `AGENTS.md` are identical copies. Edit both together.

## What this is

FootConnect is infrastructure for competitive amateur football, piloting in **Algiers**. Teams repeat one loop:

> Create a Team → publish availability → get recommended opponents → Captain sends or accepts a challenge → Organizer books a Pitch → play → three parties submit the score → verified result updates Elo and reliability → play again.

Each account holds exactly one **Role** (see ADR 0002):

- **Player** uses the mobile app. A Player who leads a Team is its **Captain**, which is a position on the Team, not a Role.
- **Pitch Owner** uses the dashboard, the Windows desktop app. An Admin creates Pitch Owner accounts; there is no public sign-up.
- **Admin** uses the dashboard to provision Pitch Owners and resolve disputes.

Payment happens at the venue. Online payments, the social feed and chat are out of scope.

## Where the project is

The core competitive loop is built end to end: matchmaking, challenges, bookings, matches, three-party results, Elo, reliability, notifications, admin disputes and lifecycle workers. The current work is tracked as spec issues on GitHub:

| Spec | Issue | Topic                                                                                                 |
| ---- | ----- | ----------------------------------------------------------------------------------------------------- |
| 1/5  | #10   | Single-Role accounts, app-surface enforcement, Admin-provisioned owners                               |
| 2/5  | #11   | Fixed-price Game Options, Supported Formats, Slots with Buffer and Lead Time                          |
| 3/5  | #12   | Owner dashboard organised around the day (Today, Requests, Schedule, Pitches, Admin)                  |
| 4/5  | #13   | Mobile booking flow with Game Options, Slots and Book again                                           |
| 5/5  | #14   | Mobile design audit and restyle of Team and Profile, Leaderboard design                               |
| 8    | #92   | Marketing site for Players and Pitch Owners (`apps/landing`)                                          |
| 14   | #165  | Desktop revamp: kick-off mark, app shell, Booking panel, Today board and forms                        |
| 15   | #179  | Mobile revamp: kit, shell, Home, Play, Booking flow, match page and the remaining screens             |
| 16   | #213  | Player app redesign in the Stadium direction: game-style shell, four tabs, Lineup cards, every screen |
| 17   | #236  | Player Elo, Team Strength and Divisions: rate every Player, choose opponents by who is in the Team    |
| 18   | #260  | Division badges, the ladder and the Promotion animation, checked on a private local world             |
| 19   | #282  | Cities and phone location in place of coordinates: Algiers, Blida and Oran                            |
| 20   | #296  | Deleting an account, then Sign in with Apple and Google                                               |
| 21   | #311  | Push notifications for Players, Windows alerts and the tray for Pitch Owners                          |
| 22   | #312  | Replies (In or Out) to a match, who is told about it, and Who's coming                                |
| 23   | #313  | Direct Bookings and Weekly Bookings for customers outside FootConnect                                 |
| 24   | #314  | Team links: one link, QR code or Team code that any Player can join a Team with                       |
| 25   | #315  | Insights: what a Pitch Owner's Pitches bring in, what is unpaid, and an export                        |
| 26   | #360  | Pitch Owner tournaments: groups and a knockout for 8 or 16 Teams, from publication to the final       |
| 27   | #361  | Player tournaments: a Captain hosts one on a Pitch Owner's Pitches, for one agreed Price              |

Every spec above is built. v1.1.0, the latest release, stops at Spec 17; Specs 18 to 27 are on `dev`. Three features stay off until the owner switches them on, with the steps in `docs/operations/pilot-api.md`: Google and Apple sign-in (#303), pushes (#321), and Team links that open the app directly (#333).

The implementation slices are the issues labelled `[n.m]` (for example `[2.1]`). Read the parent spec issue before starting a slice.

## Read before working

- **`GLOSSARY.md`**: the domain vocabulary. Use its terms in code, UI copy, issues and tests: _Team_ (never Squad), _Booking_ (never Reservation), _Game Option_ (never hourly rate).
- **`docs/adr/`**: decisions. If your change contradicts an ADR, say so explicitly before going ahead.
- **`docs/design.md`**: product rules, such as lifecycle states, deadlines, consensus, Elo and reliability formulas.
- **`docs/architecture.md`**: system shape, module ownership and runtime.
- **`CONTRIBUTING.md`**: branches, pull requests and releases. **`docs/onboarding.md`** introduces the product and the code to new people.

## Stack

Turborepo + pnpm monorepo, TypeScript everywhere.

- `apps/api`: Express modular monolith, Prisma, PostgreSQL (Supabase), Redis (Upstash), BullMQ lifecycle worker
- `apps/desktop`: Tauri 2 + Vite 8 + React 19 Windows desktop app, the dashboard for Pitch Owners and Admins (ADR 0004). TanStack Router, shadcn/ui on Base UI, Tailwind 4
- `apps/mobile`: Expo 58 / React Native 0.88 app for Players
- `apps/landing`: Vite 8 + React 19 static marketing site for Players and Pitch Owners. It never calls the API (ADR 0003)
- `packages/shared`: Zod contracts and inferred types, the single source of truth for API shapes
- `packages/api-client`: typed REST client used by desktop and mobile
- `packages/ui`: design tokens
- `packages/config`: tsconfig / eslint / prettier presets

Expo 58, Vite 8 and Tauri 2 are newer than most training data. Follow `apps/desktop/AGENTS.md`, `apps/mobile/AGENTS.md` and `apps/landing/AGENTS.md` before writing client code.

Upstash is a **test** environment. The Supabase project `FootConnect` is shared: local development and the pilot API both use it.

## Backend structure (`apps/api`)

One deployable, split into bounded-context modules under `apps/api/src/modules/<module>/`:

```
modules/bookings/
  bookings.routes.ts        endpoints + middleware wiring only
  bookings.controller.ts    parse request with a shared Zod schema, call service, send response
  bookings.service.ts       business logic; the module's public surface
  bookings.repository.ts    all Prisma access; private to the module
  bookings.schemas.ts       optional: API-local schemas, or re-exports from @footconnect/shared
  reliability.ts            pure domain logic, unit-tested on its own
  *.test.ts                 unit tests (Vitest)
  *.integration.test.ts     tests against the real database
```

Request flow: `route → middleware → controller → service → repository`. Global middleware (auth, roles, validation, errors, request id) lives in `src/middleware/`. Shared infrastructure (Prisma, Redis, queue, transactions, idempotency, logging) lives in `src/lib/`.

A sub-feature with its own routes and rules may live in a nested folder that follows the same naming, for example `modules/pitches/game-options/game-options.{routes,controller,service,repository}.ts`. The parent module re-exports its service; other modules still import only through `*.service.ts`.

Modules: `auth`, `users`, `cities`, `teams`, `pitches`, `matchmaking`, `bookings`, `matches`, `tournaments`, `ratings`, `notifications`, `admin`, `health`. `social` is a deferred `501` stub.

### Rules

1. **Module boundary.** A module imports another module only through its `*.service.ts`, never its `*.repository.ts` or its Prisma tables. This keeps every module extractable later.
2. **Atomic transitions.** Cross-module transitions run inside one `withTransaction` (`src/lib/transaction.ts`). Services pass the transaction context down to each owning module's repository instead of reaching into other tables.
3. **PostgreSQL owns lifecycle state.** BullMQ jobs (`src/workers/`) only remind or expire. Every job re-reads current database state and is safe to retry.
4. **Idempotent commands.** Lifecycle commands take or derive an idempotency key (`src/lib/idempotency.ts`). A retry must return the earlier result, never a second Booking, match, rating change or penalty.
5. **Naming.** Module files are `<module>.<layer>.ts`. When adding a feature, add every layer it needs at once.

## Shared contracts (`packages/shared`)

One flat file per domain in `packages/shared/src/<domain>.ts` (`booking.ts`, `match.ts`, `pitch.ts`, …), each re-exported from `index.ts`. Each schema exports both the Zod schema and its inferred type. The API validates requests with these schemas and the desktop and mobile apps use the same ones for forms and responses. Add new shapes here rather than redefining them in an app.

## Frontend structure

The dashboard (desktop) and the mobile app call the API only through `@footconnect/api-client`, wrapped in each app's `src/lib/api.ts`, with TanStack Query for server state. The marketing site calls no API at all.

**Desktop (`apps/desktop`)**

- `src/routes/`: file-based TanStack Router routes, thin (`createFileRoute` plus `beforeLoad`/`loader`). `_authenticated.tsx` holds the session and password-change gates, `_authenticated/admin/route.tsx` the Admin gate. `src/routeTree.gen.ts` is generated; never edit it.
- `src/views/<Name>View.tsx`: page bodies.
- `src/components/ui/`: shadcn primitives, added with the CLI and never hand-edited. `src/components/<feature>/`: feature components.
- `src/lib/`: `api.ts`, `auth/` (session rules, auth store, gates), `credentials.ts` (the only `invoke` caller), `queryKeys.ts` (every query key), `themeVars.ts` (tokens to shadcn variables), pure helpers with unit tests next to them.
- `src-tauri/`: the Rust shell. It holds only official plugins, the tray icon and the three Credential Manager commands, which keep the refresh token.
- The app signs in with `surface: "desktop"` and gets its refresh token in the response body. `VITE_API_URL` is required for `tauri build`.

**Mobile (`apps/mobile/src`)**

- `screens/<Name>Screen.tsx`: one file per screen, flat. Navigators are wired in `App.tsx` and param types live in `navigation.ts`.
- `components/<feature>/`: feature components (`matchmaking/`, `pitch/`, `team/`, …) with an `index.ts` barrel.
- `components/ui/`: React Native Reusables components, added with `pnpm --filter @footconnect/mobile ui:add` and `ui:fonts`, never edited by hand. Styles are Tailwind classes from the theme in `global.css`, which `src/lib/theme-css.ts` generates from `@footconnect/ui`.
- `lib/`: API client, auth, pure helpers with unit tests next to them.

**Marketing site (`apps/landing/src`)**

- `pages/<Name>Page.tsx`: one file per route. Routes are defined in `lib/routes.ts`: French at the root, English under `/en`.
- `sections/<page>/`: page sections too large for the page file.
- `components/<feature>/`: shared components (`layout/`, `motion/`, `scene/`, …).
- `i18n/`: all visible text, one file per language.
- `lib/`: routing, launch config, SEO, token-to-CSS conversion, pure helpers with unit tests next to them.
- `main.tsx` is the browser entry. `prerender.tsx` is the build step that writes static HTML for each route, the sitemap and `robots.txt`.
- Styles use CSS variables built from the `marketing` section of `@footconnect/ui`, never ad-hoc values.

## Running things

```bash
pnpm install
cp .env.example .env                              # Supabase + Upstash credentials
pnpm --filter @footconnect/api prisma:migrate     # apply migrations
pnpm local-world                                  # private world for the whole product: Postgres, Redis, API and worker, migrated and seeded, then the dashboard window and Expo with its QR code. Ignores the database and Redis in .env. Needs Docker; the dashboard also needs Rust
pnpm local-world --fresh                          # the same, after deleting its data and seeding again
pnpm local-world --no-desktop                     # the same, without the dashboard
pnpm test-promotion --player player.a2 --case up  # give a Player of the local world a Promotion (docs/seed-accounts.md)
pnpm --filter @footconnect/api prisma:seed --confirm   # WIPES the database and lifecycle queue, then rebuilds the dev world (docs/seed-accounts.md). Without --confirm it only reports the target. Refuses any database or Redis that is not on this computer
pnpm --filter @footconnect/api create-admin --email <email> --name <name> --password <password>   # first Admin on a fresh environment; idempotent
pnpm --filter @footconnect/api delete-player --email <email>   # delete a Player's account for someone without the app. Only reports without --confirm (docs/operations/pilot-api.md)
pnpm dev                                          # all apps
pnpm --filter @footconnect/api worker:dev         # lifecycle worker (deadlines, reminders)
pnpm --filter @footconnect/desktop tauri dev      # desktop app (needs Rust + MSVC, see apps/desktop/AGENTS.md); not part of `pnpm dev`
```

Verification:

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm --filter @footconnect/api test:integration   # needs Docker; starts local RAM-backed Postgres + Redis, parallel
pnpm --filter @footconnect/api test:integration:changed   # only files affected by uncommitted changes
pnpm gate:client                                  # desktop frontend build + landing build + mobile typecheck
(cd apps/desktop/src-tauri && cargo test)         # desktop Rust tests (credentials)
pnpm --filter @footconnect/desktop test:e2e       # desktop end-to-end smoke suite (Windows, Docker, Rust); not in CI
```

API health: `GET http://localhost:4000/health` reports DB, Redis and worker status.

Pilot API (Render free plan: API and worker in one process, Render Key Value): `docs/operations/pilot-api.md`, described by `render.yaml`. A merge to `main` deploys it once CI passes and applies pending migrations. It shares the Supabase project `FootConnect` with local development, so `prisma:migrate` from a `.env` that points at Supabase changes the live pilot. Ask before running it. `prisma:seed` refuses to run there. To try the Player app, use `pnpm local-world`.

## Working agreements

- Branch from `dev` and open pull requests into `dev`. `main` holds releases only: it changes through a release pull request from `dev`, tagged `v<version>` (see `CONTRIBUTING.md`).
- New behaviour starts as a spec issue before code. Build only what the current spec or slice asks for.
- Put each new file where the structure above says. If a request doesn't fit it, ask before breaking it.
- When finishing, list every file created, moved or deleted with its full path.

## Agent skills

- **Issue tracker:** GitHub Issues on `titaosahraoui/Project_Foot` via `gh`. See `docs/agents/issue-tracker.md`.
- **Triage labels:** needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.
- **Domain docs:** single-context, root `GLOSSARY.md` + `docs/adr/`. See `docs/agents/domain.md`.
