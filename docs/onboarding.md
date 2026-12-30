# Onboarding

Welcome to FootConnect. This guide takes you from "what is this?" to your first merged pull request. Read the first two sections even if you won't write code.

- [The product in five minutes](#the-product-in-five-minutes)
- [The rules that matter most](#the-rules-that-matter-most)
- [How the system fits together](#how-the-system-fits-together)
- [Follow one match through the code](#follow-one-match-through-the-code)
- [Set up your machine](#set-up-your-machine)
- [Try the loop yourself](#try-the-loop-yourself)
- [Your first week](#your-first-week)
- [Things that catch people out](#things-that-catch-people-out)
- [Where to find answers](#where-to-find-answers)

## The product in five minutes

Amateur Teams in Algiers can usually find a pitch and a few friends. What's hard is finding a fair opponent, agreeing on a time, trusting them to turn up, and having a result that counts. FootConnect handles that whole chain.

![Home, challenge, book, verify and climb: the loop in the Player app](assets/player-app.jpg)

1. A **Captain** publishes when, where and in which Format their Team can play.
2. FootConnect recommends opponents and says why each one fits: level, distance, Format and time.
3. The Captain sends a **challenge**. The other Captain accepts or declines.
4. The challenging Captain, now the **Organizer**, books a Pitch at a fixed price.
5. The **Pitch Owner** confirms, and the match exists. Every Player of both Teams then says whether they're **In** or **Out**.
6. After the match, both Captains and the Pitch Owner each submit the score without seeing the others.
7. When the scores agree, the result is verified, and the **Elo** of both Teams and of the Players in their Lineups changes.

Pitch Owners get more than Bookings:

- Every Team has a **reliability** record, built from whether it turned up to past Bookings.
- Customers who call or walk in go on the same calendar, as **Direct Bookings**, so Players aren't offered that time.
- **Insights** shows what their Pitches took, what is unpaid and which hours stay empty.

**What we don't do:** take payments (Teams pay at the venue), run a social feed, or offer chat.

### Who uses which app

| Role            | App                      | How they get an account                        |
| --------------- | ------------------------ | ---------------------------------------------- |
| **Player**      | Mobile app               | Signs up in the app                            |
| **Pitch Owner** | Dashboard, a Windows app | An Admin creates it, with a temporary password |
| **Admin**       | The same dashboard       | Created from the command line or by the team   |

An account has exactly one Role ([ADR 0002](adr/0002-single-role-accounts-admin-provisioned-owners.md)). Captain isn't a Role: it's a Player's position on a Team.

### Words to get right

We use the same words in code, UI, issues and conversation. The [glossary](../GLOSSARY.md) has them all. These come up daily:

| Say                | Not                     | Meaning                                                                         |
| ------------------ | ----------------------- | ------------------------------------------------------------------------------- |
| **Team**           | Squad, club             | Players who play together under one Captain                                     |
| **Pitch**          | Field, venue            | One playing surface                                                             |
| **Booking**        | Reservation             | A request to use a Pitch for an agreed match                                    |
| **Game Option**    | Hourly rate, package    | A Format, a Duration and a fixed Price                                          |
| **Slot**           | Opening                 | A time a Game Option can be booked; never stored                                |
| **Reply**          | RSVP, attendance        | A Player's In or Out for one match                                              |
| **Direct Booking** | Walk-in, manual booking | Time given to a customer from outside FootConnect; it has no Teams and no match |

## The rules that matter most

[`design.md`](design.md) is the full rulebook. These shape most of the code:

| Rule                                | How it works                                                                                                                                                                                                                              |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Accepting isn't booking**         | An accepted challenge means "we agree to play". There's no match until the Pitch Owner confirms the Booking.                                                                                                                              |
| **A Pitch can't be double-booked**  | PostgreSQL itself refuses overlapping Bookings. Bookings, Direct Bookings and tournament matches are three tables, so whoever takes time locks the Pitch first ([ADR 0011](adr/0011-a-lock-keeps-bookings-and-direct-bookings-apart.md)). |
| **A Reply is only for the Team**    | The other Team and the Pitch Owner never see it. A Lineup the Captain sets always wins over a Reply.                                                                                                                                      |
| **Three scores**                    | All three agree: verified. Two agree: the third has 24 hours to dispute. None agree: an Admin decides.                                                                                                                                    |
| **Team Elo is zero-sum**            | What one Team gains the other loses. A new Team starts from its first Lineup's average Player Elo, or 1000.                                                                                                                               |
| **Only a verified result counts**   | It changes Team Elo and Player Elo together, exactly once.                                                                                                                                                                                |
| **Reliability isn't Elo**           | Elo says how well a Team plays. Reliability says whether it turns up.                                                                                                                                                                     |
| **An owner's cancellation is free** | If the Pitch Owner cancels, neither Team's reliability is affected.                                                                                                                                                                       |

A match moves through these states:

```mermaid
stateDiagram-v2
  [*] --> SCHEDULED: Pitch Owner confirms the Booking
  SCHEDULED --> CANCELLED: Booking cancelled
  SCHEDULED --> AWAITING_RESULTS: the first score arrives
  AWAITING_RESULTS --> VERIFIED: all three scores agree
  AWAITING_RESULTS --> CONSENSUS_PENDING: two scores agree
  AWAITING_RESULTS --> DISPUTED: no two scores agree
  CONSENSUS_PENDING --> VERIFIED: 24 hours without a dispute
  CONSENSUS_PENDING --> DISPUTED: the third party disputes
  DISPUTED --> VERIFIED: an Admin decides
  VERIFIED --> [*]
```

This shows the main paths. A result also needs both Teams to have turned up: if the Pitch Owner reports a no-show or a late cancellation, the match goes to `DISPUTED` for an Admin, even when the scores agree. [Three-party Result Consensus](design.md#three-party-result-consensus) covers missed deadlines too. The database also has a `NO_SHOW` match status, but the API never sets it: only the seed's sample history uses it.

## How the system fits together

```mermaid
flowchart TB
  mobile["Player app<br/>Expo, React Native"] --> client["packages/api-client"]
  desktop["Dashboard<br/>Tauri, React"] --> client
  shared["packages/shared<br/>Zod contracts"] -.-> client
  shared -.-> api
  client --> api["API<br/>Express"]
  api --> pg[("PostgreSQL")]
  api --> redis[("Redis")]
  redis --> worker["Lifecycle worker"]
  worker --> pg
```

Four ideas explain most of the design:

1. **One contract.** Every request and response shape is a Zod schema in `packages/shared`. The API validates with it, and both clients use the same types. Change a shape there first.
2. **One API, separate modules.** `apps/api` deploys as one program, split into modules such as `bookings` and `matches`. A module calls another only through its `*.service.ts`.
3. **PostgreSQL decides.** Every status lives in the database. The worker only reminds and expires, and it re-reads the database before acting, so a late or repeated job does no harm.
4. **Retries are safe.** Commands such as "send Booking request" carry an idempotency key. Sending twice returns the first result, not a second Booking.

Inside a module, a request always takes the same path:

```mermaid
flowchart LR
  r["routes<br/>URL and middleware"] --> c["controller<br/>validate, respond"] --> s["service<br/>business rules"] --> p["repository<br/>Prisma queries"] --> d[("PostgreSQL")]
```

[`architecture.md`](architecture.md) lists what each module owns.

## Follow one match through the code

Reading these files in order is the fastest way to understand the backend. All paths start at `apps/api/src/`.

| Step                          | Start here                                   | Rules worth reading                              |
| ----------------------------- | -------------------------------------------- | ------------------------------------------------ |
| Publish availability          | `modules/matchmaking/matchmaking.service.ts` | `modules/matchmaking/availability-rules.ts`      |
| Recommend opponents           | `modules/matchmaking/matchmaking.service.ts` | `modules/matchmaking/recommendation-score.ts`    |
| Work out free Slots           | `modules/pitches/pitches.service.ts`         | `modules/pitches/inventory.ts`                   |
| Request and confirm a Booking | `modules/bookings/bookings.service.ts`       | `modules/bookings/booking-compatibility.ts`      |
| Say who is coming             | `modules/matches/replies/replies.service.ts` | `modules/matches/kick-off-lineups.ts`            |
| Submit and compare scores     | `modules/matches/matches.service.ts`         | `modules/matches/result-consensus.ts`            |
| Update Elo                    | `modules/ratings/ratings.service.ts`         | `modules/ratings/elo.ts`                         |
| Update reliability            | `modules/bookings/bookings.service.ts`       | `modules/bookings/reliability.ts`                |
| Expire, remind and notify     | `workers/lifecycle.worker.ts`                | `modules/notifications/notifications.service.ts` |

The rules files are small, have no database calls, and have tests next to them.

## Set up your machine

### 1. Get access

Ask the maintainer for:

- Access to this GitHub repository
- The shared test environment's credentials, only if your work needs them. Local containers are enough to start.

### 2. Install the tools

| Tool                          | Needed for                                                                 |
| ----------------------------- | -------------------------------------------------------------------------- |
| Node.js 22+ and pnpm 11+      | Everything                                                                 |
| Docker                        | The local database and integration tests                                   |
| Expo Go on a phone            | Checking the Player app on a real device                                   |
| Rust and the MSVC build tools | The desktop app, Windows only ([setup](../apps/desktop/AGENTS.md#running)) |

### 3. Run it

Follow the [quick start](../README.md#quick-start). It uses local containers, so you can't damage shared data. The containers keep their data in memory: after they stop, run `prisma:migrate` and `prisma:seed --confirm` again.

Check the API with `http://localhost:4000/health`. It says `degraded` until the worker is running.

### 4. Open the apps

| App            | Command                                                | Opens at                |
| -------------- | ------------------------------------------------------ | ----------------------- |
| Player app     | `pnpm dev`, or `pnpm --filter @footconnect/mobile web` | The address Expo prints |
| Dashboard      | `pnpm --filter @footconnect/desktop tauri dev`         | Its own window          |
| Marketing site | `pnpm --filter @footconnect/landing dev`               | `http://localhost:3100` |

To use a real phone, start the [local world](seed-accounts.md#the-local-world) with `pnpm local-world` instead of `pnpm dev`. Install Expo Go, join the same Wi-Fi as your computer and scan the code it shows. If the app can't reach the API, set `EXPO_PUBLIC_API_URL` to your computer's network address, for example `http://192.168.1.20:4000`, and restart Expo.

## Try the loop yourself

The seed builds a small world with one live example of each stage. Every password is `password123`.

| Sign in as                    | On        | Try                                                            |
| ----------------------------- | --------- | -------------------------------------------------------------- |
| `captain.a@footconnect.local` | Mobile    | Find an opponent, book a Pitch, submit a score                 |
| `captain.b@footconnect.local` | Mobile    | Accept or decline a challenge                                  |
| `player.a2@footconnect.local` | Mobile    | See what a Player who isn't Captain can do                     |
| `owner@footconnect.local`     | Dashboard | Confirm a Booking request, add a Direct Booking, open Insights |
| `admin@footconnect.local`     | Dashboard | Resolve a disputed result, create a Pitch Owner                |

[`seed-accounts.md`](seed-accounts.md) describes everyone. Run the seed again whenever you want a fresh start.

## Your first week

**Day 1: see it**

- [ ] Read this guide and the [glossary](../GLOSSARY.md)
- [ ] Get the API, the worker and the Player app running
- [ ] Go through the loop as `captain.a`

**Days 2 and 3: understand it**

- [ ] Read [`design.md`](design.md), then [`architecture.md`](architecture.md)
- [ ] Skim the [decisions](adr/); each is about a page
- [ ] Follow one match through the code, using the table above
- [ ] Read the guide for the app you'll work on: [mobile](../apps/mobile/AGENTS.md), [desktop](../apps/desktop/AGENTS.md) or [landing](../apps/landing/AGENTS.md)

**Days 4 and 5: change it**

- [ ] Read [`CONTRIBUTING.md`](../CONTRIBUTING.md)
- [ ] Run every check on a clean checkout
- [ ] Pick a small issue with the maintainer and open your first pull request
- [ ] Fix anything in this guide that was wrong or missing

## Things that catch people out

- **The seed wipes the database.** `prisma:seed --confirm` empties the local database `.env` points at. It refuses any database that isn't on your computer, so it can't wipe the live pilot.
- **The pilot shares its database.** Local containers are yours. The Supabase project `FootConnect` serves both local development and the live **pilot** API, so a change there is live. Upstash is only for development; the pilot has its own Redis on Render.
- **Versions are very new.** Expo 58, Vite 8 and Tauri 2 are newer than most tutorials, and than most AI assistants' training. Check the docs for the exact version.
- **Some files are generated.** Never edit `apps/desktop/src/routeTree.gen.ts`, or anything in a `components/ui/` folder, by hand.
- **A browser isn't a phone.** Expo's web preview hides real layout problems. Check Player app changes in Expo Go before calling them done.
- **Expo Go isn't our own build.** Real pushes, Google sign-in and links that open the app work only in a build of ours. All three are also off until the owner switches them on: see the [pilot runbook](operations/pilot-api.md).
- **Times are stored in UTC** and shown in `Africa/Algiers`.
- **Integration tests don't run in CI.** Run `pnpm --filter @footconnect/api test:integration` yourself when you change the API.
- **Two things differ between the docs and the code.** The code is what runs today.
  - `design.md` gives Pitch Owners 12 hours to answer a Booking request; the code gives 24. The final number is still to be decided.
  - `design.md` lists a "Score requested" message, but it's only sent for a Tournament match whose score the Pitch Owner forgot. After an ordinary match, nothing is sent when it ends. Captains first hear about it when somebody else submits a score, or from the reminder 12 hours before the deadline.
- **`CLAUDE.md` and `AGENTS.md` are identical.** They guide people and AI agents alike. Edit both together.

## Where to find answers

| Question                      | Look in                                                   |
| ----------------------------- | --------------------------------------------------------- |
| What does this word mean?     | [`GLOSSARY.md`](../GLOSSARY.md)                           |
| What should happen when…?     | [`docs/design.md`](design.md)                             |
| Why did we choose this?       | [`docs/adr/`](adr/)                                       |
| Where does this code go?      | [`CLAUDE.md`](../CLAUDE.md)                               |
| How do I get a change merged? | [`CONTRIBUTING.md`](../CONTRIBUTING.md)                   |
| How does the pilot run?       | [`docs/operations/pilot-api.md`](operations/pilot-api.md) |
| What are we working on?       | The open spec issues on GitHub                            |

Still stuck? Ask the maintainer, then add the answer here for the next person.
