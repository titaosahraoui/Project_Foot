# Player Elo, Team Strength and Divisions: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rate every Player on Verified Results, choose opponents by the Players a Team has now, and give Players and Teams a Division.

**Architecture:** Five slices, one PR each. Pure rules come first. Then `verifyMatchResult` hands both Lineups to `ratings`, which moves Team Elo and Player Elo in one transaction. `teams` derives Strength from the roster, and `matchmaking` uses it in place of Team Elo. The app then shows the new numbers.

**Tech Stack:** Express, Prisma 6, PostgreSQL, BullMQ, Zod, Vitest, Expo 58, React Native 0.88, TanStack Query 5.

**Spec:** `docs/design/player-elo-divisions-2026-12.md`, issue #236. Read both.

## Global Constraints

- **Never touch the shared database.** `.env` may point at Supabase, which is the live pilot. Don't run `prisma:migrate`, `prisma:seed --confirm` or `rebuild-player-ratings --confirm` unless `DATABASE_URL` and `DIRECT_URL` point at a local container. Integration tests start their own.
- **Merging to `main` applies the migration to the pilot.** Merging to `dev` doesn't. The old API version runs against the new schema for a moment, so the migration only adds.
- **Rules, with exact values:** start 1000; K 64 for a Player's first 4 rated matches, then 32; Team K 32; Divisions from 800, 900, 1000, 1100 and 1200; cushion 25; a missing Strength place counts as 1000.
- **Module boundary:** another module is reached only through its `*.service.ts`. `ratings` never imports `matches` or `teams`.
- **Contracts:** every field added to an existing shape is optional, as in [16.1], so the released app keeps working. API tests assert that the field is there.
- **Words:** Player Elo, Team Elo, Strength, Placement, Division. Never MMR, tier or "Rank" for a Division.
- **App:** rules live in pure helpers in `apps/mobile/src/lib/` with tests. A Division is always a word plus a shape, never colour alone, and never lime.
- **After editing `packages/shared`,** run `pnpm --filter @footconnect/shared build` before checking another package.
- **Each slice ends with** `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm gate:client`. Slices 1 to 3 also run `pnpm --filter @footconnect/api test:integration`. Independent checks can run side by side.
- **Commits** end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Subjects end with the slice, such as `[17.1]`.

## Review Focus

Five cases the spec implies, each with a test in the task named:

1. **A Player in two Teams whose results are verified at the same moment:** both changes count, neither is lost (Task 5).
2. **A match cancelled before kick-off:** no Lineup is kept (Task 4).
3. **A Captain who left the Team between the Booking and kick-off:** the saved Lineup is still kept, without them (Task 4).
4. **A Player who left a Team:** they no longer count in its Strength (Task 9).
5. **The new app against an API that doesn't send Strength yet:** it shows Team Elo instead of a blank or "NaN" (Task 13).

## Calls this plan makes

1. **`PlayerRatingHistory` also stores the match number** (1, 2, 3…). Without it, an old match couldn't say "Placement 2 of 4" later.
2. **The fourth match reveals the Elo, not the change.** The app shows "Placement done, Elo 1040", because a change would give away a number that was hidden.
3. **The migration sets existing Teams' Divisions** in SQL. The rebuild command handles only Players.
4. **Phone checks use a local database.** Spec 16's checklist seeded the shared one, which is no longer safe.

## Before you start

- **Base:** a fresh branch off `origin/dev`, one per slice: `feat/17.1-rating-rules`, `feat/17.2-rate-players`, `feat/17.3-strength`, `feat/17.4-app-divisions`, `feat/17.5-app-strength`. The spec and this plan are committed in the first one.
- **Order:** 17.1, 17.2, then 17.3 and 17.4 side by side, then 17.5.
- **Local world for the app:** follow the README's quick start, which uses containers. Run `prisma:seed` without `--confirm` first and read the target it prints.

## File map

| File                                                                                                | Holds                                                              |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `packages/shared/src/division.ts` (new)                                                             | Division limits, names, moves                                      |
| `packages/shared/src/rating.ts`                                                                     | Player rating shapes, `STARTING_ELO`, `PLACEMENT_MATCHES`          |
| `apps/api/src/modules/ratings/player-elo.ts` (new)                                                  | Pure Player Elo rules and a Team's starting Elo                    |
| `apps/api/src/modules/ratings/ratings.{service,repository,controller,routes}.ts`                    | Applying, reading and rebuilding Player ratings                    |
| `apps/api/src/modules/teams/strength.ts` (new)                                                      | Pure Strength rule                                                 |
| `apps/api/src/modules/teams/teams.{service,repository}.ts`                                          | Strength in a batch, saved Lineup at kick-off, Player Elo on cards |
| `apps/api/src/modules/matches/kick-off-lineups.ts` (new)                                            | Keeping the saved Lineup at kick-off                               |
| `apps/api/src/dev/rebuild-player-ratings.ts` and `apps/api/scripts/rebuild-player-ratings.ts` (new) | The rebuild command                                                |
| `apps/mobile/src/lib/player-elo-words.ts`, `apps/mobile/src/lib/strength-words.ts` (new)            | Every new sentence in the app                                      |
| `apps/mobile/src/components/stadium/DivisionBadge.tsx` (new)                                        | The placeholder badge                                              |

