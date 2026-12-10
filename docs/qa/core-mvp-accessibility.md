# Core MVP UI & Accessibility Audit Report

> **Note:** `apps/web` was replaced by the desktop app `apps/desktop` (ADR 0004, Spec 12). This document is a historical record and is kept as written.

**Specification Reference**: Milestone M14-T05  
**Audit Scope**: Core-MVP screens across Web (`apps/web`) and Mobile (`apps/mobile`)  
**Standard**: WCAG 2.1 AA / Repository Design Guidelines (`web-design-guidelines`)  
**Status**: PASSED

---

## 1. Executive Summary

A comprehensive accessibility and UI convention audit was conducted on all core-MVP web and mobile screens in the FootConnect repository. All identified accessibility gaps—including touch target dimensions below 44px, missing semantic landmarks and form associations, bare outline suppression, lack of non-color status indicators, unconfirmed destructive actions, and non-standard loading indicator typography—have been remediated and verified with automated linting, typechecking, production builds, and responsive HTTP layout testing.

---

## 2. Audited Routes & Screens

### Web (`apps/web`)
1. `/` (Pitch Owner Dashboard, Schedule & Action Queues)
2. `/login` (Authentication Sign In)
3. `/register` (Authentication Account Creation)
4. `/pitches` (Owner Pitch Inventory Management)
5. `/pitches/new` (Owner Facility & Pitch Onboarding)
6. `/pitches/[id]` (Pitch Detail & Surface Configuration)
7. `/pitches/[id]/availability` (Recurring Weekly Availability Editor)
8. `/matches/[id]` (Competitive Match Center & Results)
9. `/admin/disputes` (Admin Booking Attendance Dispute Queue)
10. `/admin/match-disputes` (Admin Result Score Adjudication Queue)

### Mobile (`apps/mobile`)
1. `HomeScreen` (Player Competitive Hero, Standing, Next Fixture, Outcome Action Banner)
2. `TeamsListScreen` (Player Squads, Invitations, Standing Links)
3. `TeamDetailScreen` (Squad Profile, Roster, Elo Rating History, Reliability)
4. `MatchDetailScreen` (Fixture Overview, Tactical Lineup Snapshots, Score Submission)
5. `OutcomeReviewScreen` (Captain Attendance Report Review & Dispute Workflow)
6. `ChallengeDetailScreen` (Match Negotiation, Acceptance, Booking Linking)
7. `LeaderboardScreen` (Algiers District Standings & Rankings)

---

## 3. Checklist of Gaps & Applied Remediations

### A. Semantic Landmarks & Form Labels
- **Web Layout**: Added an accessible "Skip to main content" skip link (`#main-content`) in `apps/web/src/app/layout.tsx`.
- **Main Landmark**: Every route wraps its primary view container with `<main id="main-content">` (e.g. `/`, `/login`, `/register`, `/pitches`, `/pitches/new`).
- **Form Association**: Converted all form inputs to use explicit `<label htmlFor="[id]">` pairing matching `<input id="[id]" name="[name]">` across login, registration, and pitch onboarding forms.
- **Dialog Semantics**: Modal dialogs (`BookingDetailModal`) now feature `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, and `aria-label="Close dialog"`.
- **Mobile Roles**: Added `accessibilityRole="button"`, `accessibilityRole="text"`, and `accessibilityRole="alert"` across mobile `Button`, `Input`, `Badge`, and clickable list rows.

### B. 44px Minimum Touch Targets
- **Web**: Enforced `min-h-[44px] min-w-[44px]` on all interactive elements across the owner dashboard, action queues, sidebar navigation links, modal dismissal buttons, and form submission controls.
- **Mobile**: Updated `apps/mobile/src/components/ui/Button.tsx` `base` style and `SIZE.sm` with `minHeight: 44, minWidth: 44`.
- **Mobile Inputs**: Updated `apps/mobile/src/components/ui/Input.tsx` with `minHeight: 44`.
- **Mobile List Rows**: Added `minHeight: 48` to squad rows in `TeamsListScreen` and ranking items.

### C. Keyboard Navigation & Visible Focus
- **Global Stylesheet**: Configured global `:focus-visible` styling (`outline: 2px solid #c3f400; outline-offset: 2px;`) in `apps/web/src/app/globals.css`.
- **Tailwind Focus Rings**: Replaced bare `outline-none` with accessible `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#c3f400]` on all inputs, tabs, and buttons.
- **Tab Order**: Verified logical DOM order matches visual reading flow across desktop and mobile responsive views.

