# AGENTS.md — FootConnect

Orientation for agnet working in this repository.

## What this is

FootConnect is a "FIFA in real life" platform for amateur football:

- **Players** (mobile app) register, build a profile, create/join **teams**, **challenge** other teams to matches, **reserve pitches**, and use a **social** layer (feed, follows, chat).
- **Pitch owners** (web dashboard) list pitches, set availability/pricing, and manage reservations.

Full architecture & phased roadmap: [`docs/architecture.md`](docs/architecture.md).

## Stack

- Monorepo: **Turborepo + pnpm** (`pnpm-workspace.yaml`, `turbo.json`)
- Backend `apps/api`: **structured Express + TypeScript** (modular monolith), **Prisma**, **PostgreSQL (Supabase)**, **Redis (Upstash)**
- Web `apps/web`: **Next.js + TypeScript** (pitch-owner dashboard)
- Mobile `apps/mobile`: **React Native + Expo** (player app)
- Shared `packages/*`: `@footconnect/shared` (Zod + types), `@footconnect/api-client`, `@footconnect/ui`, `@footconnect/config`

## Layout

```
apps/api      Express modular monolith
apps/web      Next.js dashboard
apps/mobile   Expo RN app
packages/shared      Zod DTO schemas + inferred types (single source of truth)
packages/api-client  typed REST client (used by web + mobile)
packages/ui          design tokens
packages/config      tsconfig / eslint / prettier presets
infra/docker-compose.yml   Optional reference (cloud services used)
```

---

# Code Structure Rules

These rules apply to every file you create or move in this repo. Follow them without being asked.

## Backend (`apps/api`)

### Rule 1: One module = one folder, same shape every time

The backend is ONE deployable, split into modules under `apps/api/src/modules/<module>/`.
Every file of a feature lives together, uses the same base name, and follows the same order.

```
apps/api/src/
├── app.ts                        mounts every module router
├── middleware/                   GLOBAL middleware only (auth, validate, error handler, rate limit)
└── modules/
    └── teams/
        ├── teams.routes.ts       1. route        (endpoints only)
        ├── teams.middleware.ts   2. middleware   (ONLY if the module needs its own)
        ├── teams.controller.ts   3. controller   (request/response)
        ├── teams.service.ts      4. service      (business logic, the module's public surface)
        ├── teams.repository.ts   5. repository   (Prisma access, private to the module)
        └── invites/              sub-feature: same shape, same order
            ├── invites.routes.ts
            ├── invites.controller.ts
            ├── invites.service.ts
            └── invites.repository.ts
```

Bounded contexts: `auth`, `users`, `teams`, `pitches`, `bookings`, `matches` (challenges + results), `social`, `notifications`.

### Rule 2: Request flow order

`route → middleware (only if needed) → controller → service → repository`

- **Routes** only declare endpoints and attach middleware + controller handlers.
- **Middleware** sits between route and controller (auth, validation, permissions).
- **Controllers** parse the request with a DTO, call the service, send the response. No business logic, no Prisma.
- **Services** hold business logic. They are the only layer other modules may import.
- **Repositories** hold all Prisma/database access. No request/response logic.

### Rule 3: Module boundaries (the one discipline that matters)

A module may import another module's `*.service.ts`, but **never** another module's `*.repository.ts` or Prisma models directly.
This lets a module (e.g. `matches`) be extracted into its own service later without rework.

### Rule 4: DTOs live in `packages/shared` and mirror the module path

Zod schemas in `@footconnect/shared` are the single source of truth. A DTO is a Zod schema plus its inferred type.
It is imported by the API (request validation) and by web/mobile (forms/clients). Don't duplicate shapes in `apps/api`.

DTO path mirrors the module path exactly:

```
packages/shared/src/dtos/
└── teams/                              ↔ apps/api/src/modules/teams/
    ├── create-team.dto.ts
    ├── update-team.dto.ts
    └── invites/                        ↔ apps/api/src/modules/teams/invites/
        └── create-invite.dto.ts
```

Each DTO file exports the schema and the type:
`export const createTeamSchema = z.object({...}); export type CreateTeamDto = z.infer<typeof createTeamSchema>;`

### Rule 5: Naming

- Module files: `<name>.<layer>.ts` → `teams.controller.ts`, `teams.service.ts`, `teams.repository.ts`, `teams.routes.ts`, `teams.middleware.ts`.
- DTO files: `<action>-<feature>.dto.ts` → `create-team.dto.ts`.
- When adding a feature, create ALL its layer files at once at matching paths (skip `middleware` unless needed).

## Frontend (`apps/web` and `apps/mobile`)

### Rule 6: Components organized by parent path

- All components live in `src/components/`.
- Group them by the parent path of the page they belong to.
- Components used across many pages go in `src/components/common/`.

```
src/components/
├── common/Button.tsx
└── teams/
    ├── TeamCard.tsx
    └── invites/InviteForm.tsx
```

### Rule 7: Pages live in their own folder

- **Web (Next.js App Router):** pages live in `src/views/`. `src/app/` is for routing only: each `page.tsx` is a thin file that renders the matching view. Do NOT create `src/pages/` (Next.js would treat it as the Pages Router).
- **Mobile (Expo):** pages live in `src/screens/`. If Expo Router is used, `app/` stays thin, same idea as web.
- Short pages: a single file.
- Long pages with a multi-step flow: a folder for the page, with a `workflow/` subfolder for the steps.

```
src/views/                       (mobile: src/screens/)
├── Dashboard.tsx
└── teams/
    ├── TeamList.tsx
    └── invites/
        ├── InvitePage.tsx
        └── workflow/
            ├── Step1Details.tsx
            ├── Step2Review.tsx
            └── Step3Confirm.tsx
```

### Rule 8: Mirror paths

The path of a page matches the path of its components:
`views/teams/invites/` uses `components/teams/invites/`.
The frontend path also matches the backend module path (`modules/teams/invites`) and the DTO path (`dtos/teams/invites`) whenever the feature exists on both sides.

---

## Validation

Zod schemas in `@footconnect/shared` are the single source of truth (see Rule 4). Forms on web/mobile and request validation in the API use the same DTO.

## Running things

```bash
pnpm install                                   # install all workspaces
cp .env.example .env                            # configure env
pnpm --filter @footconnect/api prisma:migrate   # run migrations (Supabase)
pnpm --filter @footconnect/api prisma:seed      # seed initial accounts
pnpm dev                                        # run all apps via turbo
pnpm --filter @footconnect/api dev              # just the API
pnpm --filter @footconnect/web dev              # just the dashboard
pnpm --filter @footconnect/mobile start         # just the mobile app
pnpm typecheck && pnpm lint                     # checks across the repo
```

API health: `GET http://localhost:4000/health` (reports DB + Redis connectivity).

## Conventions

- Package scope is `@footconnect/*`; internal deps use `workspace:*`.
- TypeScript everywhere; shared tsconfig in `@footconnect/config`.
- Each phase of the roadmap gets its own spec before implementation. Don't build ahead of the current phase without a spec.

## Agent behavior

- Before creating any file, decide its location from the rules above.
- Never use a different layout, even if it is shorter.
- If a request does not fit these rules, ask before breaking them.
- When finishing, list every file created or moved with its full path.

## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues (titaosahraoui/Project_Foot) via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: root `GLOSSARY.md` + `docs/adr/`. See `docs/agents/domain.md`.