---

## Slice 17.1: rules and tables (#237)

### Task 1: Divisions and shared constants

**Files:**

- Create: `packages/shared/src/division.ts`, `packages/shared/src/division.test.ts`
- Modify: `packages/shared/src/index.ts`, `packages/shared/src/rating.ts`

**Interfaces, produces:**

```ts
// division.ts
export type DivisionLevel = 1 | 2 | 3 | 4 | 5 | 6;
export const divisionLevelSchema: z.ZodType<DivisionLevel>;
export const DIVISIONS: readonly {
  level: DivisionLevel;
  name: string;
  from: number | null;
}[];
export const DIVISION_CUSHION = 25;
export function divisionFor(elo: number): DivisionLevel;
export function nextDivision(
  current: DivisionLevel | null,
  elo: number,
): DivisionLevel;
export function divisionName(level: DivisionLevel): string;
// rating.ts
export const STARTING_ELO = 1000;
export const PLACEMENT_MATCHES = 4;
export const playerRatingSummarySchema; // { userId: uuid, elo: int | null, division: DivisionLevel | null, ratedMatches: int ≥ 0 }
export type PlayerRatingSummary = z.infer<typeof playerRatingSummarySchema>;
```

- [x] **Step 1: Write the failing tests**

```ts
it.each([
  [0, 1],
  [799, 1],
  [800, 2],
  [999, 3],
  [1000, 4],
  [1199, 5],
  [1200, 6],
  [1500, 6],
])("puts %i Elo in Division %i", (elo, level) =>
  expect(divisionFor(elo)).toBe(level),
);

it.each([
  [null, 1040, 4], // first Division
  [3, 1000, 4], // up as soon as the limit is reached
  [4, 999, 4],
  [4, 975, 4],
  [4, 974, 3], // 25 points of cushion
  [4, 1200, 6],
  [4, 790, 1], // can move more than one
  [1, 500, 1],
])("moves from %s at %i Elo to %i", (from, elo, to) =>
  expect(nextDivision(from as DivisionLevel | null, elo)).toBe(to),
);

it("names the six placeholder Divisions in order", () =>
  expect(DIVISIONS.map((d) => d.name)).toEqual([
    "Iron",
    "Bronze",
    "Silver",
    "Platinum",
    "Emerald",
    "Diamond",
  ]));
```

- [x] **Step 2: Run them.** `pnpm --filter @footconnect/shared exec vitest run src/division.test.ts`. Expected: FAIL, module not found.
- [x] **Step 3: Implement** the interface above. `DIVISIONS` is the only place that holds a limit or a name.
- [x] **Step 4: Run them again.** Expected: PASS. Build the package.
- [x] **Step 5: Commit** `feat(shared): Divisions and Player rating constants [17.1]`.

### Task 2: The pure rules

**Files:**

- Create: `apps/api/src/modules/ratings/player-elo.ts`, `player-elo.test.ts`, `apps/api/src/modules/teams/strength.ts`, `strength.test.ts`

**Interfaces:**

- Consumes: `expectedScore(rating, opponent)` from `ratings/elo.ts`; `STARTING_ELO`, `PLACEMENT_MATCHES`.
- Produces:

```ts
// player-elo.ts
export interface RatedPlayer {
  userId: string;
  elo: number;
  ratedMatches: number;
}
export interface PlayerEloChange {
  userId: string;
  before: number;
  expected: number;
  actual: 0 | 0.5 | 1;
  kFactor: 32 | 64;
  change: number;
  after: number;
  matchNumber: number;
}
/** Drops anyone named on both sides. */
export function ratedSides(
  home: RatedPlayer[],
  away: RatedPlayer[],
): { home: RatedPlayer[]; away: RatedPlayer[] };
/** Rounded Lineup average, or 1000 for an empty Lineup. */
export function startingTeamElo(lineup: RatedPlayer[]): number;
export function calculatePlayerChanges(input: {
  home: RatedPlayer[];
  away: RatedPlayer[]; // already through ratedSides
  homeTeamElo: number;
  awayTeamElo: number; // stand in for an empty Lineup
  homeScore: number;
  awayScore: number;
}): { home: PlayerEloChange[]; away: PlayerEloChange[] };
// strength.ts
export function strength(elos: readonly number[], places: number): number;
```

