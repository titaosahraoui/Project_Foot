# FootConnect — Competitive Core Journey QA Checklist

> **Note:** `apps/web` was replaced by the desktop app `apps/desktop` (ADR 0004, Spec 12). This document is a historical record and is kept as written.

This document details the complete end-to-end user verification checklist for the competitive core product journey across the mobile app (`apps/mobile`) and the pitch owner / admin web dashboard (`apps/web`).

---

## 1. Persona Definitions

| Persona | Role | Primary Interface | Responsibility |
|---|---|---|---|
| **Captain Alpha** | `PLAYER` (Squad Captain) | Mobile App | Sets availability, issues challenges, submits lineups & scores |
| **Captain Beta** | `PLAYER` (Squad Captain) | Mobile App | Receives challenges, confirms matchups, reserves pitches, reviews outcomes |
| **Pitch Owner** | `PITCH_OWNER` | Web Dashboard (`/`) | Manages pitch availability, confirms bookings, reports attendance outcomes |
| **Admin Operator** | `ADMIN` | Web Dashboard (`/admin/*`) | Arbitrates booking outcome disputes and match result score disputes |

---

## 2. Competitive Core Journey Checklist

### Phase 1: Onboarding & Squad Setup (Mobile)
- [ ] **Registration & Login**:
  - Register a new account or log in as an existing captain.
  - Tokens and authentication state persist across sessions.
- [ ] **Squad Creation & Management (`Teams` Tab)**:
  - Navigate to `Teams` -> `New Squad` (`CreateTeamScreen`).
  - Enter squad name, primary city (`Algiers`), and establish a new team.
  - Verify squad starts with provisional **1200 ELO** rating and **NEW** reliability status.
  - Invite squad members by email (`InvitationsScreen`).
  - Open `Squad Tactical` (`TeamDetailScreen`), select formation (e.g. 5v5 `2-1-1`), and set default tactical positions on the pitch formation board.
- [ ] **Algiers Leaderboard**:
  - Open `Algiers Leaderboard` (`LeaderboardScreen`).
  - Verify squad ranking position, win/draw/loss records, and ELO rating badges.

---

### Phase 2: Matchmaking & Challenge Flow (Mobile)
- [ ] **Set Match Availability (`Play` Tab)**:
  - Open `Play` -> `Squad Availability & Windows` (`LookingForMatchListScreen`).
  - Create a new availability window (`LookingForMatchEditorScreen`): format `5v5`, date/time in `Africa/Algiers`, radius `10 km`.
- [ ] **Real Matchmaking Discovery**:
  - Open `Play` -> `Opponents` tab (`PlayScreen`).
  - Verify dynamic recommendation cards from the matchmaking engine (or real Algiers leaderboard squads).
  - Confirm **no stub or placeholder teams** (e.g. fake "Bab El Oued Warriors") are displayed.
  - Pull-to-refresh updates opponent list in real-time.
- [ ] **Issue Match Challenge**:
  - Tap `CHALLENGE` on an opponent to navigate to `SendChallengeConfirmationScreen`.
  - Review agreed format, overlapping window, and approximate radius.
  - Submit challenge. Verify notification is enqueued and challenge appears in `ChallengeOutboxScreen`.

---

### Phase 3: Challenge Response & Pitch Reservation (Mobile)
- [ ] **Notification Delivery & Deep Link**:
  - Captain Beta switches to `Notifications` tab (`NotificationsScreen`).
  - Verify unread badge increments.
  - Tap `CHALLENGE_RECEIVED` notification row.
  - Verify deep link smoothly navigates to `ChallengeDetailScreen` with challenge ID.
  - Verify notification is marked read **only after** navigation succeeds.
- [ ] **Accept Challenge**:
  - Captain Beta reviews challenge details, countdown deadline in Algiers time.
  - Tap `Accept Challenge`. Screen transitions to `ACCEPTED` status.
- [ ] **Pitch Slot Selection (`ChoosePitchScreen`)**:
  - Tap `Choose Pitch` button.
  - Filter pitches matching agreed format and within search radius.
  - Select available time slot at an Algiers arena (e.g. Arena Hub Hydra).
  - Submit booking reservation request.

---

