# Mobile revamp implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the mobile revamp described in the brief:

- the React Native Reusables kit on Uniwind, themed from `@footconnect/ui`
- a calm shell: tab bar, headers, titles, screen states, and time and place wording
- Home built on "Needs your action"
- Play and challenges, a three-step Booking flow, and a match page that follows the match's state
- Teams, the leaderboard, Notifications and Profile on the kit, with the old kit deleted

**Architecture:** Seven slices, 15.1 to 15.7, plus one bug fix before 15.4. Each is one PR from its own branch off `dev`.

- Every rule that decides what a Player sees lives in a pure helper in `apps/mobile/src/lib/`, with a Vitest test next to it.
- Screens compose React Native Reusables (RNR) components. The CLI copies them into `src/components/ui/`, and they're styled with Tailwind classes through Uniwind.
- Three API changes, each with integration tests:
  - the Captain's items in the viewer action queue, and the Pitch's position on a match (15.3)
  - `canSubmitResult` opening at the scheduled end, with the score deadline (15.6)
  - the challenge expiry fix (its own issue)

**Tech Stack:**

- Expo SDK 58, React Native 0.88, React 19.3 and Hermes.
- React Navigation 7 (native stack and bottom tabs), TanStack Query 5.
- Uniwind 1.14 with Tailwind CSS 4.
- The RNR CLI 0.7 on `@rn-primitives`, with Reanimated 4 and worklets, `class-variance-authority`, `clsx` and `tailwind-merge`.
- `lucide-react-native`, through RNR's `Icon`.
- Vitest 2 for the app's helpers. The API uses Vitest and supertest integration tests against Docker Postgres and Redis.

**Spec:** `docs/design/mobile-revamp-2026-12.md` (the brief), approved on 12 December 2026 with its five default decisions. Spec issue #179. Slices: [15.1] #180, [15.2] #181, [15.3] #182, [15.4] #183, [15.5] #184, [15.6] #185, [15.7] #186. Expiry bug: #178.

## Global Constraints

- **Expo 58:**
  - Read https://docs.expo.dev/versions/v58.0.0/ before writing app code (`apps/mobile/AGENTS.md`).
  - Add native packages with `pnpm --filter @footconnect/mobile exec expo install <names>`, so Expo picks versions that fit SDK 58.
- **The kit:**
  - Add RNR components only with `pnpm --filter @footconnect/mobile ui:add <names>`, then run `pnpm --filter @footconnect/mobile ui:fonts`. Task 3 defines both scripts.
  - If the CLI asks to overwrite a file, answer no.
  - The only change to a generated file in `src/components/ui/` is the one `ui:fonts` makes. Compose the components in `src/components/<feature>/`.
- **Design values** come only from tokens: `packages/ui/src/tokens.ts`, then `packages/ui/src/themeRoles.ts`, then the generated `apps/mobile/global.css`.
  - New code has no hex value and no `StyleSheet` colour.
  - The React Navigation theme and the status bar read `colors` from `@footconnect/ui`, because they take values, not classes.
  - On a raised surface, supporting text uses `text-text-secondary`, because muted text passes AA there only just (4.51:1).
- **Helpers in `src/lib/`** import nothing from `react-native`, Expo or lucide, so Vitest runs them in Node. Icons are passed as names and mapped to components in `src/components/`.
- **App rules:**
  - API calls go only through `src/lib/api.ts`.
  - Query keys come only from `src/lib/query-keys.ts` (from 15.2). Its keys keep today's literals as their prefix, so screens not yet moved still invalidate the same queries. A key for one page of a list ends with the request's parameters (Task 8).
  - Route params come only from `src/navigation.ts`.
- **Glossary:**
  - Use Team, Booking, Game Option, Pitch, Pitch Owner, Organizer, Captain, Format, Supported Formats, Slot, Elo and Unranked.
  - Never use Squad, reservation, venue, arena, fixture, "per hour" or "Explainable Score".
- **Copy:**
  - Sentence case and plain verbs ("Submit the score", "Book a Pitch", "Answer the challenge").
  - No ALL CAPS (no uppercase literals, no `uppercase` class), no arrows, no emoji, no raw enum names and no French.
  - Join metadata with " · " on screen. The row's accessible label joins the same parts with ", ".
  - Optional fields say "Optional". Required fields have no `*`.
- **Time:**
  - Every time has its day ("Today, 19:00", "Tomorrow, 19:00", "Sat 12 Dec, 19:00"). Times are in Algiers, on a 24-hour clock, and come from `src/lib/time-words.ts`.
  - Durations read "60 min".
  - A deadline on screen is always an API field, never computed from a rule.
- **Places:**
  - A Pitch is named with its address.
  - A challenge shows its radius ("Within 15 km") and "Open in Maps", never coordinates.
- **Status** is a word plus an icon, never colour alone. `StatusBadge` (Task 8) is the only way to show one.
- **States and feedback:**
  - Every screen has a loading state (skeletons shaped like the content), an inline error with Retry, and an empty state with the next step, all through `ScreenState`.
  - Lists refresh when pulled down.
  - There are no toasts. After a command, the screen shows the new state, and its status line says what happened.
- **Sheets and dialogs:**
  - A step that needs its context (the Booking review, the score, a dispute) opens as a native stack form sheet.
  - A destructive confirmation uses `AlertDialog`.
  - `<PortalHost />` is the last child inside `AuthProvider`, which sits inside `QueryClientProvider` (Task 3). A dialog's or a select's content renders at the host, so it can call `useQuery` and `useAuth`.
  - Inside a native-stack modal or form sheet, a dialog or select needs a named `PortalHost` inside that sheet (passed as `portalHost`), because the root host renders behind the modal.
- **Type:**
  - `font-sans` and its weights (`font-sans-medium`, `font-sans-semibold`, `font-sans-bold`) for everything a Player reads or types.
  - `font-heading` only for a tab's large title (32) and the wordmark.
  - `tabular-nums` for times, scores, Elo and prices.
  - Native header titles are Inter Semibold 17.
- **Lime** marks one primary action per screen: the `Button` default variant, full width, 48 pt high. Lime also marks the active tab, focus rings, a selected option's ring and links.
- **Touch:**
  - Targets are at least 44 × 44 pt. Primary buttons are 48 pt high, and list rows at least 56 pt.
  - One pressable per row, never one inside another.
- **Accessibility:**
  - Every pressable has a role and a name.
  - Icons beside text are hidden from screen readers (`aria-hidden`). Icon-only buttons have a label.
  - Errors are announced: `accessibilityLiveRegion="polite"` on Android, `AccessibilityInfo.announceForAccessibility` on iOS.
  - Layouts work at 200% text. Team names wrap to two lines rather than being cut.
  - Screen readers read the title, the status, the primary action, then the details.
- **Motion:**
  - Transitions take 120 or 200 ms (`motion.fast`, `motion.base`).
  - Nothing loops except `Skeleton` while loading.
  - Reduce Motion turns movement off.
- **Verification after each task:**
  - After editing `packages/ui` or `packages/shared`, run `pnpm --filter @footconnect/<package> build` before any check in another package. Both packages resolve to their gitignored `dist/`, so other packages see an edit only once it's built.
  - Every task runs `pnpm --filter @footconnect/mobile typecheck && pnpm --filter @footconnect/mobile test`.
  - A task that changes `apps/api` or `packages/shared` also runs `pnpm --filter @footconnect/api typecheck && pnpm --filter @footconnect/api test && pnpm --filter @footconnect/api test:integration:changed`.
- **Commits:**
  - End every commit message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
  - Subjects follow the repo: `feat(mobile): … [15.n]`, `feat(api): … [15.n]`, `fix(api): …`.

## Review Focus

These five inputs are the likeliest to hurt a Player. The brief implies each one but doesn't spell it out, and each has a test in the task named:

1. **A phone whose time zone isn't Algiers.**
   - "Today" and "Tomorrow" follow the Algiers day: Saturday 00:30 in Algiers is still Friday 23:30 in UTC.
   - Test: Task 7, "names the day in Algiers, not on the phone".
2. **A deadline that passes while the screen is open.**
   - The action goes away instead of failing with a 409, and the wording says the deadline passed.
   - Tests: Task 7, "says when a deadline has passed instead of a negative time"; Task 12, "drops an item once its deadline has passed"; Task 22, "stops offering the score once the deadline passes".
3. **A Captain of two Teams.**
   - One list of actions covers both Teams, and each action names its Team.
   - Tests: Task 11, "lists both Teams' items for a Captain of two Teams"; Task 12, "names the Team on each action when the viewer captains two Teams".
4. **An action kind the app doesn't know,** sent by a newer API.
   - It shows as a plain row that opens Notifications, and nothing breaks.
   - Test: Task 12, "shows an unknown kind as a plain row that opens Notifications".
5. **A Booking request still waiting when the booking deadline passes.**
   - The challenge doesn't expire, and Home doesn't ask the Organizer to book again.
   - Tests: Task 10, "keeps an accepted challenge whose Booking is still waiting at the booking deadline"; Task 11, "offers no Book a Pitch while a request is waiting".

## Calls this plan makes

The brief leaves these to the builder, or they don't hold once the code is read. Each one is this plan's call:

1. **Fonts in generated files.**
   - Android needs one font family per weight. RNR's components use weight classes (`font-medium`, `font-semibold`) and set no family.
   - So `ui:fonts` swaps each weight class for Inter's family class and adds `font-sans` to `text.tsx`, `input.tsx` and `textarea.tsx`, and to the Select and dialog text that renders without a family (Task 3). A test fails if a generated file misses it.
   - This refines the brief's "never edit the generated files": the script's edit is the only one. ADR 0005 records it.
2. **Times are formatted on the phone.**
   - The API's `algiersDateLabel` reads "Fri, Dec 11, 2026" and has no Today or Tomorrow.
   - So the app formats from the timestamps with the fixed Algiers offset, as `algiers-time.ts` already does.
3. **The dark theme is forced.**
   - Some RNR classes use `dark:` (`button.tsx`, `switch.tsx`).
   - So `App.tsx` calls `Uniwind.setTheme("dark")`, and `global.css` holds the same values under both variants.
4. **A Sent challenge with nothing due says "Accepted".**
   - A challenge doesn't say whether it has a Booking (problem 1).
   - So the row says "Accepted · Book a Pitch by …" only when the action queue has that item, and "Accepted" otherwise. The challenge page shows the Booking.
5. **Past matches get their score from the Team's rating history.**
   - A match summary has no score. Each rating history entry has the score, the result and the Elo change.
   - So there's no fourth API change.
6. **The Booking flow has one route per step, and it ends on the challenge page.**
   - With one route per step, the native back button steps back, and there's never a second Back button.
   - After the request is sent, the flow's routes leave the stack. The challenge page then shows the new state:
     - "Waiting for the Pitch Owner", with the API's deadline
     - later, Book again after a decline, an expiry or an owner cancellation
   - The brief's "Booking page" is that section of the challenge page, which `presentBookingArea` already drives. A separate page would show the same state twice.
7. **Step 1 loads each listed Pitch's Game Options.** The Pitch list doesn't carry them, and the pilot's areas hold a handful of Pitches.
8. **Play keeps four sections.**
   - The Pitch list by Format and the leaderboard leave Play.
   - The leaderboard stays one tap away, from Home's Team card and from Teams.
9. **JetBrains Mono goes with Archivo** in 15.7. The brief's type scale has no mono role.
10. **`expo-system-ui` is added** with `userInterfaceStyle: "dark"`. Android ignores the setting without it.
11. **`canDispute` stays as it is.** A dispute needs an open consensus window, and none can exist before the scheduled end.
12. **A cancelled match links to its challenge.** The challenge's Booking section offers Book again when the rules allow it, so the match page doesn't repeat that rule.
13. **Wrongly expired challenges are restored by a data migration** in the bug fix. Applying it anywhere but a local database waits for the owner.
14. **The match detail gains `viewerActions.resultDeadline`** (Task 21). The score-due line needs a deadline, and deadlines come only from the API.
15. **Home's "Find an opponent" appears once.** The brief places it in two spots. It's the lime button under the title when nothing is due, otherwise an outline button in an empty Next match card.
16. **"Cancel window" becomes "Close window",** on the window's Opponents screen, behind an `AlertDialog`.

## Before you start