- [x] **Step 1: Write the failing tests.** `side(elo, ratedMatches = 4)` builds five Players with those values.

| Test                    | Input                                                    | Expected                                                             |
| ----------------------- | -------------------------------------------------------- | -------------------------------------------------------------------- |
| level win               | 1000 v 1000, 1–0                                         | home +16 each, away −16 each                                         |
| win against stronger    | 1000 v 1100, 1–0                                         | +20, −20                                                             |
| win against weaker      | 1000 v 900, 1–0                                          | +12, −12                                                             |
| draw against stronger   | 1000 v 1100, 1–1                                         | +4, −4                                                               |
| Placement counts double | one home Player with `ratedMatches: 3`, 1000 v 1000, 1–0 | that Player +32 with `kFactor` 64 and `matchNumber` 4; teammates +16 |
| fifth match is normal   | `ratedMatches: 4`                                        | `kFactor` 32, `matchNumber` 5                                        |
| uses the Lineup average | home Elos 800, 900, 1000, 1100, 1200 v 1000              | every home Player +16                                                |
| no opposing Lineup      | 1000 v `[]`, `awayTeamElo` 1100, 1–0                     | home +20, away `[]`                                                  |
| no own Lineup           | `[]` v 1000                                              | home `[]`, away still rated                                          |
| both sides mirror       | gaps from 0 to 400 in steps of 7, all placed             | home change equals minus the away change                             |
| in both Lineups         | same `userId` on each side                               | absent from both sides of `ratedSides`                               |
| starting Elo            | 1250, 1250, 1251, 1251, 1251 / `[]`                      | 1251 / 1000                                                          |
| Strength, best five     | `[1300, 1200, 1100, 1000, 900, 800]`, 5                  | 1100                                                                 |
| Strength, short roster  | `[1300]`, 5 / `[]`, 5                                    | 1060 / 1000                                                          |

- [x] **Step 2: Run them.** `pnpm --filter @footconnect/api exec vitest run src/modules/ratings/player-elo.test.ts src/modules/teams/strength.test.ts`. Expected: FAIL.
- [x] **Step 3: Implement.** Average without rounding. Round the change as `Math.sign(x) * Math.round(Math.abs(x))`, never `-0`. An Elo never goes below 0.
- [x] **Step 4: Run them again.** Expected: PASS.
- [x] **Step 5: Commit** `feat(api): Player Elo and Strength rules [17.1]`.

### Task 3: Tables and documents

**Files:**

- Modify: `apps/api/prisma/schema.prisma`, `GLOSSARY.md`, `docs/design.md`, `CLAUDE.md` and `AGENTS.md` (the spec table, identical in both)
- Create: `apps/api/prisma/migrations/<timestamp>_player_ratings_and_divisions/migration.sql`, `docs/adr/0007-a-team-has-two-visible-numbers.md`
- Test: `apps/api/src/modules/ratings/player-ratings.migration.integration.test.ts`, following `matches.migration.integration.test.ts`

**Interfaces, produces:**

- `PlayerRating` (`player_ratings`): `userId` primary key and foreign key with cascade, `rating Int @default(1000)`, `matchesPlayed Int @default(0)`, `division Int?`, timestamps.
- `PlayerRatingHistory` (`player_rating_histories`): `id`, `userId`, `teamId`, `matchId`, `ratingBefore`, `expectedScore` and `actualScore` as `Decimal(6,4)`, `kFactor`, `ratingChange`, `ratingAfter`, `matchNumber`, `createdAt`. Unique `[matchId, userId]`, index `[userId, createdAt]`. All three foreign keys cascade.
- `TeamRating.division Int?`.
- `MatchLineupSnapshot.source MatchLineupSource @default(CAPTAIN)`, enum `CAPTAIN | SAVED_LINEUP`.

- [x] **Step 1: Write the failing test:** the tables and columns exist; a second history row for the same match and Player is refused; deleting a User deletes their rating rows.
- [x] **Step 2: Run it.** `pnpm --filter @footconnect/api test:integration src/modules/ratings/player-ratings.migration.integration.test.ts`. Expected: FAIL.
- [x] **Step 3: Write the schema and the SQL.** Generate the SQL with `prisma migrate diff` between the committed schema and the edited one, so no database is needed. Then add:

```sql
UPDATE "team_ratings"
SET "division" = LEAST(6, GREATEST(1, FLOOR("rating" / 100.0)::int - 6))
WHERE "matchesPlayed" > 0;
```