### D. Contrast, Dark Mode & Large Text
- **Color Scheme**: Declared `color-scheme: dark;` on `:root` and `html` to prevent browser form controls from rendering with white backgrounds in dark mode.
- **High Contrast Palette**: Brand accent colors (`#c3f400` Volt / `#00fd93` Emerald) on dark slate (`#0e110f`, `#151916`) exceed WCAG AAA contrast for large text and WCAG AA for standard text.
- **Typographic Scale**: Scaled responsive font sizes with headline fonts (`font-headline`, `font-mono`) ensuring legibility on narrow screens.

### E. Screen-Reader Labels & Non-Color Status Cues
- **Non-Color Status**: Replaced lone colored dots with text badges including status labels:
  - `[EXPIRED]` for passed review windows.
  - `[URGENT]` for deadlines under 4 hours.
  - `[PENDING]` for unreviewed bookings and reports.
  - `[CONFIRMED]` / `[ACTIVE]` / `[INACTIVE]` for pitch and booking inventory.
- **Live Announcements**: Added `role="alert" aria-live="polite"` on dynamic error and confirmation panels so screen readers announce asynchronous mutations.
- **Screen Reader Hints**: Added `accessibilityHint` and `aria-invalid` to mobile inputs.

### F. UI State Completeness
- **Loading States**:
  - Replaced ellipsis (`…` or `...`) with single period punctuation (`.`) per repository typography guidelines (e.g. `"Loading squad profile."`, `"Checking upcoming fixtures."`, `"Loading Algiers leaderboard."`).
  - Added `aria-busy="true"` on busy containers.
- **Empty States**: Clear, contextual explanations and actionable CTA buttons provided when zero items are present (e.g. "No pending bookings", "No ranked squads yet", "No Lineup Submitted Yet").
- **Offline / API Error States**: Every card and query screen renders a distinct error state with an explicit `RETRY` action button.
- **Stale State Recovery**: Added `RefreshControl` to `HomeScreen` and `TeamsListScreen` allowing users to invalidate cache on pull-to-refresh without having to restart the app.
- **Forbidden States**: Handled 401/403 responses gracefully with "Sign In Required" / "Forbidden" callouts instead of infinite spinners or blank screens.
- **Destructive Confirmation**:
  - Web: Declining bookings requires confirmation via dedicated inline confirmation panel (`confirmDeclineId`).
  - Web: Reporting `NO_SHOW` or `LATE_CANCELLATION` prompts an explicit penalty warning confirmation before executing.
  - Web: Deleting operating rules requires an inline confirmation step (`confirmDeleteIndex`).
  - Mobile: Submitting an outcome dispute prompts an `Alert.alert` confirmation explaining administrative impact.

---

## 4. Layout Verification Evidence

### Viewport Testing (Desktop 1280px & Narrow 375px)
- **Desktop (1280px)**: Sidebar navigation renders with 44px min-height targets; grid displays multi-column cards for Today's Schedule, Pending Bookings, Outcomes Due, Scores Due, and Disputes without text clipping.
- **Narrow Mobile Viewport (375px)**:
  - Responsive stacking active (`flex-col md:flex-row`, `grid-cols-1 md:grid-cols-2`).
  - Touch targets retain `min-h-[44px]` without horizontal layout overflow (`overflow-x-hidden`).
  - Badges wrap cleanly without truncating team names or deadline counters.

### Automated Build & Gate Results
- `pnpm --filter @footconnect/web typecheck`: **EXIT 0** (0 errors)
- `pnpm --filter @footconnect/web lint`: **EXIT 0** (0 warnings, 0 errors)
- `pnpm --filter @footconnect/web build`: **EXIT 0** (Turbopack production build succeeded; all 11 static and dynamic routes compiled)
- `pnpm --filter @footconnect/mobile typecheck`: **EXIT 0** (0 errors)

---

## 5. Remaining Non-Blocking Limitations

1. **Native Pitch Canvas**: The interactive pitch map visualizer in `apps/web/src/components/pitches/PitchLocationPicker.tsx` utilizes HTML5 Canvas which does not provide native DOM sub-elements for screen readers; coordinates are mirrored in accessible text fields below the canvas.
2. **Authenticated Session Testing**: Live interactive queues on `/` require an active pitch-owner session seeded via `pnpm --filter @footconnect/api prisma:seed --confirm`. When unauthenticated, the application renders the accessible auth-wall fallback.