1. **Approvals and issues.** The owner approved the brief and its five default decisions on 12 December 2026. Spec 15 is #179, its slices are #180 to #186, and the expiry bug is #178.
2. **Base.** Start from a `dev` that includes 14.6 (#171), because 15.1 changes `apps/desktop/src/lib/themeVars.ts`.
3. **Branches** off `dev`, one per PR:
   - `spike/mobile-15-1-kit`, thrown away after Task 1
   - `feat/mobile-15-1-kit` and `feat/mobile-15-2-shell`
   - `fix/api-challenge-expiry-with-booking`
   - `feat/mobile-15-3-home`, `feat/mobile-15-4-play`, `feat/mobile-15-5-booking`, `feat/mobile-15-6-match` and `feat/mobile-15-7-screens`
4. **Order:**
   1. 15.1, then 15.2.
   2. The bug fix and 15.3, in any order.
   3. 15.6 after 15.3, whose match summary gives Directions the Pitch's position.
   4. 15.4 after the bug fix and 15.3, whose queue items the challenge rows read, then 15.5.
   5. 15.7 last.
5. **Screens are checked on Expo web at 390 × 844,** against a throwaway local database, as the audit was:
   - Create a new database on the local Docker Postgres that `test:integration` starts. Point `DATABASE_URL` and `DIRECT_URL` at it for the API process only.
   - First run `pnpm --filter @footconnect/api prisma:seed` without `--confirm`. It prints its target. Go on only if that target is the local database, then run it with `--confirm`.
   - Never seed Supabase or the pilot API. Drop the database when the slice is done.
   - Sign in as captain.a (Yacine Belkacem) and captain.b (Mehdi Boudiaf), as listed in `docs/seed-accounts.md`.

## File map

Paths are relative to `apps/mobile/` unless they start with `apps/`, `packages/` or `docs/`.

| Slice | New modules                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Removed                                                                                                                                                                                                 |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 15.1  | `global.css` (generated), `components.json`, `uniwind-types.d.ts`, `src/kit-env.d.ts`, `scripts/ui-fonts.mjs`, `src/components/ui/*` (CLI), `src/lib/utils.ts` (by hand), `src/theme/font-names.ts`, `src/lib/{theme-css,form-problems,auth-forms}.ts`, `src/lib/ui-fonts.test.ts`, `src/components/forms/FormField.tsx`, `src/components/brand/LogoLockup.tsx`, `packages/ui/src/themeRoles.ts`, `docs/adr/0005-mobile-kit-react-native-reusables-on-uniwind.md` | none. Today's `src/components/ui/*` moves to `src/components/legacy/`, and `Logo.tsx` on to `src/components/brand/`                                                                                     |
| 15.2  | `src/lib/{time-words,place-words,money,status-words,query-keys,tab-badge}.ts`, `src/components/screen/{ScreenState,LargeTitle,ListRow,StatusBadge,TeamPair}.tsx`                                                                                                                                                                                                                                                                                                  | none                                                                                                                                                                                                    |
| bug   | `apps/api/prisma/migrations/<timestamp>_restore_challenges_expired_with_booking/migration.sql`                                                                                                                                                                                                                                                                                                                                                                    | none                                                                                                                                                                                                    |
| 15.3  | `src/lib/{home-actions,next-match,team-words}.ts`, `src/components/home/{ActionList,NextMatchCard,TeamCard,WindowOpponents}.tsx`                                                                                                                                                                                                                                                                                                                                  | none                                                                                                                                                                                                    |
| 15.4  | `src/lib/{challenge-words,window-list,fit-words,matchmaking-forms}.ts`, `src/screens/ChallengesScreen.tsx`, `src/components/matchmaking/{WindowRow,OpponentRow,ChallengeRow,ChallengeBookingSection}.tsx`                                                                                                                                                                                                                                                         | `src/screens/{ChallengeInboxScreen,ChallengeOutboxScreen}.tsx`, `src/components/matchmaking/{AvailabilityCard,CaptainOnlyNotice,ChallengeCard,OpponentCard,RecommendationCard,EmptyOpponentsState}.tsx` |
| 15.5  | `src/screens/{ChooseGameOptionScreen,ChooseSlotScreen,BookingReviewScreen}.tsx`, `src/components/booking/{StepHeader,PitchChoiceCard,GameOptionRow,SlotChip}.tsx`                                                                                                                                                                                                                                                                                                 | `src/components/pitch/{PitchCard,PitchSlotCard,PitchDetailModal}.tsx` and `src/components/pitch/index.ts`, `src/lib/approximate-area.ts` and its test                                                   |
| 15.6  | `src/lib/{match-page,match-results,match-forms}.ts`, `src/screens/{SubmitScoreScreen,DisputeScoreScreen}.tsx`, `src/components/match/{MatchHeader,ScoreStepper,MatchTimeline,LineupRows}.tsx`, `src/components/match/index.ts`                                                                                                                                                                                                                                    | `src/components/match/MatchResultSection.tsx`                                                                                                                                                           |
| 15.7  | `src/lib/{leaderboard-view,team-forms,profile-form}.ts`                                                                                                                                                                                                                                                                                                                                                                                                           | `src/components/legacy/`, `src/ui.ts`, `expo-linear-gradient`, and the Archivo, Archivo Narrow and JetBrains Mono font packages                                                                         |

- Each new `src/components/<feature>/` folder gets an `index.ts` barrel.
- Delete a file only when `grep -rn "<FileName>" apps/mobile/src apps/mobile/App.tsx` finds no other importer. If one remains, the file goes in the next slice that touches that importer.

---

## Part 1: Slice 15.1, the kit

### Task 1: The spike

This task is a throwaway on `spike/mobile-15-1-kit`, with no tests and no review. It answers one question: do RNR and Uniwind work on Expo 58, React Native 0.88 and React 19.3 in this pnpm monorepo?

**Files (on the spike branch only):** `apps/mobile/{package.json,metro.config.js,global.css,components.json,tsconfig.json,App.tsx}`, `apps/mobile/src/components/ui/*`, and a `SpikeScreen.tsx` rendered in place of the navigator.

- [ ] **Step 1: Install the packages:**

  ```bash
  pnpm --filter @footconnect/mobile add uniwind tailwindcss tw-animate-css class-variance-authority clsx tailwind-merge
  pnpm --filter @footconnect/mobile exec expo install react-native-reanimated react-native-worklets @rn-primitives/portal
  ```

- [ ] **Step 2: Wrap Metro.** Make `withUniwindConfig` from `uniwind/metro` the outermost wrapper, and keep the monorepo settings above it:

  ```js
  module.exports = withUniwindConfig(config, {
    cssEntryFile: "./global.css",
    dtsFile: "./uniwind-types.d.ts",
  });
  ```

- [ ] **Step 3: Set up the app:**
  - Write `global.css` by hand in Task 3's layout, with a handful of colours.
  - Add `"baseUrl": "."` and `"paths": { "@/*": ["./src/*"] }` to `tsconfig.json`.
  - Write `components.json` as in Task 3.
  - Import `./global.css` first in `App.tsx`, and render `<PortalHost />` as the last child inside the providers.
- [ ] **Step 4: Add components.** From `apps/mobile`, run `pnpm dlx @react-native-reusables/cli@latest add --styling-library uniwind button card input toggle-group dialog select text`. Use them on `SpikeScreen`, with Inter at each weight through Task 3's `font-sans-*` classes.
- [ ] **Step 5: Check the brief's five conditions,** and write down each result:
  1. A clean `pnpm install` and `pnpm --filter @footconnect/mobile start --clear` work.
  2. The six components render with the theme on Android (a phone or an emulator), on iOS (Expo Go or the first EAS build) and on Expo web. Open the dialog and the select on each.
  3. On Android, Inter Medium and Semibold look different from Regular, and the screen grows with the system font size.
  4. TalkBack and the web accessibility tree read each component's role and name.
  5. `pnpm typecheck && pnpm lint && pnpm test` and `pnpm gate:client` pass.
- [ ] **Step 6: Decide.** Delete the branch.
  - If check 1, 2 or 4 failed, stop and follow "If the spike fails" at the end of this plan.
  - Otherwise go on. Task 3 writes the results into ADR 0005.

### Task 2: Move the old kit aside

**Files:**

- Add (docs): `docs/design/mobile-revamp-2026-12.md`, `docs/design/mobile-revamp-2026-12-plan.md`, `docs/design/mobile-revamp-2026-12/audit/*.png`.
- Modify: the spec table in root `CLAUDE.md` and `AGENTS.md`.
- Move: `src/components/ui/*` to `src/components/legacy/*` with `git mv` (15 files).
- Modify: every importer of the folder:
  - `App.tsx`, and the screens and `src/lib/` files that import `components/ui`
  - the 17 files in `src/components/*/` that import it as `"../ui"` or `"../ui/<Name>"`, in `match/`, `matchmaking/`, `notifications/`, `pitch/`, `profile/` and `team/`

- [ ] **Step 1: Commit the docs:**
  - Commit the brief, this plan and the audit screenshots.
  - Add the row `| 15 | #179 | Mobile revamp: kit, shell, Home, Play, Booking flow, match page and the remaining screens |` to the spec table in both `CLAUDE.md` and `AGENTS.md`.
  - Subject: `docs: mobile revamp brief, plan and audit [15.1]`.
- [ ] **Step 2: Move the folder:**
  - Run `git mv apps/mobile/src/components/ui apps/mobile/src/components/legacy`.
  - Change the import paths: `components/ui"` becomes `components/legacy"`, and `./src/components/ui` becomes `./src/components/legacy`.
  - In `src/components/*/`, change the relative imports too: `from "../ui"` becomes `from "../legacy"`, and `from "../ui/` becomes `from "../legacy/`.
  - Change nothing else.
- [ ] **Step 3: Check the imports.** Run `grep -rnE 'components/ui|\.\./ui["/]' apps/mobile/src apps/mobile/App.tsx`. **Expected:** no match.
- [ ] **Step 4: Run** the task verification. **Expected:** PASS, with the same test count as before.
- [ ] **Step 5: Commit** with the subject `refactor(mobile): move today's primitives to components/legacy [15.1]`.

### Task 3: The theme and the kit setup

**Files:**

- Create: `packages/ui/src/themeRoles.ts`.
- Modify: `packages/ui/src/index.ts` and `apps/desktop/src/lib/themeVars.ts`.
- Create in `apps/mobile`: `src/theme/font-names.ts`, `src/lib/theme-css.ts`, `src/lib/theme-css.test.ts`, `global.css` (generated), `components.json`, `scripts/ui-fonts.mjs` and `src/lib/ui-fonts.test.ts`.
- Create in `apps/mobile`, by hand: `src/kit-env.d.ts`, and `src/lib/utils.ts`, which the RNR CLI doesn't write.
- Create: `docs/adr/0005-mobile-kit-react-native-reusables-on-uniwind.md`.
- Modify in `apps/mobile`: `package.json`, `metro.config.js`, `tsconfig.json`, `app.json`, `App.tsx`, `src/theme/fonts.ts` and `AGENTS.md`.
- Modify: root `CLAUDE.md` and `AGENTS.md`.

**Interfaces:**

- Produces:
  - `themeColorRoles(): Record<string, string>` in `@footconnect/ui`. It maps shadcn role names, without the leading dashes (`"background"`, `"primary-foreground"`), to token values.
  - `FONT` in `src/theme/font-names.ts`: `{ sans: "Inter_400Regular", sansMedium: "Inter_500Medium", sansSemibold: "Inter_600SemiBold", sansBold: "Inter_700Bold", heading: "BarlowCondensed_700Bold" }`.
  - `buildGlobalCss(): string` in `src/lib/theme-css.ts`.
  - `cn(...inputs: ClassValue[]): string` in `src/lib/utils.ts`, shadcn's helper (`twMerge(clsx(inputs))`), which every generated component imports from `@/lib/utils`.
  - The package scripts `ui:add` and `ui:fonts`.
  - The Tailwind classes later tasks use:
    - surfaces: `bg-background`, `bg-card`, `bg-surface-raised`
    - text: `text-foreground`, `text-muted-foreground`, `text-text-secondary`
    - status: `text-success`, `text-warning`, `text-destructive`, `text-info`, `text-status-unranked`
    - borders: `border-border`, `border-border-strong`
    - fonts: `font-sans`, `font-sans-medium`, `font-sans-semibold`, `font-sans-bold`, `font-heading`

- [ ] **Step 1: Write the failing tests.** In `src/lib/theme-css.test.ts`:

  ```ts
  const RNR_COLOURS = [
    "background", "foreground", "card", "card-foreground", "popover", "popover-foreground",
    "primary", "primary-foreground", "secondary", "secondary-foreground", "muted",
    "muted-foreground", "accent", "accent-foreground", "destructive", "border", "input", "ring",
  ];

  describe("buildGlobalCss", () => {
    const css = buildGlobalCss();

    it("matches the committed global.css", async () => {
      await expect(css).toMatchFileSnapshot("../../global.css");
    });
    it("declares every colour RNR's components read, in both variants", () => {
      for (const role of RNR_COLOURS) {
        expect(css.split(`--color-${role}:`).length - 1, role).toBe(2);
      }
    });
    it("maps the brand and the surfaces onto shadcn's roles", () => {
      expect(css).toContain("--color-primary: #c3f400;");
      expect(css).toContain("--color-primary-foreground: #161e00;");
      expect(css).toContain("--color-background: #0A0F0A;");
      expect(css).toContain("--color-card: #191c1a;");
      expect(css).toContain("--color-status-unranked: #c9b38a;");
    });
    it("gives each Inter weight its own family", () => {
      expect(css).toContain('--font-sans: "Inter_400Regular";');
      expect(css).toContain('--font-sans-medium: "Inter_500Medium";');
      expect(css).toContain('--font-sans-semibold: "Inter_600SemiBold";');
      expect(css).toContain('--font-sans-bold: "Inter_700Bold";');
      expect(css).toContain('--font-heading: "BarlowCondensed_700Bold";');
    });
  });
  ```

  In `src/lib/ui-fonts.test.ts`, read every `src/components/ui/*.tsx` with `fs`. The tests use `it.skipIf(!existsSync(uiDir))`, so they wait until Task 4 adds the files.

  ```ts
  it("uses Inter's family classes instead of weight classes", () => {
    for (const [file, source] of uiSources()) {
      expect(source, file).not.toMatch(/\bfont-(thin|light|normal|medium|semibold|bold|extrabold|black)\b/);
    }
  });
  it("sets Inter on the components that render text without a weight", () => {
    for (const file of ["text.tsx", "input.tsx", "textarea.tsx"]) {
      expect(uiSource(file), file).toMatch(/\bfont-sans\b(?!-)/);
    }
  });
  it("sets Inter on the Select and dialog text that doesn't go through text.tsx", () => {
    // SelectValue, SelectLabel and SelectItem's ItemText; DialogDescription; AlertDialogDescription.
    // Later ui:add runs write these files.
    for (const [file, count] of [["select.tsx", 3], ["dialog.tsx", 1], ["alert-dialog.tsx", 1]] as const) {
      if (existsSync(join(uiDir, file))) {
        expect(uiSource(file).match(/\bfont-sans\b(?!-)/g) ?? [], file).toHaveLength(count);
      }
    }
  });
  ```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/mobile test src/lib/theme-css.test.ts`. **Expected:** FAIL, because `buildGlobalCss` doesn't exist.
- [ ] **Step 3: Move the mapping into `packages/ui`.**
  - `themeColorRoles()` holds every colour that `buildThemeVars()` maps today:
    - the shadcn roles, including `chart-*` and `sidebar-*`
    - the FootConnect roles, from `brand-hover` to `border-strong`
    - plus `"status-unranked": colors.statusUnranked`
  - `buildThemeVars()` builds `--${role}` from it, and keeps `--radius` and the three font variables. `themeVars.test.ts` passes unchanged.
  - Then run `pnpm --filter @footconnect/ui build`, so the app and the desktop see `themeColorRoles()` (Global Constraints).
- [ ] **Step 4: Implement `buildGlobalCss()`.**
  - It returns the layout below.
  - Every colour from `themeColorRoles()` is written as `--color-<role>: <value>;` in both variants, in the order `themeColorRoles()` gives.
  - `--radius` comes from `radii.md`, and the font names from `FONT`.

  ```css
  /* Generated by src/lib/theme-css.ts from @footconnect/ui. Do not edit.
     After changing a token: pnpm --filter @footconnect/mobile test -u src/lib/theme-css.test.ts */
  @import "tailwindcss";
  @import "uniwind";
  @import "tw-animate-css";

  @theme {
    --radius: 10px;
    --radius-sm: calc(var(--radius) - 4px);
    --radius-md: calc(var(--radius) - 2px);
    --radius-lg: var(--radius);
    --radius-xl: calc(var(--radius) + 4px);
    --font-sans: "Inter_400Regular";
    --font-sans-medium: "Inter_500Medium";
    --font-sans-semibold: "Inter_600SemiBold";
    --font-sans-bold: "Inter_700Bold";
    --font-heading: "BarlowCondensed_700Bold";
  }

  @layer theme {
    :root {
      @variant light {
        /* the same colours as dark: the app has one theme */
      }
      @variant dark {
        --color-background: #0A0F0A;
        /* … */
      }
    }
  }
  ```

  Then run `pnpm --filter @footconnect/mobile test -u src/lib/theme-css.test.ts` to write `global.css`.

- [ ] **Step 5: Set up the kit.**
  - **Packages:** install those from Task 1, Step 1, plus `expo-system-ui` (`pnpm --filter @footconnect/mobile exec expo install expo-system-ui`).
  - **Config:** set up `metro.config.js` and the `global.css` import as in Task 1, Steps 2 and 3. Commit `uniwind-types.d.ts`, which Metro writes on its first start, so `tsc` knows `className` without Metro.
  - **`tsconfig.json`:** add `"paths": { "@/*": ["./src/*"] }` under `compilerOptions`, without Task 1's `"baseUrl": "."`. TypeScript 6 rejects `baseUrl` (TS5101), and `paths` alone works for `tsc`, Metro and the CLI.
  - **`src/kit-env.d.ts`** declares the types the kit needs that no committed file declares. Without it, `tsc` fails in a clean checkout:

    ```ts
    // TypeScript 6 checks side-effect imports such as App.tsx's `import "./global.css"` (TS2882).
    // expo/types declares `*.css`, but Expo 58 doesn't write expo-env.d.ts for this app.
    /// <reference types="expo/types" />

    // RNR's input.tsx and textarea.tsx destructure NativeWind's placeholderClassName,
    // which Uniwind's TextInputProps don't declare (founded-labs/react-native-reusables#532).
    declare module "react-native" {
      interface TextInputProps {
        placeholderClassName?: string;
      }
    }

    export {};
    ```

  - **`src/lib/utils.ts`:** `cn()`, written by hand.
  - **`components.json`:**
    - `"style": "new-york"`, `"rsc": false`, `"tsx": true` and `"iconLibrary": "lucide"`. The RNR CLI's schema requires `"rsc"`. Without it, the CLI asks to rewrite the file, which hangs in a non-interactive shell.
    - `"tailwind": { "config": "", "css": "global.css", "baseColor": "neutral", "cssVariables": true }`.
    - The aliases `@/components`, `@/lib/utils`, `@/components/ui`, `@/lib` and `@/hooks`.
  - **`package.json` scripts:**
    - `"ui:add": "pnpm dlx @react-native-reusables/cli@latest add --styling-library uniwind"`
    - `"ui:fonts": "node scripts/ui-fonts.mjs"`
  - **`scripts/ui-fonts.mjs`** rewrites `src/components/ui/*.tsx` in place:
    - `font-medium` becomes `font-sans-medium`, and `font-semibold` becomes `font-sans-semibold`.
    - `font-bold`, `font-extrabold` and `font-black` become `font-sans-bold`.
    - `font-thin`, `font-light` and `font-normal` are removed.
    - In `text.tsx`, `input.tsx` and `textarea.tsx`, it puts `font-sans ` before the first class of the base class string when `font-sans` isn't there yet.
    - It does the same for the generated text that renders @rn-primitives' own `Text`, so `text.tsx`'s `font-sans` never reaches it, and phones would fall back to the system font:
      - in `select.tsx`, the first class string of `SelectValue`, of `SelectLabel`, and of `SelectItem`'s `ItemText`
      - in `dialog.tsx`, the first class string of `DialogDescription`
      - in `alert-dialog.tsx`, the first class string of `AlertDialogDescription`, which renders the same way in the dialog this plan adds (Task 8)

      This is still the only change to generated files (call 1).
    - It prints each file it changed, and running it twice changes nothing.
  - **`App.tsx`:**
    - Call `Uniwind.setTheme("dark")` at module scope, before the first render.
    - Render `<PortalHost />` from `@rn-primitives/portal` as the last child inside `AuthProvider`, which sits inside `QueryClientProvider`, not directly inside `SafeAreaProvider`.
    - On a phone, a portal renders its content at the host, with the host's React context. Dialogs and selects can then call `useQuery` and `useAuth`.
  - **`app.json`:** `"userInterfaceStyle": "dark"`.
  - **`src/theme/fonts.ts`:** `fontFamily` takes its Inter and Barlow names from `FONT`.
- [ ] **Step 6: Write the docs.**
  - **ADR 0005, "The mobile kit is React Native Reusables on Uniwind":**
    - the context: shadcn/ui is web only
    - the decision
    - the five results of the spike in Task 1
    - the `ui:fonts` rule (call 1) and the forced dark theme (call 3)
    - the fallback, approach B
  - **Root `CLAUDE.md` and `AGENTS.md`, mobile section:** replace the `components/ui/` line with "`components/ui/`: React Native Reusables components, added with `pnpm --filter @footconnect/mobile ui:add` and `ui:fonts`, never edited by hand. Styles are Tailwind classes from the theme in `global.css`, which `src/lib/theme-css.ts` generates from `@footconnect/ui`."
  - **`apps/mobile/AGENTS.md`:** the same two sentences, under the Expo note.
- [ ] **Step 7: Run** the task verification, then `pnpm --filter @footconnect/desktop test src/lib/themeVars.test.ts` and `pnpm --filter @footconnect/mobile web`. **Expected:** the tests PASS, and the app opens with today's screens unchanged.
- [ ] **Step 8: Commit** with the subject `feat(mobile): Uniwind theme built from @footconnect/ui, and the RNR setup [15.1]`.

### Task 4: The first components

**Files:**

- CLI: `pnpm --filter @footconnect/mobile ui:add text button card badge separator skeleton input label textarea alert icon`, then `pnpm --filter @footconnect/mobile ui:fonts`. Record the CLI's actual file list in the commit message.

**Interfaces:**

- Produces, from `@/components/ui/*`:
  - `Text`, and `TextClassContext`
  - `Button`, with the variants `default`, `secondary`, `outline`, `ghost`, `destructive` and `link`, and the sizes `default`, `sm`, `lg` and `icon`
  - `Card` with its parts, `Badge`, `Separator` and `Skeleton`
  - `Input`, `Label` and `Textarea`
  - `Alert`, with `AlertTitle` and `AlertDescription`
  - `Icon`, used as `<Icon as={House} className="text-primary size-6" />`
- **Fixes at the call site.** The spike found these defects in the generated components. The composing code fixes each one, and the generated files stay as the CLI and `ui:fonts` wrote them:
  - **Placeholders:** RNR's `placeholder:text-muted-foreground` does nothing. Uniwind ignores `placeholder:*` on phones, and on web RN-web's own `::placeholder` rule wins. Every composed `Input` and `Textarea` passes Uniwind's `placeholderTextColorClassName="accent-muted-foreground"`, as the input inside each `FormField` does (Task 5). Never edit the generated `input.tsx`.
  - **Select on web:** Radix 2.4.4 drops `className` on `Select.Value`, so the placeholder inherits black. Wherever a `Select` is composed (Task 15), its `SelectTrigger` gets `text-foreground`.
  - **Toggle groups:** each item of a single-choice `ToggleGroup` gets `role="radio"` from the composing code (Task 15). On web, @rn-primitives passes `role="button"` over Radix's radio, which hides the item's checked state. With `role="radio"`, it reads as a checked or unchecked radio. Phones already do this.
  - **A known gap, with no fix:** on web, the Select trigger is a button named by its label alone, so it doesn't announce the chosen value. The owner's phone check will confirm it. Don't add a fix.

- [ ] **Step 1:** Run the two commands. **Expected:**
  - the files in `src/components/ui/`
  - `src/lib/utils.ts` as Task 3 wrote it, because the CLI doesn't write it
  - `ui:fonts` naming each file it changed
- [ ] **Step 2: Run** `pnpm --filter @footconnect/mobile test src/lib/ui-fonts.test.ts`. **Expected:** PASS, now with the tests running. The Select and dialog test checks each of its files once a later `ui:add` writes it: `alert-dialog.tsx` in Task 8 and `select.tsx` in Task 15. No task adds `dialog`.
- [ ] **Step 3: Run** the task verification. **Expected:** PASS.
- [ ] **Step 4: Commit** with the subject `feat(mobile): first React Native Reusables components [15.1]`.

### Task 5: Form problems and the sign-in checks

**Files:**

- Create: `src/lib/form-problems.ts`, `src/lib/form-problems.test.ts`, `src/lib/auth-forms.ts`, `src/lib/auth-forms.test.ts`, `src/components/forms/FormField.tsx` and `src/components/forms/index.ts`.

**Interfaces:**

- Produces the code below. The names match the desktop's `formProblems.ts`, so both apps read the same.

  ```ts
  export interface FieldProblem { field: string; message: string } // field is the form's key for the input
  export type FormCheck<T> = { ok: true; input: T } | { ok: false; problems: FieldProblem[] };
  export function problemFor(problems: readonly FieldProblem[], field: string): string | undefined;
  export function problemCountAnnouncement(count: number): string;
  export function checkSignIn(v: { email: string; password: string }): FormCheck<LoginInput>;
  export function checkRegister(v: { displayName: string; email: string; password: string }): FormCheck<RegisterInput>;
  export function displayNameProblem(displayName: string): string | undefined; // "Enter your name." or "Use 50 characters or fewer."
  export function FormField(props: {
    label: string;
    nativeID: string;
    optional?: boolean;
    description?: string;
    error?: string;
    children: React.ReactNode;
  }): React.JSX.Element;
  ```

- `displayNameProblem` is the one display-name check: trimmed, 1 to 50 characters. `checkRegister` uses it, and so does Task 28's `checkProfile`.

- [ ] **Step 1: Write the failing tests:**

  ```ts
  describe("checkSignIn", () => {
    it("names every empty field at once", () => {
      expect(checkSignIn({ email: "", password: "" })).toEqual({
        ok: false,
        problems: [
          { field: "email", message: "Enter your email address." },
          { field: "password", message: "Enter your password." },
        ],
      });
    });
    it("explains an email it can't read", () => {
      expect(checkSignIn({ email: "yacine@", password: "x" })).toEqual({
        ok: false,
        problems: [{ field: "email", message: "Enter an email address like name@example.com." }],
      });
    });
    it("trims and lowercases the email it sends", () => {
      expect(checkSignIn({ email: " Captain.A@FootConnect.local ", password: "secret" })).toEqual({
        ok: true,
        input: { email: "captain.a@footconnect.local", password: "secret" },
      });
    });
  });

  describe("checkRegister", () => {
    it("asks for at least 8 characters", () => {
      expect(checkRegister({ displayName: "Yacine", email: "y@example.com", password: "short" })).toEqual({
        ok: false,
        problems: [{ field: "password", message: "Use at least 8 characters." }],
      });
    });
    it("lists the problems in the order of the fields", () => {
      const check = checkRegister({ displayName: " ", email: "", password: "" });
      expect(check.ok === false && check.problems).toEqual([
        { field: "displayName", message: "Enter your name." },
        { field: "email", message: "Enter your email address." },
        { field: "password", message: "Use at least 8 characters." },
      ]);
    });
    it("keeps names to 50 characters", () => {
      const check = checkRegister({ displayName: "x".repeat(51), email: "y@example.com", password: "long enough" });
      expect(check.ok === false && check.problems).toEqual([
        { field: "displayName", message: "Use 50 characters or fewer." },
      ]);
    });
  });

  it("announces how many problems there are", () => {
    expect(problemCountAnnouncement(1)).toBe("1 problem to fix");
    expect(problemCountAnnouncement(3)).toBe("3 problems to fix");
  });
  ```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/mobile test src/lib/auth-forms.test.ts src/lib/form-problems.test.ts`. **Expected:** FAIL.
- [ ] **Step 3: Implement.**
  - **The checks** test each field on their own first, as the desktop's `checkSignIn` does. They build their inputs with `loginSchema` and `registerSchema` from `@footconnect/shared`. `checkRegister` takes its name problem from `displayNameProblem`.
  - **`FormField`:**
    - The `Label` sits above the control, tied to it through `nativeID`.
    - "Optional" sits beside the label when `optional` is set.
    - The description sits under the control, in `text-muted-foreground`.
    - The error comes last, in `text-destructive`, with `accessibilityLiveRegion="polite"`.
  - **The pattern every form follows:**
    - Keep an `attempted` state. Run the check on every render, and show its problems only once `attempted` is true.
    - On a failed submit, focus the first field with a problem and announce `problemCountAnnouncement(n)`.
    - Each input gets `aria-invalid`, and `returnKeyType="next"` (`"done"` on the last field). Return moves to the next field, or submits on the last.
    - Each `Input` and `Textarea` gets `placeholderTextColorClassName="accent-muted-foreground"` (Task 4), since the generated placeholder class does nothing.
    - The form sits in a `KeyboardAvoidingView` (`behavior="padding"` on iOS), around a `ScrollView` with `keyboardShouldPersistTaps="handled"`.
- [ ] **Step 4: Run** the tests again. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(mobile): form problems, FormField and the sign-in checks [15.1]`.

### Task 6: Sign in and Register

**Files:**

- Create: `src/components/brand/LogoLockup.tsx` and `src/components/brand/index.ts`.
- Move: `src/components/legacy/Logo.tsx` to `src/components/brand/Logo.tsx` with `git mv`.
- Modify: `src/screens/LoginScreen.tsx`, `src/screens/RegisterScreen.tsx` and `src/components/legacy/index.ts`.

**Interfaces:**

- Consumes: Task 5's checks and `FormField`, and Task 4's components.
- Produces:
  - `Logo({ size?: number; mono?: boolean }): React.JSX.Element`, the kick-off mark, with the props it has today.
  - `LogoLockup({ size?: number }): React.JSX.Element`, which is the mark (`Logo`) and the "FootConnect" wordmark in `font-heading`.
  - `src/components/brand/index.ts` exports both.

- [ ] **Step 1: Move and name the mark.**
  - Move `Logo.tsx` into `src/components/brand/`, and drop its line from `src/components/legacy/index.ts`. Login and Register import it from `../components/brand`.
  - The mark's colours come from `colors.brand` and `colors.bgBase` in `@footconnect/ui`, so no hex value is left in the file.
  - `Logo` gets `accessibilityRole="image"` and `accessibilityLabel="FootConnect"`.
  - The lockup hides its wordmark from screen readers, so the name is read once.
- [ ] **Step 2: Build Sign in:**
  - The lockup, then the title "Sign in" (`font-heading`, 32).
  - The Email and Password fields. "Show" or "Hide" is a `ghost` button inside the password row, labelled "Show password" or "Hide password".
  - The lime button "Sign in". It shows a spinner and stays disabled while the request runs.
  - API errors:
    - When `getWrongAppMessage(error)` from `@footconnect/shared` returns a message, show it in a destructive `Alert` titled "This account uses the FootConnect dashboard".
    - Any other error shows `getLoginErrorMessage(error, apiBaseUrl)` in the same `Alert`, without a title.
  - "No account? Create one", as a `link` button to Register.
- [ ] **Step 3: Build Register:**
  - The title "Create your account", then the Name, Email and Password fields.
  - Under the password, "At least 8 characters" with a check icon:
    - The icon turns `text-success` once the rule is met, and is hidden from screen readers.
    - The text's label then reads "At least 8 characters, met".
  - The lime button "Create account", then "Have an account? Sign in".
- [ ] **Step 4: Check the screens.**
  - Take before and after screenshots of both screens, empty and with errors (see "Finishing a slice").
  - Run the task verification. **Expected:** PASS.
- [ ] **Step 5: Commit and finish.**
  - Commit with the subject `feat(mobile): Sign in and Register on the kit, with inline errors [15.1]`.
  - Then finish the slice. The owner checks this slice on a phone.

---

## Part 2: Slice 15.2, the shell

### Task 7: Time, place and money words

**Files:**

- Create: `src/lib/time-words.ts`, `src/lib/time-words.test.ts`, `src/lib/place-words.ts`, `src/lib/place-words.test.ts`, `src/lib/money.ts` and `src/lib/money.test.ts`.

**Interfaces:**

- Consumes: `ALGIERS_OFFSET_MS` and `utcToAlgiersComponents` from `src/lib/algiers-time.ts`, and `formatDistance` from `src/lib/geo.ts`.
- Produces:

  ```ts
  export function formatDay(iso: string, now: Date): string; // "Today" | "Tomorrow" | "Yesterday" | "Sat 12 Dec"
  export function formatWhen(iso: string, now: Date): string; // "Tomorrow, 19:00"
  export function formatWhenRange(startIso: string, endIso: string, now: Date): string; // "Tomorrow, 19:00–20:00"
  export function formatDuration(minutes: number): string; // "60 min"
  export function formatDue(deadlineIso: string, now: Date): { text: string; passed: boolean };
  export function radiusWords(radiusKm: number): string; // "Within 15 km"
  export function mapsUrl(
    place: { label: string; lat?: number | null; lng?: number | null; address?: string | null },
    platform: "ios" | "android" | "web",
  ): string;
  export function formatDzd(amountMinor: number): string; // 400000 is "4,000 DZD"
  ```

- [ ] **Step 1: Write the failing tests:**

  ```ts
  const now = new Date("2026-12-11T20:00:00Z"); // Fri 11 Dec, 21:00 in Algiers

  describe("formatWhen", () => {
    it("names today, tomorrow and yesterday", () => {
      expect(formatWhen("2026-12-11T17:00:00Z", now)).toBe("Today, 18:00");
      expect(formatWhen("2026-12-12T18:00:00Z", now)).toBe("Tomorrow, 19:00");
      expect(formatWhen("2026-12-10T17:00:00Z", now)).toBe("Yesterday, 18:00");
    });
    it("gives the weekday and date further out", () => {
      expect(formatWhen("2026-12-17T18:00:00Z", now)).toBe("Thu 17 Dec, 19:00");
    });
    it("names the day in Algiers, not on the phone", () => {
      const lateFriday = new Date("2026-12-11T23:30:00Z"); // Sat 00:30 in Algiers
      expect(formatWhen("2026-12-12T18:00:00Z", lateFriday)).toBe("Today, 19:00");
    });
  });

  describe("formatWhenRange", () => {
    it("writes a range on one day with an en dash", () => {
      expect(formatWhenRange("2026-12-12T18:00:00Z", "2026-12-12T19:00:00Z", now)).toBe("Tomorrow, 19:00–20:00");
    });
    it("writes both days for a range past midnight", () => {
      expect(formatWhenRange("2026-12-12T22:00:00Z", "2026-12-13T00:00:00Z", now)).toBe(
        "Tomorrow, 23:00 – Sun 13 Dec, 01:00",
      );
    });
  });

  describe("formatDue", () => {
    it("counts hours within two days, with the exact time", () => {
      expect(formatDue("2026-12-13T18:00:00Z", now)).toEqual({ text: "Due in 46 h · Sun 13 Dec, 19:00", passed: false });
    });
    it("counts minutes in the last hour", () => {
      expect(formatDue("2026-12-11T20:25:00Z", now)).toEqual({ text: "Due in 25 min · Today, 21:25", passed: false });
    });
    it("gives only the time further out", () => {
      expect(formatDue("2026-12-14T19:27:00Z", now)).toEqual({ text: "By Mon 14 Dec, 20:27", passed: false });
    });
    it("says when a deadline has passed instead of a negative time", () => {
      expect(formatDue("2026-12-11T19:00:00Z", now)).toEqual({ text: "Deadline passed · Today, 20:00", passed: true });
    });
  });

  it("writes durations in minutes", () => {
    expect(formatDuration(60)).toBe("60 min");
    expect(formatDuration(90)).toBe("90 min");
  });

  it("writes the radius", () => {
    expect(radiusWords(15)).toBe("Within 15 km");
  });

  describe("mapsUrl", () => {
    const area = { label: "Agreed area", lat: 36.7431, lng: 3.0412 };
    const hydra = { label: "Hydra Arena", address: "Chemin Hydra, Algiers" };
    it("opens the maps app at a position", () => {
      expect(mapsUrl(area, "ios")).toBe("https://maps.apple.com/?ll=36.7431,3.0412&q=Agreed%20area");
      expect(mapsUrl(area, "android")).toBe("geo:36.7431,3.0412?q=36.7431,3.0412(Agreed%20area)");
      expect(mapsUrl(area, "web")).toBe("https://www.google.com/maps/search/?api=1&query=36.7431%2C3.0412");
    });
    it("searches for a Pitch by name and address when there is no position", () => {
      expect(mapsUrl(hydra, "ios")).toBe("https://maps.apple.com/?q=Hydra%20Arena%2C%20Chemin%20Hydra%2C%20Algiers");
      expect(mapsUrl(hydra, "android")).toBe("geo:0,0?q=Hydra%20Arena%2C%20Chemin%20Hydra%2C%20Algiers");
      expect(mapsUrl(hydra, "web")).toBe(
        "https://www.google.com/maps/search/?api=1&query=Hydra%20Arena%2C%20Chemin%20Hydra%2C%20Algiers",
      );
    });
  });

  it("writes DZD as the desktop does", () => {
    expect(formatDzd(400000)).toBe("4,000 DZD");
    expect(formatDzd(650050)).toBe("6,500.50 DZD");
    expect(formatDzd(0)).toBe("0 DZD");
  });
  ```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/mobile test src/lib/time-words.test.ts src/lib/place-words.test.ts src/lib/money.test.ts`. **Expected:** FAIL.
- [ ] **Step 3: Implement.**
  - **`formatDue`:**
    - A passed deadline gives "Deadline passed · {when}".
    - Under 60 minutes: "Due in N min · {when}".
    - Under 48 hours: "Due in N h · {when}", with whole hours rounded down.
    - Otherwise: "By {when}".
  - **`formatDzd`** gives the same output as the desktop's `formatDzd`.
- [ ] **Step 4: Run** the tests again. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(mobile): time, place and money words [15.2]`.

### Task 8: Status words and the screen parts

**Files:**

- CLI: `ui:add avatar tabs alert-dialog`, then `ui:fonts`. The brief adds them here because 15.3, 15.4 and 15.6 all use them, and those slices can run in any order.
- Create: `src/lib/status-words.ts`, `src/lib/status-words.test.ts` and `src/lib/query-keys.ts`.
- Create: `src/components/screen/{ScreenState,LargeTitle,ListRow,StatusBadge,TeamPair}.tsx` and `src/components/screen/index.ts`.

**Interfaces:**

- Produces:

  ```ts
  export type StatusKind = "waiting" | "confirmed" | "score-due" | "verified" | "disputed" | "closed";
  export type StatusIconName = "clock" | "circle-check" | "pen-line" | "shield-check" | "triangle-alert" | "circle-x";
  export type StatusTone = "warning" | "success" | "destructive" | "muted";
  export function statusStyle(kind: StatusKind): { icon: StatusIconName; tone: StatusTone; label: string };

  export function StatusBadge(props: { kind: StatusKind; label?: string }): React.JSX.Element;
  export function ScreenState(props: {
    state: "loading" | "error" | "empty";
    skeleton?: React.ReactNode;
    title?: string;
    message?: string;
    action?: { label: string; onPress: () => void };
    onRetry?: () => void;
  }): React.JSX.Element;
  export function LargeTitle(props: { title: string; badge?: React.ReactNode; actions?: React.ReactNode }): React.JSX.Element;
  export function ListRow(props: {
    title: string;
    meta?: readonly string[];
    leading?: React.ReactNode;
    trailing?: React.ReactNode;
    status?: { kind: StatusKind; label?: string };
    onPress?: () => void;
    disabledReason?: string;
  }): React.JSX.Element;
  export function TeamPair(props: {
    home: { name: string; detail?: string };
    away: { name: string; detail?: string };
  }): React.JSX.Element;

  export const queryKeys: {
    myTeams: readonly ["myTeams"];
    invitations: readonly ["invitations"];
    notificationsBadge: readonly ["notifications", "badge"];
    actionQueue: readonly ["viewer-action-queue"];
    myMatches: (state?: "upcoming" | "past", params?: { pageSize: number }) => readonly unknown[]; // ["my-matches"], ["my-matches", state] or ["my-matches", state, { pageSize }]
    match: (id: string) => readonly ["match", string];
    myAvailability: readonly ["myAvailability"];
    recommendations: (availabilityId: string, params?: { page: number; pageSize: number }) => readonly unknown[]; // ["recommendations", availabilityId] or ["recommendations", availabilityId, { page, pageSize }]
    leaderboard: (area: string, params?: { pageSize: number }) => readonly unknown[]; // ["leaderboard", area] or ["leaderboard", area, { pageSize }]
    teamRatingHistory: (teamId: string, params?: { pageSize: number }) => readonly unknown[]; // ["teamRatingHistory", teamId] or ["teamRatingHistory", teamId, { pageSize }]
    teamReliability: (teamId: string) => readonly ["teamReliability", string];
  };
  ```

  - The keys are today's literals from `HomeScreen.tsx`, `UpcomingMatchesScreen.tsx` and `App.tsx`.
  - When screens ask for different pages of the same data, the key ends with the request's parameters object. For example, `myMatches("upcoming", { pageSize: 10 })` gives `["my-matches", "upcoming", { pageSize: 10 }]`, so two page sizes never share a cache entry.
  - Invalidating a key also refreshes every longer key that starts with it, so today's `["my-matches"]` invalidations still reach both lists and every page size.
  - Later tasks add a key here before they use it, and list this file.

- [ ] **Step 1: Write the failing test:**

  ```ts
  it("pairs each status with its icon, tone and default word", () => {
    expect(statusStyle("waiting")).toEqual({ icon: "clock", tone: "warning", label: "Waiting" });
    expect(statusStyle("confirmed")).toEqual({ icon: "circle-check", tone: "success", label: "Confirmed" });
    expect(statusStyle("score-due")).toEqual({ icon: "pen-line", tone: "warning", label: "Score due" });
    expect(statusStyle("verified")).toEqual({ icon: "shield-check", tone: "success", label: "Verified" });
    expect(statusStyle("disputed")).toEqual({ icon: "triangle-alert", tone: "destructive", label: "Disputed" });
    expect(statusStyle("closed")).toEqual({ icon: "circle-x", tone: "muted", label: "Cancelled" });
  });
  ```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/mobile test src/lib/status-words.test.ts`. **Expected:** FAIL.
- [ ] **Step 3: Implement** the helper and the components.
  - **`StatusBadge`:**
    - It maps the icon name to the lucide icon (`Clock`, `CircleCheck`, `PenLine`, `ShieldCheck`, `TriangleAlert`, `CircleX`).
    - The icon is hidden from screen readers, and the word is in the tone's text colour. There is no fill.
  - **`ListRow`:**
    - One `Pressable`, at least 56 pt high, with `accessibilityRole="button"` when it has `onPress`.
    - The title wraps to two lines.
    - The meta line is `meta.join(" · ")`.
    - The accessible label is the title, the status word and the meta, joined with ", ".
    - With `disabledReason`, the row is dimmed, `accessibilityState={{ disabled: true }}`, and shows the reason under the title.
  - **`ScreenState`:**
    - `loading` renders the skeleton it's given.
    - `error` renders "Couldn't load this. Check your connection and try again." with an outline "Retry" button.
    - `empty` renders its title, its message, and its action as a lime button.
  - **`LargeTitle`:** `font-heading` at 32, `accessibilityRole="header"`, with the badge and actions on the right.
  - **`TeamPair`:**
    - The two names sit on either side of "v", each wrapping to two lines.
    - Each team's detail (such as "1011 Elo" or "Unranked") sits under its name, in `text-muted-foreground`.
- [ ] **Step 4: Run** the test again. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(mobile): status words, screen states, rows and query keys [15.2]`.

### Task 9: Tab bar, headers and titles

**Files:**

- Create: `src/lib/tab-badge.ts` and `src/lib/tab-badge.test.ts`.
- Modify: `App.tsx`, `src/screens/TeamDetailScreen.tsx` (the title only), and the second Back buttons in `src/screens/ChoosePitchScreen.tsx` and `src/screens/LookingForMatchEditorScreen.tsx`.

**Interfaces:**

- Produces: `badgeText(count: number): string | undefined`.

- [ ] **Step 1: Write the failing test:**

  ```ts
  it("writes the count a tab badge shows", () => {
    expect(badgeText(0)).toBeUndefined();
    expect(badgeText(7)).toBe("7");
    expect(badgeText(120)).toBe("99+");
  });
  ```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/mobile test src/lib/tab-badge.test.ts`. **Expected:** FAIL.
- [ ] **Step 3: Implement** the helper and the shell.
  - **Tab bar:**
    - The icons are `House`, `Users`, `Trophy`, `Bell` and `CircleUser`, through `Icon`.
    - The labels render through `tabBarLabel` as `Text`, in `font-sans-medium` at 12, with `maxFontSizeMultiplier={1.3}`, `numberOfLines={1}` and `adjustsFontSizeToFit`.
    - The bar has no fixed height. The navigator adds the safe area.
    - The active colour is `colors.brand`, and the inactive one `colors.textMuted`.
    - Each tab's accessible label is its full name plus its badge, such as "Notifications, 3 unread".
  - **Badges:**
    - Teams keeps its invitations count, and Notifications its unread count, both through `badgeText`.
    - They use `colors.brand` with `colors.textOnLime`.
  - **Headers** (`stackScreenOptions`):
    - `headerStyle: { backgroundColor: colors.bgBase }`, `headerTintColor: colors.textPrimary` and `headerShadowVisible: false`
    - `headerTitleStyle: { fontFamily: FONT.sansSemibold, fontSize: 17 }`
    - `headerBackButtonDisplayMode: "minimal"`
  - **Titles:**

    | Route                     | Title                                                                                  |
    | ------------------------- | -------------------------------------------------------------------------------------- |
    | TeamDetail                | the Team's name, set by the screen with `navigation.setOptions`; "Team" until it loads |
    | Leaderboard               | Leaderboard                                                                            |
    | UpcomingMatches           | Matches                                                                                |
    | MatchDetail               | Match                                                                                  |
    | LookingForMatchList       | Availability                                                                           |
    | LookingForMatchEditor     | New window                                                                             |
    | RecommendedOpponents      | Opponents                                                                              |
    | SendChallengeConfirmation | Send challenge                                                                         |
    | ChallengeInbox            | Challenges                                                                             |
    | ChallengeOutbox           | Challenges                                                                             |
    | ChallengeDetail           | Challenge                                                                              |
    | ChoosePitch               | Book a Pitch                                                                           |
    | OutcomeReview             | Booking outcome                                                                        |

  - **Back buttons:** remove the Back buttons inside the content of Choose a Pitch and the availability editor.
- [ ] **Step 4: Run** the task verification. **Expected:** PASS.
- [ ] **Step 5: Commit and finish.**
  - Commit with the subject `feat(mobile): tab bar, headers and titles [15.2]`.
  - Then finish the slice, with screenshots of the tab bar and one pushed screen's header.

---

## Part 3: The challenge expiry bug (#178)

Branch `fix/api-challenge-expiry-with-booking`, one PR that closes #178, merged before 15.4 starts.

### Task 10: A challenge with a Booking doesn't expire

**Files:**

- Modify: `apps/api/src/modules/matchmaking/matchmaking.service.ts` (`expireDueChallenges`, line 1400) and `apps/api/src/modules/matchmaking/matchmaking.repository.ts` (the expiry query, around line 379).
- Modify: `apps/api/src/modules/bookings/bookings.service.ts` and `apps/api/src/modules/bookings/bookings.repository.ts`.
- Create: `apps/api/prisma/migrations/<UTC timestamp>_restore_challenges_expired_with_booking/migration.sql`.
- Modify: `docs/design.md` (lifecycle, step 12).
- Test: `apps/api/src/modules/matchmaking/challenge-transitions.integration.test.ts`.

**Interfaces:**

- Produces:
  - `getChallengeIdsWithBlockingBooking(challengeIds: readonly string[], db?: RepositoryContext): Promise<Set<string>>` in `bookings.service.ts`. A Blocking Booking is one waiting for the Pitch Owner or confirmed (GLOSSARY).
  - `expireChallengesByIds(ids: readonly string[], now: Date, db: RepositoryContext): Promise<string[]>` in `matchmaking.repository.ts`, in place of the repository's bulk update. It changes only rows that are still `PENDING` or `ACCEPTED`, and returns the ids it changed.
  - `RepositoryContext` is the type in `apps/api/src/lib/transaction.ts`.
- Changes: `expireDueChallenges(now = new Date(), tx?: RepositoryContext)` keeps its signature. When a caller passes `tx`, as `createBooking` does, it runs on that transaction and commits or rolls back with it. Otherwise it opens its own `withTransaction`.

- [ ] **Step 1: Write the failing tests** in a new `describe("expiring due challenges")`:
  - **Imports.** Call `expireDueChallenges` through the file's named import, as its other tests do. Add `withTransaction` from `../../lib/transaction`, and `type BookingStatus` from `@prisma/client`.
  - **Fixtures the file lacks.** The describe's `beforeAll` creates a Pitch Owner with `prisma.user.create` (`roles: ["PITCH_OWNER"]`), and a Pitch they own with `prisma.pitch.create`. Its `afterAll` deletes the owner, which cascades to the Pitch and its Bookings. The file's `beforeEach` already deletes the challenges, which cascades to their Bookings.
  - **Local helpers:**
    - `addMinutes(at: Date, minutes: number): Date`.
    - `pendingChallenge()` makes a `PENDING` challenge with `createTestAvailability` and `createTestChallenge`, and returns the row.
    - `acceptedChallengeWithBooking(status: BookingStatus | null)` makes an `ACCEPTED` challenge with `respondedAt` and `bookingDeadline` set. Unless `status` is `null`, it adds a Booking on the Pitch with that status, for the challenge's Teams, Organizer and times. It returns `{ id: string; startAt: Date; bookingDeadline: Date }`: the column is nullable, so the helper returns the deadline it set.
    - `statusOf(id)` reads the challenge's `status`.
    - `expiredEventsFor(id)` reads the `prisma.notificationOutbox` rows whose `eventKey` is `challenge:expired:<id>`.

  ```ts
  it("keeps an accepted challenge whose Booking is still waiting at the booking deadline", async () => {
    const challenge = await acceptedChallengeWithBooking("PENDING_OWNER_CONFIRMATION");
    await expireDueChallenges(addMinutes(challenge.bookingDeadline, 1));
    expect(await statusOf(challenge.id)).toBe("ACCEPTED");
    expect(await expiredEventsFor(challenge.id)).toHaveLength(0);
  });
  it("keeps an accepted challenge with a confirmed Booking after its start time", async () => {
    const challenge = await acceptedChallengeWithBooking("CONFIRMED");
    await expireDueChallenges(addMinutes(challenge.startAt, 1));
    expect(await statusOf(challenge.id)).toBe("ACCEPTED");
  });
  it("expires an accepted challenge with no Booking at its booking deadline", async () => {
    const challenge = await acceptedChallengeWithBooking(null);
    await expireDueChallenges(addMinutes(challenge.bookingDeadline, 1));
    expect(await statusOf(challenge.id)).toBe("EXPIRED");
    expect(await expiredEventsFor(challenge.id)).toHaveLength(1);
  });
  it("expires an accepted challenge whose Booking was declined, at the booking deadline", async () => {
    const challenge = await acceptedChallengeWithBooking("DECLINED");
    await expireDueChallenges(addMinutes(challenge.bookingDeadline, 1));
    expect(await statusOf(challenge.id)).toBe("EXPIRED");
  });
  it("still expires a pending challenge at its response deadline", async () => {
    const challenge = await pendingChallenge();
    await expireDueChallenges(addMinutes(challenge.responseDeadline, 1));
    expect(await statusOf(challenge.id)).toBe("EXPIRED");
    expect(await expiredEventsFor(challenge.id)).toHaveLength(1);
  });
  it("expires inside the caller's transaction, and rolls back with it", async () => {
    const challenge = await acceptedChallengeWithBooking(null);
    const due = addMinutes(challenge.bookingDeadline, 1);
    await expect(
      withTransaction(async (tx) => {
        await expireDueChallenges(due, tx);
        throw new Error("caller rolls back");
      }),
    ).rejects.toThrow("caller rolls back");
    expect(await statusOf(challenge.id)).toBe("ACCEPTED");
    await withTransaction((tx) => expireDueChallenges(due, tx));
    expect(await statusOf(challenge.id)).toBe("EXPIRED");
  });
  ```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/api test:integration src/modules/matchmaking/challenge-transitions.integration.test.ts`. **Expected:** the first two tests FAIL, finding `EXPIRED`. The transaction test already passes, and guards Step 3.
- [ ] **Step 3: Implement.** `expireDueChallenges` runs these steps on `tx` when a caller passes one, and otherwise inside a new `withTransaction`, like `cancelChallenge` above it (`tx ? await execute(tx) : await withTransaction(execute)`):
  1. Read the due challenges.
  2. Ask `bookingsService.getChallengeIdsWithBlockingBooking` about the accepted ones.
  3. Expire the rest with `expireChallengesByIds`.
  4. Write a `challenge.expired` event only for the ids it returns.

  The matchmaking repository never reads the Booking table (module rule 1).

- [ ] **Step 4: Run** the tests again. **Expected:** PASS.
- [ ] **Step 5: Restore the challenges expired by mistake.**
  - **Create the folder by hand,** with a `YYYYMMDDHHMMSS` UTC timestamp.
  - **Its SQL** sets `status` to `ACCEPTED` on `match_challenges` rows that:
    - are `EXPIRED`
    - have `respondedAt` set
    - have a Booking waiting for the Pitch Owner or confirmed

    Take the Booking table's name from its `@@map` in `apps/api/prisma/schema.prisma`.

  - **Never run a Prisma migrate command:** the root `.env` points at Supabase. The integration suite applies the migration to its own database.
  - **The PR description** says the migration changes data, and that applying it to Supabase or the pilot waits for the owner.
- [ ] **Step 6: Add a sentence to `docs/design.md`,** lifecycle step 12: "An accepted challenge whose Booking is waiting for the Pitch Owner or confirmed doesn't expire."
- [ ] **Step 7: Run** the API checks from Global Constraints. **Expected:** PASS.
- [ ] **Step 8: Commit and open the PR.** The subject is `fix(api): a challenge with a Booking doesn't expire`, and the PR body says "Closes #178".
  - The PR body also names a follow-up: a challenge state for after its Booking is confirmed.
  - Until then, accepted challenges with a confirmed Booking stay in the due set that every run reads. At pilot scale that's a handful of rows. The new state changes `ChallengeStatus`, which is beyond this fix.

---

## Part 4: Slice 15.3, Home

### Task 11: The Captain's items in the action queue

**Files:**

- Modify: `packages/shared/src/booking.ts` (`viewerActionQueueItemSchema`, line 491) and `packages/shared/src/match.ts` (`matchPitchSummarySchema`, line 81).
- Modify: `apps/api/src/modules/bookings/bookings.service.ts` (`getViewerActionQueue`, line 2049) and `bookings.repository.ts`.
- Modify: `apps/api/src/modules/matchmaking/matchmaking.service.ts` and `matchmaking.repository.ts`.
- Modify: `apps/api/src/modules/matches/matches.service.ts` (`toMatchSummary`, line 100) and `matches.repository.ts` (`matchDetailInclude`).
- Modify: `packages/shared/src/match.test.ts` and `apps/mobile/src/lib/match-helpers.test.ts`, whose match fixtures gain the Pitch's position.
- Test: `apps/api/src/modules/bookings/captain-action-queue.integration.test.ts` and `apps/api/src/modules/matches/matches-fixtures.integration.test.ts`.

**Interfaces:**

- **The item schema:**
  - `bookingId` becomes optional.
  - It gains `challengeId: z.string().uuid().optional()`.
  - `type` gains `"CAPTAIN_ANSWER"`, `"CAPTAIN_BOOK"`, `"CAPTAIN_BOOK_AGAIN"`, `"CAPTAIN_SCORE"` and `"CAPTAIN_MAJORITY"`.
- **The new items, for the viewer as a Captain:**

  | Type                 | Due when                                                                                                  | Ids                                     | `deadline`                                                |
  | -------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------- | --------------------------------------------------------- |
  | `CAPTAIN_ANSWER`     | A `PENDING` challenge to a Team the viewer captains                                                       | `challengeId`                           | the response deadline                                     |
  | `CAPTAIN_BOOK`       | An `ACCEPTED` challenge the viewer organizes, with no Booking or with a latest Booking the Team cancelled | `challengeId`                           | the booking deadline                                      |
  | `CAPTAIN_BOOK_AGAIN` | The same, when the latest Booking was declined, expired or cancelled by the Pitch Owner                   | `challengeId`, `bookingId` (the latest) | the booking deadline                                      |
  | `CAPTAIN_SCORE`      | A match after its scheduled end, where the viewer captains a side that hasn't submitted                   | `matchId`, `bookingId`                  | the consensus window's `closesAt`, else `endAt` plus 48 h |
  | `CAPTAIN_MAJORITY`   | A match whose consensus window is `OPEN`, where the viewer's side is the dissenting role                  | `matchId`, `bookingId`                  | `closesAt`                                                |
  - An item is listed only while `now` is before its deadline.
  - A challenge whose latest Booking is waiting or confirmed gives no item.
  - Every item has:
    - `teamId` and `teamName`, for the viewer's Team
    - `opponentTeamId` and `opponentTeamName`
    - `canAct: true`
    - `createdAt`, which is when it became due: the challenge's `createdAt` or `respondedAt`, or the match's `endAt`
  - `title` and `description` are plain English, for apps that don't know the type: `"Submit the score"` and `"Atlas Hydra FC v Ben Aknoun Tigers"`.
  - The new items go in `items`, which stays sorted by deadline.
  - The per-kind arrays don't change, except one: each `CAPTAIN_REVIEW` item gains `challengerTeamId`, `challengerTeamName`, `opponentTeamId` and `opponentTeamName`, from its Booking's Teams. These are the schema's existing fields, which `OWNER_SCORE` items already fill, and Task 12 words the review from them.

- **The Pitch on a match:**
  - `matchPitchSummarySchema` gains `latitude: z.number()` and `longitude: z.number()`, so every match summary and detail carries the Pitch's position.
  - Prisma names the columns `lat` and `lng`. `matchDetailInclude`'s Pitch select gains both, and `toMatchSummary` maps them to `latitude` and `longitude`.
  - Directions on Home (Task 13) and on the match page (Task 23) opens at this position.

- **Produces, for the bookings module to call:**
  - **`getCaptainChallengeActions` in `matchmaking.service.ts`:**
    - Signature: `getCaptainChallengeActions(userId: string, now: Date, db?: RepositoryContext): Promise<CaptainChallengeAction[]>`.
    - `CaptainChallengeAction = { kind: "answer" | "book"; challengeId: string; teamId: string; teamName: string; opponentTeamId: string; opponentTeamName: string; deadline: Date; createdAt: Date }`.
    - `"book"` covers every accepted challenge the viewer organizes before its booking deadline.
    - The Teams come from `teamsService.getMyTeams` and `teamsService.isTeamCaptain`.
  - **`getCaptainResultActions` in `matches.service.ts`:**
    - Signature: `getCaptainResultActions(userId: string, now: Date, db?: RepositoryContext): Promise<CaptainResultAction[]>`.
    - `CaptainResultAction = { kind: "score" | "majority"; matchId: string; bookingId: string; teamId: string; teamName: string; opponentTeamId: string; opponentTeamName: string; deadline: Date; createdAt: Date }`.
    - Its repository query mirrors `findPendingOwnerScoreMatches` (`matches.repository.ts:786`).
  - **`bookings.service.ts`** turns each `"book"` action into `CAPTAIN_BOOK`, `CAPTAIN_BOOK_AGAIN` or nothing, from its own repository's latest Booking per challenge, as `presentBookingArea` does on the phone.

- [ ] **Step 1: Write the failing tests.** Each builds its world with the file's fixtures, then reads `GET /api/v1/bookings/action-queue` as the Captain named:

  | Test                                                                              | World                                                                                    | Expect in `items`                                                                                                                            |
  | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
  | asks the challenged Captain to answer, by the response deadline                   | a `PENDING` challenge                                                                    | for the challenged Captain, one `CAPTAIN_ANSWER` with the `challengeId`, both Team names, and `deadline` = `responseDeadline`                |
  | asks the Organizer to book a Pitch for an accepted challenge                      | an `ACCEPTED` challenge with no Booking                                                  | `CAPTAIN_BOOK` with `deadline` = `bookingDeadline` for the Organizer, and nothing for the other Captain                                      |
  | offers no Book a Pitch while a request is waiting                                 | the same, with a `PENDING_OWNER_CONFIRMATION` Booking                                    | no `CAPTAIN_BOOK` or `CAPTAIN_BOOK_AGAIN` for the challenge                                                                                  |
  | offers Book again after the Pitch Owner declines                                  | the same, with a `DECLINED` Booking                                                      | `CAPTAIN_BOOK_AGAIN` whose `bookingId` is that Booking's id                                                                                  |
  | asks each Captain for the score after the scheduled end, until their side submits | a `SCHEDULED` match after `endAt`, then the home Captain submits                         | `CAPTAIN_SCORE` for both Captains, then for the away Captain only                                                                            |
  | asks for no score before the scheduled end                                        | the same match, between `startAt` and `endAt`                                            | no `CAPTAIN_SCORE`                                                                                                                           |
  | offers the dissenting Captain the agreed score until the window closes            | an `OPEN` window whose `dissentingRole` is `AWAY_CAPTAIN`                                | `CAPTAIN_MAJORITY` with `deadline` = `closesAt` for the away Captain, and nothing for the home Captain                                       |
  | lists both Teams' items for a Captain of two Teams                                | one Captain of two Teams, each with a `PENDING` challenge to answer                      | two `CAPTAIN_ANSWER` items, each with its own `teamName`                                                                                     |
  | drops an item once its deadline has passed                                        | a `PENDING` challenge, read after its response deadline                                  | no `CAPTAIN_ANSWER`                                                                                                                          |
  | names both Teams on a Booking outcome to review                                   | the file's `seed()` world: a confirmed Booking whose challenger Team has an open outcome | for captain A, the `CAPTAIN_REVIEW` item has the Booking's `challengerTeamId`, `challengerTeamName`, `opponentTeamId` and `opponentTeamName` |

  - The position has no table row. In `matches-fixtures.integration.test.ts`, the test "exposes full match detail with UTC schedule, Algiers label data, public teams, pitch, format, booking price and viewer actions" gains two assertions after its Pitch block, for the fixture Pitch:

    ```ts
    expect(m.pitch.latitude).toBe(36.68);
    expect(m.pitch.longitude).toBe(3.09);
    ```

  - In `packages/shared/src/match.test.ts` and in the mobile `dummyMatch` fixture, `pitch` gains `latitude: 36.75` and `longitude: 3.05`. Without them the shared parse test fails, and the mobile typecheck fails on the typed fixture.

- [ ] **Step 2: Run** `pnpm --filter @footconnect/api test:integration src/modules/bookings/captain-action-queue.integration.test.ts src/modules/matches/matches-fixtures.integration.test.ts`. **Expected:** the new tests and the position assertions FAIL. The two existing action-queue tests pass.
- [ ] **Step 3: Implement.**
  - Edit both schemas first, then run `pnpm --filter @footconnect/shared build`, so the API and the app see them (Global Constraints).
  - Then the two services, the Pitch's position in `toMatchSummary` and its select, and the assembly in `getViewerActionQueue`.
- [ ] **Step 4: Run** the tests again, then the API checks from Global Constraints. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(api): the Captain's items in the viewer action queue [15.3]`.

### Task 12: Home's rules

**Files:**

- Create: `src/lib/home-actions.ts`, `src/lib/next-match.ts` and `src/lib/team-words.ts`, each with a test next to it.

**Interfaces:**

- Consumes: `ViewerActionQueueItem` and `TeamReliabilitySummary` from `@footconnect/shared`, `formatDue` (Task 7), and Task 11's item types.
- Produces:

  ```ts
  export type ActionTarget =
    | { screen: "ChallengeDetail"; challengeId: string }
    | { screen: "ChoosePitch"; challengeId: string }
    | { screen: "MatchDetail"; matchId: string }
    | { screen: "OutcomeReview"; outcomeId: string; bookingId?: string }
    | { screen: "Notifications" };
  export interface HomeAction {
    id: string;
    verb: string; // the row's title, and the label of the first action's button
    subject: string;
    due?: string; // formatDue(deadline, now).text
    team?: string; // set only when the viewer captains more than one Team
    challengeId?: string;
    deadline?: string;
    target: ActionTarget;
  }
  export function presentActions(
    items: readonly ViewerActionQueueItem[],
    ctx: { now: Date; captainTeamCount: number },
  ): HomeAction[];

  export function nextScheduledMatch<T extends { status: string; startAt: string }>(
    matches: readonly T[],
  ): T | undefined;

  export function ratingChangeSentence(entry: {
    ratingChange: number;
    actualScore: number | string; // as RatingHistoryEntry has it; read with Number(actualScore)
    opponent?: { name: string };
  }): string;
  export function reliabilityWords(r: TeamReliabilitySummary | null | undefined): { headline: string; detail: string };
  export function recordWords(r: { wins: number; draws: number; losses: number }): { text: string; label: string };
  export function rankWords(rank: number | null): string;
  ```

- The words for each type:

  | Type                 | `verb`                   | `subject`                                                    | `target`        |
  | -------------------- | ------------------------ | ------------------------------------------------------------ | --------------- |
  | `CAPTAIN_ANSWER`     | Answer a challenge       | From {opponentTeamName}                                      | ChallengeDetail |
  | `CAPTAIN_BOOK`       | Book a Pitch             | {opponentTeamName} accepted your challenge                   | ChoosePitch     |
  | `CAPTAIN_BOOK_AGAIN` | Book again               | No Pitch is booked yet for the match with {opponentTeamName} | ChoosePitch     |
  | `CAPTAIN_SCORE`      | Submit the score         | {teamName} v {opponentTeamName}                              | MatchDetail     |
  | `CAPTAIN_MAJORITY`   | Review the agreed score  | {teamName} v {opponentTeamName}                              | MatchDetail     |
  | `CAPTAIN_REVIEW`     | Review a Booking outcome | {challengerTeamName} v {opponentTeamName}                    | OutcomeReview   |
  | any other type       | the item's `title`       | the item's `description`                                     | Notifications   |

- Order: by deadline, earliest first, with items that have no deadline last. An item whose deadline is at or before `now` is dropped.

- [ ] **Step 1: Write the failing tests.** `item()` is a local helper that fills `canAct`, `createdAt` and an empty `title`.

  ```ts
  const now = new Date("2026-12-11T20:00:00Z");
  const score = item({
    id: "s", type: "CAPTAIN_SCORE", matchId: "m1", bookingId: "b1",
    teamName: "Atlas Hydra FC", opponentTeamName: "Ben Aknoun Tigers", deadline: "2026-12-13T18:00:00Z",
  });
  const book = item({
    id: "b", type: "CAPTAIN_BOOK", challengeId: "c1",
    teamName: "Atlas Hydra FC", opponentTeamName: "El Biar Sporting", deadline: "2026-12-14T19:27:00Z",
  });

  describe("presentActions", () => {
    it("orders actions by deadline and words each kind", () => {
      expect(presentActions([book, score], { now, captainTeamCount: 1 })).toEqual([
        {
          id: "s", verb: "Submit the score", subject: "Atlas Hydra FC v Ben Aknoun Tigers",
          due: "Due in 46 h · Sun 13 Dec, 19:00", deadline: "2026-12-13T18:00:00Z",
          target: { screen: "MatchDetail", matchId: "m1" },
        },
        {
          id: "b", verb: "Book a Pitch", subject: "El Biar Sporting accepted your challenge",
          due: "By Mon 14 Dec, 20:27", deadline: "2026-12-14T19:27:00Z", challengeId: "c1",
          target: { screen: "ChoosePitch", challengeId: "c1" },
        },
      ]);
    });
    it("drops an item once its deadline has passed", () => {
      expect(presentActions([score], { now: new Date("2026-12-13T18:00:00Z"), captainTeamCount: 1 })).toEqual([]);
    });
    it("names the Team on each action when the viewer captains two Teams", () => {
      expect(presentActions([score], { now, captainTeamCount: 2 })[0]?.team).toBe("Atlas Hydra FC");
      expect(presentActions([score], { now, captainTeamCount: 1 })[0]?.team).toBeUndefined();
    });
    it("shows an unknown kind as a plain row that opens Notifications", () => {
      const newer = item({
        id: "x", type: "CAPTAIN_KIT_COLOURS" as never,
        title: "Confirm the kit colours", description: "Atlas Hydra FC v Casbah United",
      });
      expect(presentActions([newer], { now, captainTeamCount: 1 })).toEqual([
        { id: "x", verb: "Confirm the kit colours", subject: "Atlas Hydra FC v Casbah United", target: { screen: "Notifications" } },
      ]);
    });
  });

  describe("nextScheduledMatch", () => {
    const cancelled = { id: "a", status: "CANCELLED", startAt: "2026-12-12T18:00:00Z" };
    const later = { id: "c", status: "SCHEDULED", startAt: "2026-12-20T18:00:00Z" };
    const scheduled = { id: "b", status: "SCHEDULED", startAt: "2026-12-17T18:00:00Z" };
    it("skips a cancelled match and picks the earliest scheduled one", () => {
      expect(nextScheduledMatch([cancelled, later, scheduled])).toBe(scheduled);
    });
    it("returns nothing when no match is scheduled", () => {
      expect(nextScheduledMatch([cancelled])).toBeUndefined();
    });
  });

  describe("team words", () => {
    it("words the last rating change", () => {
      expect(ratingChangeSentence({ ratingChange: -1, actualScore: 0.5, opponent: { name: "Casbah United" } }))
        .toBe("−1 Elo after the draw with Casbah United");
      expect(ratingChangeSentence({ ratingChange: 12, actualScore: 1, opponent: { name: "Ben Aknoun Tigers" } }))
        .toBe("+12 Elo after the win against Ben Aknoun Tigers");
      expect(ratingChangeSentence({ ratingChange: -9, actualScore: 0, opponent: { name: "Kouba Stars" } }))
        .toBe("−9 Elo after the loss to Kouba Stars");
    });
    it("reads a rating history entry as the API sends it", () => {
      expect(ratingChangeSentence({ ratingChange: 3, actualScore: "0.5" })).toBe("+3 Elo after the draw");
    });
    it("words reliability with its counts", () => {
      expect(reliabilityWords({ ...reliability, percentage: 92, completed: 11, lateCancellations: 1, noShows: 0 }))
        .toEqual({ headline: "92% reliable", detail: "11 played · 1 late cancellation · 0 no-shows" });
      expect(reliabilityWords(null)).toEqual({ headline: "New Team", detail: "No completed match yet" });
    });
    it("writes the record and the rank", () => {
      expect(recordWords({ wins: 7, draws: 2, losses: 1 })).toEqual({ text: "7 W · 2 D · 1 L", label: "7 wins, 2 draws, 1 loss" });
      expect(rankWords(3)).toBe("No. 3 in Algiers");
      expect(rankWords(null)).toBe("Not ranked yet");
    });
  });
  ```

  `reliability` is a filled `TeamReliabilitySummary`. The minus sign is U+2212, as in the brief.

- [ ] **Step 2: Run** `pnpm --filter @footconnect/mobile test src/lib/home-actions.test.ts src/lib/next-match.test.ts src/lib/team-words.test.ts`. **Expected:** FAIL.
- [ ] **Step 3: Implement** the three helpers.
- [ ] **Step 4: Run** the tests again. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(mobile): Home's rules for actions, the next match and Team words [15.3]`.

### Task 13: Home

**Files:**

- Create: `src/components/home/{ActionList,NextMatchCard,TeamCard,WindowOpponents}.tsx` and `src/components/home/index.ts`.
- Modify: `src/screens/HomeScreen.tsx`, `App.tsx` (the Home tab badge) and `src/lib/query-keys.ts`.
- Modify: `docs/design.md` (Player mobile app, the Home line).

**Interfaces:**

- Consumes:
  - Task 12's helpers and Task 8's screen components.
  - `queryKeys.actionQueue`, `queryKeys.myTeams`, `queryKeys.myAvailability` and `queryKeys.teamReliability(teamId)`.
  - Keys that end with the request's parameters (Task 8), each matching the request it caches:
    - `queryKeys.myMatches("upcoming", { pageSize: 10 })` for `getMyMatches({ page: 1, pageSize: 10, state: "upcoming" })`
    - `queryKeys.teamRatingHistory(teamId, { pageSize: 5 })`
    - `queryKeys.leaderboard("algiers", { pageSize: 50 })`
    - `queryKeys.recommendations(availabilityId, { page: 1, pageSize: 3 })`
  - The match summary's Pitch position (Task 11).

- [ ] **Step 1: Build Home,** top to bottom:
  1. **The title:**
     - A `LargeTitle` with the active Team's name, and a `Badge` "Captain" when the viewer captains it.
     - The active Team is the first one the viewer captains, otherwise the first Team.
  2. **Needs your action:** shown to Captains, when `presentActions` returns anything.
     - The first action is a `Card` with its subject, its due line and the lime button, labelled with its verb.
     - The others are `ListRow`s. Each row's title is its verb, and its meta is the subject, the Team (when set) and the due line.
  3. **Next match:**
     - The match is `nextScheduledMatch` over `getMyMatches({ page: 1, pageSize: 10, state: "upcoming" })`.
     - The card shows `formatWhenRange`, `TeamPair`, the Pitch with its address, the Format, and `StatusBadge kind="confirmed"`.
     - "Set lineup" opens the match, and "Directions" opens `mapsUrl` at the Pitch's position, with `{ label: pitch.name, lat: pitch.latitude, lng: pitch.longitude, address: pitch.address }`. Both are outline buttons.
     - With no match: "No match booked yet."
  4. **Your Team** (`TeamCard`):
     - Elo, or "Unranked" with "No verified match yet".
     - `rankWords`, `reliabilityWords` and `recordWords`.
     - The latest `ratingChangeSentence`.
     - A "Leaderboard" link to Teams › Leaderboard.
  5. **Opponents for your window** (`WindowOpponents`):
     - The next open window, as `formatWhenRange` and the Format.
     - Its first three opponents as `ListRow`s. Each row's title is the Team's name, and its meta is its Elo (or "Unranked"), its distance and its reliability headline.
     - Then "See all".
     - With no open window: a row "Publish a window to get opponents" that opens New window.
  - **"Find an opponent" appears once.** When a Captain has nothing due, it's the lime button under the title. Otherwise it's an outline button in an empty Next match card. It opens the open window's opponents, or New window when there's none.
  - **A Player with no Team** sees the lime "Create a Team" and a row for invitations.
  - **A Player who isn't a Captain** sees no actions and no "Find an opponent".
  - **States:** each section has its own `ScreenState` for loading and errors, and pulling down refetches every query on the screen.
- [ ] **Step 2: Add the Home tab badge.** It counts the viewer's `presentActions` with `badgeText`. Its accessible label reads "Home, 2 actions due".
- [ ] **Step 3: Update `docs/design.md`.** In the Home line, replace "pending actions" with "Needs your action: answer a challenge, book a Pitch or book again, submit or review the score, and review a Booking outcome, from the viewer action queue".
- [ ] **Step 4: Check the screen.**
  - **As captain.a:** two actions, the score against Ben Aknoun Tigers and the Pitch for El Biar Sporting.
  - **As captain.b:** the challenge from Kouba Stars.
  - Take the screenshots, then run the task verification. **Expected:** PASS.
- [ ] **Step 5: Commit and finish.** Commit with the subject `feat(mobile): Home leads with what needs your action [15.3]`, then finish the slice.

---

## Part 5: Slice 15.4, Play and challenges

Starts after the expiry fix and 15.3 are merged.

### Task 14: Play's rules

**Files:**

- Create: `src/lib/challenge-words.ts`, `src/lib/window-list.ts`, `src/lib/fit-words.ts` and `src/lib/matchmaking-forms.ts`, each with a test next to it.

**Interfaces:**

- Consumes:
  - From `@footconnect/shared`: `MatchChallengeSummary`, `RecommendationExplanation`, `AvailabilityStatus`, `MatchFormat`, `CreateTeamAvailabilityInput`, `UpdateTeamAvailabilityInput`, `TeamAvailability`, `buildCreateTeamAvailabilitySchema`, `updateTeamAvailabilitySchema`, `BookingDetailDto` and the `AVAILABILITY_*` limits.
  - `BookingAreaView` from `booking-flow.ts`, `FormCheck` (Task 5), `StatusKind` (Task 8), and `formatWhen` and `formatWhenRange` (Task 7).
- Produces:

  ```ts
  // challenge-words.ts
  export type ChallengeSide = "received" | "sent";
  export function challengeSide(c: MatchChallengeSummary, myTeamIds: ReadonlySet<string>): ChallengeSide;
  export function challengeHeading(c: MatchChallengeSummary, side: ChallengeSide): string;
  export function challengeStatus(
    c: MatchChallengeSummary,
    side: ChallengeSide,
    now: Date,
    book?: { verb: string; deadline: string }, // the queue's CAPTAIN_BOOK or CAPTAIN_BOOK_AGAIN for this challenge
  ): { kind: StatusKind; label: string; line: string };
  export function whoBooks(c: MatchChallengeSummary, viewerUserId: string, now: Date): string;
  export function bookingSectionWords(
    view: BookingAreaView,
    ctx: { booking?: BookingDetailDto | null; bookingDeadline?: string | null; now: Date },
  ): { kind: StatusKind; label: string; line: string };

  // window-list.ts
  export function orderWindows<T extends { status: AvailabilityStatus; startAt: string; endAt: string }>(
    windows: readonly T[],
    now: Date,
  ): { open: T[]; past: T[] };
  export function windowStatusWords(status: AvailabilityStatus): { kind: StatusKind; label: string };

  // fit-words.ts
  export function describeFit(e: RecommendationExplanation, windowMinutes: number): string;

  // matchmaking-forms.ts
  export interface WindowValues {
    teamId: string;
    format: MatchFormat;
    day: string; // YYYY-MM-DD in Algiers
    time: string; // HH:mm in Algiers
    durationMinutes: number;
    radiusKm: number;
    eloTolerance: number;
    message: string;
  }
  export function checkWindow(
    v: WindowValues,
    ctx: { origin: { lat: number; lng: number }; now: Date },
  ): FormCheck<CreateTeamAvailabilityInput>;
  export function checkWindow(
    v: WindowValues,
    ctx: { origin: { lat: number; lng: number }; now: Date },
    existing: Pick<TeamAvailability, "startAt">, // the window being edited
  ): FormCheck<UpdateTeamAvailabilityInput>;
  export function checkChallengeMessage(message: string): FormCheck<{ message?: string }>;
  ```

- The rules the tests pin:
  - **`describeFit`:**
    - Level: within 100 Elo reads "Close in level (Elo within N)", with N rounded up to the next 10 (at least 10). Otherwise it reads "Elo N apart".
    - Distance: under 1 km reads "under 1 km away". Otherwise it's whole kilometres, "3 km away".
    - Time: when the overlap covers the window, "same Format and time". Otherwise "same Format, N min of your window".
  - **`checkWindow`** replaces `validateAvailabilityInput` (`algiers-time.ts:252`), with the same rules and these messages:
    - "Choose a time that hasn't passed."
    - "Choose a time at least 6 h from now."
    - "Choose between 1 and 50 km."
    - "Choose between 50 and 500."
    - "Use 280 characters or fewer."

    The fields are `time`, `radiusKm`, `eloTolerance` and `message`. Delete the old function once nothing imports it.

    - **A new window:** `checkWindow` builds its input with `buildCreateTeamAvailabilitySchema(() => ctx.now)`, as the shared package exports it.
    - **An edited window:** with `existing`, it builds an update input with `updateTeamAvailabilitySchema`, without `teamId`. A start equal to `existing.startAt` only has to be in the future, as today's editor allows. A changed start needs the 6 h lead time.

- [ ] **Step 1: Write the failing tests.**
  - `fromKouba` is a `PENDING` challenge from Kouba Stars to Atlas Hydra FC, with `responseDeadline` `2026-12-14T19:27:00Z`.
  - `toElBiar` is a `PENDING` challenge from Atlas Hydra FC to El Biar Sporting, with the same deadline.
  - `accepted` is `toElBiar`, accepted, with `bookingDeadline` `2026-12-14T19:27:00Z` and its Organizer `organizerId`.
  - `waitingView` and `declinedView` come from `presentBookingArea` over a Booking at Hydra Arena whose `ownerResponseDeadline` is `2026-12-12T08:00:00Z`.

  ```ts
  const now = new Date("2026-12-11T20:00:00Z");

  describe("challenge words", () => {
    it("asks for an answer on a pending received challenge", () => {
      expect(challengeStatus(fromKouba, "received", now)).toEqual({
        kind: "waiting",
        label: "Answer by Mon 14 Dec, 20:27",
        line: "Waiting for your answer · Answer by Mon 14 Dec, 20:27",
      });
    });
    it("says who the sender waits for", () => {
      expect(challengeStatus(toElBiar, "sent", now).line).toBe(
        "Waiting for El Biar Sporting to answer · By Mon 14 Dec, 20:27",
      );
    });
    it("says Accepted, and Book a Pitch only when the queue asks for it", () => {
      expect(challengeStatus(accepted, "sent", now).label).toBe("Accepted");
      expect(challengeStatus(accepted, "sent", now, { verb: "Book a Pitch", deadline: "2026-12-14T19:27:00Z" }).label)
        .toBe("Accepted · Book a Pitch by Mon 14 Dec, 20:27");
    });
    it("shows declined, cancelled and expired challenges as closed", () => {
      expect(challengeStatus({ ...toElBiar, status: "DECLINED" }, "sent", now)).toMatchObject({ kind: "closed", label: "Declined" });
      expect(challengeStatus({ ...toElBiar, status: "CANCELLED" }, "sent", now)).toMatchObject({ kind: "closed", label: "Cancelled" });
      expect(challengeStatus({ ...toElBiar, status: "EXPIRED" }, "sent", now)).toMatchObject({ kind: "closed", label: "Expired" });
    });
    it("names the other Team in the heading", () => {
      expect(challengeHeading(fromKouba, "received")).toBe("Challenge from Kouba Stars");
      expect(challengeHeading(toElBiar, "sent")).toBe("Challenge to El Biar Sporting");
    });
    it("says who books and by when", () => {
      expect(whoBooks(accepted, organizerId, now)).toBe("You book the Pitch by Mon 14 Dec, 20:27");
      expect(whoBooks(accepted, "someone-else", now)).toBe("Atlas Hydra FC books the Pitch by Mon 14 Dec, 20:27");
    });
    it("words a Booking waiting for the Pitch Owner, with both deadlines", () => {
      expect(bookingSectionWords(waitingView, { booking, bookingDeadline: "2026-12-14T19:27:00Z", now })).toEqual({
        kind: "waiting",
        label: "Waiting for the Pitch Owner",
        line: "The Pitch Owner of Hydra Arena answers by Tomorrow, 09:00. If they decline or don't answer, you can book again until Mon 14 Dec, 20:27.",
      });
    });
    it("offers Book again in words after a decline", () => {
      expect(bookingSectionWords(declinedView, { booking, bookingDeadline: "2026-12-14T19:27:00Z", now })).toEqual({
        kind: "closed",
        label: "Declined",
        line: "The Pitch Owner declined. You can book again until Mon 14 Dec, 20:27.",
      });
    });
  });

  describe("orderWindows", () => {
    it("lists open windows next first and keeps the rest apart", () => {
      const { open, past } = orderWindows([oct18Matched, dec20Open, dec17Open, nov2Cancelled], now);
      expect(open.map((w) => w.id)).toEqual(["dec17", "dec20"]);
      expect(past.map((w) => w.id)).toEqual(["nov2", "oct18"]);
    });
    it("treats an open window that has ended as past", () => {
      expect(orderWindows([{ ...dec17Open, endAt: "2026-12-11T19:00:00Z" }], now).past).toHaveLength(1);
    });
    it("words each status", () => {
      expect(windowStatusWords("OPEN")).toEqual({ kind: "waiting", label: "Open" });
      expect(windowStatusWords("MATCHED")).toEqual({ kind: "confirmed", label: "Matched" });
      expect(windowStatusWords("CANCELLED")).toEqual({ kind: "closed", label: "Closed" });
      expect(windowStatusWords("EXPIRED")).toEqual({ kind: "closed", label: "Expired" });
    });
  });

  it("explains the fit in words", () => {
    expect(describeFit({ ...fit, eloDifference: -37, distanceKm: 3.2, overlapMinutes: 120 }, 120)).toBe(
      "Close in level (Elo within 40), 3 km away, same Format and time",
    );
    expect(describeFit({ ...fit, eloDifference: 180, distanceKm: 0.4, overlapMinutes: 60 }, 120)).toBe(
      "Elo 180 apart, under 1 km away, same Format, 60 min of your window",
    );
  });

  describe("checkWindow", () => {
    const values: WindowValues = {
      teamId: "3f6c1e52-8d4b-4a7e-9c21-5b0d7e4a9f13", format: "FIVE_A_SIDE", day: "2026-12-17", time: "19:00",
      durationMinutes: 120, radiusKm: 15, eloTolerance: 150, message: "",
    };
    const ctx = { origin: { lat: 36.75, lng: 3.06 }, now };
    it("accepts a window and converts Algiers time to UTC", () => {
      expect(checkWindow(values, ctx)).toMatchObject({
        ok: true,
        input: { startAt: "2026-12-17T18:00:00.000Z", endAt: "2026-12-17T20:00:00.000Z" },
      });
    });
    it("asks for a time at least 6 h ahead", () => {
      expect(checkWindow({ ...values, day: "2026-12-12", time: "01:00" }, ctx)).toEqual({
        ok: false,
        problems: [{ field: "time", message: "Choose a time at least 6 h from now." }],
      });
    });
    it("says when the time has passed", () => {
      expect(checkWindow({ ...values, day: "2026-12-11", time: "20:00" }, ctx)).toEqual({
        ok: false,
        problems: [{ field: "time", message: "Choose a time that hasn't passed." }],
      });
    });
    it("keeps the message to 280 characters", () => {
      expect(checkWindow({ ...values, message: "x".repeat(281) }, ctx)).toEqual({
        ok: false,
        problems: [{ field: "message", message: "Use 280 characters or fewer." }],
      });
    });
    it("keeps an unchanged start when editing, even within 6 h", () => {
      const existing = { startAt: "2026-12-12T00:00:00.000Z" }; // Sat 01:00 in Algiers, 4 h from now
      expect(checkWindow({ ...values, day: "2026-12-12", time: "01:00" }, ctx, existing)).toMatchObject({
        ok: true,
        input: { startAt: "2026-12-12T00:00:00.000Z", endAt: "2026-12-12T02:00:00.000Z" },
      });
      expect(checkWindow({ ...values, day: "2026-12-12", time: "02:00" }, ctx, existing)).toEqual({
        ok: false,
        problems: [{ field: "time", message: "Choose a time at least 6 h from now." }],
      });
    });
  });

  it("leaves an empty message out of the challenge", () => {
    expect(checkChallengeMessage("  ")).toEqual({ ok: true, input: {} });
  });
  ```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/mobile test src/lib/challenge-words.test.ts src/lib/window-list.test.ts src/lib/fit-words.test.ts src/lib/matchmaking-forms.test.ts`. **Expected:** FAIL.
- [ ] **Step 3: Implement** the four helpers.
- [ ] **Step 4: Run** the tests again. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(mobile): words for challenges, windows and the fit, and the window check [15.4]`.

### Task 15: Availability and New window

**Files:**

- CLI: `ui:add toggle-group select switch`, then `ui:fonts`.
- Create: `src/components/matchmaking/WindowRow.tsx`, exported from the folder's `index.ts`.
- Modify: `src/screens/LookingForMatchListScreen.tsx`, `src/screens/LookingForMatchEditorScreen.tsx` and `src/components/matchmaking/index.ts`.
- Modify: `src/lib/algiers-time.ts` and `src/lib/algiers-time.test.ts`, where `validateAvailabilityInput` and its tests are removed once the editor no longer imports it.
- Remove: `src/components/matchmaking/AvailabilityCard.tsx` and `src/components/matchmaking/CaptainOnlyNotice.tsx`.

**Interfaces:**

- Consumes: `orderWindows`, `windowStatusWords` and `checkWindow` (Task 14), `ListRow`, `StatusBadge` and `FormField`, and the kit's `Alert` (Task 4).
- Produces: `WindowRow({ window, opponentCount, onPress }: { window: TeamAvailability; opponentCount?: number; onPress: () => void }): React.JSX.Element`.
  - Its title is `formatWhenRange`.
  - Its meta is the Format, plus "N opponents" when known.
  - It shows a status only for past windows.

- [ ] **Step 1: Build the Availability screen.**
  - Open windows come first, next first, each opening its opponents.
  - Then a "New window" row.
  - Then a "Past windows" section with each window's status words.
  - The list has no Cancel button. Closing a window now lives on its Opponents screen (Task 16).
  - **A Player who isn't the Captain** sees the kit's `Alert` in place of `CaptainOnlyNotice`, here and on New window:
    - `icon={Shield}`, the title "Captain-only control", and the description "You're viewing availability in read-only mode. Only the Team's Captain can create or close windows."
    - Then delete `CaptainOnlyNotice.tsx` and its two exports, the component and its props type, from `src/components/matchmaking/index.ts`.
- [ ] **Step 2: Build New window** with the form pattern:
  - **Fields:** Day (`Select` with Today, Tomorrow, then "Sat 12 Dec" for 14 days), Time (`Select`), Duration and Format (`ToggleGroup`), Radius and Elo tolerance (`Select`), and Message (`Textarea`, Optional). Each control offers the same choices as today's editor.
  - **Fixes at the call site (Task 4):** each `SelectTrigger` gets `text-foreground`, and each Duration and Format item gets `role="radio"`.
  - **The check:** `checkWindow`, with the origin today's editor uses.
  - **The button:** lime, "Publish window".
  - **Editing a window.** With `editAvailabilityId`, the form edits `existingAvailability`, as today's editor does:
    - It opens with the window's values, and `navigation.setOptions` sets the title "Edit window".
    - `checkWindow` gets the window as `existing`.
    - The lime button reads "Save changes" and calls `api.updateAvailability(editAvailabilityId, input)`.
  - Then remove `validateAvailabilityInput` from `algiers-time.ts`. In `algiers-time.test.ts`, remove its import and the four "Manual Case" `describe` blocks, which only test it. `checkWindow`'s tests (Task 14) cover its rules.
- [ ] **Step 3: Check the screens.** Take the screenshots, then run the task verification. **Expected:** PASS.
- [ ] **Step 4: Commit** with the subject `feat(mobile): Availability next first, and New window with the form pattern [15.4]`.

### Task 16: Opponents and Send challenge

**Files:**

- Create: `src/components/matchmaking/OpponentRow.tsx`.
- Modify: `src/screens/RecommendedOpponentsScreen.tsx` and `src/screens/SendChallengeConfirmationScreen.tsx`.
- Modify: `src/lib/query-keys.ts`, which gains `team: (id: string) => readonly ["team", string]`, today's literal for a Team, which Send challenge reads.
- Remove: `src/components/matchmaking/{OpponentCard,RecommendationCard,EmptyOpponentsState}.tsx`.

**Interfaces:**

- Consumes: `describeFit` and `checkChallengeMessage` (Task 14), `radiusWords` and `mapsUrl` (Task 7), and `getRatingDisplay` (`rating-display.ts`).
- Keys: `queryKeys.recommendations(availabilityId, { page, pageSize: 10 })` for Opponents, which pages as today, `queryKeys.myAvailability` and `queryKeys.team(teamId)`.

- [ ] **Step 1: Build Opponents.**
  - The window comes first, as `formatWhenRange · Format`.
  - **The window's actions** sit under it, as outline buttons. Neither sits inside a row:
    - "Edit window" opens New window with `{ teamId, editAvailabilityId, existingAvailability }`, as today's "Edit Window" does.
    - "Close window" opens an `AlertDialog`: "Close this window? Opponents stop seeing it." Confirming calls `api.cancelAvailability(id)`, invalidates `queryKeys.myAvailability`, and goes back to Availability, where the window is listed under Past windows as Closed.
  - **Each opponent is one `OpponentRow`,** a single pressable that opens Send challenge:
    - The title is the Team's name, wrapping to two lines.
    - The meta is its Elo (or "Unranked"), its distance and its reliability headline.
    - The `describeFit` sentence sits under the meta.
    - The trailing word is "Challenge", and the accessible label starts "Challenge {name}".
    - The score ring goes.
  - **The empty state** reads "No opponents for this window yet. New ones appear as Teams publish windows."
- [ ] **Step 2: Build Send challenge:**
  - The opponent in a `TeamPair` with both Teams' Elo.
  - The window (`formatWhenRange`), the Format, and `radiusWords` with "Open in Maps".
  - Message (`Textarea`, Optional, checked with `checkChallengeMessage`).
  - The lime "Send challenge", with `useIdempotencyKey`. On success, it replaces itself with the new challenge's page.
- [ ] **Step 3: Check the screens.** Take the screenshots, then run the task verification. **Expected:** PASS.
- [ ] **Step 4: Commit** with the subject `feat(mobile): opponents explained in words, and Send challenge [15.4]`.

### Task 17: Challenges and the challenge page

**Files:**

- Create: `src/screens/ChallengesScreen.tsx`, `src/components/matchmaking/ChallengeRow.tsx` and `src/components/matchmaking/ChallengeBookingSection.tsx`.
- Modify: `src/screens/ChallengeDetailScreen.tsx`, `src/navigation.ts`, `App.tsx`, and every screen that navigates to `ChallengeInbox` or `ChallengeOutbox` (find them with `grep -rn "ChallengeInbox\|ChallengeOutbox" apps/mobile/src apps/mobile/App.tsx`).
- Modify: `src/lib/query-keys.ts`, which gains the challenge's keys below.
- Remove: `src/screens/ChallengeInboxScreen.tsx`, `src/screens/ChallengeOutboxScreen.tsx` and `src/components/matchmaking/ChallengeCard.tsx`.

**Interfaces:**

- Produces:
  - In `PlayStackParamList`, the route `Challenges: { tab?: "received" | "sent"; teamId?: string } | undefined` replaces `ChallengeInbox` and `ChallengeOutbox`. Its title is "Challenges".
  - In `queryKeys`, today's literals for a challenge, its Bookings and the two lists:

    ```ts
    challenge: (id: string) => readonly ["challenge", string]; // the one key for a challenge; ChoosePitch uses it too (Task 20)
    challengeBookings: (id: string) => readonly ["challenge-bookings", string];
    challengeInbox: (teamId: string | undefined, params: { page: number; pageSize: number }) => readonly unknown[]; // ["challengeInbox", teamId, { page, pageSize }]
    challengeOutbox: (teamId: string | undefined, params: { page: number; pageSize: number }) => readonly unknown[]; // ["challengeOutbox", teamId, { page, pageSize }]
    ```

    The challenge page invalidates through these keys and `queryKeys.myAvailability`. That replaces today's `["challenges-inbox"]`, `["challenges-outbox"]` and `["my-availabilities"]`, which match no query.
  - `ChallengeRow({ challenge, side, book, onPress })`.
  - `ChallengeBookingSection({ challenge, viewerUserId })`.

- [ ] **Step 1: Build Challenges.**
  - **Tabs:** Received and Sent, with counts ("Received, 1").
  - **Rows:** one `ChallengeRow` per challenge:
    - The title is the other Team.
    - The meta is `formatWhenRange` and the Format.
    - The status is `challengeStatus`, passing the queue's book action for that challenge when there is one.
  - Pull to refresh, and an empty state for each tab.
- [ ] **Step 2: Build the challenge page,** in reading order:
  1. **The heading:** `challengeHeading`, in Inter Semibold 20.
  2. **The status:** `StatusBadge`, then the status line.
  3. **The Teams:** a `TeamPair` with each Team's Elo and reliability.
  4. **The details:** the time (`formatWhenRange`), the Format, the area (`radiusWords` with "Open in Maps", which opens `mapsUrl` with the label "Agreed area"), and the message.
  5. **The actions,** as `availableActions` allows:
     - "Accept challenge" (lime) and "Decline" (outline). Decline opens an `AlertDialog`: "Decline the challenge from Kouba Stars?", with the buttons "Decline" (destructive) and "Keep it".
     - "Cancel challenge" (outline, `AlertDialog`) for the sender.
  6. **After acceptance:**
     - A `whoBooks` line, until a Booking is waiting or confirmed.
     - The `ChallengeBookingSection`: `bookingSectionWords` over `presentBookingArea`, the Booking's Pitch with its address, its Slot and its price.
     - The Organizer's actions: the lime "Book a Pitch" or "Book again", which opens the flow, and "Cancel Booking" (outline, `AlertDialog`).
     - When `lateCancellationWarning` is set, the cancel dialog says: "Cancelling now counts as a late cancellation and lowers your Team's reliability."
- [ ] **Step 3: Check the screens.** Take the screenshots as captain.a (Sent) and captain.b (Received), then run the task verification. **Expected:** PASS.
- [ ] **Step 4: Commit** with the subject `feat(mobile): Challenges with Received and Sent, and the challenge page [15.4]`.

### Task 18: The Play hub

**Files:**

- Modify: `src/screens/PlayScreen.tsx`.

**Interfaces:**

- Consumes: `WindowRow` (Task 15), `ChallengeRow` (Task 17), and `ListRow` and `LargeTitle` (Task 8).
- Keys, each with its request's parameters (Task 8):
  - `queryKeys.myAvailability` and `queryKeys.actionQueue`, for the windows and each row's book action
  - `queryKeys.challengeInbox(undefined, { page: 1, pageSize: 3 })` and `queryKeys.challengeOutbox(undefined, { page: 1, pageSize: 3 })`, whose `total` gives the tab counts
  - `queryKeys.myMatches("upcoming", { pageSize: 10 })`, Home's request, from which Play shows the first two scheduled matches

- [ ] **Step 1: Build Play,** under the `LargeTitle` "Play":
  1. **"Find an opponent":** the screen's only lime button. It opens the next open window's opponents, or New window when there's none.
  2. **Availability:** open windows as `WindowRow`s, next first, then a "New window" row and a "Past windows" row.
  3. **Challenges:**
     - `Tabs` for Received and Sent, with counts.
     - Up to three `ChallengeRow`s in each tab.
     - "All challenges" opens `Challenges` on the same tab.
  4. **Matches:** the next two as `ListRow`s, then "All matches".
  - The Pitch list by Format and the leaderboard leave Play (call 8).
- [ ] **Step 2: Check the screen.** Take the screenshots, then run the task verification. **Expected:** PASS.
- [ ] **Step 3: Commit and finish.** Commit with the subject `feat(mobile): Play is the hub for the loop [15.4]`, then finish the slice.

---

## Part 6: Slice 15.5, the Booking flow

### Task 19: The flow's rules

**Files:**

- Modify: `src/lib/booking-flow.ts` and `src/lib/booking-flow.test.ts`.
- Modify: `src/lib/format-pitch.ts`, where `formatPitchSurface("INDOOR_PARQUET")` returns "Indoor parquet" instead of today's "Indoor".
- Create: `src/lib/format-pitch.test.ts`. The file has no test today.

**Interfaces:**

- Consumes: `GameOption`, `MatchFormat` and `AvailableSlot` from `@footconnect/shared`, and `formatDay` (Task 7).
- Produces:

  ```ts
  export function gameOptionsForWindow(
    options: readonly GameOption[],
    format: MatchFormat,
    windowMinutes: number,
  ): { fitting: GameOption[]; tooLong: { option: GameOption; reason: string }[]; skipStep: boolean };
  export function orderPitches<P extends { id: string }>(
    pitches: readonly P[],
    optionsByPitch: ReadonlyMap<string, readonly GameOption[]>,
    format: MatchFormat,
    windowMinutes: number,
  ): { pitch: P; fromPriceMinor?: number; disabledReason?: string }[];
  export function bookingSentRoutes<R extends { name: string; params?: object }>(
    routes: readonly R[],
    challengeId: string,
  ): (R | { name: "ChallengeDetail"; params: { challengeId: string } })[];
  ```

  - `gameOptionsForWindow` replaces `selectableGameOptions`. `ChoosePitchScreen` imports the old function until Task 20 rebuilds Step 1, so Task 20 deletes it, with its tests.
  - `groupSlotsByAlgiersDay` labels its days with `formatDay`.
  - `bookingSentRoutes` removes `ChoosePitch`, `ChooseGameOption`, `ChooseSlot` and `BookingReview` from the end of the stack. It then appends `ChallengeDetail { challengeId }`, unless the last remaining route is already that challenge's page. Home's Book a Pitch and Book again open `ChoosePitch` with no challenge page below it, and the flow still ends on the challenge page (call 6).

- [ ] **Step 1: Write the failing tests.**
  - The fixtures sit at the top of `booking-flow.test.ts`, after the file's `opt` helper. Inside `describe("groupSlotsByAlgiersDay")`, the file's November `window` shadows the new one.
  - In that describe's test "puts UTC-evening Slots on the next Algiers day and keeps order", pass `new Date("2026-11-01T10:00:00Z")` as `now`, and expect `g[0]!.label` to be "Tue 10 Nov" instead of "Tue, Nov 10".

  ```ts
  const sixty = opt({ id: "sixty", format: "FIVE_A_SIDE", durationMinutes: 60, price: { amountMinor: 400000, currency: "DZD" } });
  const ninety = opt({ id: "ninety", format: "FIVE_A_SIDE", durationMinutes: 90, price: { amountMinor: 550000, currency: "DZD" } });
  const sevenASide = opt({ id: "seven", format: "SEVEN_A_SIDE" });
  const hydra = { id: "hydra" };
  const casbah = { id: "casbah" };
  const window = { startAt: "2026-12-12T08:00:00.000Z", endAt: "2026-12-13T22:00:00.000Z" };
  const slots: AvailableSlot[] = [
    { startAt: "2026-12-12T18:00:00.000Z", endAt: "2026-12-12T19:00:00.000Z", price: { amountMinor: 400000, currency: "DZD" } }, // Sat 12 Dec, 19:00
    { startAt: "2026-12-13T18:00:00.000Z", endAt: "2026-12-13T19:00:00.000Z", price: { amountMinor: 400000, currency: "DZD" } }, // Sun 13 Dec, 19:00
  ];

  describe("gameOptionsForWindow", () => {
    it("disables a Game Option longer than the window, with the reason", () => {
      expect(gameOptionsForWindow([ninety, sixty], "FIVE_A_SIDE", 60)).toEqual({
        fitting: [sixty],
        tooLong: [{ option: ninety, reason: "Longer than your 60-min window" }],
        skipStep: true,
      });
    });
    it("counts only fitting options when deciding to skip the step", () => {
      expect(gameOptionsForWindow([ninety, sixty], "FIVE_A_SIDE", 120).skipStep).toBe(false);
    });
    it("leaves out other Formats and inactive options", () => {
      expect(gameOptionsForWindow([sevenASide, { ...sixty, isActive: false }], "FIVE_A_SIDE", 60).fitting).toEqual([]);
    });
  });

  it("puts a Pitch with no fitting Game Option last, with the reason", () => {
    const rows = orderPitches([hydra, casbah], new Map([["hydra", [ninety]], ["casbah", [sixty]]]), "FIVE_A_SIDE", 60);
    expect(rows.map((r) => [r.pitch.id, r.fromPriceMinor, r.disabledReason])).toEqual([
      ["casbah", 400000, undefined],
      ["hydra", undefined, "No Game Option fits your 60-min window"],
    ]);
  });

  it("groups Slots under Algiers day names", () => {
    const today = new Date("2026-12-11T20:00:00Z");
    expect(groupSlotsByAlgiersDay(slots, window, today).map((g) => g.label)).toEqual(["Tomorrow", "Sun 13 Dec"]);
  });

  describe("bookingSentRoutes", () => {
    const flow = ["ChoosePitch", "ChooseGameOption", "ChooseSlot", "BookingReview"].map((name) => ({ name }));
    const playHome = { name: "PlayHome" };
    const challengePage = (challengeId: string) => ({ name: "ChallengeDetail", params: { challengeId } });
    it("returns to the challenge page the flow started from", () => {
      expect(bookingSentRoutes([playHome, challengePage("c1"), ...flow], "c1")).toEqual([playHome, challengePage("c1")]);
    });
    it("ends on the challenge page when Home opened the flow", () => {
      expect(bookingSentRoutes([playHome, ...flow], "c1")).toEqual([playHome, challengePage("c1")]);
    });
    it("ends on the challenge page when the flow is the whole stack", () => {
      expect(bookingSentRoutes(flow, "c1")).toEqual([challengePage("c1")]);
    });
  });

  // src/lib/format-pitch.test.ts
  it("names the indoor ground in full", () => {
    expect(formatPitchSurface("INDOOR_PARQUET")).toBe("Indoor parquet");
  });
  ```

  - `groupSlotsByAlgiersDay` gains a `now` parameter, defaulting to `new Date()`, for "Today" and "Tomorrow".
  - Keep the existing `presentBookingArea` and `recoverFromBookingError` tests.

- [ ] **Step 2: Run** `pnpm --filter @footconnect/mobile test src/lib/booking-flow.test.ts src/lib/format-pitch.test.ts`. **Expected:** FAIL.
- [ ] **Step 3: Implement** the helpers.
- [ ] **Step 4: Run** the tests again. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(mobile): the Booking flow's rules for fit, order and return [15.5]`.

### Task 20: The three steps and the review sheet

**Files:**

- CLI: `ui:add progress radio-group`, then `ui:fonts`.
- Create: `src/screens/{ChooseGameOptionScreen,ChooseSlotScreen,BookingReviewScreen}.tsx`.
- Create: `src/components/booking/{StepHeader,PitchChoiceCard,GameOptionRow,SlotChip}.tsx` and `src/components/booking/index.ts`.
- Modify: `src/screens/ChoosePitchScreen.tsx` (step 1 only), `src/navigation.ts` and `App.tsx`.
- Modify: `src/lib/booking-flow.ts` and `src/lib/booking-flow.test.ts`. Once Step 1 no longer imports `selectableGameOptions`, delete the function, its `describe` block and its import in the test (Task 19 left them).
- Modify: `src/lib/challenge-flows.test.ts`. In "verifies all required fields are present and properly formatted", drop the approximate-area case: the `formatApproximateArea` import, the `approxArea` value and its `"~36.75, 3.06"` assertion. The radius assertion stays.
- Modify: `src/lib/query-keys.ts`, which gains the keys below.
- Remove: `src/components/pitch/{PitchCard,PitchSlotCard,PitchDetailModal}.tsx` and `src/components/pitch/index.ts`, which only re-exports them. Then remove `src/lib/approximate-area.ts` with its test, once `challenge-flows.test.ts` no longer imports it.

**Interfaces:**

- Produces, in `PlayStackParamList`:

  ```ts
  ChoosePitch: { challengeId: string; challenge?: MatchChallengeDetail };
  ChooseGameOption: { challengeId: string; pitchId: string };
  ChooseSlot: { challengeId: string; pitchId: string; gameOptionId: string };
  BookingReview: { challengeId: string; pitchId: string; gameOptionId: string; slotStartAt: string };
  ```

  - Every step's header title is "Book a Pitch".
  - `BookingReview` uses `presentation: "formSheet"` with `sheetAllowedDetents: "fitToContents"`.
  - `ChoosePitch` keeps today's `MatchChallengeDetail`, which Step 1 reads. Without the param, as when Home opens the flow, it loads the challenge with `queryKeys.challenge(challengeId)` (Task 17), in place of today's `["challenge-detail", id]`.
- Produces, in `queryKeys`, today's literals with the request's parameters last (Task 8):

  ```ts
  pitchesForChallenge: (params: { format: MatchFormat; lat: number; lng: number; radiusKm: number }) => readonly unknown[]; // ["pitches-for-challenge", params]
  pitch: (id: string) => readonly ["pitch-detail", string]; // a Pitch with its Game Options
  pitchSlots: (pitchId: string, params: { from: string; to: string; gameOptionId: string }) => readonly unknown[]; // ["pitch-slots-for-challenge", pitchId, params]
  ```

- [ ] **Step 1: Add `StepHeader({ step, total: 3 })`.**
  - It shows "Step 2 of 3" with a `Progress` bar in three parts.
  - Steps keep their numbers: a skipped Game Option step jumps from 1 to 3.
- [ ] **Step 2: Build Step 1, the Pitch.**
  - Load each listed Pitch's Game Options (call 7), and order the cards with `orderPitches`.
  - **`PitchChoiceCard`** shows:
    - the first photo at 16:9, when there is one
    - the name and address, and the distance
    - the Supported Formats, and the ground from `formatPitchSurface`
    - "From 4,000 DZD"
  - A card without a fitting Game Option is disabled and shows its reason.
  - Choosing a Pitch opens Step 2, or Step 3 when `skipStep` is true.
- [ ] **Step 3: Build Step 2, the Game Option.**
  - A `RadioGroup` of `GameOptionRow`s that read "5v5 · 60 min · 4,000 DZD".
  - A row that's too long is disabled and shows its reason.
  - "Continue" sits in the footer.
- [ ] **Step 4: Build Step 3, the Slot.**
  - Slots are grouped by day as `SlotChip`s: 44 pt, three columns.
  - The selected chip has a lime ring and `accessibilityState={{ selected: true }}`.
  - "Review Booking" sits in the footer, disabled until a Slot is chosen.
- [ ] **Step 5: Build the review sheet.**
  - **Content:**
    - The title "Review your Booking".
    - Rows for Pitch, Slot, Game Option and Price, all taken from the Game Option and the Slot as the API returned them.
    - The text: "You pay at the Pitch. The Pitch Owner confirms or declines, and you get a notification."
  - **Buttons:**
    - The lime "Send Booking request", with `useIdempotencyKey`.
    - The ghost "Not now", which closes the sheet.
  - **On success:**
    - Invalidate `queryKeys.challenge(challengeId)`, `queryKeys.challengeBookings(challengeId)` and `queryKeys.actionQueue`.
    - Reset the stack to `bookingSentRoutes(state.routes, challengeId)`. The challenge page then shows "Waiting for the Pitch Owner" (call 6), whether the flow started there or on Home.
  - **On error:** `recoverFromBookingError` decides the message, shown in a destructive `Alert` inside the sheet.
- [ ] **Step 6: Check the flow.**
  - **As captain.a,** for El Biar Sporting: the 90-minute option is disabled for the 60-minute window.
  - Send the request only against the throwaway database.
  - Take the screenshots, then run the task verification. **Expected:** PASS.
- [ ] **Step 7: Commit and finish.** Commit with the subject `feat(mobile): Book a Pitch in three steps with a review sheet [15.5]`, then finish the slice.

---

## Part 7: Slice 15.6, the match page

### Task 21: The score opens at the scheduled end, with its deadline

**Files:**

- Modify: `packages/shared/src/match.ts` (`matchViewerActionsSchema`, around line 99) and `apps/api/src/modules/matches/matches.service.ts` (`toMatchDetail`, line 155).
- Test: `apps/api/src/modules/matches/matches.service.test.ts`.

**Interfaces:**

- Produces:
  - `viewerActions.resultDeadline: string | null`. While the match can take a score, it's the consensus window's `closesAt`, otherwise `endAt` plus `MATCH_RESULT_SUBMISSION_WINDOW_HOURS`. Otherwise it's `null`.
  - **`canSubmitResult`** follows the submit rule (`matches.service.ts:1003-1030`):
    - the scheduled end has passed
    - the status is `SCHEDULED`, `AWAITING_RESULTS` or `CONSENSUS_PENDING`
    - a consensus window, if there is one, is `OPEN` and not yet closed
    - and the viewer is a Captain or an Admin, as today
  - `canDispute` doesn't change (call 11).

- [ ] **Step 1: Write the failing tests.**
  - `detailAt(now, overrides?)` builds a `MatchWithDetail` from scratch, because the file has no match-detail fixture to copy:
    - a `SCHEDULED` match from 18:00 to 19:00 UTC on 12 December, with the viewer as the home Captain and no Admin role
    - what `toMatchDetail` reads: both Teams with a rating, both Captains, the Pitch Owner, the Booking with its Pitch (with `lat` and `lng`, from Task 11), no participants, and `consensusWindow: null` unless `overrides` sets one
  - It calls `toMatchDetail` with `new Date(now)`.

  ```ts
  describe("toMatchDetail score actions", () => {
    it("opens the score at the scheduled end, not at kick-off", () => {
      expect(detailAt("2026-12-12T18:30:00Z").viewerActions.canSubmitResult).toBe(false);
      expect(detailAt("2026-12-12T19:00:00Z").viewerActions.canSubmitResult).toBe(true);
    });
    it("sends the score deadline", () => {
      expect(detailAt("2026-12-12T19:00:00Z").viewerActions.resultDeadline).toBe("2026-12-14T19:00:00.000Z");
    });
    it("closes the score with the consensus window", () => {
      const closed = detailAt("2026-12-13T19:00:00Z", {
        status: "CONSENSUS_PENDING",
        consensusWindow: { status: "OPEN", closesAt: new Date("2026-12-13T18:00:00Z") },
      });
      expect(closed.viewerActions.canSubmitResult).toBe(false);
    });
    it("sends no score deadline once the match is verified", () => {
      expect(detailAt("2026-12-13T19:00:00Z", { status: "VERIFIED" }).viewerActions.resultDeadline).toBeNull();
    });
  });
  ```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/api test src/modules/matches/matches.service.test.ts`. **Expected:** FAIL.
- [ ] **Step 3: Implement.**
  - Edit `matchViewerActionsSchema` first, then run `pnpm --filter @footconnect/shared build`, so the API sees `resultDeadline` (Global Constraints).
  - Then `toMatchDetail`. If the queries behind it don't load the consensus window, add it to their `include`.
- [ ] **Step 4: Run** the tests again, then the API checks from Global Constraints. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `fix(api): the score opens at the scheduled end, and the match sends its deadline [15.6]`.

### Task 22: The match page's rules

**Files:**

- Create: `src/lib/match-page.ts`, `src/lib/match-results.ts` and `src/lib/match-forms.ts`, each with a test next to it.

**Interfaces:**

- Consumes:
  - From `@footconnect/shared`: `MatchDetail`, `MatchResultViewerState` and `BookingDetailDto`. If a type has another name in `packages/shared/src/match.ts`, use that name.
  - `formatWhen` (Task 7), `StatusKind` (Task 8) and `FormCheck` (Task 5).
  - `viewerActions.resultDeadline` (Task 21).
- Produces:

  ```ts
  // match-page.ts
  export type MatchPageState =
    | "upcoming" | "playing" | "score-due" | "waiting" | "majority" | "verified" | "disputed" | "cancelled" | "no-show";
  export interface MatchPageView {
    state: MatchPageState;
    status: { kind: StatusKind; label: string };
    line: string;
    primary?: { label: string; action: "lineup" | "score" | "dispute" | "challenge" };
  }
  export function presentMatchPage(input: {
    match: MatchDetail;
    result: MatchResultViewerState | null;
    viewerSide: "home" | "away" | null;
    ratingEntry?: { ratingChange: number; ratingAfter: number } | null;
    booking?: Pick<BookingDetailDto, "cancelledAt" | "cancelledByUserId" | "cancellationReason"> | null; // getBooking(match.bookingId)
    now: Date;
  }): MatchPageView;
  export function matchStatusWords(status: MatchDetail["status"]): { kind: StatusKind; label: string };

  // match-results.ts
  export function pastMatchWords(
    entry: {
      actualScore: number | string; // as RatingHistoryEntry has it; read with Number(actualScore)
      ratingChange: number;
      ratingAfter: number;
      match?: { homeScore?: number | null; awayScore?: number | null };
    },
    viewerSide: "home" | "away",
  ): { score?: string; result: "W" | "D" | "L"; resultLabel: string; elo: string };

  // match-forms.ts
  export function checkScore(v: { home: number; away: number }): FormCheck<{ homeScore: number; awayScore: number }>;
  export function checkDispute(reason: string): FormCheck<{ reason: string }>; // the app's one reason check; Task 28 uses it too
  ```

- The states, from the brief's table:

  | State       | When                                                                                | Status                        | Line                                                                                                 | Primary                              |
  | ----------- | ----------------------------------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------ |
  | `upcoming`  | `SCHEDULED`, before kick-off                                                        | confirmed, "Confirmed"        | "Kick-off {when}"                                                                                    | "Set lineup", when `canSubmitLineup` |
  | `playing`   | `SCHEDULED`, between kick-off and the scheduled end                                 | confirmed, "Playing now"      | "Playing now, until {HH:mm}"                                                                         | none                                 |
  | `score-due` | `canSubmitResult`, the viewer's side hasn't submitted, and `now` < `resultDeadline` | score-due, "Score due"        | "Submit the score by {when}"                                                                         | "Submit the score"                   |
  | `waiting`   | the viewer's side submitted, or anything else before a result                       | waiting, "Waiting for scores" | "You submitted 2–1. Waiting for 2 more scores.", or "Deadline passed · {when}", Task 7's passed form | none                                 |
  | `majority`  | an `OPEN` window whose `dissentingRole` is the viewer's side                        | disputed, "Others agreed"     | "The others agreed on 2–1. You can dispute until {when}."                                            | "Dispute" (outline)                  |
  | `verified`  | `VERIFIED`                                                                          | verified, "Verified"          | "Win · 2–1 · +12 Elo, now 1023"                                                                      | none                                 |
  | `disputed`  | `DISPUTED`                                                                          | disputed, "Disputed"          | "An Admin is reviewing this result."                                                                 | none                                 |
  | `cancelled` | `CANCELLED`                                                                         | closed, "Cancelled"           | "Cancelled by {who} · {when}", from the Booking's cancellation fields                                | "Open the challenge" (call 12)       |
  | `no-show`   | `NO_SHOW`                                                                           | closed, "No-show"             | "Recorded as a no-show."                                                                             | none                                 |
  - The match page gives scores home–away, the header's order, with an en dash.
  - `pastMatchWords` gives them from the viewer's side, so an away loss reads "1–3".
  - The others' scores stay hidden until the window closes.
  - Every `{when}` is `formatWhen`, so it has its relative day ("Today, 20:00", "Tomorrow, 19:00").
  - **The cancelled line:**
    - `{who}` is a Team's name when the Booking's `cancelledByUserId` is that Team's Captain (`homeCaptainId` or `awayCaptainId`), otherwise "the Pitch Owner".
    - `{when}` is `formatWhen(cancelledAt, now)`. When the Booking has a `cancellationReason`, it follows after " · ".
    - Until the Booking loads, the line reads "Cancelled".
  - `checkDispute` is the app's one reason check: trimmed, "Say what happened." when empty, at most 500 characters. Task 28's Booking outcome dispute uses it too.

- [ ] **Step 1: Write the failing tests.**
  - `match(overrides)` builds the 18:00–19:00 UTC match on 12 December between Atlas Hydra FC (home, the viewer's side) and Casbah United, with `viewerActions.resultDeadline` `2026-12-14T19:00:00Z`. Casbah United's Captain, the match's `awayCaptainId`, is `casbahCaptainId`.
  - `result(overrides)` builds a `MatchResultViewerState` with nothing submitted.
  - `at(iso)` is `new Date(iso)`.

  ```ts
  describe("presentMatchPage", () => {
    it("offers Set lineup before kick-off", () => {
      expect(presentMatchPage({ match: match({ viewerActions: { canSubmitLineup: true } }), result: null, viewerSide: "home", now: at("2026-12-11T20:00:00Z") }))
        .toMatchObject({ state: "upcoming", line: "Kick-off Tomorrow, 19:00", primary: { label: "Set lineup", action: "lineup" } });
    });
    it("says Playing now until the scheduled end, with no action", () => {
      expect(presentMatchPage({ match: match(), result: null, viewerSide: "home", now: at("2026-12-12T18:30:00Z") }))
        .toEqual({ state: "playing", status: { kind: "confirmed", label: "Playing now" }, line: "Playing now, until 20:00" });
    });
    it("offers the score after the scheduled end", () => {
      expect(presentMatchPage({ match: match({ viewerActions: { canSubmitResult: true } }), result: result(), viewerSide: "home", now: at("2026-12-12T19:05:00Z") }))
        .toMatchObject({ state: "score-due", line: "Submit the score by Mon 14 Dec, 20:00", primary: { label: "Submit the score", action: "score" } });
    });
    it("stops offering the score once the deadline passes", () => {
      const view = presentMatchPage({ match: match({ viewerActions: { canSubmitResult: true } }), result: result(), viewerSide: "home", now: at("2026-12-14T19:00:00Z") });
      expect(view.primary).toBeUndefined();
      expect(view.line).toBe("Deadline passed · Today, 20:00");
    });
    it("keeps the others' scores hidden after the viewer submits", () => {
      expect(presentMatchPage({
        match: match({ status: "AWAITING_RESULTS" }),
        result: result({ hasViewerSubmitted: true, submittedRoleCount: 1, mySubmission: { homeScore: 2, awayScore: 1 } }),
        viewerSide: "home", now: at("2026-12-12T20:00:00Z"),
      }).line).toBe("You submitted 2–1. Waiting for 2 more scores.");
    });
    it("offers Dispute to the Team that dissented", () => {
      expect(presentMatchPage({
        match: match({ status: "CONSENSUS_PENDING" }),
        result: result({ consensusWindow: { status: "OPEN", proposedHomeScore: 2, proposedAwayScore: 1, dissentingRole: "HOME_CAPTAIN", closesAt: "2026-12-13T18:00:00Z" } }),
        viewerSide: "home", now: at("2026-12-12T20:00:00Z"),
      })).toMatchObject({
        state: "majority",
        line: "The others agreed on 2–1. You can dispute until Tomorrow, 19:00.",
        primary: { label: "Dispute", action: "dispute" },
      });
    });
    it("gives the result from the viewer's side with the Elo change", () => {
      expect(presentMatchPage({
        match: match({ status: "VERIFIED" }), result: result({ result: { homeScore: 2, awayScore: 1 } }),
        viewerSide: "home", ratingEntry: { ratingChange: 12, ratingAfter: 1023 }, now: at("2026-12-13T10:00:00Z"),
      }).line).toBe("Win · 2–1 · +12 Elo, now 1023");
    });
    it("says an Admin is reviewing a disputed result", () => {
      expect(presentMatchPage({ match: match({ status: "DISPUTED" }), result: result(), viewerSide: "home", now: at("2026-12-13T10:00:00Z") }).line)
        .toBe("An Admin is reviewing this result.");
    });
    it("says who cancelled and when", () => {
      const cancelled = match({ status: "CANCELLED" });
      const now = at("2026-12-12T10:00:00Z");
      expect(presentMatchPage({
        match: cancelled, result: null, viewerSide: "home", now,
        booking: { cancelledAt: "2026-12-12T09:00:00Z", cancelledByUserId: casbahCaptainId },
      })).toMatchObject({
        state: "cancelled",
        line: "Cancelled by Casbah United · Today, 10:00",
        primary: { label: "Open the challenge", action: "challenge" },
      });
      expect(presentMatchPage({
        match: cancelled, result: null, viewerSide: "home", now,
        booking: { cancelledAt: "2026-12-12T09:00:00Z", cancelledByUserId: "owner-1", cancellationReason: "Floodlights are broken" },
      }).line).toBe("Cancelled by the Pitch Owner · Today, 10:00 · Floodlights are broken");
      expect(presentMatchPage({ match: cancelled, result: null, viewerSide: "home", now }).line).toBe("Cancelled");
    });
  });

  it("words a past match from the viewer's side", () => {
    expect(pastMatchWords({ actualScore: 0, ratingChange: -9, ratingAfter: 1002, match: { homeScore: 3, awayScore: 1 } }, "away"))
      .toEqual({ score: "1–3", result: "L", resultLabel: "Loss", elo: "−9 Elo to 1002" });
    expect(pastMatchWords({ actualScore: "1", ratingChange: 12, ratingAfter: 1023 }, "home"))
      .toEqual({ result: "W", resultLabel: "Win", elo: "+12 Elo to 1023" });
  });

  it("asks for a reason to dispute", () => {
    expect(checkDispute(" ")).toEqual({ ok: false, problems: [{ field: "reason", message: "Say what happened." }] });
    expect(checkDispute("x".repeat(501))).toEqual({ ok: false, problems: [{ field: "reason", message: "Use 500 characters or fewer." }] });
  });

  it("keeps scores between 0 and 99", () => {
    expect(checkScore({ home: 100, away: 0 })).toEqual({ ok: false, problems: [{ field: "home", message: "Enter 0 to 99." }] });
  });
  ```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/mobile test src/lib/match-page.test.ts src/lib/match-results.test.ts src/lib/match-forms.test.ts`. **Expected:** FAIL.
- [ ] **Step 3: Implement** the three helpers.
- [ ] **Step 4: Run** the tests again. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(mobile): the match page's states, and the score and dispute checks [15.6]`.

### Task 23: The match page and its sheets

**Files:**

- CLI: `ui:add collapsible`, then `ui:fonts`.
- Create: `src/screens/SubmitScoreScreen.tsx` and `src/screens/DisputeScoreScreen.tsx`.
- Create: `src/components/match/{MatchHeader,ScoreStepper,MatchTimeline,LineupRows}.tsx`, and `src/components/match/index.ts`, which exports them. The folder has no barrel today.
- Modify: `src/screens/MatchDetailScreen.tsx`, `src/navigation.ts` and `App.tsx`.
- Modify: `src/lib/query-keys.ts`, which gains `matchResult(id)` (`["match-result-status", id]`), `matchLineups(id)` (`["match-lineups", id]`) and `booking(id)` (`["booking", id]`).
- Remove: `src/components/match/MatchResultSection.tsx`.

**Interfaces:**

- Produces:
  - In `PlayStackParamList`: `SubmitScore: { matchId: string }` and `DisputeScore: { matchId: string }`.
    - Both use `presentation: "formSheet"` with `sheetAllowedDetents: "fitToContents"`.
    - Their titles are "Submit the score" and "Dispute the score".
  - `ScoreStepper({ team, value, onChange })`:
    - It steps from 0 to 99, with "Decrease" and "Increase" buttons of at least 44 pt.
    - The value is in tabular figures.
    - Its accessibility role is `adjustable`, with the label "{team} score".

- [ ] **Step 1: Build the match page,** in reading order:
  1. **`MatchHeader`:**
     - the status from `presentMatchPage`
     - "Atlas Hydra FC v Casbah United", and `formatWhenRange`
     - the Pitch with its address, and "Directions", which opens `mapsUrl` at the Pitch's position as on Home: `{ label: pitch.name, lat: pitch.latitude, lng: pitch.longitude, address: pitch.address }` (Task 11)
     - "5v5 · 60 min · 4,000 DZD, paid at the Pitch"
  2. **The state's line,** and its primary action when there is one:
     - **lineup:** today's lineup editor
     - **score:** `SubmitScore`
     - **dispute:** `DisputeScore`
     - **challenge:** the challenge page
  3. **Collapsible sections:**
     - **Lineup:** `LineupRows`, where "No matches yet" replaces "0 apps".
     - **Booking:** the Pitch, the Slot, the price and its payment.
     - **Timeline:** `MatchTimeline` with requested, confirmed, kick-off, scores and verified. Requested and confirmed come from `getBooking(match.bookingId)`, under `queryKeys.booking(match.bookingId)`.
  - The same Booking goes to `presentMatchPage` as `booking`, so a cancelled match says who cancelled and when (Task 22).
  - "FootConnect cards", "FC BASE", "V1" and the raw enum labels go.
- [ ] **Step 2: Build the sheets:**
  - **Submit the score:**
    - One `ScoreStepper` per Team, then the lime "Submit the score".
    - It uses `checkScore` and `useIdempotencyKey`.
    - Then it invalidates `queryKeys.match(matchId)`, `queryKeys.matchResult(matchId)` and `queryKeys.actionQueue`, and closes.
  - **Dispute the score:**
    - The agreed score at the top.
    - "What happened?" in a `Textarea`, checked by `checkDispute`.
    - The lime "Dispute the score".
- [ ] **Step 3: Check the page.**
  - Take screenshots of two matches: the one against Casbah United before kick-off, and the one against Ben Aknoun Tigers with its score due.
  - Run the task verification. **Expected:** PASS.
- [ ] **Step 4: Commit** with the subject `feat(mobile): the match page follows the match's state, with score and dispute sheets [15.6]`.

### Task 24: Matches with results

**Files:**

- Modify: `src/screens/UpcomingMatchesScreen.tsx`.

**Interfaces:**

- Consumes: `matchStatusWords` and `pastMatchWords` (Task 22), and `queryKeys.myMatches(state, { pageSize: 50 })` and `queryKeys.teamRatingHistory(teamId, { pageSize: 50 })`. The parameters keep Matches' 50 rows apart from Home's pages (Task 8).

- [ ] **Step 1: Build the list.**
  - **The header** stays "Matches", with `Tabs` for Upcoming and Past.
  - **Upcoming rows:**
    - The title is "{home} v {away}".
    - The meta is `formatWhenRange` and the Pitch.
    - The status is `matchStatusWords`.
  - **Past rows:**
    - The title is the opponent's name.
    - The meta is the day, the score with its result ("W 2–1") and the Elo change.
    - The data comes from the viewer's Teams' rating history (`getTeamRatingHistory`, page size 50), joined on `matchId`.
    - Each entry goes to `pastMatchWords` as the API returns it. The helper reads `actualScore` with `Number`, and its `match` may be absent.
    - A past match without a history entry shows its status instead.
- [ ] **Step 2: Check the list.** Take the screenshots, then run the task verification. **Expected:** PASS.
- [ ] **Step 3: Commit and finish.** Commit with the subject `feat(mobile): Matches show each past score, result and Elo change [15.6]`, then finish the slice.

---

## Part 8: Slice 15.7, Teams, leaderboard, Notifications and Profile

Every screen still on `components/legacy` moves to the kit in this slice. Find them with `grep -rln "components/legacy" apps/mobile/src apps/mobile/App.tsx`.

### Task 25: Notifications

**Files:**

- Modify: `src/lib/notification-center.ts` and its test, `src/components/notifications/NotificationRow.tsx`, and the Notifications screen in `src/screens/`.
- Modify: `src/lib/query-keys.ts`, which gains `notifications: readonly ["notifications"]`, the prefix "Mark all as read" invalidates (the list and the badge), and `notificationsList: readonly ["notifications", "list"]`.

**Interfaces:**

- Produces:
  - `groupByDay<T extends { createdAt: string }>(items: readonly T[], now: Date): { title: "Today" | "Yesterday" | "Earlier"; items: T[] }[]`. It uses Algiers days, and leaves out empty groups.
  - `export type NotificationIconName = "swords" | "calendar" | "calendar-clock" | "shield-check" | "trending-up" | "users" | "bell";`, declared in `notification-center.ts`. `NotificationMeta.icon` takes it, and the file drops `import type { IconName } from "../components/legacy"`, so nothing in `src/lib/` imports the old kit.
  - `getNotificationMeta(type)` returns a lucide icon name per kind, with no colour:
    - challenge `swords`
    - Booking `calendar`
    - match `calendar-clock`
    - outcome `shield-check`
    - rating `trending-up`
    - Team `users`
    - anything else `bell`

- [ ] **Step 1: Write the failing tests:**

  ```ts
  it("groups notifications by Algiers day", () => {
    const now = new Date("2026-12-11T23:30:00Z"); // Sat 00:30 in Algiers
    const groups = groupByDay([n("2026-12-11T23:10:00Z"), n("2026-12-11T20:00:00Z"), n("2026-12-09T10:00:00Z")], now);
    expect(groups.map((g) => [g.title, g.items.length])).toEqual([["Today", 1], ["Yesterday", 1], ["Earlier", 1]]);
  });
  it("gives each kind its own icon", () => {
    expect(getNotificationMeta("CHALLENGE_RECEIVED").icon).toBe("swords");
    expect(getNotificationMeta("BOOKING_CONFIRMED").icon).toBe("calendar");
    expect(getNotificationMeta("SOMETHING_NEW").icon).toBe("bell");
  });
  ```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/mobile test src/lib/notification-center.test.ts`. **Expected:** FAIL.
- [ ] **Step 3: Implement the helpers and the screen.**
  - **Title:** a `LargeTitle` "Notifications", with "Mark all as read" as its action.
  - **Groups:** Today, Yesterday and Earlier.
  - **Each row is one pressable.** It opens its deep link and marks the notification read.
  - **An unread row** has a dot, a semibold title, and an accessible name that starts "Unread".
  - The nested button and the coloured borders go.
- [ ] **Step 4: Run** the tests again, then the task verification. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(mobile): Notifications grouped by day, one tap per row [15.7]`.

### Task 26: The leaderboard

**Files:**

- Create: `src/lib/leaderboard-view.ts` and its test.
- Modify: `src/screens/LeaderboardScreen.tsx`.

**Interfaces:**

- Produces:

  ```ts
  export function leaderboardView<E extends { team: { id: string } }>(
    entries: readonly E[],
    viewerTeamIds: ReadonlySet<string>,
    viewerRating: { matchesPlayed: number } | null, // the active Team's `competitive` summary, or null without a Team
  ): { rows: (E & { isViewer: boolean })[]; viewerIndex: number | null; viewerUnranked: boolean };
  ```

  - `viewerUnranked` comes from the viewer's Team rating, not from the list: it's true when `viewerRating.matchesPlayed` is 0.
  - The active Team is the one Home uses (Task 13), and `viewerRating` is its `competitive` summary from `getMyTeams`.
  - A ranked Team missing from the list sits below the first 100 rows. It's never called Unranked.

- [ ] **Step 1: Write the failing tests:**

  ```ts
  it("marks the viewer's Team", () => {
    const view = leaderboardView([entry("a"), entry("b"), entry("c")], new Set(["b"]), { matchesPlayed: 4 });
    expect(view.rows.map((r) => r.isViewer)).toEqual([false, true, false]);
    expect(view.viewerIndex).toBe(1);
  });
  it("notes when the viewer's Team isn't ranked yet", () => {
    expect(leaderboardView([entry("a")], new Set(["z"]), { matchesPlayed: 0 })).toMatchObject({ viewerIndex: null, viewerUnranked: true });
  });
  it("never calls a ranked Team below the list Unranked", () => {
    expect(leaderboardView([entry("a")], new Set(["z"]), { matchesPlayed: 12 })).toMatchObject({ viewerIndex: null, viewerUnranked: false });
  });
  ```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/mobile test src/lib/leaderboard-view.test.ts`. **Expected:** FAIL.
- [ ] **Step 3: Implement the helper and the screen.**
  - **Data:** `getLeaderboard` with `pageSize: 100`, under `queryKeys.leaderboard("algiers", { pageSize: 100 })`, apart from Home's 50 rows (Task 8). "Algiers" sits as plain text under the title.
  - **Rows:**
    - Each has its rank, the Team's name (wrapping), its Elo and its W-D-L record.
    - The viewer's row is marked with a lime ring and "Your Team" in its accessible name.
  - **When the viewer's row is off screen** (`onViewableItemsChanged`), a copy is pinned at the bottom.
  - **When `viewerUnranked`,** the pinned row reads "{Team} · Unranked · No verified match yet".
  - **When the viewer's Team is ranked but outside the first 100 rows,** the pinned row shows its name, its Elo and its W-D-L record from `competitive`, with no rank number.
  - The icon is `medal`.
- [ ] **Step 4: Run** the tests again, then the task verification. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(mobile): the leaderboard marks your Team and explains Unranked [15.7]`.

### Task 27: Teams

**Files:**

- CLI: `ui:add checkbox`, then `ui:fonts`.
- Create: `src/lib/team-forms.ts` and its test.
- Modify: `src/screens/{TeamsListScreen,TeamDetailScreen,CreateTeamScreen,InvitationsScreen}.tsx` and `src/components/team/{FormationBoard,LineupEditor,TeamSkeletons}.tsx`.
- Modify: `src/lib/query-keys.ts`, which gains `teamLineups: (teamId: string) => readonly ["teamLineups", string]` for the lineup editor. The Team page reads `queryKeys.team(teamId)` (Task 16), and, where it reads its rating history, `queryKeys.teamRatingHistory(teamId, { pageSize: 20 })`, today's page size.

**Interfaces:**

- Produces:

  ```ts
  export function checkTeamName(name: string): FormCheck<{ name: string }>;
  export function checkInvite(email: string): FormCheck<{ email: string }>;
  ```

- [ ] **Step 1: Write the failing tests:**

  ```ts
  it("checks a Team name", () => {
    expect(checkTeamName(" ")).toEqual({ ok: false, problems: [{ field: "name", message: "Enter a Team name." }] });
    expect(checkTeamName("A")).toEqual({ ok: false, problems: [{ field: "name", message: "Use at least 2 characters." }] });
    expect(checkTeamName("x".repeat(51))).toEqual({ ok: false, problems: [{ field: "name", message: "Use 50 characters or fewer." }] });
  });
  it("checks an invitation's email", () => {
    expect(checkInvite("")).toEqual({ ok: false, problems: [{ field: "email", message: "Enter the Player's email address." }] });
  });
  ```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/mobile test src/lib/team-forms.test.ts`. **Expected:** FAIL.
- [ ] **Step 3: Implement the helper and the screens.**
  - **The Team page** leads with:
    - Elo or Unranked, and `reliabilityWords`
    - the next match
    - the roster, Captain first
    - the Captain's actions, grouped
  - The glow card goes.
  - **The lineup editor** says "Tap a position to choose a Player". A Player with no appearances reads "No matches yet".
  - **New Team and Settings** (invite, transfer the Captaincy, archive) use the form pattern. Leaving, removing a member and archiving use `AlertDialog`.
  - **Teams** links to the leaderboard (call 8).
- [ ] **Step 4: Run** the tests again, then the task verification. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(mobile): Teams on the kit, with the form pattern [15.7]`.

### Task 28: Profile and the Booking outcome

**Files:**

- Create: `src/lib/profile-form.ts` and its test.
- Modify: `src/screens/ProfileScreen.tsx`, `src/screens/OutcomeReviewScreen.tsx` and `src/components/profile/{ProfileChoiceField,ProfileLocationFields,ProfileSkeleton}.tsx`.
- Modify: `src/lib/query-keys.ts`, which gains `teamOutcome: (id: string) => readonly ["team-outcome", string]` for the Booking outcome and `me: (userId: string) => readonly ["me", string]` for the profile. The outcome's reliability reads `queryKeys.teamReliability(teamId)`, the key Home uses, in place of today's `["team-reliability", teamId]`.

**Interfaces:**

- Consumes: `displayNameProblem` from `auth-forms.ts` (Task 5), and `checkDispute` from `match-forms.ts` (Task 22).
- Produces:

  ```ts
  export function checkProfile(v: { displayName: string; bio: string }): FormCheck<UpdateProfileInput>;
  ```

  - `UpdateProfileInput` is the input type of `updateProfileSchema` (`packages/shared/src/user.ts`).
  - `checkProfile` takes its name problem from `displayNameProblem`, the one display-name check.
  - The Booking outcome's Dispute is checked by `checkDispute`, the one reason check. Its limit, 500, is also `outcomeTextSchema`'s.

- [ ] **Step 1: Write the failing tests:**

  ```ts
  it("checks the profile", () => {
    expect(checkProfile({ displayName: "", bio: "" })).toEqual({ ok: false, problems: [{ field: "displayName", message: "Enter your name." }] });
    expect(checkProfile({ displayName: "Yacine", bio: "x".repeat(501) })).toEqual({
      ok: false,
      problems: [{ field: "bio", message: "Use 500 characters or fewer." }],
    });
  });
  ```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/mobile test src/lib/profile-form.test.ts`. **Expected:** FAIL.
- [ ] **Step 3: Implement the helpers and the screens.**
  - **Profile:**
    - the identity block, and the player card without its holographic border
    - the form pattern, with `Checkbox` where a choice is yes or no
    - when the location is missing, the prompt "Add your area. Opponents are matched by distance."
    - "Sign out" behind an `AlertDialog`
  - **Booking outcome:** the outcome in words, "Accept" (lime), and "Dispute" with a reason, checked by `checkDispute` (Task 22).
- [ ] **Step 4: Run** the tests again, then the task verification. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(mobile): Profile and the Booking outcome on the kit [15.7]`.

### Task 29: Delete the old kit

**Files:**

- Remove: `src/components/legacy/`, `src/ui.ts`, and `expo-linear-gradient` from `apps/mobile/package.json`.
- Remove: the Archivo, Archivo Narrow and JetBrains Mono font packages, and their entries in `src/theme/fonts.ts`.
- Modify: `docs/design.md` (Player mobile app, the leaderboard line).

- [ ] **Step 1: Delete the files and remove the packages.** Then run `pnpm install`.
- [ ] **Step 2: Check that nothing uses the old kit.**
  - Run `grep -rnE 'components/legacy|\.\./legacy|from "(\./|\.\./)+ui"|LinearGradient|Archivo|JetBrainsMono|textTransform' apps/mobile/src apps/mobile/App.tsx`.
  - **Expected:** no match. Run it only after Step 1: before then, it matches the old kit's own files.
- [ ] **Step 3: Update `docs/design.md`.** The leaderboard line becomes: "one list of ranked Teams in Algiers, with the viewer's Team marked and Unranked Teams explained. _(design: spec #179)_".
- [ ] **Step 4: Run** `pnpm typecheck && pnpm lint && pnpm test` and `pnpm gate:client`. **Expected:** PASS.
- [ ] **Step 5: Commit and finish.**
  - Commit with the subject `refactor(mobile): delete the old kit, gradients and the unused fonts [15.7]`.
  - Finish the slice. The owner checks this slice on a phone.

---

## If the spike fails

Approach B keeps every screen design, task and test. Only the kit changes:

- **Tasks 3 and 4:**
  - Add the `@rn-primitives/*` packages each component needs, but not Uniwind, Tailwind, `components.json` or the two `ui:` scripts.
  - Write `src/components/ui/` by hand with `StyleSheet`, using the same file names, component names, variants and sizes as RNR's. Styles come from `@footconnect/ui` tokens through the `themeColorRoles()` mapping.
  - `theme-css.ts`, `global.css` and the `ui-fonts` test aren't needed.
- **Later tasks:** "`ui:add <names>`" becomes "write those components the same way". `className` styling becomes `style` built from the tokens.
- **ADR 0005** records B and the spike's results.

## Finishing a slice

1. **Checks:**
   - Run `pnpm typecheck && pnpm lint && pnpm test` and `pnpm gate:client`.
   - A slice that changes `apps/api` also runs `pnpm --filter @footconnect/api test:integration`, which needs Docker.
   - Report any failure with its output; never skip it.
2. **Screenshots:**
   - Take before and after screenshots of every screen the slice changes, at 390 × 844 on Expo web, against the throwaway database (Before you start, item 5).
   - Save them in `docs/design/mobile-revamp-2026-12/<slice>/before/` and `after/`, named `<screen>-390.png` (for example `15.3/after/home-captain-a-390.png`).
3. **Pull request:**
   - Open a PR into `dev` that names the slice issue (`Closes #<n>`) and shows the screenshots.
   - End the PR body with "🤖 Generated with [Claude Code](https://claude.com/claude-code)".
   - Commit and push only when the owner asks.
4. **File list:** list every file created, moved or deleted in the slice, with its full path (root `CLAUDE.md`).