- [x] **Step 4: Run it again.** Expected: PASS.
- [x] **Step 5: Write the documents** from the spec's "The words" and "Documents to update". The ADR records approaches A, B and C, why B won, and that Strength is visible on purpose. In `design.md`, change only rules in this slice; each later slice updates its own screens.
- [x] **Step 6: Commit** `feat(api): tables for Player ratings and Divisions [17.1]`, then run the slice's checks and open the PR.

---

## Slice 17.2: rating Players (#238)

### Task 4: Keep the saved Lineup at kick-off

**Files:**

- Create: `apps/api/src/modules/matches/kick-off-lineups.ts`, `kick-off-lineups.integration.test.ts`
- Modify: `matches.service.ts` (re-export, queue the job in `scheduleFromConfirmedBooking` beside both `result-deadline` calls, reconciliation), `matches.repository.ts` (`source` on `CreateLineupSnapshotData`; `startAt` in `findActiveMatchesForReconciliation`), `teams.service.ts`, `apps/api/src/lib/queue.ts`, `apps/api/src/workers/lifecycle.worker.ts`

**Interfaces, produces:**

```ts
// teams.service.ts: null when nothing is saved for the Format. `slots` holds active members only.
export function getSavedLineup(
  teamId: string,
  format: FormatCode,
  tx?: RepositoryContext,
): Promise<{
  formationCode: string;
  updatedAt: Date;
  slots: {
    userId: string;
    displayName: string;
    avatarUrl: string | null;
    primaryPosition: PlayerPosition | null;
    positionCode: string;
    sortOrder: number;
  }[];
} | null>;
// kick-off-lineups.ts, re-exported by matches.service.ts
export function keepLineupsAtKickOff(
  matchId: string,
  now?: Date,
  tx?: RepositoryContext,
): Promise<{ keptTeamIds: string[] }>;
export function getActiveLineupLocks(
  tx?: RepositoryContext,
): Promise<{ resourceId: string; deadline: Date }[]>;
```

- Job name: `"lineup-lock"`, at the match's `startAt`.

- [x] **Step 1: Write the failing tests**
  - keeps the saved Lineup of a Team that submitted none, with `source` `SAVED_LINEUP`, version 1 and `submittedById` the match's designated Captain
  - leaves a submitted Lineup alone
  - does nothing before `startAt`
  - keeps nothing when the saved Lineup changed at or after `startAt`, or none is saved for the match's Format
  - drops Players who left; keeps nothing when nobody is left
  - **keeps the Lineup without a Captain who left before kick-off** (Review Focus 3)
  - **keeps nothing for a `CANCELLED` or `NO_SHOW` match** (Review Focus 2)
  - run twice, and run twice at once: one snapshot per Team
  - the worker handles `lineup-lock`, and reconciliation queues it for scheduled matches and those awaiting results
- [x] **Step 2: Run them.** `pnpm --filter @footconnect/api test:integration src/modules/matches/kick-off-lineups.integration.test.ts`. Expected: FAIL.
- [x] **Step 3: Implement.** Take `repo.lockMatch(matchId, tx)` first, then re-read the match and its current snapshots. Write snapshots directly, because `submitMatchLineup` refuses after kick-off and requires a full Lineup.
- [x] **Step 4: Run them again,** with `src/workers`. Expected: PASS.
- [x] **Step 5: Commit** `feat(api): keep the saved Lineup at kick-off [17.2]`.

### Task 5: Move Player Elo with Team Elo

**Files:**

- Modify: `packages/shared/src/rating.ts`, `ratings.service.ts`, `ratings.repository.ts`, `matches/result-verification.ts`
- Test: create `ratings/player-ratings.integration.test.ts`; update `apply-verified-result.integration.test.ts` and `one-result-one-rating.integration.test.ts` where a Team's first match now sets its starting Elo

**Interfaces:**

- Consumes: Tasks 1 to 4.
- Produces:

```ts
// applyVerifiedResultInputSchema gains, each defaulting to []:
homePlayerIds: string[]; awayPlayerIds: string[];
export type ApplyVerifiedResultInput = z.input<typeof applyVerifiedResultInputSchema>;
// ratings.repository.ts: creates missing rows, then locks in userId order
export function lockPlayerRatings(userIds: string[], db: RepositoryContext): Promise<{ userId: string; rating: number; matchesPlayed: number; division: number | null }[]>;
// ratings.service.ts: real values for internal use, 1000 and 0 when there is no row
export function getPlayerElos(userIds: string[], tx?: RepositoryContext): Promise<Map<string, RatedPlayer>>;
```

