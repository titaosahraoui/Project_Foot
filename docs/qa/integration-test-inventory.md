# API integration test inventory

> **Note:** `apps/web` was replaced by the desktop app `apps/desktop` (ADR 0004, Spec 12). This document is a historical record and is kept as written.

This is an inventory only. No tests were changed. It is the starting point for the integration suite refactor.

- Snapshot: commit `47867ed` on branch `refactor/integration-tests`.
- Scope: every `apps/api` `*.integration.test.ts` file, 52 files and 634 tests.
- Test names come from `vitest list` with the integration config. Nothing was run to produce them.
- Counts come from the sources: HTTP is `request(app)` calls. Svc is imports from a module's service file. DB is direct Prisma `create`, `update`, or `upsert` calls, including transaction clients. Cleanup is the models a file removes. Dates is whether the file hard-codes 2026 dates.
- Time and failures come from the last full run (run #3, serial, 4,357 s, 629 of 634 passing before the final auth edits). Times depend on the shared remote database and move between runs.

## Summary

- One full run takes about 73 minutes. Eight files take more than three minutes each, and the slowest takes 458 s.
- 609 HTTP calls in total. 26 files make none, so they exercise services and fixtures directly.
- **No file uses fake timers.** Every time-based rule runs against the real clock. 29 files hard-code 2026 dates, so they are sensitive to today's date.
- 5 files delete nothing at cleanup. Four of them have an `afterAll` that removes no rows.
- 34 files put milestone labels such as `M14-T03` in their describe names. Names record when a test was written, not what it checks.
- 32 files import the shared helpers, which cover users, auth headers, and emails. There are no shared builders for teams, pitches, matches, bookings, or challenges, so 11 files write that setup inline with 20 or more direct database calls each.

## Overlap clusters

Each file falls into one cluster. The clusters come from file names, describe names, and fixtures. The next step checks them test by test against a parity map before anything is removed.

| Cluster | Files | Tests | Time (s) |
|---|---:|---:|---:|
| Match results, consensus, disputes, ratings, lifecycle | 11 | 84 | 1607 |
| Bookings and outcomes | 11 | 104 | 753 |
| Challenges and matchmaking | 8 | 144 | 538 |
| Core MVP journeys | 2 | 48 | 480 |
| Pitches and game options | 3 | 68 | 257 |
| Lineups and fixtures | 5 | 61 | 218 |
| Notifications | 3 | 28 | 190 |
| Accounts and access | 5 | 60 | 137 |
| Teams | 1 | 25 | 69 |
| Plumbing (seed, observability, idempotency) | 3 | 12 | 108 |
| **Total** | **52** | **634** | **4357** |

The match results cluster is the largest time sink: 37 percent of the run from 11 files.

## Problems found

1. **Real clock, fixed dates.** `result-disputes-and-gate` builds its matches on 1 to 3 November 2026. Those windows have closed, and the endpoints return 409. The original commit fails the same way, so this is not a regression.
2. **Cross-file pollution.** `reputation-endpoints` creates an Algiers pitch with no availability rules and never removes it. The pilot seed asserts that every Algiers DZD pitch has at least seven rules, so it fails whenever that pitch exists. Reproduced on the original commit.
3. **Stale expectation.** `lifecycle-deadlines` expects colon-separated job IDs (line 327). `src/lib/queue.ts` builds base64url IDs. Reproduced on the original commit.
4. **No latency margin.** `core-mvp.e2e` makes 45 HTTP calls under a hard 240-second limit (line 46). It passed once on the original commit at 199 s. Since then it has timed out on both the original commit and this branch, and passed once on this branch at 242 s. It has no room to absorb latency.
5. **Inconsistent cleanup.** Some files remove users and rely on cascades. Others remove specific models. Five delete nothing.
6. **Names.** Milestone labels in 34 files make the suite hard to navigate by behaviour.
7. **Duplicated setup.** No shared builders exist for teams, pitches, matches, bookings, or challenges, so the same setup is written inline across the clusters.

## Proposed next step

1. Build a parity map. For each of the 634 tests in the appendix, record the behaviour, the endpoint or service it covers, its fixtures, and its target file. Mark tests whose assertions another test already covers.
2. Plan the target files cluster by cluster, aiming for roughly 15 to 20 behaviour-named files.
3. Add a shared kit: builders for users, teams, pitches, availability, matches, bookings, and challenges, plus a clock fixture using fake timers, and a cleanup helper.
4. Keep one short E2E smoke journey and move rule checks to service-level tests where no HTTP is needed.

Decisions needed before step 1 goes further:
- May a test be removed once another test asserts the same behaviour, provided the parity map records it?
- Should the E2E be split into shorter journeys, or should its limit be revisited?
- Should milestone labels be dropped from test names?

## Per-file table

| File | Tests | Time (s) | HTTP | Svc | DB | Cleanup | Dates | Labels | Failed (run #3) |
|---|---:|---:|---:|---:|---:|---|---|---|---:|
| `core-mvp-risk-matrix.integration.test.ts` | 47 | 231 | 55 | 3 | 37 | ratingHistory, matchResult, matchResultSubmission, … | fixed 2026 | M14-T03 |  |
| `core-mvp.e2e.integration.test.ts` | 1 | 249 | 45 | 1 | 2 | ratingHistory, matchResultSubmission, matchResultDispute, … |  | M14-T02 | 1 |
| `dev/seed.integration.test.ts` | 5 | 75 | 0 | 0 | 1 | user |  | M14-T01 | 1 |
| `lib/idempotency.integration.test.ts` | 3 | 4 | 0 | 0 | 0 | afterAll only | fixed 2026 |  |  |
| `modules/admin/admin-disputes.integration.test.ts` | 9 | 169 | 15 | 2 | 13 | matchLineupSnapshot, matchParticipant, match, … | fixed 2026 | M10-T05 |  |
| `modules/admin/admin-match-result-disputes.integration.test.ts` | 10 | 236 | 22 | 2 | 17 | matchResult, matchResultSubmission, matchResultDispute, … | fixed 2026 | M11-T06 |  |
| `modules/admin/admin-pitch-owners.integration.test.ts` | 10 | 38 | 20 | 0 | 0 | user |  |  |  |
| `modules/auth/app-surface.integration.test.ts` | 14 | 22 | 18 | 0 | 3 | user |  |  |  |
| `modules/auth/auth.integration.test.ts` | 14 | 17 | 18 | 0 | 1 | user | fixed 2026 |  |  |
| `modules/auth/password-change.integration.test.ts` | 14 | 55 | 29 | 0 | 3 | user |  |  |  |
| `modules/bookings/booking-collision.integration.test.ts` | 5 | 12 | 0 | 2 | 22 | booking, matchChallenge, teamAvailability, … | fixed 2026 | M08-T03 |  |
| `modules/bookings/bookings-confirmation-lifecycle.integration.test.ts` | 17 | 167 | 0 | 2 | 16 | matchParticipant, match, booking, … | fixed 2026 | M08-T06 |  |
| `modules/bookings/bookings-workflow.integration.test.ts` | 20 | 70 | 29 | 0 | 21 | matchParticipant, match, booking, … | fixed 2026 | M08-T07 |  |
| `modules/bookings/bookings.integration.test.ts` | 9 | 16 | 0 | 1 | 22 | booking, matchChallenge, teamAvailability, … | fixed 2026 |  |  |
| `modules/bookings/create-booking.integration.test.ts` | 12 | 59 | 0 | 1 | 26 | idempotencyRecord, booking, matchChallenge, … | fixed 2026 | M08-T04 |  |
| `modules/bookings/outcomes-reliability.migration.integration.test.ts` | 6 | 10 | 0 | 0 | 12 | booking, team, pitch, … | fixed 2026 | M10-T01 |  |
| `modules/bookings/owner-actions.integration.test.ts` | 5 | 25 | 8 | 0 | 28 | bookingOutcomeDispute, bookingTeamOutcome, bookingOutcomeReport, … |  | M13-T06 |  |
| `modules/bookings/report-booking-outcome.integration.test.ts` | 7 | 59 | 0 | 1 | 14 | bookingOutcomeReport, booking, teamReliability, … | fixed 2026 | M10-T03 |  |
| `modules/bookings/reputation-endpoints.integration.test.ts` | 8 | 38 | 9 | 0 | 9 | afterAll only |  | M10-T06 |  |
| `modules/bookings/reputation-history.integration.test.ts` | 8 | 101 | 0 | 5 | 19 | matchLineupSnapshot, matchParticipant, match, … | fixed 2026 | M10-T07 |  |
| `modules/bookings/team-outcome-lifecycle.integration.test.ts` | 7 | 196 | 0 | 2 | 20 | matchLineupSnapshot, matchParticipant, match, … | fixed 2026 | M10-T04 |  |
| `modules/matches/match-result-consensus.migration.integration.test.ts` | 5 | 11 | 0 | 0 | 17 | match, booking, matchChallenge, … |  | M11-T01 |  |
| `modules/matches/matches-fixture-invariants.integration.test.ts` | 5 | 54 | 0 | 3 | 23 | matchLineupPlayer, matchLineupSnapshot, matchParticipant, … | fixed 2026 | M09-T05 |  |
| `modules/matches/matches-fixtures.integration.test.ts` | 17 | 59 | 19 | 1 | 8 | teamMembership, matchParticipant, match, … |  | M09-T01 |  |
| `modules/matches/matches-lineups.integration.test.ts` | 30 | 76 | 31 | 0 | 10 | matchLineupPlayer, matchLineupSnapshot, matchParticipant, … |  | M09-T03 |  |
| `modules/matches/matches.integration.test.ts` | 4 | 25 | 0 | 2 | 12 | matchParticipant, match, booking, … | fixed 2026 | M08-T05 |  |
| `modules/matches/matches.migration.integration.test.ts` | 5 | 4 | 0 | 0 | 0 | none |  |  |  |
| `modules/matches/result-deadlines.integration.test.ts` | 4 | 187 | 0 | 2 | 11 | user | fixed 2026 | M11-T04 |  |
| `modules/matches/result-disputes-and-gate.integration.test.ts` | 8 | 458 | 4 | 2 | 12 | matchResult, matchResultSubmission, matchResultDispute, … | fixed 2026 | M11-T05 | 2 |
| `modules/matches/submit-result.integration.test.ts` | 8 | 127 | 6 | 2 | 11 | matchResult, matchResultSubmission, matchResultDispute, … | fixed 2026 | M11-T03 |  |
| `modules/matchmaking/challenge-api.integration.test.ts` | 25 | 128 | 35 | 0 | 18 | afterAll only |  |  |  |
| `modules/matchmaking/challenge-creation.integration.test.ts` | 9 | 28 | 0 | 1 | 14 | matchChallenge, idempotencyRecord, teamAvailability, … | fixed 2026 |  |  |
| `modules/matchmaking/challenge-transitions.integration.test.ts` | 13 | 184 | 0 | 1 | 18 | matchChallenge, teamAvailability, teamRating, … | fixed 2026 |  |  |
| `modules/matchmaking/match-challenge.integration.test.ts` | 13 | 12 | 0 | 0 | 20 | matchChallenge, teamAvailability, teamMembership, … |  |  |  |
| `modules/matchmaking/matchmaking.api.integration.test.ts` | 32 | 71 | 40 | 0 | 18 | teamAvailability, team, user |  |  |  |
| `modules/matchmaking/matchmaking.lifecycle.integration.test.ts` | 21 | 49 | 0 | 2 | 5 | team, user | fixed 2026 |  |  |
| `modules/matchmaking/matchmaking.repository.integration.test.ts` | 19 | 13 | 0 | 0 | 4 | team, user, teamAvailability | fixed 2026 |  |  |
| `modules/matchmaking/recommendation-eligibility.integration.test.ts` | 12 | 53 | 11 | 3 | 34 | afterAll only |  | M06-T07 |  |
| `modules/notifications/domain-lifecycle-notifications.integration.test.ts` | 11 | 37 | 0 | 1 | 7 | notificationOutbox, notification, pitch, … |  | M13-T04 |  |
| `modules/notifications/journey-notification-links.integration.test.ts` | 5 | 131 | 15 | 1 | 15 | notification, notificationOutbox, bookingTeamOutcome, … |  | M13-T07 |  |
| `modules/notifications/notifications.integration.test.ts` | 12 | 22 | 13 | 1 | 8 | notification, user |  | M13-T01 |  |
| `modules/pitches/game-options.integration.test.ts` | 11 | 72 | 35 | 0 | 0 | gameOption, pitch, user |  |  |  |
| `modules/pitches/game-options.migration.integration.test.ts` | 2 | 8 | 0 | 0 | 2 | gameOption, pitch, user |  |  |  |
| `modules/pitches/pitches.integration.test.ts` | 55 | 177 | 73 | 0 | 19 | pitchBlock, pitchAvailabilityRule, pitch, … | fixed 2026 | M05-T01 M05-T02 M05-T03 M05-T04 |  |
| `modules/ratings/apply-verified-result.integration.test.ts` | 10 | 107 | 0 | 2 | 17 | ratingHistory, matchResult, matchParticipant, … | fixed 2026 | M12-T03 |  |
| `modules/ratings/one-result-one-rating.integration.test.ts` | 5 | 210 | 0 | 3 | 19 | ratingHistory, matchResultSubmission, matchResultDispute, … | fixed 2026 | M12-T06 |  |
| `modules/ratings/rating-history.integration.test.ts` | 6 | 29 | 0 | 1 | 15 | ratingHistory, matchParticipant, match, … | fixed 2026 | M12-T02 |  |
| `modules/ratings/ratings-standings.integration.test.ts` | 13 | 50 | 14 | 1 | 25 | ratingHistory, matchResult, matchParticipant, … | fixed 2026 | M12-T04 |  |
| `modules/teams/teams.integration.test.ts` | 25 | 69 | 35 | 0 | 0 | team, user |  |  |  |
| `modules/users/users.integration.test.ts` | 8 | 5 | 6 | 0 | 0 | user |  |  |  |
| `observability.integration.test.ts` | 4 | 29 | 4 | 0 | 15 | match, booking, matchChallenge, … |  | M14-T04 |  |
| `workers/lifecycle-deadlines.integration.test.ts` | 6 | 23 | 0 | 1 | 18 | matchResultSubmission, matchResultDispute, matchConsensusWindow, … | fixed 2026 | M13-T03 | 1 |

## Test names

### `core-mvp-risk-matrix.integration.test.ts` (47)

- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.1 Team mutations (POST /api/v1/teams/:id/invitations) > rejects anonymous with 401
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.1 Team mutations (POST /api/v1/teams/:id/invitations) > rejects unrelated player with 403
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.1 Team mutations (POST /api/v1/teams/:id/invitations) > rejects squad member (non-captain) with 403
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.1 Team mutations (POST /api/v1/teams/:id/invitations) > rejects wrong captain (captain of awayTeam) with 403
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.1 Team mutations (POST /api/v1/teams/:id/invitations) > allows correct captain (captain of homeTeam) with 201
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.2 Availability mutations (POST /api/v1/matchmaking/availability) > rejects anonymous with 401
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.2 Availability mutations (POST /api/v1/matchmaking/availability) > rejects unrelated player with 403
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.2 Availability mutations (POST /api/v1/matchmaking/availability) > rejects squad member (non-captain) with 403
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.2 Availability mutations (POST /api/v1/matchmaking/availability) > rejects wrong captain with 403
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.2 Availability mutations (POST /api/v1/matchmaking/availability) > allows correct captain with 201
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.3 Challenge acceptance mutations (POST /api/v1/matchmaking/challenges/:id/accept) > rejects anonymous with 401
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.3 Challenge acceptance mutations (POST /api/v1/matchmaking/challenges/:id/accept) > rejects unrelated player with 403
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.3 Challenge acceptance mutations (POST /api/v1/matchmaking/challenges/:id/accept) > rejects squad member of opponent team with 403
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.3 Challenge acceptance mutations (POST /api/v1/matchmaking/challenges/:id/accept) > rejects wrong captain (challenger captain) with 403
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.3 Challenge acceptance mutations (POST /api/v1/matchmaking/challenges/:id/accept) > allows correct captain (opponent captain) with 200
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.4 Booking confirmation mutations (POST /api/v1/bookings/:id/confirm) > rejects anonymous with 401
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.4 Booking confirmation mutations (POST /api/v1/bookings/:id/confirm) > rejects PLAYER with 403
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.4 Booking confirmation mutations (POST /api/v1/bookings/:id/confirm) > rejects unrelated PITCH_OWNER with 403
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.4 Booking confirmation mutations (POST /api/v1/bookings/:id/confirm) > rejects ADMIN with 403 (owner-scoped action)
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.4 Booking confirmation mutations (POST /api/v1/bookings/:id/confirm) > allows owning PITCH_OWNER with 200
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.5 Outcome report mutations (POST /api/v1/bookings/:id/outcome-report) > rejects anonymous with 401
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.5 Outcome report mutations (POST /api/v1/bookings/:id/outcome-report) > rejects PLAYER with 403
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.5 Outcome report mutations (POST /api/v1/bookings/:id/outcome-report) > rejects unrelated PITCH_OWNER with 403
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.5 Outcome report mutations (POST /api/v1/bookings/:id/outcome-report) > rejects ADMIN with 403
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.5 Outcome report mutations (POST /api/v1/bookings/:id/outcome-report) > allows owning PITCH_OWNER with 201
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.6 Owner score submission (POST /api/v1/matches/:id/results) > rejects anonymous with 401
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.6 Owner score submission (POST /api/v1/matches/:id/results) > rejects unrelated PLAYER with 403
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.6 Owner score submission (POST /api/v1/matches/:id/results) > rejects unrelated PITCH_OWNER with 403
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.6 Owner score submission (POST /api/v1/matches/:id/results) > rejects ADMIN with 403 (score submission is participant/owner scoped)
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.6 Owner score submission (POST /api/v1/matches/:id/results) > allows owning PITCH_OWNER with 200
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.7 Admin dispute resolution (POST /api/v1/admin/match-result-disputes/:id/resolve) > rejects anonymous with 401
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.7 Admin dispute resolution (POST /api/v1/admin/match-result-disputes/:id/resolve) > rejects PLAYER with 403
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.7 Admin dispute resolution (POST /api/v1/admin/match-result-disputes/:id/resolve) > rejects PITCH_OWNER with 403
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.7 Admin dispute resolution (POST /api/v1/admin/match-result-disputes/:id/resolve) > allows ADMIN with 200 and records audit trail
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.8 Agreement Mismatch & Invalid Conditions (422 CONDITIONS_VIOLATION) > rejects self-challenge with 422 CONDITIONS_VIOLATION
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.8 Agreement Mismatch & Invalid Conditions (422 CONDITIONS_VIOLATION) > rejects pitch format mismatch in booking request with 422 CONDITIONS_VIOLATION
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 1. Authorization Matrix > 1.9 Cross-Tenant Data Isolation > prevents tenant data leakage in bookings queries
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 2. Concurrency & Idempotency Risk Matrix > Risk 1: Simultaneous Challenge Acceptance > 1.1 allows exactly one acceptance for competing challenges sharing availability
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 2. Concurrency & Idempotency Risk Matrix > Risk 1: Simultaneous Challenge Acceptance > 1.2 duplicate acceptance of the same challenge is idempotent (returns 200, one side effect)
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 2. Concurrency & Idempotency Risk Matrix > Risk 2: Overlapping Booking Requests (Booking Collision Protection) > allows exactly one booking and conflicts overlapping request with 409 INVENTORY_CONFLICT
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 2. Concurrency & Idempotency Risk Matrix > Risk 3: Duplicate Owner Confirmation > handles concurrent confirm requests idempotently and schedules exactly one match
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 2. Concurrency & Idempotency Risk Matrix > Risk 4: Duplicate Outcome Finalization > handles concurrent captain outcome acceptances idempotently and increments reliability once
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 2. Concurrency & Idempotency Risk Matrix > Risk 5: Duplicate Score Submissions & Idempotency > 5.1 concurrent identical score submissions from the same actor succeed and write one submission row
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 2. Concurrency & Idempotency Risk Matrix > Risk 5: Duplicate Score Submissions & Idempotency > 5.2 conflicting score submission after initial submission rejects with 409 STATE_CONFLICT
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 2. Concurrency & Idempotency Risk Matrix > Risk 5: Duplicate Score Submissions & Idempotency > 5.3 enforces idempotency key invariants (cached 200 on retry, 409 on altered payload)
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 2. Concurrency & Idempotency Risk Matrix > Risk 6: Concurrent Result Deadline vs Admin Resolution > atomically resolves match dispute without duplicate rating histories or corrupted state
- Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03) > 2. Concurrency & Idempotency Risk Matrix > Risk 7: Concurrent Elo Replay > preserves one-result-one-rating invariant under concurrent rating application

### `core-mvp.e2e.integration.test.ts` (1)

- Core MVP Complete Competitive Loop (E2E Integration - M14-T02) > executes the full competitive cycle through HTTP endpoints

### `dev/seed.integration.test.ts` (5)

- development user seed (integration) > only allows the seed runner in development
- development user seed (integration) > is idempotent and creates usable player, owner, and admin accounts
- development user seed (integration) > clears a pending password change on the dev accounts when re-seeded
- deterministic Algiers pilot seed (M14-T01 integration) > enforces production guards
- deterministic Algiers pilot seed (M14-T01 integration) > seeds 12 Algiers teams with 8 players each, 5 pitch owners, 8 pitches and is strictly idempotent

### `lib/idempotency.integration.test.ts` (3)

- IdempotencyRecord uniqueness (integration) > rejects one of two concurrent inserts with the same actor, scope, and key
- IdempotencyRecord uniqueness (integration) > replays one result for concurrent transactions with the same request
- IdempotencyRecord uniqueness (integration) > returns one conflict for concurrent transactions with different requests

### `modules/admin/admin-disputes.integration.test.ts` (9)

- admin booking outcome disputes (integration - M10-T05) > 1. non-admin denial > rejects unauthenticated requests with 401
- admin booking outcome disputes (integration - M10-T05) > 1. non-admin denial > rejects PLAYER role with 403 FORBIDDEN
- admin booking outcome disputes (integration - M10-T05) > 1. non-admin denial > rejects PITCH_OWNER role with 403 FORBIDDEN
- admin booking outcome disputes (integration - M10-T05) > 2. audit fields and evidence preservation > stores resolverId, selected outcome, reason, and resolvedAt while preserving owner report and captain dispute
- admin booking outcome disputes (integration - M10-T05) > 3. changed outcome reflection > transitions outcome to COMPLETED and reflects 4 quarter-points in TeamReliability
- admin booking outcome disputes (integration - M10-T05) > 4. excluded owner cancellation resolution > handles EXCLUDED_OWNER_CANCELLATION without incrementing resolvedCount or penalizing team
- admin booking outcome disputes (integration - M10-T05) > 5. one projection update > recomputes only the affected team's reliability, leaving opponent projection untouched
- admin booking outcome disputes (integration - M10-T05) > 6. repeated identical resolution & conflict rejection > returns current result on duplicate identical resolution, and rejects changed resolution with 409 STATE_CONFLICT
- admin booking outcome disputes (integration - M10-T05) > 7. dispute queue listing > returns list of booking outcome disputes for ADMIN

### `modules/admin/admin-match-result-disputes.integration.test.ts` (10)

- admin match result disputes (integration - M11-T06) > 1. Admin RBAC > rejects unauthenticated requests with 401
- admin match result disputes (integration - M11-T06) > 1. Admin RBAC > rejects non-admin (PLAYER) with 403
- admin match result disputes (integration - M11-T06) > 1. Admin RBAC > rejects non-admin (PITCH_OWNER) with 403
- admin match result disputes (integration - M11-T06) > 2. Input validation and 404 > rejects invalid scores and reason (empty, >500)
- admin match result disputes (integration - M11-T06) > 2. Input validation and 404 > returns 404 if dispute does not exist
- admin match result disputes (integration - M11-T06) > 3. Booking-outcome gate rejection > rejects resolution with 409 STATE_CONFLICT when booking outcomes are pending
- admin match result disputes (integration - M11-T06) > 3. Booking-outcome gate rejection > rejects resolution with 409 STATE_CONFLICT when booking outcome indicates NO_SHOW
- admin match result disputes (integration - M11-T06) > 4. Successful admin resolution & verification > resolves dispute, creates ADMIN_RESOLVED MatchResult, sets Match VERIFIED, and preserves submissions/windows/disputes
- admin match result disputes (integration - M11-T06) > 5. Idempotent retry and conflict on second resolution > returns 200 on identical retry, and 409 STATE_CONFLICT on changed second resolution
- admin match result disputes (integration - M11-T06) > 6. Dispute queue listing via GET /api/v1/admin/match-result-disputes > returns all disputes, and filters by status (OPEN / RESOLVED)

### `modules/admin/admin-pitch-owners.integration.test.ts` (10)

- creating a Pitch from the dashboard form (create-pitch report) > a Player is refused, which is how the reported 'create pitch is broken' surfaced
- creating a Pitch from the dashboard form (create-pitch report) > a Pitch Owner's dashboard submission is accepted by the API
- an Admin creates a Pitch Owner > returns the account and a temporary password, which signs in on the web and only on the web
- an Admin creates a Pitch Owner > stores only a hash of the temporary password
- an Admin creates a Pitch Owner > refuses an email that is already in use, and leaves that account as it was
- an Admin creates a Pitch Owner > refuses an email already in use in another letter case
- an Admin creates a Pitch Owner > refuses an email that already belongs to a Pitch Owner
- an Admin creates a Pitch Owner > refuses Players, Pitch Owners and anonymous callers
- an Admin creates a Pitch Owner > rejects a malformed email or a blank display name
- an Admin creates a Pitch Owner > can create a Pitch only after changing the temporary password (create-pitch regression)

### `modules/auth/app-surface.integration.test.ts` (14)

- app surface enforcement (integration) > refuses a Player signing in on the web dashboard
- app surface enforcement (integration) > refuses a sign-in that does not say which app is calling
- app surface enforcement (integration) > refuses registration from the web dashboard
- app surface enforcement (integration) > refuses a registration that does not say which app is calling
- app surface enforcement (integration) > registers a Player from the mobile app
- app surface enforcement (integration) > refuses refreshing a mobile session as the web dashboard, and ends that session
- app surface enforcement (integration) > signs a Player out of a dashboard session that predates app enforcement
- app surface enforcement (integration) > keeps a pre-enforcement mobile session working for a Player
- app surface enforcement (integration) > refuses a refresh that does not say which app is calling
- app surface enforcement (integration) > [ 'PLAYER' ] signing in on 'mobile' is allowed: true
- app surface enforcement (integration) > [ 'PITCH_OWNER' ] signing in on 'web' is allowed: true
- app surface enforcement (integration) > [ 'PITCH_OWNER' ] signing in on 'mobile' is allowed: false
- app surface enforcement (integration) > [ 'ADMIN' ] signing in on 'web' is allowed: true
- app surface enforcement (integration) > [ 'ADMIN' ] signing in on 'mobile' is allowed: false

### `modules/auth/auth.integration.test.ts` (14)

- auth flow (integration) > registers a new user
- auth flow (integration) > rejects duplicate registration
- auth flow (integration) > returns a conflict when the same new email is registered concurrently
- auth flow (integration) > rolls back the user when initial refresh-session creation fails
- auth flow (integration) > logs in with correct credentials
- auth flow (integration) > rejects a wrong password
- auth flow (integration) > returns the profile with a valid token
- auth flow (integration) > rejects the profile without a token
- auth flow (integration) > rotates the refresh token and revokes the old one
- auth flow (integration) > allows exactly one concurrent refresh rotation
- auth flow (integration) > rejects a refresh token with an unknown session
- auth flow (integration) > rejects a refresh token whose database session is expired
- auth flow (integration) > logs out and invalidates the refresh token
- auth flow (integration) > deletes refresh sessions when their user is deleted

### `modules/auth/password-change.integration.test.ts` (14)

- required password change (integration) > sign-in says a Player does not have to change the password
- required password change (integration) > sign-in says a Pitch Owner must change a temporary password
- while a password change is required > refuses the account's other requests with a dedicated code
- while a password change is required > still lets the account read itself, refresh its session and sign out
- while a password change is required > refuses a token issued before the change was required
- while a password change is required > does not affect an account with no change pending
- changing the password > refuses a wrong current password and changes nothing
- changing the password > refuses the same password as the current one
- changing the password > refuses a password shorter than 8 characters
- changing the password > replaces the temporary password, clears the requirement, and retires the old one
- changing the password > signs out the account's other sessions but keeps the one it was changed from
- changing the password > ends the account's other sessions at once, not when their access tokens expire
- changing the password > ends a session's access token at once when the account signs out
- changing the password > keeps a session's access token working through a refresh, until that token expires

### `modules/bookings/booking-collision.integration.test.ts` (5)

- M08-T03: PostgreSQL Booking Collision Protection & Inventory Subtraction (Integration) > fires two simultaneous requests for the same slot and proves one success, one conflict, and no duplicate blocking booking
- M08-T03: PostgreSQL Booking Collision Protection & Inventory Subtraction (Integration) > fails any positive overlap with an existing blocking booking (partial overlap)
- M08-T03: PostgreSQL Booking Collision Protection & Inventory Subtraction (Integration) > permits adjacent bookings to coexist without collision due to half-open interval '[)'
- M08-T03: PostgreSQL Booking Collision Protection & Inventory Subtraction (Integration) > subtracts blocking bookings from pitches inventory through bookings.service with single batched lookup
- M08-T03: PostgreSQL Booking Collision Protection & Inventory Subtraction (Integration) > restores availability after a booking is DECLINED or EXPIRED

### `modules/bookings/bookings-confirmation-lifecycle.integration.test.ts` (17)

- bookings confirmation & lifecycle (integration - M08-T06) > Ownership verification > rejects confirmation by non-pitch-owner with 403 FORBIDDEN
- bookings confirmation & lifecycle (integration - M08-T06) > Ownership verification > rejects decline by non-pitch-owner with 403 FORBIDDEN
- bookings confirmation & lifecycle (integration - M08-T06) > Ownership verification > rejects pre-confirmation cancellation by anyone other than organizer with 403 FORBIDDEN
- bookings confirmation & lifecycle (integration - M08-T06) > Ownership verification > rejects post-confirmation cancellation by unrelated user with 403 FORBIDDEN
- bookings confirmation & lifecycle (integration - M08-T06) > Deadlines verification > rejects confirmation after ownerResponseDeadline with 409 STATE_CONFLICT
- bookings confirmation & lifecycle (integration - M08-T06) > Deadlines verification > rejects decline after ownerResponseDeadline with 409 STATE_CONFLICT
- bookings confirmation & lifecycle (integration - M08-T06) > Deadlines verification > rejects cancellation after match endAt with 409 STATE_CONFLICT
- bookings confirmation & lifecycle (integration - M08-T06) > Confirmation & match scheduling > confirms booking and atomically schedules match with participants
- bookings confirmation & lifecycle (integration - M08-T06) > Confirmation & match scheduling > rolls back booking confirmation if match creation fails in transaction
- bookings confirmation & lifecycle (integration - M08-T06) > Confirmation & match scheduling > rejects conflicting decisions (cannot decline confirmed booking, cannot confirm declined booking)
- bookings confirmation & lifecycle (integration - M08-T06) > Decline and inventory release > declines booking, releases pitch inventory, and leaves challenge ACCEPTED
- bookings confirmation & lifecycle (integration - M08-T06) > Pre-confirmation cancellation > allows organizer to cancel pending booking, recording challengerTeam as responsibleTeam and releasing inventory
- bookings confirmation & lifecycle (integration - M08-T06) > Post-confirmation cancellation & late classification > allows challenger captain to cancel early (>= 6h before start) with isLateCancellation = false and cancels Match
- bookings confirmation & lifecycle (integration - M08-T06) > Post-confirmation cancellation & late classification > allows opponent captain to cancel late (< 6h before start) with isLateCancellation = true and cancels Match
- bookings confirmation & lifecycle (integration - M08-T06) > Post-confirmation cancellation & late classification > allows pitch owner to cancel confirmed booking as owner, setting CANCELLED_BY_OWNER and cancelling Match
- bookings confirmation & lifecycle (integration - M08-T06) > Post-confirmation cancellation & late classification > rejects cancellation by different actor when booking is already cancelled
- bookings confirmation & lifecycle (integration - M08-T06) > Expiry of due bookings > expires pending bookings past ownerResponseDeadline and releases inventory

### `modules/bookings/bookings-workflow.integration.test.ts` (20)

- Bookings Workflow API (integration - M08-T07) > Authentication and Authorization > returns 401 UNAUTHORIZED when no token is provided
- Bookings Workflow API (integration - M08-T07) > Idempotency-Key Header Requirement > returns 400 VALIDATION_ERROR when Idempotency-Key is missing on create command
- Bookings Workflow API (integration - M08-T07) > Idempotency-Key Header Requirement > returns 400 VALIDATION_ERROR when Idempotency-Key is empty or whitespace on create command
- Bookings Workflow API (integration - M08-T07) > Idempotency-Key Header Requirement > returns 400 VALIDATION_ERROR when Idempotency-Key is missing on confirm decision
- Bookings Workflow API (integration - M08-T07) > Idempotency-Key Header Requirement > returns 400 VALIDATION_ERROR when Idempotency-Key is missing on decline decision
- Bookings Workflow API (integration - M08-T07) > Booking Creation & Detail Flow > creates a booking request with 201 and exposes full fields
- Bookings Workflow API (integration - M08-T07) > Booking Creation & Detail Flow > returns the exact same booking on idempotent retry with identical key
- Bookings Workflow API (integration - M08-T07) > Booking Creation & Detail Flow > exposes accepted-condition comparison, pitch summary, teams, deadlines, price, matchId, viewerPermissions in detail
- Bookings Workflow API (integration - M08-T07) > Booking Creation & Detail Flow > evaluates viewer permissions correctly for pitch owner
- Bookings Workflow API (integration - M08-T07) > Booking Creation & Detail Flow > evaluates viewer permissions correctly for opponent captain
- Bookings Workflow API (integration - M08-T07) > Booking Creation & Detail Flow > returns 403 FORBIDDEN when unrelated user attempts to view booking
- Bookings Workflow API (integration - M08-T07) > Ownership & Action Permissions > rejects confirmation when non-pitch-owner attempts it
- Bookings Workflow API (integration - M08-T07) > Ownership & Action Permissions > rejects decline when non-pitch-owner attempts it
- Bookings Workflow API (integration - M08-T07) > Ownership & Action Permissions > rejects pre-confirmation cancel when non-organizer attempts it
- Bookings Workflow API (integration - M08-T07) > Ownership & Action Permissions > allows pitch owner to confirm booking and exposes matchId afterwards
- Bookings Workflow API (integration - M08-T07) > Ownership & Action Permissions > allows captain to cancel confirmed match before start
- Bookings Workflow API (integration - M08-T07) > Decline Workflow > allows pitch owner to decline booking with Idempotency-Key
- Bookings Workflow API (integration - M08-T07) > List Bookings & Pagination > GET /api/v1/bookings/mine returns organizer bookings with pagination
- Bookings Workflow API (integration - M08-T07) > List Bookings & Pagination > GET /api/v1/bookings/owner returns pitch owner bookings
- Bookings Workflow API (integration - M08-T07) > List Bookings & Pagination > GET /api/v1/bookings/owner returns 0 items for an unrelated player

### `modules/bookings/bookings.integration.test.ts` (9)

- bookings schema, migration, and partial unique index (integration) > database enums and table definition > verifies BookingStatus enum exists with all expected labels in PostgreSQL
- bookings schema, migration, and partial unique index (integration) > database enums and table definition > verifies OfflinePaymentStatus enum exists with expected labels in PostgreSQL
- bookings schema, migration, and partial unique index (integration) > booking persistence & price snapshot > persists a valid Booking row with snapshotted price and relations
- bookings schema, migration, and partial unique index (integration) > database check constraints > enforces different teams check constraint
- bookings schema, migration, and partial unique index (integration) > database check constraints > enforces endAt > startAt window check constraint
- bookings schema, migration, and partial unique index (integration) > database check constraints > enforces non-negative price check constraint
- bookings schema, migration, and partial unique index (integration) > PostgreSQL partial unique index on challengeId > rejects two concurrent blocking attempts (PENDING_OWNER_CONFIRMATION) for the same challenge
- bookings schema, migration, and partial unique index (integration) > PostgreSQL partial unique index on challengeId > allows sequential new booking attempt after previous booking was DECLINED or EXPIRED
- bookings schema, migration, and partial unique index (integration) > repository and service queries > finds active booking and returns detail DTO with viewer permissions

### `modules/bookings/create-booking.integration.test.ts` (12)

- createBooking (integration - M08-T04) > creates a PENDING_OWNER_CONFIRMATION booking when organizer requests compatible slot
- createBooking (integration - M08-T04) > returns the exact same booking on retry with same actor, scope, key and payload without duplicating DB row
- createBooking (integration - M08-T04) > rejects with 409 CONFLICT when same key is used with a changed request payload
- createBooking (integration - M08-T04) > rejects with 422 CONDITIONS_VIOLATION when non-organizer member tries to create booking
- createBooking (integration - M08-T04) > rejects with 422 CONDITIONS_VIOLATION when opponent captain tries to create booking
- createBooking (integration - M08-T04) > rejects with 409 STATE_CONFLICT when clock is past challenge booking deadline
- createBooking (integration - M08-T04) > verifies price snapshot: changing pitch hourlyRate does not mutate existing booking price
- createBooking (integration - M08-T04) > permits a second booking attempt with a new key and new slot after previous attempt is declined
- createBooking (integration - M08-T04) > resolves concurrent requests with the exact same actor, key, and payload to the same booking (Issue 3)
- createBooking (integration - M08-T04) > enforces viewer permissions: unrelated user cannot view booking details (Issue 1)
- createBooking (integration - M08-T04) > enforces viewer permissions on listBookings: unscoped and role=captain queries return only viewer's bookings (Issue 1)
- createBooking (integration - M08-T04) > rejects booking creation if challenge was cancelled or pitch block was added concurrently (Issue 2)

### `modules/bookings/outcomes-reliability.migration.integration.test.ts` (6)

- booking outcomes & reliability migration and schema (integration - M10-T01) > creates the BookingTeamOutcomeType, BookingTeamOutcomeState, and BookingOutcomeDisputeStatus Postgres enums
- booking outcomes & reliability migration and schema (integration - M10-T01) > creates booking_outcome_reports table with required columns, types, and constraints
- booking outcomes & reliability migration and schema (integration - M10-T01) > creates booking_team_outcomes table with required columns and constraints
- booking outcomes & reliability migration and schema (integration - M10-T01) > creates booking_outcome_disputes table with required columns and constraints
- booking outcomes & reliability migration and schema (integration - M10-T01) > creates team_reliabilities table with required columns and primary key on teamId
- booking outcomes & reliability migration and schema (integration - M10-T01) > enforces foreign key cascading deletions across report, outcomes, and disputes

### `modules/bookings/owner-actions.integration.test.ts` (5)

- Owner Actions Queue API (integration - M13-T06) > requires authentication for GET /api/v1/bookings/owner/actions
- Owner Actions Queue API (integration - M13-T06) > returns empty queues and zero counts for owner with zero pitches
- Owner Actions Queue API (integration - M13-T06) > returns batched action rows when items exist across queues
- Owner Actions Queue API (integration - M13-T06) > returns items aggregated across multiple pitches for an owner with many pitches
- Owner Actions Queue API (integration - M13-T06) > admin users can access admin dispute-list queues, while non-admin is forbidden

### `modules/bookings/report-booking-outcome.integration.test.ts` (7)

- owner outcome reporting (integration - M10-T03) > 1. allows pitch owner to report COMPLETED for challenger and NO_SHOW for opponent after match end
- owner outcome reporting (integration - M10-T03) > 2. rejects invalid mixed owner cancellation and requires both EXCLUDED_OWNER_CANCELLATION
- owner outcome reporting (integration - M10-T03) > 3. rejects early report before scheduled end and late report past 24 hours
- owner outcome reporting (integration - M10-T03) > 4. rejects reports by users who are not the pitch owner with 403 Forbidden
- owner outcome reporting (integration - M10-T03) > 5. idempotent retry returns existing report while changed payload conflicts (409)
- owner outcome reporting (integration - M10-T03) > 6. validates late CANCELLED_BY_TEAM booking requires LATE_CANCELLATION for responsible team and COMPLETED for other
- owner outcome reporting (integration - M10-T03) > 7. rejects outcome reporting for early team cancellation

### `modules/bookings/reputation-endpoints.integration.test.ts` (8)

- reputation endpoints (integration - M10-T06) > 1. owner can check action-queue before reporting outcome
- reputation endpoints (integration - M10-T06) > 2. owner reports outcome via POST /api/v1/bookings/:id/outcome-report
- reputation endpoints (integration - M10-T06) > 3. fetches outcome report via GET /api/v1/bookings/:id/outcome-report
- reputation endpoints (integration - M10-T06) > 4. captain checks action-queue and finds pending review
- reputation endpoints (integration - M10-T06) > 5. captain gets individual outcome via GET /api/v1/bookings/team-outcomes/:id
- reputation endpoints (integration - M10-T06) > 6. challenger captain accepts outcome via POST /api/v1/bookings/team-outcomes/:id/accept
- reputation endpoints (integration - M10-T06) > 7. team reliability is recomputed and exposed on both routes
- reputation endpoints (integration - M10-T06) > 8. opponent captain disputes outcome via POST /api/v1/bookings/team-outcomes/:id/dispute

### `modules/bookings/reputation-history.integration.test.ts` (8)

- reputation history and projection integrity (integration - M10-T07) > 1. bookings.service.getTeamReliabilityBatch > returns correct batch map for existing and non-existing teams
- reputation history and projection integrity (integration - M10-T07) > 1. bookings.service.getTeamReliabilityBatch > handles empty teamIds array gracefully
- reputation history and projection integrity (integration - M10-T07) > 2. Integration into TeamsService (no cross-import) > populates reliability on getTeam
- reputation history and projection integrity (integration - M10-T07) > 2. Integration into TeamsService (no cross-import) > populates reliability on getTeamsBatch
- reputation history and projection integrity (integration - M10-T07) > 3. Integration into Matchmaking recommendations > populates reliability in recommendations while keeping score unchanged
- reputation history and projection integrity (integration - M10-T07) > 4. Concurrency: accept vs auto-finalize vs dispute resolution > proves one final outcome and one projection update under concurrent accept and auto-finalize
- reputation history and projection integrity (integration - M10-T07) > 4. Concurrency: accept vs auto-finalize vs dispute resolution > proves one final outcome and one projection update under concurrent admin resolution
- reputation history and projection integrity (integration - M10-T07) > 5. Rebuild projection from source outcomes > asserts stored TeamReliability exactly equals rebuilt projection from source outcomes

### `modules/bookings/team-outcome-lifecycle.integration.test.ts` (7)

- team outcome lifecycle (integration - M10-T04) > 1. allows designated captain to accept outcome, sets finalizedAt, and recomputes TeamReliability
- team outcome lifecycle (integration - M10-T04) > 2. allows designated captain to dispute outcome, creates immutable dispute record, and does NOT change reliability
- team outcome lifecycle (integration - M10-T04) > 3. respects designated match captain snapshot after team captaincy transfer
- team outcome lifecycle (integration - M10-T04) > 4. rejects captain acceptance and dispute after deadline has expired (409 STATE_CONFLICT)
- team outcome lifecycle (integration - M10-T04) > 5. supports idempotent duplicate commands and rejects conflicting/opposite transitions with 409
- team outcome lifecycle (integration - M10-T04) > 6. finalizeDueTeamOutcomes automatically finalizes due outcomes and recomputes TeamReliability
- team outcome lifecycle (integration - M10-T04) > 7. independently finalizes outcomes when one team disputes and the other team auto-finalizes

### `modules/matches/match-result-consensus.migration.integration.test.ts` (5)

- match result consensus migration and schema (integration - M11-T01) > creates MatchResultSubmitterRole, ResultVerificationMethod, and MatchResultDisputeStatus Postgres enums
- match result consensus migration and schema (integration - M11-T01) > creates match_result_submissions table with required columns and composite unique constraint
- match result consensus migration and schema (integration - M11-T01) > creates match_results table with required columns and unique constraint on matchId
- match result consensus migration and schema (integration - M11-T01) > creates match_result_disputes table with required columns and audit fields
- match result consensus migration and schema (integration - M11-T01) > enforces foreign key cascading deletions and unique constraints across submissions and results

### `modules/matches/matches-fixture-invariants.integration.test.ts` (5)

- matches fixture snapshot invariants (integration - M09-T05) > enforces invariant 1: one confirmed booking creates exactly one match with two participants and is idempotent
- matches fixture snapshot invariants (integration - M09-T05) > enforces invariant 2: participant and captain snapshots remain immutable after subsequent team captaincy transfers and team edits
- matches fixture snapshot invariants (integration - M09-T05) > enforces invariant 3: lineup submission requires all members to be active team members at time of submission
- matches fixture snapshot invariants (integration - M09-T05) > enforces invariant 4: two teams cannot write each other's lineup
- matches fixture snapshot invariants (integration - M09-T05) > enforces invariant 5: booking confirmation rollback leaves no orphan match, participants, or snapshots

### `modules/matches/matches-fixtures.integration.test.ts` (17)

- matches fixtures API (integration - M09-T01) > Every viewer access > allows home team active player to view match detail
- matches fixtures API (integration - M09-T01) > Every viewer access > allows away team active player to view match detail
- matches fixtures API (integration - M09-T01) > Every viewer access > allows designated home captain to view match detail
- matches fixtures API (integration - M09-T01) > Every viewer access > allows designated away captain to view match detail
- matches fixtures API (integration - M09-T01) > Every viewer access > allows pitch owner to view match detail
- matches fixtures API (integration - M09-T01) > Every viewer access > allows admin to view any match detail
- matches fixtures API (integration - M09-T01) > Every viewer access > designated captain retains access even if their team membership later changes
- matches fixtures API (integration - M09-T01) > Every viewer access > denies access to a former player whose membership was removed and who was not a designated captain
- matches fixtures API (integration - M09-T01) > Every viewer access > denies access to an unrelated stranger
- matches fixtures API (integration - M09-T01) > Every viewer access > denies regular players from accessing /api/v1/matches/owner
- matches fixtures API (integration - M09-T01) > Chronological ordering > orders upcoming fixtures chronologically (startAt ASC) on /matches/mine?state=upcoming
- matches fixtures API (integration - M09-T01) > Chronological ordering > orders past fixtures chronologically (startAt DESC) on /matches/mine?state=past
- matches fixtures API (integration - M09-T01) > Chronological ordering > orders matches on /matches/owner with state filtering for pitch owner
- matches fixtures API (integration - M09-T01) > Privacy & Data Integrity > does not leak email addresses or private credentials in match responses
- matches fixtures API (integration - M09-T01) > Privacy & Data Integrity > contains no result or score fields before submission
- matches fixtures API (integration - M09-T01) > Privacy & Data Integrity > exposes full match detail with UTC schedule, Algiers label data, public teams, pitch, format, booking price and viewer actions
- matches fixtures API (integration - M09-T01) > Privacy & Data Integrity > supports pagination on /matches/mine

### `modules/matches/matches-lineups.integration.test.ts` (30)

- matches lineups API (integration - M09-T03) > Authorization > rejects unauthenticated GET /matches/:id/lineups with 401
- matches lineups API (integration - M09-T03) > Authorization > rejects unauthenticated PUT /matches/:id/lineups/:teamId with 401
- matches lineups API (integration - M09-T03) > Authorization > rejects stranger GET /matches/:id/lineups with 403
- matches lineups API (integration - M09-T03) > Authorization > rejects stranger PUT /matches/:id/lineups/:homeTeamId with 403
- matches lineups API (integration - M09-T03) > Authorization > rejects away captain submitting home team lineup with 403
- matches lineups API (integration - M09-T03) > Authorization > rejects regular home player submitting home team lineup with 403
- matches lineups API (integration - M09-T03) > Authorization > rejects PUT for a non-participating team with 400
- matches lineups API (integration - M09-T03) > Authorization > returns 404 for non-existent match on GET and PUT
- matches lineups API (integration - M09-T03) > Request Validation > rejects empty slots array with 400
- matches lineups API (integration - M09-T03) > Request Validation > rejects missing formationCode with 400
- matches lineups API (integration - M09-T03) > Request Validation > rejects wrong player count for format with 400
- matches lineups API (integration - M09-T03) > Request Validation > rejects player not in team with 400
- matches lineups API (integration - M09-T03) > Request Validation > rejects duplicate player in slots with 400
- matches lineups API (integration - M09-T03) > Request Validation > rejects submission after match start with 409
- matches lineups API (integration - M09-T03) > Match Detail viewerActions (canSubmitLineup & lineupDeadline) > includes canSubmitLineup=true and lineupDeadline for home captain before match start
- matches lineups API (integration - M09-T03) > Match Detail viewerActions (canSubmitLineup & lineupDeadline) > includes canSubmitLineup=true and lineupDeadline for away captain before match start
- matches lineups API (integration - M09-T03) > Match Detail viewerActions (canSubmitLineup & lineupDeadline) > includes canSubmitLineup=false for regular player
- matches lineups API (integration - M09-T03) > Match Detail viewerActions (canSubmitLineup & lineupDeadline) > includes canSubmitLineup=false for pitch owner
- matches lineups API (integration - M09-T03) > Match Detail viewerActions (canSubmitLineup & lineupDeadline) > includes canSubmitLineup=false after match start
- matches lineups API (integration - M09-T03) > Lineup Workflow & Visibility > returns null current and empty history when no lineup submitted
- matches lineups API (integration - M09-T03) > Lineup Workflow & Visibility > submits initial lineup for home team (version 1)
- matches lineups API (integration - M09-T03) > Lineup Workflow & Visibility > submits initial lineup for away team (version 1)
- matches lineups API (integration - M09-T03) > Lineup Workflow & Visibility > rejects duplicate initial submission without replacement flag with 409
- matches lineups API (integration - M09-T03) > Lineup Workflow & Visibility > replaces existing lineup with audited replace flag, creating version 2
- matches lineups API (integration - M09-T03) > Lineup Workflow & Visibility > rejects replacement when no existing lineup snapshot exists with 404
- matches lineups API (integration - M09-T03) > Lineup Workflow & Visibility > home captain sees own version history (v2 and v1) but away team history is hidden
- matches lineups API (integration - M09-T03) > Lineup Workflow & Visibility > away captain sees own version history (v1) but home team history is hidden
- matches lineups API (integration - M09-T03) > Lineup Workflow & Visibility > regular players see current public lineups for both teams with history hidden for both
- matches lineups API (integration - M09-T03) > Lineup Workflow & Visibility > pitch owner sees current public lineups for both teams with history hidden for both
- matches lineups API (integration - M09-T03) > Lineup Workflow & Visibility > admin sees version history for both home and away teams

### `modules/matches/matches.integration.test.ts` (4)

- matches.service (integration - M08-T05) > schedules one match and two participants from a confirmed booking
- matches.service (integration - M08-T05) > snapshots active captain IDs so subsequent team transfers do not alter the match snapshot
- matches.service (integration - M08-T05) > is idempotent by bookingId on retries and returns the existing match without duplicate DB rows
- matches.service (integration - M08-T05) > rolls back match creation when shared transaction fails

### `modules/matches/matches.migration.integration.test.ts` (5)

- matches migration and schema (integration) > creates the MatchStatus and MatchParticipantRole Postgres enums
- matches migration and schema (integration) > creates matches table with required columns, types, and constraints
- matches migration and schema (integration) > creates match_participants table with required columns and constraints
- matches migration and schema (integration) > creates match_lineup_snapshots table with required columns and constraints
- matches migration and schema (integration) > creates match_lineup_players table with required columns and constraints

### `modules/matches/result-deadlines.integration.test.ts` (4)

- result consensus deadlines (integration - M11-T04) > 1. processResultDeadlines verifies CAPTAINS_AGREED without majority window when matching captains with missing owner at exact 48h boundary
- result consensus deadlines (integration - M11-T04) > 2. processResultDeadlines creates 24-hour majority window and moves match to CONSENSUS_PENDING when Home and Owner agree and Away is missing
- result consensus deadlines (integration - M11-T04) > 3. late third submission before close with matching score verifies UNANIMOUS and marks window VERIFIED
- result consensus deadlines (integration - M11-T04) > 4. late third submission before close with dissenting score updates dissentingRole and keeps window OPEN without duplicates

### `modules/matches/result-disputes-and-gate.integration.test.ts` (8)

- result disputes and booking-outcome gate (integration - M11-T05) > 1. dissenting role can POST a reason during an OPEN majority window; transitions match and window to DISPUTED
- result disputes and booking-outcome gate (integration - M11-T05) > 2. non-dissenting actors (agreeing roles or outsiders) are rejected (403 Forbidden) when trying to dispute
- result disputes and booking-outcome gate (integration - M11-T05) > 3. dissenting role cannot POST a dispute after majority window deadline has passed (409 Conflict)
- result disputes and booking-outcome gate (integration - M11-T05) > 4. all-different submissions create an automated system dispute with status DISPUTED
- result disputes and booking-outcome gate (integration - M11-T05) > 5. no-agreement at 48h deadline creates an automated system dispute with status DISPUTED
- result disputes and booking-outcome gate (integration - M11-T05) > 6. booking outcome pending delays final verification without creating a dispute
- result disputes and booking-outcome gate (integration - M11-T05) > 7. conflicting outcome (NO_SHOW) creates an outcome-conflict dispute and sets status DISPUTED
- result disputes and booking-outcome gate (integration - M11-T05) > 8. successful completed outcomes allow unanimous verification

### `modules/matches/submit-result.integration.test.ts` (8)

- submitResult and hidden consensus submissions (integration - M11-T03) > rejects result submission by unauthorized user (wrong captain/owner)
- submitResult and hidden consensus submissions (integration - M11-T03) > rejects early submission before match has ended
- submitResult and hidden consensus submissions (integration - M11-T03) > allows home captain to submit and verifies hidden viewer data behavior
- submitResult and hidden consensus submissions (integration - M11-T03) > handles identical retry idempotently and rejects changed score conflict
- submitResult and hidden consensus submissions (integration - M11-T03) > allows away captain to submit and preserves isolation between parties
- submitResult and hidden consensus submissions (integration - M11-T03) > unanimous candidate calls booking-outcome gate and delays verification if outcomes pending
- submitResult and hidden consensus submissions (integration - M11-T03) > verifies unanimous candidate when booking outcomes are COMPLETED, and updates Elo
- submitResult and hidden consensus submissions (integration - M11-T03) > exposes HTTP endpoints for match result submissions and viewer state

### `modules/matchmaking/challenge-api.integration.test.ts` (25)

- Match Challenge API (integration) > POST /api/v1/matchmaking/challenges > rejects request when Idempotency-Key is missing
- Match Challenge API (integration) > POST /api/v1/matchmaking/challenges > rejects request when Idempotency-Key is empty or whitespace
- Match Challenge API (integration) > POST /api/v1/matchmaking/challenges > rejects creation if actor is not the captain of the challenger team
- Match Challenge API (integration) > POST /api/v1/matchmaking/challenges > rejects creation if actor is an unrelated user
- Match Challenge API (integration) > POST /api/v1/matchmaking/challenges > creates challenge successfully and returns full detail with availableActions for organizer
- Match Challenge API (integration) > POST /api/v1/matchmaking/challenges > returns identical response on idempotent retry with matching payload
- Match Challenge API (integration) > POST /api/v1/matchmaking/challenges > rejects retry with conflicting payload using same idempotency key
- Match Challenge API (integration) > GET /api/v1/matchmaking/challenges/:id > allows opponent captain to view with ACCEPT and DECLINE actions
- Match Challenge API (integration) > GET /api/v1/matchmaking/challenges/:id > allows challenger captain (organizer) to view with CANCEL action
- Match Challenge API (integration) > GET /api/v1/matchmaking/challenges/:id > allows challenger team member to view with empty availableActions
- Match Challenge API (integration) > GET /api/v1/matchmaking/challenges/:id > allows opponent team member to view with empty availableActions
- Match Challenge API (integration) > GET /api/v1/matchmaking/challenges/:id > forbids unrelated user from viewing challenge
- Match Challenge API (integration) > GET /api/v1/matchmaking/challenges/:id > returns 404 for unknown challenge id
- Match Challenge API (integration) > Lifecycle actions: POST /:id/accept, /:id/decline, /:id/cancel > forbids challenger captain or members from accepting challenge
- Match Challenge API (integration) > Lifecycle actions: POST /:id/accept, /:id/decline, /:id/cancel > allows opponent captain to accept, updates state, and computes bookingDeadline
- Match Challenge API (integration) > Lifecycle actions: POST /:id/accept, /:id/decline, /:id/cancel > is idempotent when accept is called again on already accepted challenge
- Match Challenge API (integration) > Lifecycle actions: POST /:id/accept, /:id/decline, /:id/cancel > forbids non-organizer from cancelling challenge
- Match Challenge API (integration) > Lifecycle actions: POST /:id/accept, /:id/decline, /:id/cancel > allows organizer to cancel accepted challenge and is idempotent
- Match Challenge API (integration) > Lifecycle actions: POST /:id/accept, /:id/decline, /:id/cancel > allows opponent captain to decline a pending challenge and is idempotent
- Match Challenge API (integration) > Expired challenge access > marks challenge as EXPIRED upon viewing and yields empty availableActions
- Match Challenge API (integration) > Expired challenge access > rejects accept attempt on expired challenge with 409
- Match Challenge API (integration) > Inbox and Outbox: static routes before /:id > GET /challenges/inbox returns paginated challenges received by opponent team
- Match Challenge API (integration) > Inbox and Outbox: static routes before /:id > GET /challenges/outbox returns paginated challenges sent by challenger team
- Match Challenge API (integration) > Inbox and Outbox: static routes before /:id > supports pagination params on inbox
- Match Challenge API (integration) > Inbox and Outbox: static routes before /:id > supports teamId and status filters on outbox

### `modules/matchmaking/challenge-creation.integration.test.ts` (9)

- createChallenge (integration) > successfully creates a challenge with canonical overlap snapshot and locked responseDeadline without modifying availability rows
- createChallenge (integration) > retrying with the same idempotency key returns the exact same challenge without creating duplicates
- createChallenge (integration) > retrying with the same idempotency key but modified payload throws 409 CONFLICT
- createChallenge (integration) > rejects duplicate pending challenge with explicit key when one already exists (409 CONFLICT)
- createChallenge (integration) > rejects when actor is not the captain of the challenger team (403 FORBIDDEN)
- createChallenge (integration) > rejects self-challenge (422 CONDITIONS_VIOLATION)
- createChallenge (integration) > rejects when an availability is no longer OPEN (409 CONFLICT)
- createChallenge (integration) > rejects when opponent team has no active captain (422 CONDITIONS_VIOLATION)
- createChallenge (integration) > rejects expired availability window (409 CONFLICT)

### `modules/matchmaking/challenge-transitions.integration.test.ts` (13)

- challenge transitions (integration) > concurrent challenge races and mutual exclusion > concurrently accepts two challenges sharing one availability and proves exactly one succeeds while the other fails with 409
- challenge transitions (integration) > concurrent challenge races and mutual exclusion > rolls back availability mutations if challenge acceptance fails
- challenge transitions (integration) > response deadline boundaries > accepts challenge 1s before responseDeadline, but rejects at or after responseDeadline
- challenge transitions (integration) > organizer booking deadline calculation > calculates bookingDeadline as 24h after acceptance for far matches (> 26h away)
- challenge transitions (integration) > organizer booking deadline calculation > calculates bookingDeadline as 2h before match start for near matches (< 26h away)
- challenge transitions (integration) > retry behavior and idempotency > repeating acceptChallenge returns identical state without altering respondedAt or bookingDeadline
- challenge transitions (integration) > retry behavior and idempotency > repeating declineChallenge returns identical state without altering respondedAt
- challenge transitions (integration) > retry behavior and idempotency > repeating cancelChallenge returns identical state without altering cancelledAt
- challenge transitions (integration) > cancellation permissions > allows organizer captain to cancel in PENDING and in ACCEPTED state before bookingDeadline
- challenge transitions (integration) > cancellation permissions > rejects cancel from opponent captain, team member, and unrelated user with 403
- challenge transitions (integration) > cancellation permissions > rejects cancel on ACCEPTED challenge if bookingDeadline has passed with 409
- challenge transitions (integration) > decline permissions > rejects decline from non-opponent captain with 403
- challenge transitions (integration) > expireDueChallenges with fixed clock (no sleeps) > evaluates exact responseDeadline and bookingDeadline boundaries using fixed clock

### `modules/matchmaking/match-challenge.integration.test.ts` (13)

- match_challenges schema and migration (integration) > verifies ChallengeStatus enum exists with expected labels in PostgreSQL
- match_challenges schema and migration (integration) > persists a valid MatchChallenge with snapshotted conditions and nullable bookingDeadline
- match_challenges schema and migration (integration) > enforces different teams at the database level via CHECK constraint
- match_challenges schema and migration (integration) > rejects invalid snapshot condition: endAt before or equal to startAt
- match_challenges schema and migration (integration) > rejects invalid snapshot condition: radiusKm below 1
- match_challenges schema and migration (integration) > rejects invalid snapshot condition: radiusKm above 50
- match_challenges schema and migration (integration) > rejects invalid snapshot condition: originLat below -90
- match_challenges schema and migration (integration) > rejects invalid snapshot condition: originLat above 90
- match_challenges schema and migration (integration) > rejects invalid snapshot condition: originLng below -180
- match_challenges schema and migration (integration) > rejects invalid snapshot condition: originLng above 180
- match_challenges schema and migration (integration) > enforces one active PENDING challenge per ordered availability pair via partial unique index
- match_challenges schema and migration (integration) > guarantees snapshot isolation: modifying availability does not alter challenge snapshot
- match_challenges schema and migration (integration) > sets bookingDeadline on acceptance according to lock deadline rules

### `modules/matchmaking/matchmaking.api.integration.test.ts` (32)

- POST /api/v1/matchmaking/availability > rejects unauthenticated requests with 401
- POST /api/v1/matchmaking/availability > rejects non-captain team members with 403
- POST /api/v1/matchmaking/availability > rejects outsider users with 403
- POST /api/v1/matchmaking/availability > rejects invalid input schema (lead time < 6h) with 400
- POST /api/v1/matchmaking/availability > creates availability for active captain with 201 and sanitized approximate area
- POST /api/v1/matchmaking/availability > rejects overlapping OPEN availability for the same team with 409
- POST /api/v1/matchmaking/availability > rejects concurrent requests creating overlapping windows for the same team with 409
- GET /api/v1/matchmaking/availability/mine > rejects unauthenticated requests with 401
- GET /api/v1/matchmaking/availability/mine > returns availabilities for captain's teams with 200
- GET /api/v1/matchmaking/availability/mine > returns availabilities for non-captain team members with 200
- GET /api/v1/matchmaking/availability/mine > returns empty array for user without teams
- DELETE /api/v1/matchmaking/availability/:id > rejects unauthenticated requests with 401
- DELETE /api/v1/matchmaking/availability/:id > rejects non-captain member with 403
- DELETE /api/v1/matchmaking/availability/:id > rejects outsider with 403
- DELETE /api/v1/matchmaking/availability/:id > returns 404 for nonexistent availability id
- DELETE /api/v1/matchmaking/availability/:id > cancels availability with 200 for active captain
- DELETE /api/v1/matchmaking/availability/:id > is idempotent: repeat DELETE returns 200 with CANCELLED status
- GET /api/v1/matchmaking/availability/:id > returns availability for team member with 200
- GET /api/v1/matchmaking/availability/:id > rejects outsider with 403
- GET /api/v1/matchmaking/availability/:id > returns 404 for nonexistent availability id
- PATCH /api/v1/matchmaking/availability/:id > rejects non-captain with 403
- PATCH /api/v1/matchmaking/availability/:id > allows captain to update radius, elo tolerance, format, and message without conflict on same window
- PATCH /api/v1/matchmaking/availability/:id > returns 404 for nonexistent availability id
- GET /api/v1/matchmaking/availability/:id/recommendations > rejects unauthenticated requests with 401
- GET /api/v1/matchmaking/availability/:id/recommendations > rejects non-captain team member with 403
- GET /api/v1/matchmaking/availability/:id/recommendations > rejects outsider user with 403
- GET /api/v1/matchmaking/availability/:id/recommendations > returns 404 for nonexistent availability id
- GET /api/v1/matchmaking/availability/:id/recommendations > returns eligible recommendations with team summary, rounded distance, 0-100 score, explanation, and reliability null
- GET /api/v1/matchmaking/availability/:id/recommendations > filters out own team, distance outliers, format mismatches, and inactive teams
- GET /api/v1/matchmaking/availability/:id/recommendations > returns empty recommendations when availability is past its expiry/end deadline
- GET /api/v1/matchmaking/availability/:id/recommendations > sorts deterministically by score descending, then distance ascending, then team ID
- GET /api/v1/matchmaking/availability/:id/recommendations > supports pagination with page and pageSize

### `modules/matchmaking/matchmaking.lifecycle.integration.test.ts` (21)

- createAvailability (lifecycle integration) > allows the active captain to create availability and persists defaults
- createAvailability (lifecycle integration) > forbids a regular team member from creating availability (403)
- createAvailability (lifecycle integration) > forbids an unrelated user from creating availability for the team (403)
- createAvailability (lifecycle integration) > rejects availability starting less than six hours in advance
- createAvailability (lifecycle integration) > rejects duration under 60 minutes
- createAvailability (lifecycle integration) > rejects duration over 240 minutes
- createAvailability (lifecycle integration) > prevents the team from creating an overlapping OPEN window (409)
- createAvailability (lifecycle integration) > allows adjacent non-overlapping window for the same team
- createAvailability (lifecycle integration) > allows another team to create an overlapping window
- listMyAvailability (lifecycle integration) > returns all team availabilities for captain with approximate area
- listMyAvailability (lifecycle integration) > returns team availabilities for a regular member as well
- listMyAvailability (lifecycle integration) > returns empty list for an unrelated user with no teams
- cancelAvailability (lifecycle integration) > forbids non-captain member from cancelling (403)
- cancelAvailability (lifecycle integration) > forbids unrelated user from cancelling (403)
- cancelAvailability (lifecycle integration) > throws 404 for unknown availability id
- cancelAvailability (lifecycle integration) > allows captain to cancel OPEN availability
- cancelAvailability (lifecycle integration) > is idempotent: repeated cancel on already CANCELLED returns current state
- cancelAvailability (lifecycle integration) > allows re-creating an availability in the window of a cancelled availability
- cancelAvailability (lifecycle integration) > rejects cancellation of MATCHED availability with 409
- expireDueAvailability (lifecycle integration) > expires availability when endAt/expiresAt is in the past
- expireDueAvailability (lifecycle integration) > is idempotent: repeated call with same clock returns 0 count

### `modules/matchmaking/matchmaking.repository.integration.test.ts` (19)

- team_availabilities migration (integration) > creates the MatchFormat and AvailabilityStatus Postgres enums
- team_availabilities migration (integration) > rejects radius below 1 km at the database level
- team_availabilities migration (integration) > rejects radius above 50 km at the database level
- team_availabilities migration (integration) > rejects Elo tolerance below 50 at the database level
- team_availabilities migration (integration) > rejects Elo tolerance above 500 at the database level
- team_availabilities migration (integration) > rejects latitude out of range at the database level
- team_availabilities migration (integration) > rejects longitude out of range at the database level
- team_availabilities migration (integration) > rejects end not after start at the database level
- team_availabilities migration (integration) > rejects message longer than 280 at the database level
- team_availabilities migration (integration) > rejects overlapping OPEN availability for the same team at the database level
- matchmaking repository (integration) > persists defaults: OPEN, 10 km, ±150 Elo, null lifecycle timestamps
- matchmaking repository (integration) > round-trips the FIVE_A_SIDE format enum
- matchmaking repository (integration) > round-trips the SEVEN_A_SIDE format enum
- matchmaking repository (integration) > round-trips the ELEVEN_A_SIDE format enum
- matchmaking repository (integration) > returns null for an unknown id
- matchmaking repository (integration) > lists by team and status ordered by start time
- matchmaking repository (integration) > updates lifecycle fields and bumps updatedAt
- matchmaking repository (integration) > participates in a caller-provided transaction
- matchmaking repository (integration) > cascades availability deletion with its team

### `modules/matchmaking/recommendation-eligibility.integration.test.ts` (12)

- M06-T07: Recommendation Eligibility Exclusions (at least 6 teams) > proves exclusion for own team
- M06-T07: Recommendation Eligibility Exclusions (at least 6 teams) > proves exclusion for inactive team
- M06-T07: Recommendation Eligibility Exclusions (at least 6 teams) > proves exclusion for missing captain
- M06-T07: Recommendation Eligibility Exclusions (at least 6 teams) > proves exclusion for non-overlap
- M06-T07: Recommendation Eligibility Exclusions (at least 6 teams) > proves exclusion for format mismatch
- M06-T07: Recommendation Eligibility Exclusions (at least 6 teams) > proves exclusion for radius
- M06-T07: Recommendation Eligibility Exclusions (at least 6 teams) > proves exclusion for Elo tolerance
- M06-T07: Recommendation Eligibility Exclusions (at least 6 teams) > proves exclusion for already MATCHED state
- M06-T07: Recommendation Eligibility Exclusions (at least 6 teams) > retains only eligible candidates in the recommendation list
- M06-T07: Deterministic ranking for ties > breaks score and distance ties deterministically using team ID ascending (localeCompare)
- M06-T07: Deterministic ranking for ties > prioritizes score descending, then distance ascending before breaking ties by team ID
- M06-T07: Repository Query Count Optimization > proves query count does not grow once per candidate team and uses batch methods

### `modules/notifications/domain-lifecycle-notifications.integration.test.ts` (11)

- Domain Lifecycle Notifications & Transactional Outbox (integration - M13-T04) > 1. Rollback Emits Nothing > rolls back the outbox record on transaction abort and emits zero notifications
- Domain Lifecycle Notifications & Transactional Outbox (integration - M13-T04) > 2. Retries Create One Notification > creates exactly one notification per recipient across multiple outbox processing attempts
- Domain Lifecycle Notifications & Transactional Outbox (integration - M13-T04) > 3. Role-Based Notification Delivery > delivers challenge received only to the opponent captain, not challenger
- Domain Lifecycle Notifications & Transactional Outbox (integration - M13-T04) > 3. Role-Based Notification Delivery > delivers booking requested only to the pitch owner
- Domain Lifecycle Notifications & Transactional Outbox (integration - M13-T04) > 3. Role-Based Notification Delivery > delivers booking confirmed to both challenger and opponent captains
- Domain Lifecycle Notifications & Transactional Outbox (integration - M13-T04) > 3. Role-Based Notification Delivery > delivers score submitted only to the opposing captain
- Domain Lifecycle Notifications & Transactional Outbox (integration - M13-T04) > 3. Role-Based Notification Delivery > delivers Elo applied notifications with individual rating movements to both captains
- Domain Lifecycle Notifications & Transactional Outbox (integration - M13-T04) > 3. Role-Based Notification Delivery > delivers outcome reported to captains and outcome resolved to both pitch owner and captain
- Domain Lifecycle Notifications & Transactional Outbox (integration - M13-T04) > 3. Role-Based Notification Delivery > delivers majority pending to dissenting captain and result disputed to both captains
- Domain Lifecycle Notifications & Transactional Outbox (integration - M13-T04) > 3. Role-Based Notification Delivery > delivers match reminder to both captains
- Domain Lifecycle Notifications & Transactional Outbox (integration - M13-T04) > 4. Failure and Bounded Exponential Backoff > increments attemptCount, records error, and delays nextAttemptAt on recipient delivery failure

### `modules/notifications/journey-notification-links.integration.test.ts` (5)

- Competitive Journey Notification Links Integration (M13-T07) > proves challenge notification link references challenge visible to recipient and forbidden to unrelated player
- Competitive Journey Notification Links Integration (M13-T07) > proves booking notification link references booking visible to pitch owner and client actions
- Competitive Journey Notification Links Integration (M13-T07) > proves match notification link references fixture with appropriate viewerActions for recipient captain
- Competitive Journey Notification Links Integration (M13-T07) > proves outcome notification link references team outcome visible to recipient captain
- Competitive Journey Notification Links Integration (M13-T07) > proves missing or deleted notification resources return 404 enabling client safe recovery

### `modules/notifications/notifications.integration.test.ts` (12)

- durable action notifications (integration - M13-T01) > 1. Schema, Invariants & Constraints > enforces unique constraint on (recipientUserId, eventKey)
- durable action notifications (integration - M13-T01) > 1. Schema, Invariants & Constraints > cascades deletion when recipient user is deleted
- durable action notifications (integration - M13-T01) > 2. Repeated Event Idempotency > creating the same event twice returns the existing notification without creating duplicate rows
- durable action notifications (integration - M13-T01) > 2. Repeated Event Idempotency > handles concurrent creation calls safely and returns the same notification
- durable action notifications (integration - M13-T01) > 3. Chronological Order & Pagination / Filters > GET /api/v1/notifications orders newest first (createdAt DESC)
- durable action notifications (integration - M13-T01) > 3. Chronological Order & Pagination / Filters > paginates notifications with page and pageSize
- durable action notifications (integration - M13-T01) > 3. Chronological Order & Pagination / Filters > filters notifications by unread=true and unread=false
- durable action notifications (integration - M13-T01) > 5. Ownership Enforcement > does not leak User B's notifications to User A
- durable action notifications (integration - M13-T01) > 5. Ownership Enforcement > rejects User A attempting to mark User B's notification read with 403 Forbidden
- durable action notifications (integration - M13-T01) > 5. Ownership Enforcement > returns 404 Not Found for non-existent notification ID
- durable action notifications (integration - M13-T01) > 6. Single Read & Idempotency > marks an unread notification as read and is idempotent on repeat calls
- durable action notifications (integration - M13-T01) > 7. Read All > POST /api/v1/notifications/read-all marks only recipient unread notifications as read

### `modules/pitches/game-options.integration.test.ts` (11)

- Game Options lifecycle (integration - 2.1) > lets the owner create and list options with DZD prices
- Game Options lifecycle (integration - 2.1) > allows the same Format at another Duration, and another Format at the same Duration
- Game Options lifecycle (integration - 2.1) > refuses a second active option with the same Format and Duration (409)
- Game Options lifecycle (integration - 2.1) > changes only the price and active flag; Format and Duration are rejected
- Game Options lifecycle (integration - 2.1) > deactivates and reactivates an option without deleting it, and blocks a clashing reactivation
- Game Options lifecycle (integration - 2.1) > never hard-deletes an option
- Game Options lifecycle (integration - 2.1) > validates Duration (30-minute steps, 30 to 180) and Format on create
- Game Options permissions (integration - 2.1) > requires authentication
- Game Options permissions (integration - 2.1) > refuses players and admins, who are not Pitch Owners
- Game Options permissions (integration - 2.1) > refuses another Pitch Owner's pitch
- Game Options permissions (integration - 2.1) > returns 404 for an unknown pitch, and for an option that belongs to another pitch

### `modules/pitches/game-options.migration.integration.test.ts` (2)

- Game Options migration data step (integration - 2.1) > gives an existing pitch one active 60-minute option at its size and hourly price
- Game Options migration data step (integration - 2.1) > is idempotent and leaves pitches that already have an option alone

### `modules/pitches/pitches.integration.test.ts` (55)

- pitches flow (integration - M05-T01) > creates a pitch with explicit DZD Money hourlyRate and canonical format
- pitches flow (integration - M05-T01) > supports deprecated size field as alias of format during creation
- pitches flow (integration - M05-T01) > rejects invalid money configurations (non-DZD, negative, fractional, unsafe)
- pitches flow (integration - M05-T01) > filters pitches by maxPrice in minor units and format
- pitches flow (integration - M05-T01) > filters pitches by distance radius
- pitches flow (integration - M05-T01) > fetches single pitch details with availability rules
- pitches flow (integration - M05-T01) > allows owner to update pitch details including hourlyRate
- pitches availability rules (integration - M05-T02) > replaces availability rules in full and serializes local time as HH:mm with fixed Africa/Algiers timezone
- pitches availability rules (integration - M05-T02) > atomically replaces the entire rule set when updating
- pitches availability rules (integration - M05-T02) > rejects endMinute <= startMinute with 400
- pitches availability rules (integration - M05-T02) > rejects rules shorter than 30 minutes with 400
- pitches availability rules (integration - M05-T02) > rejects overlapping active rules for the same pitch and day with 400
- pitches availability rules (integration - M05-T02) > allows non-overlapping active rules on the same day and overlapping inactive rules
- pitches availability rules (integration - M05-T02) > blocks non-owner with 403 on PUT
- pitches availability rules (integration - M05-T02) > blocks unauthenticated requests with 401 on PUT
- pitches availability rules (integration - M05-T02) > rolls back all changes if any rule in the transaction fails validation
- pitches availability rules (integration - M05-T02) > supports deprecated slot routes for intermediate client backwards compatibility
- pitch blocks and available slots (integration - M05-T03) > allows owner to create a pitch block and blocks non-owners
- pitch blocks and available slots (integration - M05-T03) > rejects invalid block datetime range (endAt <= startAt)
- pitch blocks and available slots (integration - M05-T03) > allows owner to cancel a pitch block and blocks non-owners
- pitch blocks and available slots (integration - M05-T03) > generates available slots in UTC, subtracts active blocks, and restores slots when block is cancelled
- pitch blocks and available slots (integration - M05-T03) > validates available-slots query parameters (rejects to <= from, > 31 days, invalid duration)
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'anonymous' attempting 'create' -> expected 401
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'anonymous' attempting 'update' -> expected 401
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'anonymous' attempting 'rule replacement' -> expected 401
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'anonymous' attempting 'block creation' -> expected 401
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'anonymous' attempting 'owner listing' -> expected 401
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'PLAYER' attempting 'create' -> expected 403
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'PLAYER' attempting 'update' -> expected 403
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'PLAYER' attempting 'rule replacement' -> expected 403
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'PLAYER' attempting 'block creation' -> expected 403
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'PLAYER' attempting 'owner listing' -> expected 403
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'unrelated PITCH_OWNER' attempting 'create' -> expected 201
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'unrelated PITCH_OWNER' attempting 'update' -> expected 403
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'unrelated PITCH_OWNER' attempting 'rule replacement' -> expected 403
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'unrelated PITCH_OWNER' attempting 'block creation' -> expected 403
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'unrelated PITCH_OWNER' attempting 'owner listing' -> expected 200
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'owning PITCH_OWNER' attempting 'create' -> expected 201
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'owning PITCH_OWNER' attempting 'update' -> expected 200
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'owning PITCH_OWNER' attempting 'rule replacement' -> expected 200
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'owning PITCH_OWNER' attempting 'block creation' -> expected 201
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'owning PITCH_OWNER' attempting 'owner listing' -> expected 200
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'ADMIN' attempting 'create' -> expected 201
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'ADMIN' attempting 'update' -> expected 403
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'ADMIN' attempting 'rule replacement' -> expected 403
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'ADMIN' attempting 'block creation' -> expected 403
- pitch-owner role and ownership enforcement (integration - M05-T04) > evaluates authorization for 'ADMIN' attempting 'owner listing' -> expected 200
- pitch-owner role and ownership enforcement (integration - M05-T04) > keeps public search, detail, and inventory readable without authentication and exposes no owner email
- pitch-owner role and ownership enforcement (integration - M05-T04) > does not allow public registration to self-select PITCH_OWNER or ADMIN
- pitch-owner role and ownership enforcement (integration - M05-T04) > M05-T07: inventory boundaries and regression coverage > proves repository query applies bounding box in PostgreSQL rather than reading all rows
- pitch-owner role and ownership enforcement (integration - M05-T04) > M05-T07: inventory boundaries and regression coverage > enforces exact 31-day query cap in available-slots endpoint
- pitch-owner role and ownership enforcement (integration - M05-T04) > M05-T07: inventory boundaries and regression coverage > verifies active vs inactive closures on exact slot inventory in HTTP flow
- pitch-owner role and ownership enforcement (integration - M05-T04) > M05-T07: inventory boundaries and regression coverage > verifies Africa/Algiers fixed UTC+1 offset without DST shifts in HTTP response
- pitch-owner role and ownership enforcement (integration - M05-T04) > M05-T07: inventory boundaries and regression coverage > verifies DZD price serialization and proportional duration pricing
- pitch-owner role and ownership enforcement (integration - M05-T04) > M05-T07: inventory boundaries and regression coverage > verifies Haversine boundary precision across multiple radii

### `modules/ratings/apply-verified-result.integration.test.ts` (10)

- applyVerifiedResult atomically and idempotently (integration - M12-T03) > Verification Methods & Zero-Sum Delta > applies ratings for UNANIMOUS verification with home win and zero-sum delta
- applyVerifiedResult atomically and idempotently (integration - M12-T03) > Verification Methods & Zero-Sum Delta > applies ratings for MAJORITY verification with away win and zero-sum delta
- applyVerifiedResult atomically and idempotently (integration - M12-T03) > Verification Methods & Zero-Sum Delta > applies ratings for CAPTAINS_AGREED verification with a draw (0.5 actual score)
- applyVerifiedResult atomically and idempotently (integration - M12-T03) > Verification Methods & Zero-Sum Delta > applies ratings for ADMIN_RESOLVED verification with an upset win
- applyVerifiedResult atomically and idempotently (integration - M12-T03) > Retry & Idempotency > returns existing histories unchanged on retry without updating ratings further
- applyVerifiedResult atomically and idempotently (integration - M12-T03) > Concurrent Replay > handles parallel concurrent apply calls atomically with exactly one rating change
- applyVerifiedResult atomically and idempotently (integration - M12-T03) > Atomic Rollback > rolls back team ratings, history rows, and match marker if transaction aborts
- applyVerifiedResult atomically and idempotently (integration - M12-T03) > Guardrails (Cancelled, Unverified, No-Show) > returns 409 and never changes ratings for CANCELLED match
- applyVerifiedResult atomically and idempotently (integration - M12-T03) > Guardrails (Cancelled, Unverified, No-Show) > returns 409 and never changes ratings for unverified (SCHEDULED) match
- applyVerifiedResult atomically and idempotently (integration - M12-T03) > Guardrails (Cancelled, Unverified, No-Show) > returns 409 and never changes ratings for NO_SHOW booking outcome

### `modules/ratings/one-result-one-rating.integration.test.ts` (5)

- one-result-one-rating invariant & idempotent Elo application (integration - M12-T06) > 1. Data Invariant Query (zero or two histories, never one) > recognizes 0 histories as a valid, repairable pre-application state and exposes it in logs
- one-result-one-rating invariant & idempotent Elo application (integration - M12-T06) > 1. Data Invariant Query (zero or two histories, never one) > detects 1 history as a fatal invariant violation
- one-result-one-rating invariant & idempotent Elo application (integration - M12-T06) > 2. End-to-End Concurrency: Unanimous Verification, Deadline Processing, Admin Replay > ensures exactly two histories, one update per team, zero-sum delta, correct W/D/L, and stable leaderboard under concurrent execution
- one-result-one-rating invariant & idempotent Elo application (integration - M12-T06) > 2. End-to-End Concurrency: Unanimous Verification, Deadline Processing, Admin Replay > handles subsequent admin replays idempotently without double-applying rating deltas
- one-result-one-rating invariant & idempotent Elo application (integration - M12-T06) > 2. End-to-End Concurrency: Unanimous Verification, Deadline Processing, Admin Replay > safely repairs a match in pre-application state (VERIFIED with 0 histories)

### `modules/ratings/rating-history.integration.test.ts` (6)

- rating history persistence and constraints (integration - M12-T02) > 1. Persistence precision of Decimal fields > persists expectedScore and actualScore with exact 4-digit decimal precision
- rating history persistence and constraints (integration - M12-T02) > 1. Persistence precision of Decimal fields > persists fractional underdog values accurately (e.g. 0.0909 and 0.5000)
- rating history persistence and constraints (integration - M12-T02) > 2. Unique constraint on (matchId, teamId) > rejects duplicate rating history for the same team in the same match
- rating history persistence and constraints (integration - M12-T02) > 2. Unique constraint on (matchId, teamId) > allows entries for the same team across different matches
- rating history persistence and constraints (integration - M12-T02) > 3. Querying and counts > finds all history entries for a given match
- rating history persistence and constraints (integration - M12-T02) > 3. Querying and counts > queries team histories newest first with count for pagination

### `modules/ratings/ratings-standings.integration.test.ts` (13)

- ratings and leaderboard competitive standings (integration - M12-T04) > GET /api/v1/ratings/teams/:teamId > returns team rating summary with competitive record for an active team
- ratings and leaderboard competitive standings (integration - M12-T04) > GET /api/v1/ratings/teams/:teamId > returns initial 1000 rating for an existing team with 0 matches
- ratings and leaderboard competitive standings (integration - M12-T04) > GET /api/v1/ratings/teams/:teamId > returns 404 NOT_FOUND for a non-existent team ID
- ratings and leaderboard competitive standings (integration - M12-T04) > GET /api/v1/ratings/teams/:teamId/history > returns newest-first rating history with opponent, match summary, and delta
- ratings and leaderboard competitive standings (integration - M12-T04) > GET /api/v1/ratings/teams/:teamId/history > supports pagination on history
- ratings and leaderboard competitive standings (integration - M12-T04) > GET /api/v1/ratings/teams/:teamId/history > returns 404 NOT_FOUND for history of a non-existent team
- ratings and leaderboard competitive standings (integration - M12-T04) > GET /api/v1/ratings/leaderboard > orders by rating desc, wins desc, team ID asc and resolves ties deterministically
- ratings and leaderboard competitive standings (integration - M12-T04) > GET /api/v1/ratings/leaderboard > excludes zero-match teams from competitive standings
- ratings and leaderboard competitive standings (integration - M12-T04) > GET /api/v1/ratings/leaderboard > excludes archived teams from competitive standings
- ratings and leaderboard competitive standings (integration - M12-T04) > GET /api/v1/ratings/leaderboard > excludes teams outside Algiers (e.g. Oran) when querying area=algiers
- ratings and leaderboard competitive standings (integration - M12-T04) > GET /api/v1/ratings/leaderboard > paginates leaderboard and assigns correct sequential rank across pages
- ratings and leaderboard competitive standings (integration - M12-T04) > GET /api/v1/ratings/leaderboard > respects privacy: exposes only public team summary without members or personal credentials
- ratings and leaderboard competitive standings (integration - M12-T04) > GET /api/v1/ratings/leaderboard > prevents N+1 queries by retrieving team reliabilities in a single batch call

### `modules/teams/teams.integration.test.ts` (25)

- Teams and Competitive Identity (Milestone 04 Integration) > M04-T01: Ratings ownership & Team Creation > creates a team with atomic initial TeamRating and competitive summary
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T01: Ratings ownership & Team Creation > fetches team detail including competitive state and status
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T03: Player Cards > projects member to FootConnect PlayerCard format without private fields
- Teams and Competitive Identity (Milestone 04 Integration) > Invitations and Roster Growth > invites and accepts member1, member2, member3, member4 to reach 5 active players
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T04: Formations and Current Lineups > allows active captain to set a valid 5v5 lineup
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T04: Formations and Current Lineups > returns saved lineups for the team
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T04: Formations and Current Lineups > blocks non-captain from setting a lineup
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T04: Formations and Current Lineups > rejects lineup with invalid slot count
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T04: Formations and Current Lineups > rejects lineup with non-member user
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T04: Formations and Current Lineups > rejects lineup with invalid position code
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T02: Captain Transfer > rejects self-transfer
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T02: Captain Transfer > rejects transfer to a non-member
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T02: Captain Transfer > rejects captain transfer initiated by non-captain
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T02: Captain Transfer > successfully transfers captaincy from captain to member1
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T02: Captain Transfer > blocks former captain from captain-only actions after transfer
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T02: Captain Transfer > allows new captain to perform captain actions
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T02: Captain Transfer > allows former captain to leave the squad now that they are a regular member
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T02: Captain Transfer > blocks current captain from leaving without transferring captaincy
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T06: Team Lifecycle & Authorization Invariants > allows captain to archive team
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T06: Team Lifecycle & Authorization Invariants > is idempotent when archiving an already archived team
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T06: Team Lifecycle & Authorization Invariants > rejects mutations on an archived team
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T06: Team Lifecycle & Authorization Invariants > allows captain to reactivate archived team
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T06: Team Lifecycle & Authorization Invariants > is idempotent when reactivating an active team
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T06: Team Lifecycle & Authorization Invariants > allows mutations after reactivation
- Teams and Competitive Identity (Milestone 04 Integration) > M04-T06: Team Lifecycle & Authorization Invariants > requires authentication for all team endpoints

### `modules/users/users.integration.test.ts` (8)

- player profile API (integration) > rejects unauthenticated get access
- player profile API (integration) > rejects unauthenticated patch access
- player profile API (integration) > returns a safe canonical profile
- player profile API (integration) > updates canonical profile fields and trims displayName
- player profile API (integration) > clears nullable profile fields explicitly
- player profile API (integration) > rejects a non-canonical position
- player profile API (integration) > rejects a partial coordinate update
- player profile API (integration) > rejects non-canonical positions at the database boundary

### `observability.integration.test.ts` (4)

- Observability & Worker Health (Integration - M14-T04) > Extended Health Endpoint > reports separate API, PostgreSQL, Redis, and lifecycle worker heartbeat
- Observability & Worker Health (Integration - M14-T04) > Extended Health Endpoint > missing worker heartbeat degrades health without marking database down
- Observability & Worker Health (Integration - M14-T04) > Lifecycle Instrumentation & Metric Recording > tracks booking conflicts when overlapping booking is requested
- Observability & Worker Health (Integration - M14-T04) > Lifecycle Instrumentation & Metric Recording > tracks booking confirmations when owner confirms a booking

### `workers/lifecycle-deadlines.integration.test.ts` (6)

- Lifecycle Deadlines Automation & Fixed-Clock Simulation (integration - M13-T03) > 1. Startup Reconciliation > queries active deadlines through public services and re-enqueues missing jobs with deterministic IDs
- Lifecycle Deadlines Automation & Fixed-Clock Simulation (integration - M13-T03) > 2. Duplicate Jobs > handles repeated execution of the same challenge-expiry job idempotently
- Lifecycle Deadlines Automation & Fixed-Clock Simulation (integration - M13-T03) > 3. Delayed Jobs > processes a delayed booking-expiry job safely and marks it EXPIRED
- Lifecycle Deadlines Automation & Fixed-Clock Simulation (integration - M13-T03) > 4. Out-of-Order Jobs > safely ignores challenge-expiry job if challenge was already ACCEPTED
- Lifecycle Deadlines Automation & Fixed-Clock Simulation (integration - M13-T03) > 4. Out-of-Order Jobs > safely ignores booking-expiry job if booking was already CONFIRMED
- Lifecycle Deadlines Automation & Fixed-Clock Simulation (integration - M13-T03) > 5. Fixed-Clock Boundary Tests > keeps availability OPEN 1ms before deadline, expires it at exact deadline
