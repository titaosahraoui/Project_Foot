# Research: what "feature parity with `apps/web`" means

> **Note:** `apps/web` was replaced by the desktop app `apps/desktop` (ADR 0004, Spec 12). This document is a historical record and is kept as written.

Ticket: [#109](https://github.com/titaosahraoui/Project_Foot/issues/109) (map [#105](https://github.com/titaosahraoui/Project_Foot/issues/105)). Inventory taken from `origin/dev` at `2615fcd` (2026-12-06).

This is the **definition of done** for the `apps/desktop` porting slices and the cutover. `apps/desktop` has parity when every box below is ticked. Part 9 lists things that look like defects or dead code in `apps/web`. A faithful port keeps the behaviour, but each item there should be either fixed in a slice or ported knowingly, never copied by accident.

Conventions:

- "Desktop route" uses TanStack Router file-route syntax (`$id`). The file layout is decided in [#111](https://github.com/titaosahraoui/Project_Foot/issues/111).
- Query keys are listed because cross-screen freshness depends on them: a mutation on one screen invalidates keys read by others.
- Copy is quoted where it carries a rule (for example a reliability effect or a deadline), because the port must not lose it.

---

## 1. Routes

`apps/web/src/app` has 15 `page.tsx` routes and one layout. "Body" means the code that renders the page.

| # | Web route | Body | Desktop route | Gate | Notes |
|---|-----------|------|---------------|------|-------|
| R1 | `/` | `views/Dashboard.tsx` | `/` | signed-out → visitor hero | Today. Signed-out shows "PITCH OWNER OPERATIONS HUB", "Sign In to Hub" and the API health line |
| R2 | `/login` | `app/login/page.tsx` | `/login` | none | Shows `notice` from auth context |
| R3 | `/change-password` | `views/auth/ChangePasswordPage.tsx` → `components/auth/ChangePasswordForm.tsx` | `/change-password` | none (form assumes a user) | Target of the password gate |
| R4 | `/profile` | `app/profile/page.tsx` (whole editor inline) | `/profile` | signed-out → "Sign in" link | **Not linked from anywhere.** Player-shaped fields (see 9.1) |
| R5 | `/requests` | `app/requests/page.tsx` → `components/bookings/PendingBookingsQueue.tsx` | `/requests` | signed-out → "Sign In Required" | |
| R6 | `/schedule` | `app/schedule/page.tsx` → `components/schedule/OwnerSchedule.tsx` | `/schedule` (search `pitchId`) | signed-out → "Sign In Required" | Wrapped in `React.Suspense` only because Next needs it for `useSearchParams` |
| R7 | `/pitches` | `views/pitches/PitchesPage.tsx` | `/pitches` | signed-out → sign-in prompt | |
| R8 | `/pitches/new` | `app/pitches/new/page.tsx` → `components/pitches/NewPitchForm.tsx` | `/pitches/new` | signed-out → sign-in prompt (inside the form) | Breadcrumb "Pitches / New Pitch", Cancel → `/pitches` |
| R9 | `/pitches/[id]` | `views/pitches/PitchDetailPage.tsx` | `/pitches/$id` (search `tab`) | signed-out → sign-in prompt | Four tabs, see F7 |
| R10 | `/pitches/[id]/availability` | `app/pitches/[id]/availability/page.tsx` | ~~`/pitches/$id/availability`~~ | none | Legacy: client-side `replace` to `/pitches/{id}?tab=operating-hours-closures`. **Dropped in #124** (see 9.2) |
| R11 | `/matches/[id]` | `app/matches/[id]/page.tsx` (+ `components/matches/MatchResultSection.tsx`) | `/matches/$id` | **none**: relies on the API's 403 | No `OwnerShell`. Reached only from the Today "Submit Score →" link |
| R12 | `/admin` | `app/admin/page.tsx` | `/admin` | admin layout | Server `redirect("/admin/pitch-owners")` |
| R13 | `/admin/pitch-owners` | `views/admin/pitch-owners/PitchOwnersPage.tsx` → `PitchOwnersList` | `/admin/pitch-owners` | admin layout | |
| R14 | `/admin/pitch-owners/create` | `views/admin/pitch-owners/CreatePitchOwnerPage.tsx` → `CreatePitchOwnerForm` | `/admin/pitch-owners/create` | admin layout | |
| R15 | `/admin/disputes` | `app/admin/disputes/page.tsx` (whole page inline) | `/admin/disputes` | admin layout | Booking outcome disputes |
| R16 | `/admin/match-disputes` | `app/admin/match-disputes/page.tsx` (whole page inline) | `/admin/match-disputes` | admin layout | Match result disputes |
| L1 | `admin/layout.tsx` | | admin layout route | `canAccessAdmin(user?.roles)` | Loading → "Loading Admin Center…". Non-admin (and signed-out) → "Admins only" card inside `OwnerShell` with "Back to Today". Admin → header "Admin Center", tabs from `getAdminNavItems`, "Signed in as … ADMIN", Sign Out |

Root shell (`app/layout.tsx` + `app/providers.tsx`): `<html lang="en" class="dark">` with `color-scheme: dark`, skip link to `#main-content`, then `QueryClientProvider` → `AuthProvider` → `RequirePasswordChange` → page.

- [x] Every route R1–R16 exists in `apps/desktop` with the gate and body listed (**R4** `/profile` dropped in #120, **R10** `/pitches/$id/availability` dropped in #124, **R11** `/matches/$id` uses `_authenticated` session gate + `OwnerShell` per F8; R1–R3, R5–R9, R11–R16 ported through #128).
- [x] The admin layout L1 is one layout route around R12–R16 (**ported in #127** without the loading/"Admins only" states: startup restores the session before routing, and `beforeLoad` redirects non-Admins to `/`).
- [x] The root shell keeps the provider order, the skip link and the dark colour scheme.

## 2. Shell and navigation

`components/navigation/OwnerShell.tsx` + `OwnerNavigation.tsx`, fed by `lib/owner-navigation-items.ts`.

- [x] **Desktop sidebar** (≥ `md`, 256 px, fixed): logo `public/logo-mark.svg` + "FootConnect" wordmark; items TODAY `/` ⚡, REQUESTS `/requests` 📋, SCHEDULE `/schedule` 📅, PITCHES `/pitches` 🏟️; active item has left brand border.
- [x] **Requests badge** on REQUESTS: count = `actionQueue.ownerConfirmationsPending.length`, falling back to `items` of type `OWNER_CONFIRMATION`; hidden at 0; `data-testid="requests-badge"`. Query `["viewer-action-queue"]`, enabled when signed in.
- [x] **Admin section** in the sidebar, Admins only: PITCH OWNERS `/admin/pitch-owners` 👥, DISPUTES `/admin/disputes` ⚖️.
- [x] **Bottom bar** (< `md`): the same four items + badge, and for Admins an ADMIN 🛡️ item → `/admin/pitch-owners`, active on any `/admin*` path. Keep it: a desktop window can be resized narrow, and the port is faithful.
- [x] `isRouteActive` rules: `/` matches exactly; `/admin/disputes` is also active on `/admin/match-disputes`; everything else is a prefix match.
- [x] `<main id="main-content">` with `md:pl-64` offset; `OwnerShell` takes `mainClassName` and `busy` (`aria-busy`).
- [x] Each owner page header (Requests, Schedule, Today) shows the page title, the "Africa/Algiers (UTC+1)" chip, "Signed in as {displayName}" + ADMIN chip for Admins, and Sign Out. Pitches pages have their own header with breadcrumbs.

## 3. Session, Role and password gates

This is the behaviour the session-model decision ([#110](https://github.com/titaosahraoui/Project_Foot/issues/110)) must preserve, whatever transport it picks.

**Session** (`lib/auth-context.tsx`, `lib/api.ts`)

- [x] On start, restore the session with `api.refresh()`; `loading` is true until it settles (`StartupScreen` holds until Credential Manager + refresh settle).
- [x] While signed in, renew every 10 minutes (access token lives 15 minutes).
- [x] Access token held in memory only and handed to the client through `getToken`.
- [x] On a failed renew: clear token and user, `queryClient.clear()`, and set `notice` to `getWrongAppMessage(error)` (from `@footconnect/shared`) or, if the user was signed in and got a 401/403, "Your session ended. Please sign in again." (Network/5xx keeps the stored token for retry on `StartupScreen`.)
- [x] `login(input)` stores token + user and clears `notice`; `logout()` calls `api.logout()`, clears token + user and the whole query cache.
- [x] `setUser(user)` is exposed (used by `ChangePasswordView`).

**Role gate** (ADR 0002: display only; the API's role checks are the real refusal)

- [x] The client is created with `surface: "desktop"` (#110; web's `"web"` will be dropped at cutover #140). With it, the API refuses Player accounts at login and refresh with the message "This dashboard is for Pitch Owners and Admins. Players use the FootConnect mobile app." (`apps/api/src/modules/auth/auth.service.ts`).
- [x] Login errors go through `getLoginErrorMessage(error, apiBaseUrl)` (shared), so an unreachable API names the URL it tried.
- [x] The Admin area is gated by `canAccessAdmin(roles)` / `adminGate` (true only for `ADMIN`); the Admin nav items come from `getAdminNavItems(roles)`.
- [x] Owner pages have **no** Role gate, only a signed-in check: an Admin can open Today, Requests, Schedule and Pitches. On Pitch detail, `isOwner = user.id === pitch.ownerId || roles includes ADMIN` decides whether Operating Hours are editable ("Only the Pitch Owner can modify Operating Hours.").
- [x] `/matches/$id` has no Role gate (inside the session gate since #126). A 403 (or an error message containing "forbidden" or "permission") shows "ACCESS RESTRICTED (403)" with Retry and Back to Today.

**Password gate** (`routes/_authenticated.tsx` + `lib/auth/gates.ts`)

- [x] Wraps every authenticated route. `StartupScreen` holds rendering until session restore settles so neither protected content nor a "signed out" message flashes before the session is known.
- [x] When `user.mustChangePassword === true` and the path is not `/change-password`, `sessionGate` redirects to `/change-password`.
- [x] Change-password form: fields current / new / confirm, hint "At least {PASSWORD_MIN_LENGTH} characters."; validation in order "Enter your current password." → minimum length → "Choose a password that is different from the current one." → `changePasswordSchema` → "The new passwords do not match."; intro copy differs when `mustChangePassword` ("Your account was opened with a temporary password…"); on success `setUser(updated)` and `replace` to `/`; "Sign out" button → `signOut()` then `replace` to `/login`.

**Sign-in page** (R2)

- [x] `loginSchema.safeParse` first ("Enter a valid email address and password."); on success `navigate({ href: afterSignIn(redirect), replace: true })`; `notice` shown as a status box when there is no error; footer copy "Pitch Owner accounts are issued by FootConnect… Players sign in on the FootConnect mobile app."

## 4. User flows

### Pitch Owner

- **F1 Today** (R1, `HomeView`, `NeedsActionStrip`, `TodayTimeline`)
  - [x] Needs Action strip from `getViewerActionQueue()`: only types `OWNER_CONFIRMATION`, `OWNER_REPORT`, `OWNER_SCORE`; hidden when empty; header counts "n Pending Booking(s) / n Outcome(s) Due / n Score(s) Due"; up to 6 cards with relative deadline from `formatAlgiersDeadline`; actions "Review Request →" (`/requests`), "Report Outcome →" (opens the Booking modal via `getBooking`), "Submit Score →" (`/matches/{matchId}`, or `/` without one); "View all n pending items in Requests →" past 6 (**ported in #121**).
  - [x] Today timeline: `getOwnerBookings({ page 1, pageSize 100, from, to, pitchId })` for today's Algiers boundaries; pitch filter select only when the owner has more than one Pitch; loading skeletons; error banner with "Retry Request"; empty state, with "✓ All clear — no pending operator actions" when the action queue is empty; rows show start/end time, teams, Pitch, format badge, duration, price, payment badge (confirmed) or status ("AWAITING YOUR CONFIRMATION"), and "Booking Details →" which opens the modal (**ported in #121**).
  - [x] ~~Signed-out visitor view~~ **Decided in #120:** the desktop gate sends signed-out users to sign-in, so the hero is dropped and `ApiStatus` moved to the sign-in screen. Original: signed-out visitor view with `ApiStatus` (`api.health()`, `retry: false`): "LIVE SYSTEM: {status} · DB ✓/✗ · REDIS ✓/✗" or "API unreachable".
- **F2 Requests** (R5, `PendingBookingsQueue`)
  - [x] `getOwnerBookings({ status: PENDING_OWNER_CONFIRMATION, page 1, pageSize 50 })`, sorted by `ownerResponseDeadline` ascending; header count from the action queue (same source as the nav badge) (**ported in #122**).
  - [x] Card: Pitch + surface, countdown ("Deadline Expired", "{h}h {m}m left to respond" under 2 h, else "{h}h left to respond"), both teams with `TeamReliabilityBadge`, date/time, format, duration, total price, "Pay at Pitch".
  - [x] Buttons gated **only** by `viewerPermissions.canConfirm` / `canDecline`: "Review Request Details" (modal), "Decline" (modal opened on the decline panel), "Confirm" (inline; disabled when expired).
  - [x] Success / error banners, dismissable. `STATE_CONFLICT` → "This booking request has expired or was cancelled meanwhile. The requests queue has been updated." and the queue refreshes. Closing the modal refetches the queue.
- **F3 Booking detail modal** (`components/bookings/BookingDetailModal.tsx`, used by Today, Requests and Schedule)
  - [x] Dialog (`role="dialog"`, `aria-modal`, labelled by the Pitch name); close disabled while a command runs (**ported in #122**).
  - [x] Queries: `getBooking(id)` `["booking-detail", id]`; `getMatchResultStatus(matchId)` `["match-result-status", matchId]`; `getTeamReliability` for both teams `["team-reliability", teamId]`. Shows `initialBooking` until the detail arrives.
  - [x] Status banners for EXPIRED, CANCELLED_BY_OWNER ("RELIABILITY NEUTRAL" + rule copy), CANCELLED_BY_TEAM (late-cancellation note), DECLINED (with reason); "Response Due" while pending.
  - [x] Pitch, price, "Pay at Venue (Offline)", date/time, Game Option label (`5v5 · 60 min`), Challenger (Organizer) vs Challenged Opponent with reliability badges, Challenge Compatibility Check (format / time window / radius) when `comparison` or `acceptedConditions` exists.
  - [x] **Confirm** (`canConfirm`, disabled once the deadline passed), **Decline** (`canDecline`, reason required: "Tell the Organizer why you are declining.", max 280), **Cancel Booking** (confirmed + `canCancel`, reason required, reliability-protection copy), **Record Offline Payment** (confirmed + `canMarkPayment`: Mark Paid at Venue / Mark Waived / Undo to Unpaid), **Submit score** (`canSubmitScore` and the match state says the viewer is `PITCH_OWNER`, has not submitted and there is no result), **Report outcome** (`canReportOutcome`: per-team select COMPLETED / NO_SHOW / LATE_CANCELLATION / EXCLUDED_OWNER_CANCELLATION with 6h copy fixed per 9.7 + optional notes ≤ 500), and the read-only original report with per-team state, deadline and dispute.
  - [x] Every command uses an idempotency key from `useCommandKeys` (`confirm`, `decline`, `cancel`, `score`, `outcome`), settled on success or on `STATE_CONFLICT`, kept on other errors so a retry replays the same command (CLAUDE.md rule 4). Payment status has no key (the API call takes none).
  - [x] Confirm and Decline share `useBookingCommands` across `PendingBookingsQueue` and `BookingDetailModal`, so both invoke the same API command, idempotency key and invalidation path (**ported in #122**).
  - [x] After each command: `invalidateOwnerBookingQueries` (see 6) and refetch the Booking.
- **F4 Schedule** (R6, `ScheduleView`, `lib/scheduleCalendar.ts`)
  - [x] Pitch selector; the selected Pitch is kept in the URL as `?pitchId=` (`replace`, not `push`); fallback order: chosen → URL → first Pitch (**ported in #123**).
  - [x] Week navigation by offset with a "This Week" reset (disabled at 0); weeks run Sunday→Saturday in Africa/Algiers.
  - [x] Data: `getMyPitches()` `["my-pitches"]` (consolidated per 9.5), `getPitch(id)` `["pitch", id]`, `getOwnerBookings({ pitchId, from, to, pageSize 100 })` `["owner-schedule-bookings", pitchId, from, to]`, shaped by `buildPitchWeekSchedule`.
  - [x] Seven day columns: today highlighted, Operating Hours label or "Closed", Closures with time labels ("From", "Until", "All day"), Bookings (pending and confirmed only) with payment badge, "No bookings"; totals; booking click opens the modal.
  - [x] States: loading, "FAILED TO LOAD PITCHES" + Retry, "NO PITCHES FOUND" → `/pitches/new`; link to the selected Pitch's page.
- **F5 Pitches list** (R7)
  - [x] `getMyPitches()` `["my-pitches"]`; card per Pitch with `PitchVisibilityBadge` (Visible to Players / Hidden (Pitch Inactive) / no active Game Options), Game Options from-price via `formatMoney`, link to `/pitches/{id}`; "+ Add New Pitch"; error with retry; empty state → `/pitches/new` (**ported in #124**).
- **F6 New Pitch** (R8, `NewPitchForm`)
  - [x] Fields: name, description, address, city, lat/lng (must parse: "Latitude and Longitude must be valid numbers."), surface, Buffer and Lead Time (options in `lib/pitchForm.ts`), amenities (default SHOWERS, LIGHTING, PARKING), one or more Game Option rows (format, duration, price in DZD > 0: "All Game Option prices must be greater than zero."; at least one row) (**ported in #124**).
  - [x] `createPitch({ …, gameOptions with price.amountMinor = round(DZD × 100), photos: [] })`, then navigate to `/pitches/$id`.
- **F7 Pitch detail** (R9)
  - [x] Tab from `?tab=` with whitelist `details | game-options | operating-hours-closures | booking-settings`, default `details`. **Changed in #124** (see 9.4): switching tabs writes `?tab=` back with `replace`, so a reload keeps the tab. Was: local state, never written back.
  - [x] Header with breadcrumbs back to `/pitches` and `PitchVisibilityBadge`; loading and error/not-found states (**ported in #124**; session gate handles signed-out).
  - [x] **Details** (`PitchDetailsEditor`): name, description, address, city, lat/lng, surface, amenities, active flag → `updatePitch`; success message clears after 4 s (**ported in #124**).
  - [x] **Game Options** (`PitchGameOptionsEditor`): `getPitchGameOptions` `["pitch-game-options", id]`; list; edit price only; deactivate behind a confirmation dialog; add (format, duration, price) → `createPitchGameOption` / `updatePitchGameOption`; banner "Format and Duration cannot be modified after creation because confirmed Bookings and match records snapshot them." (**ported in #125**).
  - [x] **Operating Hours & Closures** (`PitchOperatingHoursAndClosures` + `OperatingHoursEditor` + `PitchClosures`): sub-tabs hours / closures. Hours: `getPitchAvailabilityRules` `["availability-rules", id]`, local edit with client-side checks (half-hour boundaries, at least 30 minutes, no overlap : "Conflict on {day}: …"), delete with inline confirm, half-hour times, save replaces all rules via `setPitchAvailabilityRules`; edits kept on error. Closures: create (Algiers date + time range + reason) via `createPitchBlock`; when the API reports overlapping Bookings, show the "Overlap Warning: Existing Bookings" list ("these Bookings are not cancelled automatically"); remove via `cancelPitchBlock` (**ported in #125**).
  - [x] **Booking Settings** (`PitchBookingSettingsEditor`): Buffer and Lead Time selects → `updatePitch` (**ported in #125**).
- **F8 Match fixture** (R11)
  - [x] `getMatch(id)` `["match", id]` and `getMatchLineups(id)` `["match-lineups", id]`; loading, 403 and not-found states (each with Retry).
  - [x] Header "← Back to Today" (see note below), fixture id, "READ-ONLY INSPECTION", **Share Fixture** copies a 9-line text summary to the clipboard ("COPIED!" for 3 s).
  - [x] Cancelled / No-Show banners; hero with both teams, Elo, Captains, kickoff/date/window labels from the API (`algiers*Label`), logistics strip (Pitch, surface, format, fee + payment status, Pitch Owner).
  - [x] `MatchResultSection`: `getMatchResultStatus` polled every 10 s while consensus is pending, the window is open, or there is no result and the status is not DISPUTED/CANCELLED; score submission (0–99 steppers, one idempotency key per attempt, kept on error) for HOME_CAPTAIN / AWAY_CAPTAIN / PITCH_OWNER who have not submitted; "Scores from other parties remain hidden until you submit your score."; dispute form (reason 1–500) → `disputeMatchResult`; DISPUTED explanation; once verified, Elo change from `getTeamRatingHistory(teamId, { page 1, pageSize 50 })` and the three-party submission records.
  - [x] Lineups: HOME/AWAY switcher, formation board and roster cards from `current` snapshot, version chip, "NO LINEUP SUBMITTED YET" empty state.
  - [x] **Ported in #126.** `/matches/$id` now sits inside the shell behind the session gate (the web left it outside); the API's 403 still refuses access. "BACK TO HUB" became "Back to Today". Share Fixture uses `navigator.clipboard.writeText` and shows "COPY FAILED" if it throws; it has **not** been checked in a release build at `http://tauri.localhost`, so no clipboard plugin was added. If it fails there, add `tauri-plugin-clipboard-manager` with a write-only capability and note it on ADR 0004's "Rust stays minimal".
- **F9 Profile** (R4): see 9.1 before porting.
  - [x] **Dropped in #120** (see 9.1). Was: `getMyProfile()` `["me", id]` seeded with the auth user; fields display name, position (GK/DEF/MID/FWD/FLEX/not set), skill level, bio, avatar HTTPS URL, lat/lng; `updateProfileSchema` with per-field errors; `updateMyProfile` then `setUser`; values kept on error.

### Admin

- **F10 Pitch Owners** (R13, `PitchOwnersList`, `TemporaryPasswordReveal`)
  - [x] `listPitchOwners()` `["admin-pitch-owners"]`; per-owner "Reset password" behind an inline confirm → `resetPitchOwnerPassword(id)` → reveal the temporary password once with a Copy button (clipboard) and a warning; errors shown per action; "Create Pitch Owner" link lives on `PitchOwnersPage`; reveal note "Shown once. Copy it now and pass it to the owner by phone or WhatsApp…", with a copy-failed fallback.
- **F11 Create Pitch Owner** (R14, `CreatePitchOwnerForm`)
  - [x] email + display name, `createPitchOwnerSchema`; `createPitchOwner` → the same one-time temporary-password reveal (and invalidates `admin-pitch-owners`).
- **F12 Booking outcome disputes** (R15)
  - [x] Filter OPEN ONLY / ALL DISPUTES → `getAdminBookingOutcomeDisputes(status)` `["admin-disputes", status]`; list (first selected by default), "Updating…" while refetching; detail panel with original owner report (`teamOutcome.report`), Captain's dispute reason, team reliability counts from `getTeamReliability` `["admin-team-reliability", teamId]`; reliability-effect legend (COMPLETED +4, LATE CANCELLATION +1, NO SHOW 0, OWNER CANCELLATION excluded) (**ported in #128**).
  - [x] Resolve form when OPEN: outcome select + reason 1–500 (required, kept on error) → `resolveAdminBookingOutcomeDispute(id, { outcome, reason })`; invalidates `admin-disputes`, `admin-team-reliability`, `viewer-action-queue`. Resolved view shows outcome (`teamOutcome.type`), time and notes (**ported in #128**).
  - [x] Tab link to Match Result Disputes (**ported in #128**).
- **F13 Match result disputes** (R16)
  - [x] Filter OPEN / ALL → `getAdminMatchResultDisputes(status)` `["admin-match-disputes", status]`; list with teams, Pitch, opener, reason, resolved score; detail with fixture summary, the three submissions each with "Use This Score" (**ported in #128**).
  - [x] Resolve form: home/away 0–99 steppers (`ScoreStepper`), reason 1–500 with counter → `resolveAdminMatchResultDispute(id, { homeScore, awayScore, reason })`; invalidates `admin-match-disputes`, `match-result-status`, `match`. Resolved view shows the ADMIN_RESOLVED score and notes (**ported in #128**).

## 5. API calls through `@footconnect/api-client`

All 40 distinct methods the dashboard calls. Every one must have a caller in `apps/desktop` (except where 9.x drops a screen on purpose).

| Area | Method | Called from |
|------|--------|-------------|
| Auth | `login`, `logout`, `refresh` | `lib/auth-context.tsx` |
| | `changePassword` | `ChangePasswordForm` |
| | ~~`getMyProfile`, `updateMyProfile`~~ (dropped with `/profile`, #120) | `app/profile/page.tsx` |
| System | `health` | `Dashboard` (`ApiStatus`) |
| Action queue | `getViewerActionQueue` | `Dashboard`, `OwnerNavigation`, `PendingBookingsQueue` |
| Pitches | `getMyPitches` | `Dashboard`, `OwnerSchedule`, `PitchesPage` |
| | `getPitch` | `PitchDetailPage`, `OwnerSchedule` |
| | `createPitch` | `NewPitchForm` |
| | `updatePitch` | `PitchDetailsEditor`, `PitchBookingSettingsEditor` |
| | `getPitchGameOptions`, `createPitchGameOption`, `updatePitchGameOption` | `PitchGameOptionsEditor` |
| | `getPitchAvailabilityRules`, `setPitchAvailabilityRules` | `AvailabilityRuleEditor` |
| | `createPitchBlock`, `cancelPitchBlock` | `PitchOperatingHoursAndClosures` |
| Bookings | `getOwnerBookings` | `TodayTimeline`, `PendingBookingsQueue`, `OwnerSchedule` |
| | `getBooking` | `Dashboard`, `BookingDetailModal` |
| | `confirmBooking`, `declineBooking` | `Dashboard`, `PendingBookingsQueue`, `BookingDetailModal` |
| | `cancelBooking`, `updateBookingPaymentStatus`, `reportBookingOutcome` | `BookingDetailModal` |
| Matches | `getMatch`, `getMatchLineups` | `app/matches/[id]/page.tsx` |
| | `getMatchResultStatus` | `BookingDetailModal`, `MatchResultSection` |
| | `submitMatchResult` | `BookingDetailModal`, `MatchResultSection` |
| | `disputeMatchResult` | `MatchResultSection` |
| Ratings | `getTeamReliability` | `TeamReliabilityBadge`, `BookingDetailModal`, `app/admin/disputes/page.tsx` |
| | `getTeamRatingHistory` | `MatchResultSection` |
| Admin | `listPitchOwners`, `resetPitchOwnerPassword` | `PitchOwnersList` |
| | `createPitchOwner` | `CreatePitchOwnerForm` |
| | `getAdminBookingOutcomeDisputes`, `resolveAdminBookingOutcomeDispute` | `app/admin/disputes/page.tsx` |
| | `getAdminMatchResultDisputes`, `resolveAdminMatchResultDispute` | `app/admin/match-disputes/page.tsx` |

Client construction (`lib/api.ts`): `createApiClient({ baseUrl, withCredentials: true, surface: "web", getToken })`, plus `isStateConflict(err)` (an `ApiError` whose body `code` is `STATE_CONFLICT`). `withCredentials` and the cookie depend on the session decision (#110).

- [x] Every method above is called from the matching desktop screen (all 38 kept methods; `getMyProfile` and `updateMyProfile` dropped with `/profile` in #120).
- [x] `isStateConflict` (`lib/api.ts`) and the `STATE_CONFLICT` copy (`useBookingCommands.ts`) are kept.

## 6. Query keys and invalidation

- [x] Keys read (`lib/queryKeys.ts`): `health`, `viewer-action-queue`, `my-pitches` (merged with `owner-pitches` per 9.5), `pitch`, `owner-today-bookings`, `owner-bookings`, `owner-schedule-bookings`, `booking-detail`, `match`, `match-lineups`, `match-result-status`, `team-reliability`, `team-rating-history`, `pitch-game-options`, `availability-rules`, `admin-pitch-owners`, `admin-disputes`, `admin-team-reliability`, `admin-match-disputes` (`me` dropped with `/profile` in #120).
- [x] `invalidateOwnerBookingQueries` (`lib/bookingQueries.ts`) runs after every Booking command: `owner-bookings`, `owner-today-bookings`, `owner-schedule-bookings`, `viewer-action-queue`, plus `booking-detail/{id}`, `match-result-status/{matchId}` and `team-reliability/{teamId}` when given (`owner-actions` omitted per 9.6).
- [x] Pitch editors (`lib/pitchQueries.ts`) invalidate `pitch/{id}`, `my-pitches`, `pitch-game-options/{id}`, `availability-rules/{id}` as listed in F7 (`available-slots` omitted per 9.6).
- [x] `QueryClient` uses the defaults (`new QueryClient()` with no options in `main.tsx`); `TeamReliabilityBadge` sets `staleTime: 60_000`.

## 7. Unit tests in `apps/web/src/lib`

4 files, 23 tests, all passing on `dev` (`pnpm --filter @footconnect/web test`, Vitest 2.1.9).

| File | Tests | What it guards | Port notes |
|------|------:|----------------|------------|
| `owner-navigation-items.test.ts` | 7 | `canAccessAdmin` (Admins only, ADR 0002), owner nav items and order, admin nav items, `isRouteActive` rules | Moves as is. If nav items become TanStack Router `to` values, keep the same paths |
| `schedule-calendar.test.ts` | 9 | `buildPitchWeekSchedule`: Algiers day bucketing across UTC midnight, cancelled Closures and non-schedule statuses excluded, midnight-ending Closure not bleeding into the next day, split Operating Hours, sort order, null Pitch; `getBookingStatusBadge` / `getPaymentStatusBadge` labels | Pure. Moves as is with `format-time.ts` |
| `glossary-wording.test.ts` | 6 | Scans every non-test `.ts/.tsx` under `src/` for "reservation", "/hr", "per slot", "squad", "arena", and "availability rules" (UI copy says Operating Hours) | Uses `__dirname` and Node `fs`: keep the Vitest environment `node`. Its exclusion list names `availability/page.tsx` and `AvailabilityRuleEditor.tsx`: update to the desktop file names. Exclude the generated route tree (`routeTree.gen.ts`) if it ever contains a flagged word |
| `theme-tokens.test.ts` | 1 | Every `--color-*` in `app/globals.css`'s `@theme` equals its `@footconnect/ui` token | Reads `../app/globals.css` by path: point it at the desktop stylesheet. If #111 generates the CSS from tokens instead of restating it, replace this test with one on the generator (as `apps/landing` does) |

- [x] All 4 unit test suites (`ownerNavigation.test.ts`, `scheduleCalendar.test.ts`, `glossaryWording.test.ts`, `themeVars.test.ts`) run in `apps/desktop` and `pnpm test` runs them (along with the rest of `apps/desktop`'s Vitest suite).
- [ ] No component tests exist in `apps/web`, so there is no component-level parity to carry. End-to-end coverage is tracked on map #105 under Spec 11 (#130 / #137 runner landed; **#138 `[11.2] End-to-end smoke tests for each dashboard area`** remains open; §8/§10 release/updater/cutover items live in #129/#133–#136 and #131/#139–#141).

## 8. Next.js-specific code that needs a replacement

### 8.1 Imports from `next`

| Next API | Where | Replacement |
|----------|-------|-------------|
| `next/link` `Link` | 17 files: `admin/layout`, `admin/disputes`, `admin/match-disputes`, `matches/[id]`, `pitches/new`, `profile`, `requests`, `schedule`, `NeedsActionStrip`, `OwnerNavigation`, `NewPitchForm`, `OwnerSchedule`, `CreatePitchOwnerPage`, `PitchOwnersPage`, `Dashboard`, `PitchDetailPage`, `PitchesPage` | TanStack Router `Link` with typed `to` / `params` |
| `useRouter().push` | `login` → `/`, `NewPitchForm` → `/pitches/{id}` | `useNavigate()` |
| `useRouter().replace` | `RequirePasswordChange`, `ChangePasswordForm` (`/`, `/login`), `availability` redirect, `OwnerSchedule` (search) | `navigate({ …, replace: true })` or a route `beforeLoad` redirect |
| `usePathname` | `OwnerNavigation`, `admin/layout`, `RequirePasswordChange`, `OwnerSchedule` | `useLocation().pathname` / `useRouterState` |
| `useSearchParams` | `OwnerSchedule` (`pitchId`), `PitchDetailPage` (`tab`) | `validateSearch` on the route + `useSearch` |
| `redirect()` (server) | `admin/page.tsx` | route redirect in `beforeLoad` |
| `params: Promise<{id}>` with `use()` / `await` | `matches/[id]`, `pitches/[id]`, `pitches/[id]/availability` | `Route.useParams()` |
| `Metadata` export | `app/layout.tsx`: title "FootConnect — Pitch Owner Hub", description | `index.html` `<title>` and the Tauri window title in `tauri.conf.json`. The description has no desktop use |
| `"use client"` | most files | Delete; meaningless in Vite |

`next/image` is **not used**. The only `<img>` is the sidebar logo, with an `eslint-disable @next/next/no-img-element` comment that goes away with `eslint-config-next`.

### 8.2 Files, config and assets

- [ ] `app/icon.svg`, `app/apple-icon.png` (Next file-convention icons) → Tauri bundle icons generated with `tauri icon` from the same mark. `apple-icon` has no Windows use.
- [ ] `public/logo-mark.svg` is used by the sidebar: copy it to the desktop `public/`. `public/file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg` are create-next-app leftovers referenced nowhere: do not copy.
- [ ] `app/globals.css`: Tailwind 4 via `@tailwindcss/postcss` → `@tailwindcss/vite`; the `@theme` colour and font variables, `:focus-visible` outline, and the utilities `.layer-1`, `.glow-neon`, `.glow-hover`, `.border-elite`, `.bg-grid-pattern` are used by the screens. Theming through shadcn is decided in #111.
- [ ] Fonts: `--font-headline` "Barlow Condensed", `--font-body` "Inter", `--font-mono` "JetBrains Mono" are **named but never loaded** (no `next/font`, no `@font-face`, no link). Today they render only if installed locally, otherwise the fallback. Decide in the porting slice: bundle them as local files (the app must not depend on a font CDN) or knowingly keep the fallback.
- [ ] `next.config.ts` is empty, so nothing to carry. `postcss.config.mjs` goes.
- [ ] `tsconfig.json`: drop the `next` plugin, `next-env.d.ts` and `.next/types` includes; keep the `@/*` → `src/*` alias (Vite `resolve.alias` + `paths`).
- [ ] `eslint.config.mjs` (`eslint-config-next/core-web-vitals` + `/typescript`) → the repo preset from `packages/config` plus React hooks rules. The root `eslint.config.mjs` ignores `apps/web/**`: decide whether `apps/desktop` is linted by the root config or its own.
- [ ] `apps/web/README.md` is the create-next-app template and `apps/web/AGENTS.md` / `CLAUDE.md` are Next agent rules: replaced by `apps/desktop/AGENTS.md` (+ `CLAUDE.md` copy).
- [ ] `apps/web/.gitignore` lists `.next/`, `out/`, `.vercel`, `next-env.d.ts`: the desktop one needs `dist/` and `src-tauri/target/`.

### 8.3 Environment and runtime

- [ ] `process.env.NEXT_PUBLIC_API_URL` (default `http://localhost:4000`) in `lib/api.ts` → a Vite build-time variable (for example `import.meta.env.VITE_API_URL`) baked into each build, since an installed app has no server env. `.env.example` line 21 changes with it.
- [ ] `surface: "web"` is the `ClientSurface` Prisma enum value and the key of `ROLES_ALLOWED_ON_SURFACE` / `WRONG_SURFACE_MESSAGE` in `auth.service.ts`. Keep `web` for the desktop app or add a value: map item "API-side changes", decided with the session model.
- [ ] The API's CORS default (`apps/api/src/config/env.ts`, `.env.example` `CORS_ORIGIN`) allows `http://localhost:3000`; the desktop origin is `http://tauri.localhost` in production and the Vite dev port in development (see `docs/research/tauri-sessions.md`).
- [ ] Clipboard: Share Fixture (`matches/[id]`) and the temporary-password Copy (`TemporaryPasswordReveal`) use `navigator.clipboard.writeText`. Verify it works in the WebView2 page at `http://tauri.localhost`, or use Tauri's clipboard plugin.
- [ ] `crypto.randomUUID` (idempotency keys) has a non-UUID fallback in `lib/idempotency.ts`. Check which branch runs in WebView2 and keep the fallback.
- [ ] Time: all formatting uses `Intl` with `Africa/Algiers` (`lib/format-time.ts`), independent of the PC's zone. Keep it that way: an owner's PC may not be set to Algiers.

## 9. Things to decide, not copy blindly

1. **Decided in #120: `/profile` is dropped.** **`/profile` is a Player screen on an owner dashboard.** It edits position, skill level and location, which are Player attributes (ADR 0002: a Pitch Owner is never a Player), and nothing links to it. Options: port it as is for parity, or drop it and record that. Either way, say which in the slice.
2. **Decided in #124: dropped.** **`/pitches/[id]/availability`** exists only to redirect old links. A desktop app has no old bookmarks. Dropping it is fine if recorded; it also removes an exclusion from the glossary test.
3. **`/matches/$id` is outside `OwnerShell`** (no sidebar) and has no signed-in check. Faithful means the same; note it if the slice adds the shell.
4. **Decided in #124: the tab is written back** (`validateSearch` + `navigate({ search, replace: true })`). **Pitch detail tabs** read `?tab=` but never write it, so a refresh loses the tab. With TanStack Router search params it is natural to write it. That is a small behaviour change: the slice should state it.
5. **Decided in #122: one key, `my-pitches`.** **Two cache keys for the same list.** `getMyPitches()` is cached as `owner-pitches` (Today, Schedule) and `my-pitches` (Pitches list). Pitch editors invalidate only `my-pitches`, so the Today filter and the Schedule selector can show a stale Pitch name until refetched. One key fixes it.
6. **Decided in #124 for the Pitch editors: `available-slots` is not invalidated** (`lib/pitchQueries.ts` invalidates `pitch/{id}` and `my-pitches` only). **Invalidations of keys nobody reads**: `owner-actions`, `owner-matches`, `available-slots` (a mobile key; the dashboard never reads it). Harmless; drop or keep.
7. **Inconsistent copy.** The Booking modal's outcome select says "LATE_CANCELLATION (Cancelled within 2h)" while the cancelled-by-Team banner says "Late cancellation (< 6 hours before match start)". `docs/design.md` says "A cancellation within six hours of the scheduled start is late", so the select label is wrong: fix it in the port.
8. **Inconsistent styling.** `login`, `profile` and `AvailabilityRuleEditor` use raw `zinc`/`emerald`/`gray` light-mode classes instead of tokens. The shadcn restyle themed from `@footconnect/ui` replaces these anyway. Do not port the raw classes.
9. **Score-entry idempotency differs.** The modal's score key is settled on success only. `MatchResultSection` generates a fresh key after success and keeps it on error. Both are correct; keep them.

## 10. Cutover sweep (after parity)

Everything outside `apps/web` that names it or Next.js and must change when `apps/web` is deleted:

- [ ] Root `package.json`: `gate:client` and `gate:m13` build `@footconnect/web` → build/typecheck `apps/desktop` instead.
- [ ] `turbo.json`: `build.outputs` includes `.next/**` and `!.next/cache/**`.
- [ ] Root `eslint.config.mjs`: ignore entry `apps/web/**`.
- [ ] `.env.example`: `NEXT_PUBLIC_API_URL`, and `CORS_ORIGIN` with `localhost:3000`; `apps/api/src/config/env.ts` CORS default.
- [ ] `apps/api/src/modules/auth/auth.service.ts`: `WRONG_SURFACE_MESSAGE.mobile` says "…use the FootConnect web dashboard." (shown in the mobile app).
- [ ] `apps/api/src/test/integration-helpers.ts`: comment pointing at `apps/web/src/app/pitches/new/page.tsx`.
- [ ] `CLAUDE.md` + `AGENTS.md` (stack, "Web (`apps/web/src`)" section, the Next.js 16 note), `README.md`, `docs/architecture.md` (diagram, stack table, module tree), `GLOSSARY.md` (*Pitch Owner*: "web dashboard"), ADR 0002's "web dashboard" wording (superseded by the new ADR, #113).
- [ ] Historical docs that mention `apps/web` (`docs/qa/*.md`, ADR 0003): leave as history, or add a note. They are records, not instructions.
- [ ] `pnpm-lock.yaml`: `next`, `eslint-config-next`, `@tailwindcss/postcss` drop out with the app.
- [ ] Any hosted web deployment (the map's Cutover item). Nothing in the repo deploys `apps/web` (no workflow, no `vercel.json`).