- [x] **Step 1: Write the failing tests**
  - established Teams and placed Players at 1000, 1–0: both Teams move 16, all ten Players move 16, ten history rows
  - a new Team with a Lineup of placed 1250 Players beats an established Team at 1000: its history reads 1250, +6, 1256; the other Team 1000, −6, 994
  - a new Team without a Lineup starts at 1000
  - a Player's Division is empty after three rated matches and set after the fourth; a Team's is set after its first
  - a Player at 1000 in Division 4 who drops to 984 keeps it
  - neither Team has a Lineup: Teams move, no Player rows
  - a retry changes nothing and adds no rows
  - a failure after the Player rows are written rolls back Teams and Players
  - **two matches sharing a Player, verified at once: both changes are in the final Elo and the match numbers are 1 and 2** (Review Focus 1)
  - verifying with the worker down keeps the saved Lineup first, then rates it
- [x] **Step 2: Run them.** Expected: FAIL.
- [x] **Step 3: Implement.** In `verifyMatchResult`, inside `if (!result.ratingAppliedAt)`: call `keepLineupsAtKickOff`, read the current snapshots, pass the ids. In `applyVerifiedResult`: lock Teams as today, then Players; set a starting Elo when `matchesPlayed` is 0; compute both; write both. The Team's `ratingBefore` is its starting Elo.
- [x] **Step 4: Run** `pnpm --filter @footconnect/api test:integration src/modules/ratings src/modules/matches src/modules/admin`. Expected: PASS.
- [x] **Step 5: Commit** `feat(api): rate Players on a Verified Result [17.2]`.

### Task 6: Send the numbers

**Files:**

- Modify: `packages/shared/src/{team,rating,match}.ts`, `packages/api-client/src/index.ts`, `ratings.{service,controller,routes}.ts`, `teams.service.ts` (`toPlayerCard`), `matches.service.ts` (`getMatchDetail`)
- Test: `ratings/player-ratings.integration.test.ts`, `teams/teams.integration.test.ts`, `ratings/ratings-standings.integration.test.ts`

**Interfaces, produces:**

```ts
playerCardSchema.playerRating?: PlayerRatingSummary;
teamCompetitiveSummarySchema.division?: DivisionLevel | null; // null while Unranked
teamRatingSummarySchema.division?, leaderboardEntrySchema.division?: DivisionLevel | null;
matchDetailSchema.viewerPlayerRating?: { matchNumber: number; change: number | null; after: number | null } | null;
export function getPlayerRatingSummaries(userIds: string[], tx?: RepositoryContext): Promise<Map<string, PlayerRatingSummary>>;
export function getPlayerMatchChange(matchId: string, userId: string, tx?: RepositoryContext): Promise<MatchDetail["viewerPlayerRating"]>;
// GET /api/v1/ratings/players/:userId, and api-client: getPlayerRating(userId): Promise<PlayerRatingSummary>
```

- [x] **Step 1: Write the failing tests**
  - during Placement, `elo` and `division` are null and `ratedMatches` counts; the hidden number is nowhere in the response body
  - after four rated matches, both are sent, on the card and on the endpoint
  - a Player with no rows gets `{ elo: null, division: null, ratedMatches: 0 }`; an unknown user gets 404; a signed-out caller gets 401
  - Team, Team rating and Leaderboard rows carry the Division, null while Unranked
  - match detail: null when the viewer wasn't rated; `change` and `after` null for matches 1 to 3; `after` only for match 4; both from match 5
- [x] **Step 2: Run them.** Expected: FAIL.
- [x] **Step 3: Implement.** Load Player ratings in one batch per request, as `getAppearances` does.
- [x] **Step 4: Run them again.** Expected: PASS.
- [x] **Step 5: Commit** `feat(api): send Player Elo and Divisions [17.2]`.

### Task 7: The rebuild command

**Files:**

- Create: `apps/api/src/dev/rebuild-player-ratings.ts`, `rebuild-player-ratings.integration.test.ts`, `apps/api/scripts/rebuild-player-ratings.ts` (modelled on `create-admin.ts`)
- Modify: `apps/api/package.json` (`"rebuild-player-ratings": "tsx scripts/rebuild-player-ratings.ts"`), `matches.service.ts`, `ratings.service.ts`, `docs/operations/pilot-api.md`

**Interfaces, produces:**

```ts
// matches.service.ts: ordered by verifiedAt, then matchId; current snapshots only
export function getVerifiedLineupsInOrder(
  tx: RepositoryContext,
): Promise<
  {
    matchId: string;
    homeTeamId: string;
    awayTeamId: string;
    homeScore: number;
    awayScore: number;
    verifiedAt: Date;
    homePlayerIds: string[];
    awayPlayerIds: string[];
  }[]
>;
export function rebuildPlayerRatings(options: {
  confirm: boolean;
}): Promise<{ matches: number; players: number; written: boolean }>;
```

