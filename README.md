<p align="center">
  <img src="docs/assets/banner.jpg" alt="FootConnect: find a fair opponent, book the Pitch, keep the score honest." width="100%">
</p>

<p align="center">
  <a href="https://github.com/titaosahraoui/Project_Foot/actions/workflows/ci.yml"><img src="https://github.com/titaosahraoui/Project_Foot/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status on main"></a>
</p>

<p align="center">
  <a href="docs/onboarding.md"><b>New here? Start with onboarding</b></a> ·
  <a href="docs/architecture.md">Architecture</a> ·
  <a href="docs/design.md">Product rules</a> ·
  <a href="GLOSSARY.md">Glossary</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

FootConnect is the infrastructure for competitive amateur football, piloting in Algiers. A Team says when it can play, gets matched with a fair opponent, books a Pitch at a fixed price, and plays. Both Captains and the Pitch Owner then submit the score, and only a verified result changes a Team's Elo.

> **Private repository.** The code, screenshots and documents here are confidential. Don't share them outside the team.

## The product

### Players use the mobile app

![Five Player app screens: Home, a challenge, booking a Pitch, a verified match and the Leaderboard](docs/assets/player-app.jpg)

### Pitch Owners and Admins use the Windows dashboard

![The dashboard's Today page: today's Bookings, the next kick-off, payments at the venue and a board of the owner's Pitches](docs/assets/dashboard-today.png)

Screenshots show the seeded development world, not real people or venues.

## The loop

```mermaid
flowchart LR
  A([Create a Team]) --> B[Say when<br/>you can play]
  B --> C[Find an<br/>opponent]
  C --> D[Agree<br/>to play]
  D --> E[Book<br/>a Pitch]
  E --> F[Play]
  F --> G[Verify<br/>the score]
  G --> H[Elo<br/>updates]
  H --> B
```

| Who             | Uses                | Does                                                                                              |
| --------------- | ------------------- | ------------------------------------------------------------------------------------------------- |
| **Player**      | Mobile app          | Joins Teams, says In or Out for each match and appears in Lineups                                 |
| **Captain**     | Mobile app          | Leads a Team: Team link, availability, challenges, Bookings and scores                            |
| **Pitch Owner** | Dashboard (Windows) | Sets Game Options, answers Booking requests, adds Direct Bookings, reports outcomes and the score |
| **Admin**       | Dashboard (Windows) | Creates Pitch Owner accounts and resolves disputes                                                |

Captain is a position on a Team, not a Role: a Captain signs in as a Player. Payment happens at the venue. Online payments, chat and a social feed are out of scope.

## How it is built

```mermaid
flowchart TB
  mobile["Player app<br/>apps/mobile · Expo"]
  desktop["Dashboard<br/>apps/desktop · Tauri"]
  landing["Marketing site<br/>apps/landing · static"]
  client["packages/api-client<br/>typed REST client"]
  api["API<br/>apps/api · Express"]
  worker["Lifecycle worker<br/>apps/api · BullMQ"]
  pg[("PostgreSQL<br/>source of truth")]
  redis[("Redis<br/>queues and rate limits")]

  mobile --> client
  desktop --> client
  client --> api
  api --> pg
  api --> redis
  redis --> worker
  worker --> pg
```

The marketing site stands alone: it never calls the API ([ADR 0003](docs/adr/0003-marketing-site-is-static-and-isolated.md)).

| Path                  | What it holds                                               | Guide                                                  |
| --------------------- | ----------------------------------------------------------- | ------------------------------------------------------ |
| `apps/api`            | Express API, lifecycle worker, Prisma schema and migrations | [Architecture](docs/architecture.md)                   |
| `apps/mobile`         | Player app: Expo 58, React Native 0.88                      | [Mobile guide](apps/mobile/AGENTS.md)                  |
| `apps/desktop`        | Dashboard: Tauri 2, Vite 8, React 19, Windows only          | [Desktop guide](apps/desktop/AGENTS.md)                |
| `apps/landing`        | Marketing site: Vite 8, React 19                            | [Landing guide](apps/landing/AGENTS.md)                |
| `packages/shared`     | Zod contracts and types, used by the API and both clients   | [Contracts](CLAUDE.md#shared-contracts-packagesshared) |
| `packages/api-client` | Typed REST client                                           |                                                        |
| `packages/ui`         | Design tokens and brand files                               | [Brand](packages/ui/brand/README.md)                   |
| `packages/config`     | TypeScript, ESLint and Prettier presets                     |                                                        |

## Quick start

You need Node.js 22+, pnpm 11+ and Docker. This runs everything against a throwaway database on your own machine:

```bash
pnpm install
cp .env.example .env
docker compose -f apps/api/docker-compose.test.yml up -d --wait
```

In `.env`, set the three connection strings to the local containers:

```bash
DATABASE_URL=postgresql://test:test@localhost:54329/footconnect_dev
DIRECT_URL=postgresql://test:test@localhost:54329/footconnect_dev
REDIS_URL=redis://localhost:63799
```

Then create the database, fill it and start the apps:

```bash
pnpm --filter @footconnect/api prisma:migrate          # creates the database and its tables
pnpm --filter @footconnect/api prisma:seed             # dry run: check that the target says localhost
pnpm --filter @footconnect/api prisma:seed --confirm   # WIPES that database, then builds the sample world
pnpm dev                                               # API, Player app and marketing site
pnpm --filter @footconnect/api worker:dev              # in a second terminal: deadlines and reminders
```

> **The seed wipes the database `.env` points at.** It refuses any database or Redis that isn't on your computer.

To try both apps together, `pnpm local-world` starts a seeded database, Redis, API, worker, the dashboard and Expo (for the Player app on a phone) in one command and ignores the connections in `.env`: see [The local world](docs/seed-accounts.md#the-local-world).

Sign in to the Player app as `captain.a@footconnect.local` with `password123`. The [onboarding guide](docs/onboarding.md#set-up-your-machine) covers phones, the desktop app and the other accounts.

## Checks

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm --filter @footconnect/api test:integration   # needs Docker
pnpm gate:client                                  # desktop and landing builds, mobile typecheck
```

CI runs the typecheck, lint, unit tests and builds on every pull request, and the Windows build when a change can affect the dashboard's Rust shell or installer. See [What CI runs](CONTRIBUTING.md#what-ci-runs). The integration tests don't run in CI, so run them yourself when you change the API.

## Documentation

| Read                                   | For                                                        |
| -------------------------------------- | ---------------------------------------------------------- |
| [Onboarding](docs/onboarding.md)       | Your first week: the product, the code, setup and habits   |
| [Product design](docs/design.md)       | Lifecycles, deadlines, and the Elo and reliability rules   |
| [Architecture](docs/architecture.md)   | Modules, runtime and boundaries                            |
| [Glossary](GLOSSARY.md)                | The words we use in code, UI and issues                    |
| [Decisions](docs/adr/)                 | Why things are the way they are                            |
| [Seed accounts](docs/seed-accounts.md) | Who to sign in as, and what each account shows             |
| [Operations](docs/operations/)         | The pilot API, desktop installs and observability          |
| [Agent and code guide](CLAUDE.md)      | Structure and rules for anyone, or any agent, writing code |
| [Security](SECURITY.md)                | Handling secrets and reporting a problem                   |

## Status

**v1.1.0, pilot stage.** The whole loop is built. FootConnect isn't open to the public yet: the Player app isn't in the app stores, and the dashboard's installer isn't code-signed. Specs 18 to 27 are merged into `dev` for the next release. The [changelog](CHANGELOG.md) lists what each release includes, what is waiting under **Unreleased**, and the known limits.