### Phase 4: Pitch Owner Action Queues (Web Dashboard)
- [ ] **Authenticated Owner Home (`/` -> `Dashboard.tsx`)**:
  - Log in with `PITCH_OWNER` credentials.
  - **Zero Pitch Owner**: Displays onboarding banner prompting facility registration (`/pitches/new`).
  - **Single Pitch Owner**: Displays facility operational details and status badges.
  - **Multi-Pitch Owner**: Displays pitch filter pills to toggle between individual pitches and aggregate view.
- [ ] **Pending Booking Requests Card (`PendingBookingsCard`)**:
  - View incoming reservation request with Africa/Algiers start/end times and response countdown.
  - Click `Confirm` (or `Decline`).
  - Slot transitions and booking status becomes `CONFIRMED`.
  - Concurrently: Match fixture row is created for the two participating squads.

---

### Phase 5: Match Execution & Tactical Lineups (Mobile)
- [ ] **Upcoming Fixtures (`UpcomingMatchesScreen`)**:
  - Captains view scheduled match card showing Algiers kickoff time, teams, venue, and `SCHEDULED` status.
  - Tap fixture to open `MatchDetailScreen`.
- [ ] **Tactical Lineup Submission (`viewerActions.canSubmitLineup`)**:
  - Captain taps `SET SQUAD LINEUP`.
  - Assign starting squad members to formation positions.
  - Save lineup. Verify lineup version badge (e.g. `v1`) and formation board render assigned players.
- [ ] **Fixture Cancellation (`viewerActions.canCancel`)**:
  - Prior to the cancellation cutoff window, captain has option to cancel booking.
  - Confirmation prompt warns user. On confirmation, booking is cancelled and time slot released.

---

### Phase 6: Attendance Outcome Verification (Web & Mobile)
- [ ] **Concluded Fixture Outcome Report (Web Dashboard)**:
  - After match conclusion, fixture appears in `Outcome Reports Due` queue on the owner dashboard.
  - Owner reports attendance for both squads (`Completed`, `No-Show`, or `Late Cancellation`).
  - Submit report with 24h Algiers deadline.
- [ ] **Captain Review & Finalization (Mobile)**:
  - Captain receives `OUTCOME_REPORTED` notification and alert on `HomeScreen`.
  - Tap notification to navigate to `OutcomeReviewScreen`.
  - **Accept**: Finalizes outcome report and updates squad reliability score.
  - **Dispute**: In case of inaccurate report, captain enters explanation (preserved across errors) and escalates to Admin Review.

---

### Phase 7: Match Result Score Verification & Consensus (Mobile & Web)
- [ ] **Score Submission (`MatchResultSection`)**:
  - Concluded fixture displays score submission section for both captains and pitch owner.
  - Captain Alpha submits match score (e.g. Home 3 - Away 2).
  - If Captain Beta submits matching score: Consensus verified immediately -> Elo rating calculations applied!
- [ ] **Majority Pending & Dispute**:
  - If scores differ, fixture enters `CONSENSUS_PENDING` window.
  - Dissenting captain receives `MAJORITY_PENDING` notification.
  - Captain may submit a formal dispute with clear rationale (`viewerActions.canDispute`).
- [ ] **Admin Dispute Resolution (Web `/admin/match-disputes`)**:
  - Admin views active result dispute queue.
  - Admin verifies logs/evidence, inputs final verified score, and resolves dispute.
  - Elo ratings and Algiers leaderboard points are permanently applied to both squads.

---

### Phase 8: Stale State Handling & Concurrent Prevention
- [ ] **Stale Action Refresh**:
  - If a resource status changed remotely (e.g. challenge accepted on another device, booking already confirmed, match finalized):
  - Attempting an action catches the server state conflict error.
  - The screen **automatically triggers query refetch** and refreshes server truth instead of allowing repeated invalid commands.
- [ ] **Deleted Resource Handling**:
  - Tapping a notification referencing an unknown or expired resource presents a clean alert ("Resource Unavailable") and offers a one-tap option to mark as read without crashing.

---

## 3. Automated Client & Quality Gates

Run these gates before any release or milestone completion:

```powershell
# 1. Client Typecheck & Build Gate
pnpm run gate:client

# 2. Competitive Journey Notification Integration Tests
pnpm --filter @footconnect/api test:integration journey-notification-links

# 3. Complete Milestone 13 Gate
pnpm --filter @footconnect/api test:integration
pnpm --filter @footconnect/web build
pnpm --filter @footconnect/mobile typecheck
pnpm typecheck
pnpm lint
pnpm test
git diff --check
```