**Changed while building:** the function is `getVerifiedLineups`, in no order. The replay follows the Teams' `RatingHistory.createdAt`, the order Elo was really applied in. The worker can verify a match late with its deadline as `verifiedAt`, so ordering by `verifiedAt` gave numbers that differ from live play.

- [x] **Step 1: Write the failing tests**
  - after live play, deleting the Player rows and rebuilding gives identical ratings, Divisions and history values
  - without `confirm`, nothing is written and the counts are right
  - running it twice gives the same rows; Team ratings and histories are untouched
- [x] **Step 2: Run them.** Expected: FAIL.
- [x] **Step 3: Implement** in one transaction that starts with `LOCK TABLE player_ratings IN SHARE ROW EXCLUSIVE MODE`. An empty opposing Lineup uses that Team's `RatingHistory.ratingBefore`. The script prints the database host and the counts, and writes only with `--confirm`.
- [x] **Step 4: Run them again.** Expected: PASS. Document the command in `pilot-api.md`, with a line that only the owner decides to run it there.
- [x] **Step 5: Commit** `feat(api): rebuild Player ratings from Verified Results [17.2]`.

### Task 8: The seed

**Files:** modify `apps/api/src/dev/{seed-world.ts,seed.ts,seed.integration.test.ts}`, `docs/seed-accounts.md`

- [x] **Step 1: Write the failing tests**
  - every Player's rating equals a rebuild of the seeded world
  - Bab El Oued FC's Players have the highest Player Elo of Teams A to H
  - `player.b6` (Casbah United) has 2 rated matches and is in Placement; `player.b5` has 6
  - the new Team `i`, **Algiers Select**, is Unranked, has Strength above 1050 for 5v5, and has an open window the same evening as Atlas Hydra FC's
  - Team rating totals follow each Team's starting Elo plus its changes, replacing the check that the average is always 1000
- [x] **Step 2: Run them.** `pnpm --filter @footconnect/api test:integration src/dev/seed.integration.test.ts`. Expected: FAIL.
- [x] **Step 3: Implement.** Team `i` has no new accounts: its Captain is `player.f2`, with `player.f3`, `player.f4`, `player.c2` and `player.c3`. `player.b6` takes `player.b5`'s place in the two newest `CORE_FIXTURES`. Use the functions from Task 2.
- [x] **Step 4: Run them again.** Expected: PASS. Update `seed-accounts.md`.
- [x] **Step 5: Commit** `feat(api): seed Player Elo and a strong new Team [17.2]`, run the slice's checks and open the PR.

---

## Slice 17.3: matchmaking on Strength (#239)

### Task 9: Recommendations and sending a challenge

**Files:**

- Modify: `teams.service.ts`, `matchmaking/recommendation-score.ts`, `matchmaking/matchmaking.service.ts` (`getRecommendations` and the re-check in `createChallenge`), `packages/shared/src/matchmaking.ts`, `apps/api/src/test/integration-helpers.ts`
- Test: create `matchmaking/strength-matching.integration.test.ts`; update the matchmaking tests that set a `teamRating`

**Interfaces, produces:**

```ts
// teams.service.ts: one query for rosters, one for Player Elos
export const strengthKey: (teamId: string, format: FormatCode) => string;
export function getTeamStrengths(requests: { teamId: string; format: FormatCode }[], tx?: RepositoryContext): Promise<Map<string, number>>;
// recommendation-score.ts: `elo` becomes `strength`, `eloDifference` becomes `strengthDifference`,
// and the reason ELO_DIFF_EXCEEDS_TOLERANCE becomes STRENGTH_DIFF_EXCEEDS_TOLERANCE
// matchmaking.ts contracts
recommendedTeamSummarySchema.strength?: number;
recommendationExplanationSchema.strengthDifference?: number; recommendationExplanationSchema.strengthScore?: number;
paginatedRecommendationsSchema.yourStrength?: number | null; // null when the window is closed or due
// integration-helpers.ts: sets the active members' Player Elo so the Team has this Strength
export function setTeamStrength(teamId: string, format: FormatCode, target: number): Promise<void>;
```

- [x] **Step 1: Write the failing tests**
  - a new Team of 1250 Players is not offered a Team at Strength 1000, and is offered one at 1200, both within 150
  - an existing Team at 1000 Elo whose roster gains five 1250 Players stops being offered Teams at 1000
  - leaving strong Players out of the saved Lineup changes nothing
  - **a Player who left the Team doesn't count** (Review Focus 4)
  - the gap of 150 is accepted and 151 refused, in the list and when sending; sending refuses with 422
  - `score` for a Strength gap of 75 and distance 0, with both ranges 150, is 68
  - `eloDifference` is the real Team Elo gap, and `eloScore` equals `strengthScore`
  - the number of queries doesn't grow with the number of candidates
- [x] **Step 2: Run them.** Expected: FAIL.
- [x] **Step 3: Implement.** Places come from `SUPPORTED_FORMATIONS[format].playerCount`. For one active member, `setTeamStrength` stores `1000 + places * (target - 1000)`.
- [x] **Step 4: Run** `pnpm --filter @footconnect/api test:integration src/modules/matchmaking src/core-mvp`. Expected: PASS.
- [x] **Step 5: Commit** `feat(api): choose opponents by Strength [17.3]`.

### Task 10: Strength on challenges

**Files:** modify `matchmaking.service.ts` (`getChallengeDetail`, `listInboxChallenges`, `listOutboxChallenges`), `challenge-api.integration.test.ts`, `docs/design.md` (the fit score)

- [x] **Step 1: Write the failing test:** the detail, Received and Sent all carry both Teams' `strength` for the challenge's own Format, including a list that mixes 5v5 and 11v11.
- [x] **Step 2: Run it.** Expected: FAIL.
- [x] **Step 3: Implement** with one `getTeamStrengths` call per request. Replace the four `?? 1200` fallbacks with `STARTING_ELO`.
- [x] **Step 4: Run it again.** Expected: PASS.
- [x] **Step 5: Commit** `feat(api): Strength on challenges [17.3]`, run the slice's checks and open the PR.

---

## Slice 17.4: Player Elo and Divisions in the app (#240)

### Task 11: The words and the badge

**Files:** create `apps/mobile/src/lib/player-elo-words.ts` and its test, `apps/mobile/src/components/stadium/DivisionBadge.tsx`; modify the `stadium` barrel and `packages/ui/src/tokens.ts` (six Division colours, none lime)

**Interfaces, produces:**

```ts
export function playerEloWords(r: PlayerRatingSummary | undefined): {
  value: string | null;
  caption: string;
  label: string;
};
export function matchChangeWords(
  v: MatchDetail["viewerPlayerRating"],
): string | null;
export function DivisionBadge(props: {
  level: DivisionLevel;
  size?: "sm" | "md" | number; // a number is the word's size on a player card
}): JSX.Element; // a shape with the level's word
```

- [x] **Step 1: Write the failing tests**

| Input                                            | Expected                                                                    |
| ------------------------------------------------ | --------------------------------------------------------------------------- |
| `{ elo: null, division: null, ratedMatches: 2 }` | value `null`, caption "Placement 2 of 4", label "Placement, 2 of 4 matches" |
| `{ elo: 1040, division: 4, ratedMatches: 9 }`    | value "1040", caption "Platinum", label "Elo 1040, Platinum"                |
| `undefined`                                      | value `null`, caption "", label ""                                          |
| match 3 / match 4 after 1040                     | "Placement 3 of 4" / "Placement done, Elo 1040"                             |
| match 9, change 14 / −9 / 0                      | "You +14" / "You −9" / "You ±0"                                             |
| `null` or `undefined`                            | `null`                                                                      |

- [x] **Step 2: Run them.** `pnpm --filter @footconnect/mobile exec vitest run src/lib/player-elo-words.test.ts`. Expected: FAIL.
- [x] **Step 3: Implement.** Names come from `divisionName`. The badge is one item for a screen reader.
- [x] **Step 4: Run them again.** Expected: PASS.
- [x] **Step 5: Commit** `feat(mobile): Player Elo words and the Division badge [17.4]`.

### Task 12: The screens

**Files:**

- Modify: `components/team/{PlayerCardTile,LineupPitch,TeamPage}.tsx`, `screens/LineupPickScreen.tsx`, `components/profile/PlayerCard.tsx`, `lib/profile-card.ts`, `components/home/StandingBoard.tsx`, `components/leaderboard/{LeaderboardRow,Podium,YourStanding}.tsx`, `components/match/ResultCard.tsx`, `lib/match-scoreboard.ts`, `lib/query-keys.ts`, all under `apps/mobile/src/`, and `docs/design.md`
- Test: `lib/profile-card.test.ts`, `lib/match-scoreboard.test.ts`

- [x] **Step 1: Write the failing tests:** `profileNumbers` returns `{ teams, captainOf }` without `bestElo`; `matchHero(...).result.player` is `matchChangeWords`' text, and null when the viewer wasn't rated.
- [x] **Step 2: Run them.** Expected: FAIL.
- [x] **Step 3: Implement each screen**
  - **Player card:** a placed Player shows Elo in the big slot, with the position code smaller under it and a small badge. In Placement, the code stays big and the caption shows under the name.
  - **Profile:** Player Elo with its badge replaces Best Elo, read from `api.getPlayerRating`.
  - **Home and Leaderboard:** the badge beside Team Elo; none while Unranked.
  - **Match page:** the player line under the Team's change, shown once the count lands.
- [x] **Step 4: Run** `pnpm --filter @footconnect/mobile typecheck` and `pnpm --filter @footconnect/mobile test`. Expected: PASS.
- [x] **Step 5: Check on Expo web** at 390 × 844 on the local world: `captain.a`, `player.b6` (Placement 2 of 4), `captain.h` (nobody rated).
- [ ] **Step 6: Commit** `feat(mobile): Player Elo, Placement and Divisions [17.4]`, run the slice's checks and open the PR with Spec 16's iPhone checklist, on the local world.

---

## Slice 17.5: Strength in the app (#241)

### Task 13: Opponents, challenges and availability

**Files:**

- Create: `apps/mobile/src/lib/strength-words.ts` and its test
- Modify: `lib/{standing,fit-words,challenge-board}.ts` and their tests, `components/home/WindowOpponents.tsx`, `components/matchmaking/{OpponentRow,OpponentStrip,ChallengeRow,VersusHero}.tsx`, `screens/{TeamCardScreen,RecommendedOpponentsScreen,LookingForMatchEditorScreen}.tsx`, `docs/design.md`

**Interfaces, produces:**

```ts
/** Strength when the API sends it, otherwise Team Elo, with the word to show beside it. */
export function level(team: { elo: number; strength?: number }): {
  value: number;
  unit: "Strength" | "Elo";
};
export function levelGap(mine: number | null, theirs: number): string | null;
```

**Changed while building:**

- The Team card gets your Strength as a `yourLevel` param, from the page of recommendations that opened it, so `navigation.ts`, `HomeScreen` and `PlayScreen` changed too.
- The rows and tiles share one part, `components/matchmaking/LevelNumber.tsx`.
- The Strength range also offers "Within 500". The spec says Captains can widen to it, but the choices stopped at 300.

- [x] **Step 1: Write the failing tests**
  - `level({ elo: 1000, strength: 1180 })` is 1180 and "Strength"
  - **`level({ elo: 1010 })` is 1010 and "Elo"** (Review Focus 5)
  - `levelGap(1140, 1180)` is "40 above you"; equal is "Level with you"; `levelGap(null, 1180)` is `null`
  - `versus` reads "El Biar Sporting is 40 stronger than you", "… 40 weaker than you", or "Level on Strength"
  - `describeFit` reads "Close in level (Strength within 40), …" up to a gap of 100, then "Strength 120 apart, …"
- [x] **Step 2: Run them.** Expected: FAIL.
- [x] **Step 3: Implement.** The Team card also keeps Elo, Rank and W-D-L, with "Unranked" where there is no Elo. The editor's field reads "Strength range" with "Within 150". The empty Opponents page reads "No Team within 150 Strength yet." with **Change the window**, which opens the editor. The gap uses `yourStrength`.
- [x] **Step 4: Run** the app's typecheck and tests. Expected: PASS.
- [x] **Step 5: Check on Expo web:** as `captain.a`, Algiers Select shows its Strength and "Unranked", and the gap matches the API.
- [x] **Step 6: Commit** `feat(mobile): show Strength when choosing an opponent [17.5]`.

### Task 14: The marketing site

**Files:** modify `apps/landing/src/i18n/{en,fr}.ts`, `docs/adr/0003-marketing-site-is-static-and-isolated.md`

- [x] **Step 1: Change the copy** in both languages. Recommendations use a close **Strength** ("un niveau proche" in French), and the sample opponents read "Strength 1 040". "Elo belongs to the Team" becomes "Each Team and each Player has an Elo". The sentence that a Team shows as Unranked stays.
- [x] **Step 2: Amend ADR 0003.** It rules out individual player ratings and tiers. Note that Player Elo and Divisions shipped with Spec 17, so the site may now describe them. Invented totals and testimonials stay ruled out. Update the same rule at the top of `en.ts`.
- [x] **Step 3: Run** `pnpm --filter @footconnect/landing test`, `typecheck` and `build`. Expected: PASS.
- [ ] **Step 4: Commit** `docs(landing): Player Elo and Strength [17.5]`, run the slice's checks and open the PR with the iPhone checklist.

---

## Going live

Only the owner starts these, in this order:

1. Merge `dev` into `main`. The deploy applies the migration to the pilot.
2. Run `rebuild-player-ratings` without `--confirm` against the pilot and read the counts.
3. Run it with `--confirm`.
4. Publish the marketing site and the app update.
