# Desktop revamp implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the desktop revamp described in the brief:

- the kick-off mark in every app
- an app shell built from shadcn components
- a Booking side panel
- a Today board with the day's numbers
- one form pattern across the dashboard

**Architecture:** Six slices, 14.1 to 14.6, each one PR from its own branch off `dev`.

- Every rule that decides what the owner sees lives in a pure helper in `apps/desktop/src/lib/`, with a Vitest test next to it.
- Components compose shadcn primitives added with the CLI.
- Each task updates the end-to-end tests that read the copy it changes.

**Tech Stack:**

- Tauri 2.13, Vite 8 and React 19.2.
- TanStack Router 1.170 and TanStack Query 5.
- Tailwind 4.3, and the shadcn CLI 4 (`base-vega` on Base UI 1.9).
- lucide-react.
- Vitest 5, and Playwright over CDP for the e2e suite.

**Spec:** `docs/design/desktop-revamp-2026-12.md` (the brief), issue #165. Slices: [14.1] #166, [14.2] #167, [14.3] #168, [14.4] #169, [14.5] #170, [14.6] #171.

## Global Constraints

- **shadcn:** add components only with `pnpm dlx shadcn@latest add <names>`, run from `apps/desktop`. Never edit `src/components/ui/*` or what the CLI writes to `src/hooks/`; compose them in `src/components/<feature>/`. If the CLI asks to overwrite an existing file, answer no.
- **Design values** come only from token variables: `packages/ui/src/tokens.ts`, then `src/lib/themeVars.ts`, then `src/index.css`. No hex value in a component. Tailwind's default palette is off.
- **App rules:**
  - API calls only through `src/lib/api.ts`.
  - Query keys only from `src/lib/queryKeys.ts`.
  - Typed links only (`<Link to="/pitches/$id" params=…>`).
  - Never edit `src/routeTree.gen.ts`.
- **Glossary:** use Team, Booking, Game Option, Pitch Owner, Organizer, Captain, Format, Operating Hours, Closure, Buffer, Lead Time. Never Squad, reservation, "arena", "availability rules", per hour or per slot; `src/lib/glossaryWording.test.ts` enforces some of these.
- **Copy:**
  - Sentence case.
  - No ALL CAPS, `→`, emoji, raw enum names or `·` separators.
  - Optional fields say "Optional"; required fields have no `*`.
  - These rules cover what a task writes or rewrites. The bodies the brief leaves out of scope keep their copy until a later spec: the Requests list, Schedule, the Pitches list, the Pitch page's other tabs, the match page and the Admin pages.
- **Targets:** controls are at least 32 px high in dense areas (board blocks, table rows, toggle groups) and 36 px elsewhere.
- **End-to-end selectors:** find an inline form error by its text (`getByText`). The generated `FieldError` renders `role="alert"`, so a form with two errors has two alerts and `getByRole("alert")` fails Playwright's strict mode.
- **Type:** `font-sans` (Inter) for the UI. `font-heading` (Barlow Condensed) only for h1s and the wordmark. `tabular-nums` for times and money. `font-mono` only for values the owner copies.
- **Deadlines:** a deadline shown on screen is always an API field (`ownerResponseDeadline`, the queue's `deadline`), never computed from a rule.
- **Motion:** no looping animation except shadcn `Skeleton` while loading. Transitions turn off under `prefers-reduced-motion`.
- **Verification after each task:** `pnpm --filter @footconnect/desktop typecheck && pnpm --filter @footconnect/desktop lint && pnpm --filter @footconnect/desktop test && pnpm --filter @footconnect/desktop build`. Slice 14.1 runs `pnpm gate:client` instead.
- **Commits:** end every commit message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Subjects follow the repo: `feat(desktop): … [14.n]`.

## Review Focus

These five inputs are the likeliest to hurt an owner. The brief implies each one but doesn't spell it out, and each has a test in the task named:

1. **A Booking that runs past midnight, or outside the board's hours.** It shows, clamped to the board, and nothing breaks. Test: Task 10, "clamps a Booking that runs past midnight to the end of the board".
2. **A Pitch with no Operating Hours today,** such as a new Pitch. Its lane is shaded closed and still shows any Booking. Test: Task 10, "shades the whole lane when a Pitch has no Operating Hours today but still shows its Bookings".
3. **The response deadline passing while the panel is open.** Confirm and Decline go away, and the panel says the request expired. Test: Task 7, "stops offering Confirm and Decline once the response deadline passes".
4. **A map position pasted in any of the forms Google Maps copies,** or an impossible one. It is read, or the error explains it. Test: Task 16, "reads the map position in the forms Google Maps copies" and "explains an impossible position".
5. **Two Game Options with the same Format and length.** The form refuses them before the API answers 409. Tests: Task 16, "refuses two Game Options with the same Format and length", and "suggests an unused Format and length for a new row".

## Before you start

1. The owner approves the brief and answers its four "Decisions needed". Logo A or B gates 14.1, the brand folder gates 14.1, the temporary password gates Task 15, and Today's layout gates 14.4.
2. With the owner's OK, open a spec issue, "Spec 14: Desktop revamp", built from the brief. Then open the slice issues `[14.1]` to `[14.6]`. Add the spec's row to the table in both root `CLAUDE.md` and `AGENTS.md`.
3. Create one branch per slice from `dev`: `feat/desktop-14-1-kickoff-mark`, `feat/desktop-14-2-shell`, `feat/desktop-14-3-booking-panel`, `feat/desktop-14-4-today`, `feat/desktop-14-5-forms`, `feat/desktop-14-6-remaining-forms`.

## File map

Paths are relative to `apps/desktop/` unless they start with `apps/` or `packages/`.

| Slice | New modules                                                                                                                                                                                        | Removed                                                                                               |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 14.1  | `packages/ui/brand/*.svg`, `packages/ui/brand/README.md`                                                                                                                                           | `apps/mobile/assets/android-icon-background.png`                                                      |
| 14.2  | `src/lib/useNow.ts`, `src/lib/commandItems.ts`, `src/components/brand/LogoLockup.tsx`, `src/components/layout/{AppSidebar,AccountMenu,AlgiersClock,CommandMenu}.tsx`                               | `src/components/layout/{OwnerNavigation,HeaderBar}.tsx`, `src/components/pitches/PitchBreadcrumb.tsx` |
| 14.3  | `src/components/bookings/{BookingSheet,BookingSheetHeader,BookingTeams,BookingPaymentToggle,BookingOutcomeForm,BookingReasonForm,BookingScoreForm}.tsx`                                            | `src/components/bookings/{BookingDetailModal,BookingOutcomeSection,BookingStatusBanners}.tsx`         |
| 14.4  | `src/lib/todaySummary.ts`, `src/lib/todayBoard.ts`, `src/components/today/{TodayNumbers,PitchBoard,BoardBlockButton,TodayList,NeedsActionPanel}.tsx`                                               | `src/components/today/{TodayTimeline,NeedsActionStrip}.tsx`                                           |
| 14.5  | `src/lib/formProblems.ts`, `src/lib/auth/signInForm.ts`, `src/lib/apiStatus.ts`, `src/components/forms/{FormErrorSummary,DiscardChangesDialog}.tsx`, `src/components/pitches/PitchPreviewCard.tsx` | none                                                                                                  |
| 14.6  | none                                                                                                                                                                                               | `src/components/pitches/{FormBanner.tsx,pitchFieldStyles.ts,useSaveMessage.ts}`                       |

Delete a file only when `grep -rn "<FileName>" apps/desktop/src` finds no other importer. If one remains, it goes in the next slice that touches that importer.

---

## Part 1: Slice 14.1, the kick-off mark

### Task 1: Brand sources and vector marks

**Files:**

- Create: `packages/ui/brand/kickoff-mark.svg`, `packages/ui/brand/kickoff-mark-ink.svg`, `packages/ui/brand/kickoff-mark-lines.svg`, `packages/ui/brand/app-icon.svg`, `packages/ui/brand/android-foreground.svg`, `packages/ui/brand/README.md`
- Replace: `apps/desktop/public/logo-mark.svg`, `apps/landing/public/logo-mark.svg`
- Modify: `apps/mobile/src/components/ui/Logo.tsx`

**Interfaces:**

- Produces: the five SVG masters that Task 2 renders. `Logo({ size = 64, mono = false })` keeps its signature.

The geometry uses a 64-unit grid, with ink `#0A0F0A` and lime `#C3F400`. Every file draws the same three marks:

- the halfway line: `<path d="M32 0v13.5M32 50.5V64" stroke-width="7"/>`
- the centre circle: `<circle cx="32" cy="32" r="15" fill="none" stroke-width="7"/>`
- the ball: `<circle cx="32" cy="32" r="5.5"/>`

| File                     | viewBox         | Tile                     | Lines and ball                                     |
| ------------------------ | --------------- | ------------------------ | -------------------------------------------------- |
| `kickoff-mark.svg`       | `0 0 64 64`     | 64 square, `rx` 16, lime | ink                                                |
| `kickoff-mark-ink.svg`   | `0 0 64 64`     | 64 square, `rx` 16, ink  | lime                                               |
| `kickoff-mark-lines.svg` | `0 0 64 64`     | none                     | ink                                                |
| `app-icon.svg`           | `0 0 64 64`     | 64 square, no `rx`, lime | ink                                                |
| `android-foreground.svg` | `-16 -16 96 96` | none                     | ink; the halfway line is `M32 -16V13.5M32 50.5V80` |

- [ ] **Step 1:** Write the five masters with the values in the table. Don't use `<defs>`, gradients or filters. The two web copies (Step 2) add `role="img" aria-label="FootConnect"`.
- [ ] **Step 2:** Copy `kickoff-mark.svg` over `apps/desktop/public/logo-mark.svg` and `apps/landing/public/logo-mark.svg`.
- [ ] **Step 3:** In `Logo.tsx`:
  - Replace `GRADIENT_MARK` with the `kickoff-mark.svg` markup, named `KICKOFF_MARK`.
  - Replace `MONO_MARK` with the lines-only markup in lime, named `KICKOFF_MARK_MONO`.
- [ ] **Step 4:** Write `packages/ui/brand/README.md`: a table of each master, the app files made from it, their pixel sizes and the command (from Task 2).
- [ ] **Step 5:** Render each master at the small sizes:

  ```bash
  pnpm --filter @footconnect/desktop exec tauri icon <absolute path to master> --output <scratch dir> --png 16 --png 24 --png 32 --png 48
  ```

  Open the four PNGs. **Expected:** at 16 px the ring stays open and the ball doesn't touch it.

- [ ] **Step 6:** Run `pnpm gate:client`. **Expected:** the desktop build, the landing build and the mobile typecheck all pass.
- [ ] **Step 7:** Commit with the subject `feat(brand): the kick-off mark replaces the FC tile and the football [14.1]`.

### Task 2: Raster icons, installer icons and share images

**Files:**

- Replace (render at 1024 px from the master named):
  - `apps/mobile/assets/icon.png`, from `app-icon.svg`
  - `apps/mobile/assets/android-icon-foreground.png`, from `android-foreground.svg`
  - `apps/mobile/assets/android-icon-monochrome.png`, from `android-foreground.svg`
  - `apps/mobile/assets/splash-icon.png`, from `kickoff-mark.svg`
- Replace: `apps/mobile/assets/favicon.png` (48 px, from `kickoff-mark.svg`)
- Delete: `apps/mobile/assets/android-icon-background.png`
- Modify: `apps/mobile/app.json`. In `android.adaptiveIcon`, replace `backgroundImage` with `"backgroundColor": "#C3F400"`.
- Replace: `apps/desktop/src-tauri/icons/32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.ico`, `icon.png`
- Replace: `apps/landing/public/share/home-en.jpg`, `home-fr.jpg`, `pitch-owners-en.jpg`, `pitch-owners-fr.jpg`
- Modify:
  - `apps/desktop/AGENTS.md`: the line "`icons/` from apps/mobile/assets/icon.png (`pnpm tauri icon`)" becomes "`icons/` from `packages/ui/brand/kickoff-mark.svg` (see `packages/ui/brand/README.md`)".
  - `packages/ui/brand/README.md`: the commands.

**Interfaces:**

- Consumes: Task 1's masters.

- [ ] **Step 1:** Render each mobile PNG. The output is `<scratch dir>/<n>x<n>.png`; copy it over the target file.

  ```bash
  pnpm --filter @footconnect/desktop exec tauri icon <absolute master path> --output <scratch dir> --png <n>
  ```

- [ ] **Step 2:** Make the desktop icons. Copy only the five files that `tauri.conf.json` lists, plus `icon.png`; leave the extra outputs (Windows Store tiles, Android, iOS) behind.

  ```bash
  pnpm --filter @footconnect/desktop exec tauri icon <absolute path>/packages/ui/brand/kickoff-mark.svg --output <scratch dir>/tauri
  ```

- [ ] **Step 3:** Retake the four share images the way `apps/landing/AGENTS.md` describes: the page's first screen, 1200 × 630, on the lightweight path, with the call to action hidden.
- [ ] **Step 4:** Run `pnpm gate:client`, then `pnpm --filter @footconnect/mobile exec expo config --type public`. **Expected:** everything passes, and the printed config shows `adaptiveIcon.backgroundColor: "#C3F400"`.
- [ ] **Step 5:** Commit with the subject `feat(brand): app, installer and share images from the kick-off mark [14.1]`. Then finish the slice (see the end of this plan).

---

## Part 2: Slice 14.2, the shell

### Task 3: Algiers clock helpers

**Files:**

- Modify: `src/lib/formatTime.ts`, `src/lib/formatTime.test.ts`
- Create: `src/lib/useNow.ts`

**Interfaces:**

- Produces:
  - `formatAlgiersLongDate(dateOrIso: Date | string): string`
  - `msUntilNextMinute(now: Date): number`
  - `useNow(): Date`

- [ ] **Step 1: Write the failing tests**

```ts
describe("formatAlgiersLongDate", () => {
  it("names the Algiers day in full", () => {
    expect(formatAlgiersLongDate("2026-12-10T11:00:00Z")).toBe(
      "Thursday 10 December",
    );
  });
  it("uses the Algiers date, not the PC's", () => {
    expect(formatAlgiersLongDate("2026-12-10T23:30:00Z")).toBe(
      "Friday 11 December",
    ); // 00:30 in Algiers
  });
});

describe("msUntilNextMinute", () => {
  it("waits until the next whole minute", () => {
    expect(msUntilNextMinute(new Date("2026-12-10T17:40:15.250Z"))).toBe(
      44_750,
    );
    expect(msUntilNextMinute(new Date("2026-12-10T17:40:00.000Z"))).toBe(
      60_000,
    );
  });
});
```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/desktop test src/lib/formatTime.test.ts`. **Expected:** FAIL, because `formatAlgiersLongDate` is not exported.
- [ ] **Step 3: Implement** the helpers:
  - `formatAlgiersLongDate`: `Intl.DateTimeFormat("en-GB", { timeZone: ALGIERS_TIMEZONE, weekday: "long", day: "numeric", month: "long" })`.
  - `useNow()` in `src/lib/useNow.ts`: hold `new Date()` in state, and re-arm a `setTimeout(msUntilNextMinute(now))` after each tick.
- [ ] **Step 4: Run** the test again. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(desktop): Algiers long date and minute clock helpers [14.2]`.

### Task 4: Sidebar, account menu and navigation model

**Files:**

- CLI: `pnpm dlx shadcn@latest add sidebar dropdown-menu avatar sonner`. This creates `src/components/ui/sidebar.tsx` and the components it pulls in (`sheet`, `tooltip`, `skeleton`, `separator`), plus `dropdown-menu.tsx`, `avatar.tsx`, `sonner.tsx` and `src/hooks/use-mobile.ts`. Record the CLI's actual list in the commit message.
- Modify: `src/lib/ownerNavigation.ts`, `src/lib/ownerNavigation.test.ts`
- Create: `src/components/brand/LogoLockup.tsx`, `src/components/layout/AppSidebar.tsx`, `src/components/layout/AccountMenu.tsx`
- Modify: `src/components/layout/OwnerShell.tsx`, `src/components/layout/HeaderBar.tsx`, `src/views/AdminLayoutView.tsx`, `src/components/updates/UpdateBanner.tsx`, `src/main.tsx`
- Delete: `src/components/layout/OwnerNavigation.tsx`
- Modify (e2e): `e2e/fixtures.ts`, `e2e/session.e2e.ts`, `e2e/shell.e2e.ts`, `e2e/admin.e2e.ts`

**Interfaces:**

- Produces in `ownerNavigation.ts`:
  - `type NavIcon = "today" | "requests" | "schedule" | "pitches" | "pitch-owners" | "disputes"`
  - `interface NavItem { label: string; to: NavPath; icon: NavIcon }`
  - `roleLabel(roles?: readonly UserRole[]): "Admin" | "Pitch Owner" | null`
  - Removed: `getAdminBarItem` and `isAdminArea`.
- Produces components:
  - `<LogoLockup />`, which hides the wordmark when the sidebar is collapsed to icons
  - `<UpdateBanner variant?: "banner" | "card" />`
- Produces e2e helpers in `fixtures.ts`:
  - `openAccountMenu(page: Page, name: string): Promise<void>`
  - `signOut(page: Page, name: string): Promise<void>`
  - `expectSignedInAs(page: Page, name: string): Promise<void>`

- [ ] **Step 1: Write the failing tests** in `ownerNavigation.test.ts`. Delete the `getAdminBarItem` and `isAdminArea` blocks.

```ts
it("names the owner pages in sentence case, with icon keys", () => {
  expect(getOwnerNavItems()).toEqual([
    { label: "Today", to: "/", icon: "today" },
    { label: "Requests", to: "/requests", icon: "requests" },
    { label: "Schedule", to: "/schedule", icon: "schedule" },
    { label: "Pitches", to: "/pitches", icon: "pitches" },
  ]);
});
it("gives Admins Pitch Owners and Disputes", () => {
  expect(getAdminNavItems(["ADMIN"])).toEqual([
    { label: "Pitch Owners", to: "/admin/pitch-owners", icon: "pitch-owners" },
    { label: "Disputes", to: "/admin/disputes", icon: "disputes" },
  ]);
});
it("names the Role the account menu shows", () => {
  expect(roleLabel(["ADMIN"])).toBe("Admin");
  expect(roleLabel(["PITCH_OWNER"])).toBe("Pitch Owner");
  expect(roleLabel(undefined)).toBeNull();
});
```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/desktop test src/lib/ownerNavigation.test.ts`. **Expected:** FAIL on the labels and on `roleLabel`.
- [ ] **Step 3: Implement** the navigation model. Then run the CLI and build the shell.
  - **`AppSidebar`:** `<Sidebar variant="inset" collapsible="icon">`.
    - Header: `LogoLockup`.
    - One `<nav aria-label="Main navigation">` holds both groups. The Admin group's label is exactly "Admin".
    - Each item is `SidebarMenuButton` rendering a typed `Link` (Base UI `render` prop) with `tooltip={label}`. Set `aria-current="page"` from `isRouteActive`, because Disputes also covers match disputes.
    - lucide icons: today `LayoutDashboard`, requests `Inbox`, schedule `CalendarDays`, pitches `MapPin`, pitch-owners `Users`, disputes `Scale`.
    - Requests gets a `SidebarMenuBadge` with `data-testid="requests-badge"` when `requestsBadgeCount` is above 0.
    - Footer: `<UpdateBanner variant="card" />`, then `<AccountMenu />`, then `<SidebarRail />`.
  - **`AccountMenu`:**
    - Trigger: a `DropdownMenu` trigger showing the initials avatar (`aria-hidden`), the display name and the email.
    - Content: a label with `roleLabel`, then the items "Change password" (navigates to `/change-password`) and "Sign out" (`signOut()`, then `/login`).
  - **`OwnerShell`:** `SidebarProvider` > `AppSidebar` + `SidebarInset`, which renders `<main id="main-content">`. Keep the `busy` and `mainClassName` props.
  - **`UpdateBanner`:**
    - `variant="card"` is a compact card hidden when collapsed (`group-data-[collapsible=icon]:hidden`).
    - `main.tsx` keeps the banner variant for the screens without a sidebar: it renders it while `status !== "signedIn"` or `user.mustChangePassword`. It also adds `<Toaster theme="dark" position="bottom-right" />`.
  - **`HeaderBar`:** drop the signed-in badge and Sign Out, which the account menu replaces. Task 6 deletes the file.
  - **`AdminLayoutView`:** becomes `<OwnerShell><Outlet /></OwnerShell>`. The sidebar's Admin group replaces the Admin Center bar, which would otherwise print the new icon keys as text.
  - **`LogoLockup`:** `/logo-mark.svg` at 28 px and "FootConnect" in `font-heading` at 22 px, all in one colour.
- [ ] **Step 4: Update the e2e tests:**
  - **`fixtures.ts`:**
    - `openAccountMenu` clicks `getByRole("button", { name })`. Playwright matches a substring by default, and the trigger's name also holds the email.
    - `signOut` opens the menu, then clicks `getByRole("menuitem", { name: "Sign out" })`.
    - `expectSignedInAs` asserts that the button is visible.
  - **`session.e2e.ts`:** replace each `getByText("Signed in as …")` with `expectSignedInAs`, and each "Sign Out" click with `signOut`.
  - **`shell.e2e.ts`:** in the Admin test, open the account menu and expect `getByRole("menu")` to contain "Admin".
  - **`admin.e2e.ts`:**
    - Replace "Signed in as" with `expectSignedInAs`, and the "Sign Out" click with `signOut`.
    - Delete the "Admin Center" and "Admin sections" assertions. Instead, in `getByRole("navigation", { name: "Main navigation" })`, expect the "Pitch Owners" link to have `aria-current="page"` and the "Disputes" link to be visible.
- [ ] **Step 5: Run** the task verification from Global Constraints. **Expected:** PASS.
- [ ] **Step 6: Commit** with the subject `feat(desktop): shadcn sidebar with account menu, update card and toasts [14.2]`.

### Task 5: Command palette items

**Files:**

- Create: `src/lib/commandItems.ts`, `src/lib/commandItems.test.ts`

**Interfaces:**

- Consumes: `getOwnerNavItems` and `getAdminNavItems` (Task 4).
- Produces:

  ```ts
  type CommandItem =
    | { id: string; group: "Go to"; label: string; to: NavPath }
    | {
        id: string;
        group: "Pitches";
        label: string;
        to: "/pitches/$id";
        params: { id: string };
      }
    | { id: string; group: "Create"; label: string; to: "/pitches/new" };
  function buildCommandItems(input: {
    roles?: readonly UserRole[];
    pitches: readonly { id: string; name: string }[];
  }): CommandItem[];
  ```

- [ ] **Step 1: Write the failing tests**

```ts
it("lists the owner pages, then Pitches by name, then New Pitch", () => {
  const items = buildCommandItems({
    roles: ["PITCH_OWNER"],
    pitches: [
      { id: "p2", name: "El Biar Grass Park" },
      { id: "p1", name: "Casbah Indoor Five" },
    ],
  });
  expect(items.map((item) => [item.group, item.label])).toEqual([
    ["Go to", "Today"],
    ["Go to", "Requests"],
    ["Go to", "Schedule"],
    ["Go to", "Pitches"],
    ["Pitches", "Casbah Indoor Five"],
    ["Pitches", "El Biar Grass Park"],
    ["Create", "New Pitch"],
  ]);
});
it("adds the Admin pages for Admins only", () => {
  expect(
    buildCommandItems({ roles: ["ADMIN"], pitches: [] }).map((i) => i.label),
  ).toEqual(expect.arrayContaining(["Pitch Owners", "Disputes"]));
  expect(
    buildCommandItems({ roles: ["PITCH_OWNER"], pitches: [] }).map(
      (i) => i.label,
    ),
  ).not.toContain("Disputes");
});
it("gives every item its own id", () => {
  const ids = buildCommandItems({
    roles: ["ADMIN"],
    pitches: [{ id: "p1", name: "Hydra" }],
  }).map((i) => i.id);
  expect(new Set(ids).size).toBe(ids.length);
});
```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/desktop test src/lib/commandItems.test.ts`. **Expected:** FAIL, because the module isn't found.
- [ ] **Step 3: Implement** `buildCommandItems`. Sort the Pitches with `localeCompare(…, "en")`. Ids are `go:<path>`, `pitch:<id>` and `create:pitch`.
- [ ] **Step 4: Run** the test again. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(desktop): command palette items [14.2]`.

### Task 6: Page header, command menu and Admin layout

**Files:**

- CLI: `pnpm dlx shadcn@latest add breadcrumb command kbd`
- Create: `src/components/layout/AlgiersClock.tsx`, `src/components/layout/CommandMenu.tsx`
- Modify: `src/components/layout/PageHeader.tsx`, `src/components/layout/OwnerShell.tsx`
- Modify (views): `src/views/HomeView.tsx`, `RequestsView.tsx`, `ScheduleView.tsx`, `PitchesView.tsx`, `NewPitchView.tsx`, `PitchDetailView.tsx`, `MatchFixtureView.tsx`, `PitchOwnersView.tsx`, `CreatePitchOwnerView.tsx`, `AdminDisputesView.tsx`, `AdminMatchDisputesView.tsx`
- Modify: `src/components/admin/disputes/DisputeQueueHeader.tsx`
- Delete: `src/components/layout/HeaderBar.tsx`, `src/components/pitches/PitchBreadcrumb.tsx`
- Modify: `apps/desktop/AGENTS.md` (the Structure section and the "Owner pages" paragraph)
- Modify (e2e): `e2e/shell.e2e.ts`, `e2e/admin.e2e.ts`

**Interfaces:**

- Consumes: `useNow`, `formatAlgiersLongDate` (Task 3) and `buildCommandItems` (Task 5).
- Produces:

  ```ts
  interface BreadcrumbStep {
    label: string;
    to?: NavPath;
    params?: Record<string, string>;
  }
  function PageHeader(props: {
    title: ReactNode;
    context?: ReactNode;
    breadcrumb?: readonly BreadcrumbStep[];
  }): JSX.Element;
  function CommandMenuProvider(props: { children: ReactNode }): JSX.Element;
  function useCommandMenu(): { open: () => void };
  function AlgiersClock(): JSX.Element; // renders <time dateTime=…>18:40</time> in Algiers
  ```

- [ ] **Step 1: Update the e2e tests first.**
  - **`shell.e2e.ts`:** replace the `Africa/Algiers (UTC+1)` assertion with `await expect(page.getByText(/^\d{2}:\d{2} in Algiers$/)).toBeVisible()`.
  - **`admin.e2e.ts`:** the breadcrumb no longer reads "Pitch Owners › Create". Expect `getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Pitch Owners" })` to be visible instead. shadcn's `Breadcrumb` is `<nav aria-label="breadcrumb">`, and role names match case-insensitively.
- [ ] **Step 2: Implement** the header, the command menu and the view changes.
  - **`PageHeader`:**
    - Left: `SidebarTrigger`; the h1 (`font-heading`, 32 px); the breadcrumb (shadcn `Breadcrumb`, typed links) or the `context` line.
    - Right: a Search button (`Search` icon, "Search", a `KbdGroup` with Ctrl and K) that calls `useCommandMenu().open()`, then `AlgiersClock`.
  - **`CommandMenuProvider`:**
    - `OwnerShell` renders it around its content, so every `PageHeader` can open it. It listens for Ctrl+K and Cmd+K on `window`.
    - It renders a `CommandDialog` with the input placeholder "Search pages and Pitches".
    - Groups come from `buildCommandItems`, which takes the roles from `useAuth` and the Pitches from `queryKeys.myPitches()`.
    - Selecting an item navigates with a typed `navigate`.
  - **Views:** each starts with `PageHeader`. Delete the old h1 and breadcrumb markup, and drop `shortTitle`.

    | View                     | Title                         | Breadcrumb / context                       |
    | ------------------------ | ----------------------------- | ------------------------------------------ |
    | Today                    | Today                         | context: `formatAlgiersLongDate(useNow())` |
    | Requests                 | Booking requests              | none                                       |
    | Schedule                 | Pitch schedule                | none                                       |
    | Pitches                  | Pitches                       | none                                       |
    | New Pitch                | New Pitch                     | Pitches, then New Pitch                    |
    | Pitch page               | `pitch.name`                  | Pitches, then the Pitch name               |
    | Match                    | Match fixture                 | none                                       |
    | Pitch Owners             | Pitch Owners                  | none                                       |
    | Create Pitch Owner       | Create Pitch Owner            | Pitch Owners, then Create Pitch Owner      |
    | Booking outcome disputes | Booking outcome dispute queue | context: the queue's subtitle              |
    | Match result disputes    | Match result dispute queue    | context: the queue's subtitle              |

  - **`DisputeQueueHeader`:** keeps the "Dispute queues" tabs and its `aside`. Its back link, "Admin Center" label, h1 and subtitle go, because `PageHeader` now carries the title and the subtitle.
  - **`PitchDetailView` tabs:** drop the emoji. The labels become "Details", "Game Options", "Operating Hours and Closures" and "Booking settings".
  - **`AGENTS.md`:**
    - Owner pages wrap themselves in `<OwnerShell>` and start with `<PageHeader title=…>`, which holds the title, breadcrumb or date, search and the Algiers clock. The account menu sits in the sidebar footer.
    - Remove the bottom bar sentence.
    - Add `src/hooks/` (CLI-generated, never edited), `components/brand/` and the new `layout/` files to the tree.
- [ ] **Step 3: Run** the task verification. **Expected:** PASS. Then run `pnpm --filter @footconnect/desktop test:e2e --grep "shell|session|admin"`. **Expected:** PASS.
- [ ] **Step 4: Commit** with the subject `feat(desktop): page header with search and the Algiers clock; Admin pages in the shell [14.2]`. Then finish the slice.

---

## Part 3: Slice 14.3, the Booking panel

### Task 7: Booking presentation rules

**Files:**

- Modify: `src/lib/bookingPresentation.ts`, `src/lib/bookingPresentation.test.ts`, `src/lib/formatPitch.ts`, `src/lib/formatPitch.test.ts`

**Interfaces:**

- Produces:

  ```ts
  type BookingTone = "waiting" | "confirmed" | "playing" | "played" | "closed";
  function bookingStatus(
    b: Pick<BookingDto, "status" | "startAt" | "endAt">,
    now: Date,
  ): { label: string; tone: BookingTone };
  const PAYMENT_LABELS: Record<OfflinePaymentStatus, string>; // UNPAID "Not paid yet", PAID_AT_VENUE "Paid", WAIVED "Waived"
  interface BookingActions {
    confirm: boolean;
    decline: boolean;
    cancel: boolean;
    markPayment: boolean;
    reportOutcome: boolean;
    expired: boolean;
  }
  function bookingActions(
    b: Pick<
      BookingDetailDto,
      | "status"
      | "endAt"
      | "ownerResponseDeadline"
      | "viewerPermissions"
      | "outcomeReport"
    >,
    now: Date,
  ): BookingActions;
  function answerBy(deadlineIso: string, now: Date): string;
  type OutcomePlan =
    | {
        kind: "choose";
        choices: readonly {
          value: "COMPLETED" | "NO_SHOW";
          label: "Played" | "No-show";
        }[];
      }
    | {
        kind: "owner-cancelled";
        outcomes: readonly {
          teamId: string;
          type: "EXCLUDED_OWNER_CANCELLATION";
        }[];
      }
    | {
        kind: "late-team-cancellation";
        responsibleTeamId: string;
        outcomes: readonly { teamId: string; type: BookingTeamOutcomeType }[];
      }
    | { kind: "none" };
  function outcomePlan(
    b: Pick<
      BookingDto,
      | "status"
      | "isLateCancellation"
      | "responsibleTeamId"
      | "challengerTeamId"
      | "opponentTeamId"
    >,
  ): OutcomePlan;
  const OUTCOME_LABELS: Record<BookingTeamOutcomeType, string>; // COMPLETED "Played", NO_SHOW "No-show", LATE_CANCELLATION "Cancelled late", EXCLUDED_OWNER_CANCELLATION "Not counted"
  function reasonProblem(
    reason: string,
    kind: "decline" | "cancel",
  ): string | null;
  ```

- `gameOptionLabel` now returns `"5v5, 60 min"`.

- [ ] **Step 1: Write the failing tests.** Fixed times: the request starts at 21:00 Algiers time, and the owner must answer by 19:00.

```ts
const start = "2026-12-10T20:00:00Z"; // 21:00 Algiers
const end = "2026-12-10T21:00:00Z";
const deadline = "2026-12-10T18:00:00Z"; // 19:00 Algiers
const allowed = {
  canConfirm: true,
  canDecline: true,
  canCancel: true,
  canMarkPayment: true,
  canReportOutcome: false,
};

it("names each state in the owner's words", () => {
  const at = (iso: string) => new Date(iso);
  expect(
    bookingStatus(
      { status: "PENDING_OWNER_CONFIRMATION", startAt: start, endAt: end },
      at("2026-12-10T17:40:00Z"),
    ),
  ).toEqual({ label: "Waiting for your answer", tone: "waiting" });
  expect(
    bookingStatus(
      { status: "CONFIRMED", startAt: start, endAt: end },
      at("2026-12-10T17:40:00Z"),
    ),
  ).toEqual({ label: "Confirmed", tone: "confirmed" });
  expect(
    bookingStatus(
      { status: "CONFIRMED", startAt: start, endAt: end },
      at("2026-12-10T20:30:00Z"),
    ),
  ).toEqual({ label: "Playing now", tone: "playing" });
  expect(
    bookingStatus(
      { status: "CONFIRMED", startAt: start, endAt: end },
      at("2026-12-10T21:00:00Z"),
    ),
  ).toEqual({ label: "Played", tone: "played" });
  expect(
    bookingStatus(
      { status: "CANCELLED_BY_OWNER", startAt: start, endAt: end },
      at("2026-12-10T17:40:00Z"),
    ),
  ).toEqual({ label: "Cancelled by you", tone: "closed" });
});

it("stops offering Confirm and Decline once the response deadline passes", () => {
  const pending = {
    status: "PENDING_OWNER_CONFIRMATION" as const,
    endAt: end,
    ownerResponseDeadline: deadline,
    outcomeReport: null,
    viewerPermissions: allowed,
  };
  expect(
    bookingActions(pending, new Date("2026-12-10T17:40:00Z")),
  ).toMatchObject({ confirm: true, decline: true, expired: false });
  expect(bookingActions(pending, new Date(deadline))).toMatchObject({
    confirm: false,
    decline: false,
    expired: true,
  });
  expect(answerBy(deadline, new Date("2026-12-10T17:40:00Z"))).toBe(
    "Answer by 19:00, in 20 minutes.",
  );
  expect(answerBy(deadline, new Date("2026-12-10T16:10:00Z"))).toBe(
    "Answer by 19:00, in 1 hour 50 minutes.",
  );
  expect(answerBy(deadline, new Date("2026-12-09T20:00:00Z"))).toBe(
    "Answer by Thursday 10 December, 19:00.",
  );
  expect(answerBy(deadline, new Date(deadline))).toBe(
    "This request expired at 19:00.",
  );
});

it("offers the outcome report only after the match ends, and only once", () => {
  const played = {
    status: "CONFIRMED" as const,
    endAt: end,
    ownerResponseDeadline: deadline,
    outcomeReport: null,
    viewerPermissions: { ...allowed, canReportOutcome: true },
  };
  expect(
    bookingActions(played, new Date("2026-12-10T20:30:00Z")).reportOutcome,
  ).toBe(false);
  expect(bookingActions(played, new Date(end)).reportOutcome).toBe(true);
  const reported = {
    ...played,
    outcomeReport: { id: "r1" } as NonNullable<
      BookingDetailDto["outcomeReport"]
    >,
  };
  expect(bookingActions(reported, new Date(end)).reportOutcome).toBe(false);
});

it("offers only the outcomes the API accepts", () => {
  const teams = {
    challengerTeamId: "home",
    opponentTeamId: "away",
    responsibleTeamId: null,
    isLateCancellation: false,
  };
  expect(outcomePlan({ ...teams, status: "CONFIRMED" })).toEqual({
    kind: "choose",
    choices: [
      { value: "COMPLETED", label: "Played" },
      { value: "NO_SHOW", label: "No-show" },
    ],
  });
  expect(outcomePlan({ ...teams, status: "CANCELLED_BY_OWNER" })).toEqual({
    kind: "owner-cancelled",
    outcomes: [
      { teamId: "home", type: "EXCLUDED_OWNER_CANCELLATION" },
      { teamId: "away", type: "EXCLUDED_OWNER_CANCELLATION" },
    ],
  });
  expect(
    outcomePlan({
      ...teams,
      status: "CANCELLED_BY_TEAM",
      isLateCancellation: true,
      responsibleTeamId: "away",
    }),
  ).toEqual({
    kind: "late-team-cancellation",
    responsibleTeamId: "away",
    outcomes: [
      { teamId: "away", type: "LATE_CANCELLATION" },
      { teamId: "home", type: "COMPLETED" },
    ],
  });
  expect(
    outcomePlan({
      ...teams,
      status: "CANCELLED_BY_TEAM",
      isLateCancellation: false,
    }),
  ).toEqual({ kind: "none" });
});

it("asks for a reason before a decline or a cancellation", () => {
  expect(reasonProblem("  ", "decline")).toBe(
    "Tell the Organizer why you're declining.",
  );
  expect(reasonProblem("", "cancel")).toBe(
    "Tell both Captains why you're cancelling.",
  );
  expect(reasonProblem("x".repeat(281), "cancel")).toBe(
    "Keep the reason to 280 characters or fewer.",
  );
  expect(reasonProblem("Pitch flooded", "decline")).toBeNull();
});
```

In `formatPitch.test.ts`, change the expected `gameOptionLabel("FIVE_A_SIDE", 60)` to `"5v5, 60 min"`.

- [ ] **Step 2: Run** `pnpm --filter @footconnect/desktop test src/lib/bookingPresentation.test.ts src/lib/formatPitch.test.ts`. **Expected:** FAIL, because `bookingStatus` is not exported and the label doesn't match.
- [ ] **Step 3: Implement** the rules.
  - **`bookingStatus`:** the other labels are `DECLINED` "Declined", `CANCELLED_BY_TEAM` "Cancelled by a Team" and `EXPIRED` "Expired", all with tone `closed`.
  - **`bookingActions`:**
    - `confirm` and `decline` follow the permissions while the Booking is pending and `now` is before the deadline.
    - `cancel` is `CONFIRMED` and `canCancel`, because the API decides the timing.
    - `markPayment` is `CONFIRMED` and `canMarkPayment`.
    - `reportOutcome` is `canReportOutcome`, from `endAt` on, while `outcomeReport` is empty. The API refuses a report before the scheduled end, and `canReportOutcome` doesn't check the time.
  - **`answerBy`:**
    - Same Algiers day and under 60 minutes left: "in N minutes" ("1 minute" when singular).
    - Same day and 60 minutes or more: "in H hour(s) M minutes", dropping "0 minutes".
    - Another day: "Answer by `<formatAlgiersLongDate>`, HH:MM."
    - Past: "This request expired at HH:MM."
  - **`outcomePlan`:** the responsible Team is `responsibleTeamId ?? challengerTeamId`, mirroring `reportBookingOutcome` in the API.
  - **`reasonProblem`:** the limit is `BOOKING_MESSAGE_MAX_LENGTH` from `@footconnect/shared`.
  - Keep `OUTCOME_OPTIONS` for now: its last importer, `BookingOutcomeSection.tsx`, goes in Task 8, which removes both.
- [ ] **Step 4: Run** the tests again. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(desktop): Booking status, actions, deadlines and outcome choices in plain words [14.3]`.

### Task 8: The Booking panel

**Files:**

- CLI: `pnpm dlx shadcn@latest add toggle-group` (`sheet` came with `sidebar`)
- Create: `src/components/bookings/BookingSheet.tsx`, `BookingSheetHeader.tsx`, `BookingTeams.tsx`, `BookingPaymentToggle.tsx`, `BookingOutcomeForm.tsx`, `BookingReasonForm.tsx`, `BookingScoreForm.tsx`
- Modify: `src/components/bookings/useBookingCommands.ts`, `src/views/HomeView.tsx`, `src/views/ScheduleView.tsx`, `src/components/bookings/PendingBookingsQueue.tsx`
- Delete: `src/components/bookings/BookingDetailModal.tsx`, `BookingOutcomeSection.tsx`, `BookingStatusBanners.tsx`
- Modify (e2e): `e2e/today.e2e.ts`, `e2e/schedule.e2e.ts`, `e2e/requests.e2e.ts`

**Interfaces:**

- Consumes: everything Task 7 produces. Also `ScoreStepper` (`src/components/matches/ScoreStepper.tsx`) and `TeamReliabilityBadge`.
- Produces: `BookingSheet(props: { bookingId: string; initialBooking?: BookingDto | BookingDetailDto; open: boolean; onClose: () => void; initialDeclineOpen?: boolean })`, the same props `BookingDetailModal` takes.
- `useBookingCommands` keeps its API, except:
  - `success` is removed, because toasts replace it
  - `updatePayment(bookingId, next, previous)` takes the previous status for Undo
- Removed: `OUTCOME_OPTIONS` from `bookingPresentation.ts`, together with its last importer, `BookingOutcomeSection.tsx`.

- [ ] **Step 1: Update the e2e tests first.**
  - **`today.e2e.ts` and `schedule.e2e.ts`:**
    - Replace the heading assertion with `await expect(page.getByRole("dialog")).toContainText("Casbah Indoor Five")`. The panel's title is the two Teams, and the Pitch name sits in its description.
    - Close with `page.getByRole("dialog").getByRole("button", { name: "Close" })`.
  - **`requests.e2e.ts`:** after Confirm, expect `page.getByText("Booking confirmed. Both Captains get a notification.")`.
- [ ] **Step 2: Write the command copy.** Toasts use `toast.success` from `sonner`; errors stay in the hook's `error`.

  | Command           | Toast text                                                    |
  | ----------------- | ------------------------------------------------------------- |
  | Confirm           | Booking confirmed. Both Captains get a notification.          |
  | Decline           | Request declined. The Organizer can book again.               |
  | Cancel            | Booking cancelled. Both Captains get a notification.          |
  | Payment, paid     | Marked as paid.                                               |
  | Payment, waived   | Marked as waived.                                             |
  | Payment, not paid | Marked as not paid yet.                                       |
  | Outcome           | Outcome reported. Both Captains can now accept or dispute it. |
  | Score             | Score submitted.                                              |
  - Toasts name no duration: any deadline the owner sees comes from the API.
  - Each payment toast has an Undo action, `updatePayment(id, previous, next)`.
  - The request conflict message is "This request expired or was cancelled in the meantime. The details are up to date."
  - The state change message is "This Booking changed in the meantime. The details are up to date."
  - Import `PAYMENT_LABELS` from `bookingPresentation.ts` and delete the hook's copy.

- [ ] **Step 3: Build `BookingSheet`.**
  - **Data:** the modal's two queries, `queryKeys.bookingDetail` and `queryKeys.matchResultStatus`, with the same `canSubmitScore` expression.
  - **Frame:** `<Sheet open onOpenChange={(next) => { if (!next && !isProcessing) onClose(); }} disablePointerDismissal={isProcessing}>` around `<SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-[440px]">`.
  - **Status tones.** A status is always a word plus a colour and an icon (lucide). The header badge uses this table, and so do the board blocks in Task 12:

    | Tone      | Colour                  | Icon          |
    | --------- | ----------------------- | ------------- |
    | waiting   | `warning`               | `Clock`       |
    | confirmed | `success`               | `Check`       |
    | playing   | `primary` (lime) border | `CirclePlay`  |
    | played    | `muted-foreground`      | `CircleCheck` |
    | closed    | `muted-foreground`      | `CircleSlash` |

  - **Body, in order, each section only when it applies:**
    1. **`BookingSheetHeader`:**
       - A `Badge` from `bookingStatus`.
       - `SheetTitle`: `"<challenger> v <opponent>"`.
       - `SheetDescription`: `"<formatAlgiersLongDate>, <start> to <end>. <Pitch>. <gameOptionLabel>. <formatDzd(price)>."`
       - For a pending Booking, a callout: `answerBy(…)` followed by " If you don't answer, the request expires and the Organizer can book again."
       - Move each message from `BookingStatusBanners` into a callout here.
    2. **`commands.error`:** a destructive `Alert`.
    3. **`BookingTeams`:** each Team with `TeamReliabilityBadge`; the challenger carries an "Organizer" tag.
    4. **The challenge check, when `comparison ?? acceptedConditions` exists:**
       - All fine: "Matches the challenge: Format, time window and area."
       - Otherwise: "Doesn't match the challenge:" followed by the failing items: "Format", "time window", "area".
    5. **`BookingPaymentToggle`, when `actions.markPayment`:** a `ToggleGroup` with a single value and the items "Not paid yet", "Paid" and "Waived". A change calls `updatePayment(id, next, current)`. Under it: "Paid at the desk. You can change this later."
    6. **`BookingOutcomeForm`, when `actions.reportOutcome` and `outcomePlan` isn't `none`:**
       - `choose`: one `ToggleGroup` per Team, and "Report outcome", disabled until both Teams have a choice.
       - `owner-cancelled`: "You cancelled this Booking, so neither Team's reliability changes." and "Report outcome".
       - `late-team-cancellation`: "<Team> cancelled late. <other Team> counts as played." and "Report outcome".
       - When `outcomeReport` exists, the section shows its summary instead, as `BookingOutcomeSection` did, with each Team's outcome from `OUTCOME_LABELS`.
    7. **`BookingScoreForm`, when the score is due:** one `ScoreStepper` per Team, and "Submit score".
    8. **`BookingReasonForm`, when the decline or cancel panel is open:**
       - Labels: "Reason for the Organizer" (decline) or "Reason for both Captains" (cancel).
       - A `Textarea` with `maxLength={BOOKING_MESSAGE_MAX_LENGTH}`, a counter "N / 280", and the `reasonProblem` message under it after the first try.
       - Buttons: "Back" and "Decline request", or "Keep Booking" and "Cancel Booking".
  - **Footer:**
    - `actions.confirm` and `actions.decline`: "Decline", outline, and "Confirm Booking", primary. Once the deadline passes, both go and the header callout reads "This request expired at HH:MM."
    - `actions.cancel`: "Cancel Booking", destructive.
    - Otherwise no footer. The header's Close button and Esc close the panel.
  - **Callers:** replace `BookingDetailModal` with `BookingSheet` in `HomeView`, `ScheduleView` and `PendingBookingsQueue`. The props are unchanged.
- [ ] **Step 4: Run** the task verification, then `pnpm --filter @footconnect/desktop test:e2e --grep "Today|Schedule|request"`. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(desktop): the Booking panel replaces the Booking modal [14.3]`. Then finish the slice.

---

## Part 4: Slice 14.4, Today

### Task 9: Today's numbers

**Files:**

- Create: `src/lib/todaySummary.ts`, `src/lib/todaySummary.test.ts`

**Interfaces:**

- Produces:

  ```ts
  type TodayBooking = Pick<
    BookingDetailDto,
    "id" | "status" | "startAt" | "priceAmountMinor" | "paymentStatus" | "pitch"
  >;
  interface TodaySummary {
    bookings: number;
    confirmed: number;
    waiting: number;
    nextKickoff: { startAt: string; pitchName: string } | null;
    expectedMinor: number;
    paidMinor: number;
  }
  function summarizeToday(
    bookings: readonly TodayBooking[],
    now: Date,
  ): TodaySummary;
  ```

- [ ] **Step 1: Write the failing tests.** The day is Thursday 10 December 2026, and the time is 18:40 in Algiers.

```ts
const now = new Date("2026-12-10T17:40:00Z");
const hydra = { name: "Hydra Arena" },
  casbah = { name: "Casbah Indoor Five" },
  elBiar = { name: "El Biar Grass Park" };
const b = (
  id: string,
  status: BookingStatus,
  startAt: string,
  price: number,
  paymentStatus: OfflinePaymentStatus,
  pitch: { name: string },
) =>
  ({
    id,
    status,
    startAt,
    priceAmountMinor: price * 100,
    paymentStatus,
    pitch,
  }) as TodayBooking;
const day = [
  b("b1", "CONFIRMED", "2026-12-10T16:00:00Z", 6000, "PAID_AT_VENUE", hydra),
  b("b2", "CONFIRMED", "2026-12-10T18:00:00Z", 8500, "UNPAID", hydra),
  b(
    "b3",
    "PENDING_OWNER_CONFIRMATION",
    "2026-12-10T20:00:00Z",
    6000,
    "UNPAID",
    hydra,
  ),
  b("b4", "CONFIRMED", "2026-12-10T17:00:00Z", 5000, "PAID_AT_VENUE", casbah),
  b("b5", "CONFIRMED", "2026-12-10T20:00:00Z", 5000, "UNPAID", casbah),
  b("b6", "CONFIRMED", "2026-12-10T15:00:00Z", 12000, "PAID_AT_VENUE", elBiar),
  b(
    "b7",
    "PENDING_OWNER_CONFIRMATION",
    "2026-12-10T19:30:00Z",
    12000,
    "UNPAID",
    elBiar,
  ),
  b("x1", "DECLINED", "2026-12-10T19:00:00Z", 5000, "UNPAID", casbah),
];

it("counts the day's Blocking Bookings and the money due at the venue", () => {
  expect(summarizeToday(day, now)).toEqual({
    bookings: 7,
    confirmed: 5,
    waiting: 2,
    nextKickoff: { startAt: "2026-12-10T18:00:00Z", pitchName: "Hydra Arena" },
    expectedMinor: 3_650_000,
    paidMinor: 2_300_000,
  });
});
it("leaves a waived Booking out of the money expected", () => {
  const waived = b(
    "w1",
    "CONFIRMED",
    "2026-12-10T21:00:00Z",
    4000,
    "WAIVED",
    casbah,
  );
  expect(summarizeToday([...day, waived], now)).toMatchObject({
    confirmed: 6,
    expectedMinor: 3_650_000,
  });
});
it("has no next kick-off once every confirmed Booking has started", () => {
  expect(
    summarizeToday(day, new Date("2026-12-10T20:30:00Z")).nextKickoff,
  ).toBeNull();
});
```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/desktop test src/lib/todaySummary.test.ts`. **Expected:** FAIL, because the module isn't found.
- [ ] **Step 3: Implement** `summarizeToday` with the rules from the brief's Today definitions. When `pitch` is missing, the next kick-off's `pitchName` is "a Pitch".
- [ ] **Step 4: Run** the test again. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(desktop): Today's numbers from the day's Bookings [14.4]`.

### Task 10: Pitch board layout

**Files:**

- Create: `src/lib/todayBoard.ts`, `src/lib/todayBoard.test.ts`

**Interfaces:**

- Produces:

  ```ts
  const BOARD_PX_PER_HOUR = 64;
  const DEFAULT_BOARD_WINDOW: BoardWindow; // { startMinute: 540, endMinute: 1380 }, 09:00 to 23:00
  interface BoardWindow {
    startMinute: number;
    endMinute: number;
  }
  interface BoardBlock {
    bookingId: string;
    startMinute: number;
    endMinute: number;
    clippedStart: boolean;
    clippedEnd: boolean;
  }
  interface BoardLane {
    pitchId: string;
    open: { startMinute: number; endMinute: number }[];
    blocks: BoardBlock[];
  }
  interface TodayBoard {
    window: BoardWindow;
    lanes: BoardLane[];
    nowMinute: number | null;
  }
  function algiersMinuteOfDay(iso: string, dateStr: string): number; // minutes since Algiers midnight of dateStr; may be < 0 or > 1440
  function buildTodayBoard(input: {
    dateStr: string;
    now: Date;
    pitches: readonly {
      id: string;
      rules: readonly Pick<
        PitchAvailabilityRule,
        "dayOfWeek" | "startMinute" | "endMinute" | "isActive"
      >[];
    }[];
    bookings: readonly Pick<
      BookingDto,
      "id" | "pitchId" | "status" | "startAt" | "endAt"
    >[];
  }): TodayBoard;
  function boardOffset(minute: number, window: BoardWindow): number; // px from the top of the board
  ```

- [ ] **Step 1: Write the failing tests.** 2026-12-10 is a Thursday, `dayOfWeek` 4.

```ts
const dateStr = "2026-12-10";
const rule = (
  dayOfWeek: number,
  startMinute: number,
  endMinute: number,
  isActive = true,
) => ({ dayOfWeek, startMinute, endMinute, isActive });
const booking = (
  id: string,
  pitchId: string,
  status: BookingStatus,
  startAt: string,
  endAt: string,
) => ({ id, pitchId, status, startAt, endAt });
const now = new Date("2026-12-10T17:40:00Z"); // 18:40

it("opens each lane with today's Operating Hours and places the Bookings", () => {
  const board = buildTodayBoard({
    dateStr,
    now,
    pitches: [
      { id: "hydra", rules: [rule(4, 540, 1380), rule(5, 600, 1380)] },
      { id: "casbah", rules: [rule(4, 1080, 1380)] },
    ],
    bookings: [
      booking(
        "b2",
        "hydra",
        "CONFIRMED",
        "2026-12-10T18:00:00Z",
        "2026-12-10T19:30:00Z",
      ),
    ],
  });
  expect(board.window).toEqual({ startMinute: 540, endMinute: 1380 });
  expect(board.lanes[0]).toEqual({
    pitchId: "hydra",
    open: [{ startMinute: 540, endMinute: 1380 }],
    blocks: [
      {
        bookingId: "b2",
        startMinute: 1140,
        endMinute: 1230,
        clippedStart: false,
        clippedEnd: false,
      },
    ],
  });
  expect(board.lanes[1].open).toEqual([{ startMinute: 1080, endMinute: 1380 }]);
  expect(board.nowMinute).toBe(1120);
  expect(boardOffset(1140, board.window)).toBe(640);
});
it("leaves out Bookings that no longer block the Pitch", () => {
  const statuses: BookingStatus[] = [
    "DECLINED",
    "EXPIRED",
    "CANCELLED_BY_TEAM",
    "CANCELLED_BY_OWNER",
  ];
  const board = buildTodayBoard({
    dateStr,
    now,
    pitches: [{ id: "hydra", rules: [rule(4, 540, 1380)] }],
    bookings: statuses.map((s, i) =>
      booking(
        `x${i}`,
        "hydra",
        s,
        "2026-12-10T18:00:00Z",
        "2026-12-10T19:00:00Z",
      ),
    ),
  });
  expect(board.lanes[0].blocks).toEqual([]);
});
it("clamps a Booking that runs past midnight to the end of the board", () => {
  const board = buildTodayBoard({
    dateStr,
    now,
    pitches: [{ id: "hydra", rules: [rule(4, 540, 1380)] }],
    bookings: [
      booking(
        "late",
        "hydra",
        "CONFIRMED",
        "2026-12-10T22:30:00Z",
        "2026-12-10T23:30:00Z",
      ),
    ],
  });
  expect(board.window.endMinute).toBe(1440);
  expect(board.lanes[0].blocks[0]).toMatchObject({
    startMinute: 1410,
    endMinute: 1440,
    clippedEnd: true,
  });
});
it("shades the whole lane when a Pitch has no Operating Hours today but still shows its Bookings", () => {
  const board = buildTodayBoard({
    dateStr,
    now,
    pitches: [{ id: "new", rules: [rule(5, 600, 1200)] }],
    bookings: [
      booking(
        "b9",
        "new",
        "PENDING_OWNER_CONFIRMATION",
        "2026-12-10T09:00:00Z",
        "2026-12-10T10:00:00Z",
      ),
    ],
  });
  expect(board.lanes[0].open).toEqual([]);
  expect(board.lanes[0].blocks).toHaveLength(1);
  expect(board.window).toEqual(DEFAULT_BOARD_WINDOW);
});
it("hides the now line on another day", () => {
  const board = buildTodayBoard({
    dateStr,
    now: new Date("2026-12-11T09:00:00Z"),
    pitches: [],
    bookings: [],
  });
  expect(board.nowMinute).toBeNull();
});
```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/desktop test src/lib/todayBoard.test.ts`. **Expected:** FAIL, because the module isn't found.
- [ ] **Step 3: Implement** the board. Write this algorithm as specified; the tests don't pin every detail of it:
  1. The weekday is `new Date(\`${dateStr}T12:00:00+01:00\`).getUTCDay()`. A lane's `open` holds the active rules for that weekday, sorted by start.
  2. A block is a `PENDING_OWNER_CONFIRMATION` or `CONFIRMED` Booking of that Pitch. Its minutes come from `algiersMinuteOfDay`.
  3. `window.startMinute` is `floorToHour(min(540, every open start, every block start))`. `window.endMinute` is `ceilToHour(max(1380, every open end, every block end))`. Both are clamped to [0, 1440].
  4. Each block is clamped to the window. `clippedStart` and `clippedEnd` say whether it was cut.
  5. `nowMinute` is the Algiers minute of `now`, or `null` when it falls outside the window.
  6. `boardOffset` is `(minute − window.startMinute) / 60 × BOARD_PX_PER_HOUR`.
- [ ] **Step 4: Run** the test again. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(desktop): Pitch board layout from Operating Hours and Bookings [14.4]`.

### Task 11: Needs-your-action copy

**Files:**

- Modify: `src/lib/needsAction.ts`, `src/lib/needsAction.test.ts`

**Interfaces:**

- Produces:
  - `summarizeNeedsAction(queue)` keeps its fields. Its `items` are now sorted by `deadline`, earliest first, and items without a deadline come last. After Task 12 it returns `{ items: OwnerActionItem[]; total: number; counts: { confirmations: number; reports: number; scores: number } }`.
  - `actionCopy(item: OwnerActionItem): { verb: "Answer the request" | "Report the outcome" | "Submit your score"; detail: string }`
  - `dueLabel(deadlineIso: string, now: Date): { text: string; urgent: boolean }`
- Kept for now: `NEEDS_ACTION_CARD_LIMIT`, `cards`, `hasMore` and `countLabel`. `NeedsActionStrip` still reads them, and Task 12 removes them together with it.

- [ ] **Step 1: Write the failing tests**

```ts
const now = new Date("2026-12-10T17:40:00Z"); // 18:40
it("says when an action is due, in the owner's words", () => {
  expect(dueLabel("2026-12-10T17:41:00Z", now)).toEqual({
    text: "Due in 1 minute",
    urgent: true,
  });
  expect(dueLabel("2026-12-10T18:00:00Z", now)).toEqual({
    text: "Due in 20 minutes",
    urgent: true,
  });
  expect(dueLabel("2026-12-10T20:00:00Z", now)).toEqual({
    text: "Due today at 21:00",
    urgent: false,
  });
  expect(dueLabel("2026-12-11T17:00:00Z", now)).toEqual({
    text: "Due tomorrow at 18:00",
    urgent: false,
  });
  expect(dueLabel("2026-12-13T17:00:00Z", now)).toEqual({
    text: "Due Sunday 13 December at 18:00",
    urgent: false,
  });
  expect(dueLabel("2026-12-10T17:00:00Z", now)).toEqual({
    text: "Overdue since 18:00",
    urgent: true,
  });
});
it("gives each action one verb and names the match", () => {
  const item = {
    id: "1",
    bookingId: "b3",
    type: "OWNER_CONFIRMATION",
    title: "Booking request",
    challengerTeamName: "El Biar Sporting",
    opponentTeamName: "Bab El Oued FC",
    pitchName: "Hydra Arena",
  } as OwnerActionItem;
  expect(actionCopy(item)).toEqual({
    verb: "Answer the request",
    detail: "El Biar Sporting v Bab El Oued FC, Hydra Arena",
  });
  expect(actionCopy({ ...item, type: "OWNER_REPORT" }).verb).toBe(
    "Report the outcome",
  );
  expect(actionCopy({ ...item, type: "OWNER_SCORE" }).verb).toBe(
    "Submit your score",
  );
  expect(actionCopy({ ...item, challengerTeamName: undefined }).detail).toBe(
    "Booking request",
  );
});
it("lists the earliest deadline first", () => {
  const queue = {
    items: [
      {
        id: "a",
        bookingId: "b1",
        type: "OWNER_REPORT",
        title: "A",
        deadline: "2026-12-11T17:00:00Z",
      },
      {
        id: "b",
        bookingId: "b2",
        type: "OWNER_CONFIRMATION",
        title: "B",
        deadline: "2026-12-10T18:00:00Z",
      },
      { id: "c", bookingId: "b3", type: "OWNER_SCORE", title: "C" },
    ],
  } as ViewerActionQueueResponse;
  expect(summarizeNeedsAction(queue).items.map((i) => i.id)).toEqual([
    "b",
    "a",
    "c",
  ]);
});
```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/desktop test src/lib/needsAction.test.ts`. **Expected:** FAIL.
- [ ] **Step 3: Implement** the copy rules.
  - `dueLabel` is urgent when it is under 60 minutes or past.
  - A past deadline on another day reads "Overdue since `<formatAlgiersLongDate>`".
- [ ] **Step 4: Run** the test again. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(desktop): needs-your-action order and copy [14.4]`.

### Task 12: The Today view

**Files:**

- CLI: `pnpm dlx shadcn@latest add table empty`
- Create: `src/components/today/TodayNumbers.tsx`, `PitchBoard.tsx`, `BoardBlockButton.tsx`, `TodayList.tsx`, `NeedsActionPanel.tsx`
- Modify: `src/views/HomeView.tsx`, `docs/design.md` (Pitch Owner dashboard, item 1)
- Modify: `src/lib/needsAction.ts`, `src/lib/needsAction.test.ts`. Remove `NEEDS_ACTION_CARD_LIMIT`, `cards`, `hasMore`, `countLabel` and their tests.
- Delete: `src/components/today/TodayTimeline.tsx`, `src/components/today/NeedsActionStrip.tsx`. `PaymentStatusBadge.tsx` stays, because the Schedule uses it.
- Modify (e2e): `e2e/today.e2e.ts`

**Interfaces:**

- Consumes:
  - `summarizeToday` (Task 9)
  - `buildTodayBoard`, `boardOffset`, `BOARD_PX_PER_HOUR` (Task 10)
  - `summarizeNeedsAction`, `actionCopy`, `dueLabel` (Task 11)
  - `bookingStatus`, `PAYMENT_LABELS` (Task 7)
  - `BookingSheet` (Task 8)

- [ ] **Step 1: Rewrite `today.e2e.ts` first**

```ts
test("Today shows the day's numbers, the Pitch board and what needs the owner", async ({
  desktop,
}) => {
  const { page } = await desktop.launch();
  await signIn(page, accounts.pitchOwner.email);
  await expect(
    page.getByRole("heading", { level: 1, name: "Today" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Today's numbers" }),
  ).toContainText("Bookings today");

  const actions = page.getByRole("region", { name: "Needs your action" });
  await actions
    .getByRole("button", { name: /Answer the request/ })
    .first()
    .click();
  const panel = page.getByRole("dialog");
  await expect(
    panel.getByRole("button", { name: "Confirm Booking" }),
  ).toBeVisible();
  await panel.getByRole("button", { name: "Close" }).click();

  const board = page.getByRole("region", { name: "Pitches today" });
  await board
    .getByRole("button", { name: /Casbah Indoor Five/ })
    .first()
    .click();
  await expect(page.getByRole("dialog")).toContainText("Casbah Indoor Five");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();

  await board.getByRole("button", { name: "List", exact: true }).click();
  await expect(board.getByRole("table")).toContainText("Casbah Indoor Five");
});
```

- [ ] **Step 2: Build the components.**
  - **`TodayNumbers`:** `<section aria-label="Today's numbers">` with four tiles.
    - Bookings today: the count, and the sub-line "`confirmed` confirmed, `waiting` waiting for you".
    - Next kick-off: the time and "at `<Pitch>`", or "No more kick-offs today".
    - Paid at the venue: `formatDzd(paidMinor)`, a `role="meter"` bar with `aria-valuenow` as a percentage, and "of `<formatDzd(expectedMinor)>` expected".
    - Needs your action: `total`, and the first item's `dueLabel`.
  - **`PitchBoard`:** a `<section aria-labelledby>` headed "Pitches today".
    - Header: a legend (Confirmed, Waiting for you, Playing now, Played) and a Board / List `ToggleGroup` (single, always one value).
    - Board body: a time gutter with one label per hour, and one lane per Pitch. The lane header shows the name plus its Formats and ground, as "5v5, 7v7, artificial turf".
    - The board scrolls vertically inside its card. On first render, scroll so the now line sits 64 px below the top.
    - Shading: every part of the window outside `lane.open` is hatched. A lane with no `open` reads "Closed today".
    - No Bookings today: the lanes keep their hours, and one line under the legend reads "No Bookings today". The list view shows the same line in place of the table.
    - Now line: lime, at `boardOffset(nowMinute)`, with an "18:40" pill.
    - List body: `TodayList`.
  - **`BoardBlockButton`:**
    - Position: `top = boardOffset(startMinute)`, `height = (endMinute − startMinute) / 60 × BOARD_PX_PER_HOUR`.
    - Content: both Team names and a status line from `bookingStatus`, in the colour and icon of its tone (the table in Task 8). Unpaid confirmed Booking: "Confirmed, not paid yet". Pending: "Waiting, answer by HH:MM", the time of its `ownerResponseDeadline`.
    - Accessible name: `"<start> to <end>, <home> v <away>, <Pitch>, <status label>"`.
  - **`TodayList`:** a shadcn `Table` with the columns Time, Match, Pitch, Payment (`PAYMENT_LABELS`) and Status. A row's match cell is a button that opens the panel.
  - **`NeedsActionPanel`:** `<section aria-labelledby>` headed "Needs your action", listing every item from `summarizeNeedsAction`.
    - Each row: the `actionCopy` verb as a button, the detail, and the `dueLabel` (alert colour when urgent).
    - Requests and outcomes call `openBookingById`. Scores link to `/matches/$id`.
    - Empty: "Nothing needs you right now."
- [ ] **Step 3: Update `HomeView`.**
  - **Queries:**
    - `queryKeys.myPitches()`
    - one `useQueries` entry per Pitch with `queryKeys.pitch(id)` and `api.getPitch(id)`, for its Operating Hours
    - `queryKeys.ownerTodayBookings(null, from, to)` with `api.getOwnerBookings({ page: 1, pageSize: 100, from, to })`
    - `queryKeys.viewerActionQueue()`
  - **Layout:** the numbers, then a grid with the board (`1fr`) and the panel (320 px).
  - **Loading:** `Skeleton`s shaped like the tiles and the board.
  - **Errors:** an inline `Alert` with Retry for each area.
  - **No Pitches:** `Empty` with the title "Create your first Pitch", the line "Players book Pitches you create here.", and a link to `/pitches/new`.
- [ ] **Step 4: Update `docs/design.md`.** Item 1 becomes: "**Today** (home): the day's numbers (Bookings, next kick-off, paid at the venue, actions due), a board with a lane per Pitch over its Operating Hours, with a list view, and a Needs your action panel listing requests, outcomes and scores by deadline."
- [ ] **Step 5: Run** the task verification, then `pnpm --filter @footconnect/desktop test:e2e --grep "Today"`. **Expected:** PASS.
- [ ] **Step 6: Commit** with the subject `feat(desktop): Today board, numbers and action panel [14.4]`. Then finish the slice.

---

## Part 5: Slice 14.5, forms

### Task 13: Form problems and the error summary

**Files:**

- CLI: `pnpm dlx shadcn@latest add field input-group native-select checkbox alert-dialog`
- Create: `src/lib/formProblems.ts`, `src/lib/formProblems.test.ts`, `src/components/forms/FormErrorSummary.tsx`

**Interfaces:**

- Produces:

  ```ts
  interface FieldProblem {
    field: string;
    message: string;
  } // field is the input's DOM id
  type FormCheck<T> =
    { ok: true; input: T } | { ok: false; problems: FieldProblem[] };
  function problemFor(
    problems: readonly FieldProblem[],
    field: string,
  ): string | undefined;
  function summaryTitle(count: number, action: string): string;
  function FormErrorSummary(props: {
    problems: readonly FieldProblem[];
    action: string;
  }): JSX.Element | null;
  ```

  The type is named `FieldProblem`, not `FieldError`, so it doesn't clash with shadcn's `FieldError` component.

- [ ] **Step 1: Write the failing tests**

```ts
it("titles the summary with the count and what the form does", () => {
  expect(summaryTitle(2, "create this Pitch")).toBe(
    "Fix 2 things to create this Pitch",
  );
  expect(summaryTitle(1, "sign in")).toBe("Fix 1 thing to sign in");
});
it("finds the problem for a field", () => {
  const problems = [
    {
      field: "new-pitch-name",
      message: "Enter a name of at least 2 characters.",
    },
  ];
  expect(problemFor(problems, "new-pitch-name")).toBe(
    "Enter a name of at least 2 characters.",
  );
  expect(problemFor(problems, "new-pitch-city")).toBeUndefined();
});
```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/desktop test src/lib/formProblems.test.ts`. **Expected:** FAIL.
- [ ] **Step 3: Implement** the helpers and the summary.
  - **`FormErrorSummary`:**
    - It renders nothing with fewer than two problems.
    - Otherwise it renders a destructive `Alert` with `tabIndex={-1}`, titled with `summaryTitle`.
    - Each problem is a link that calls `document.getElementById(field)?.focus()` with `preventDefault`.
  - **The pattern every form follows:**
    - Keep `attempted` state. Compute the check on every render, and show its problems only once `attempted` is true.
    - On a failed submit:
      - Two or more problems: focus the summary.
      - One problem: focus its field.
    - Each input gets `aria-invalid={!!problem}` and `aria-describedby="<id>-error"`.
- [ ] **Step 4: Run** the test again. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(desktop): field problems and the error summary [14.5]`.

### Task 14: Sign in

**Files:**

- Create: `src/lib/auth/signInForm.ts`, `src/lib/auth/signInForm.test.ts`, `src/lib/apiStatus.ts`, `src/lib/apiStatus.test.ts`
- Modify: `src/views/LoginView.tsx`, `src/components/auth/ApiStatus.tsx`
- Modify (e2e): `e2e/fixtures.ts` (`signIn`), `e2e/shell.e2e.ts`

**Interfaces:**

- Consumes: `FormCheck`, `FormErrorSummary` (Task 13), and `LogoLockup` (Task 4).
- Produces:
  - `checkSignIn(v: { email: string; password: string }): FormCheck<LoginInput>`
  - `apiStatusLine(health: HealthStatus | undefined, failed: boolean): { label: string; tone: "pending" | "ok" | "warning" | "error" }`

- [ ] **Step 1: Write the failing tests**

```ts
it("asks for both fields", () => {
  expect(checkSignIn({ email: "", password: "" })).toEqual({
    ok: false,
    problems: [
      { field: "login-email", message: "Enter your email address." },
      { field: "login-password", message: "Enter your password." },
    ],
  });
});
it("explains an email address it can't read", () => {
  expect(checkSignIn({ email: "owner@", password: "x" })).toEqual({
    ok: false,
    problems: [
      {
        field: "login-email",
        message: "Enter an email address like name@example.com.",
      },
    ],
  });
});
it("trims the email address", () => {
  expect(
    checkSignIn({ email: " owner@footconnect.local ", password: "secret" }),
  ).toEqual({
    ok: true,
    input: { email: "owner@footconnect.local", password: "secret" },
  });
});
it("says whether the server is reachable, in words", () => {
  expect(apiStatusLine(undefined, false)).toEqual({
    label: "Checking the server",
    tone: "pending",
  });
  expect(apiStatusLine(undefined, true)).toEqual({
    label: "Server unreachable",
    tone: "error",
  });
  expect(apiStatusLine({ status: "ok" } as HealthStatus, false)).toEqual({
    label: "Server online",
    tone: "ok",
  });
  expect(apiStatusLine({ status: "degraded" } as HealthStatus, false)).toEqual({
    label: "Server online, some services are slow",
    tone: "warning",
  });
});
```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/desktop test src/lib/auth/signInForm.test.ts src/lib/apiStatus.test.ts`. **Expected:** FAIL.
- [ ] **Step 3: Implement** the helpers, the view and the status line.
  - **`checkSignIn`:** empty fields get their messages first; the `input` is `loginSchema.parse({ email, password })`, which trims and lowercases the email.
  - **`apiStatusLine`:** any other status, such as `down`, maps to "Server unavailable", tone `error`.
  - **`LoginView`:** a centred column, 400 px wide.
    - `LogoLockup`, the h1 "Sign in", and the line "For Pitch Owners and Admins. Players use the FootConnect mobile app."
    - **Email:** id `login-email`, `autoComplete="username"`.
    - **Password:** an `InputGroup` with id `login-password` and an addon button "Show" / "Hide" with `aria-pressed`.
    - **Submit button:** "Sign in", or "Signing in" with a spinner while busy.
    - **Wrong-app error:** when `getWrongAppMessage(error)` from `@footconnect/shared` returns a message, show a warning `Alert` titled "This is a Player account", with that message as its description.
    - **Other API errors:** a destructive `Alert` with `getLoginErrorMessage`.
    - **Note:** "Forgot your password? Ask your FootConnect Admin for a new temporary password."
    - **`ApiStatus`:** below the card, a dot and `apiStatusLine(…).label`.
  - **`fixtures.ts`, `signIn`:**
    - `getByLabel("Email", { exact: true })`
    - `getByLabel("Password", { exact: true })`
    - `getByRole("button", { name: "Sign in", exact: true })`
  - **`shell.e2e.ts`:** expect `getByText("Server online")` instead of the "LIVE SYSTEM" line.
- [ ] **Step 4: Run** the task verification, then `pnpm --filter @footconnect/desktop test:e2e --grep "session|shell"`. **Expected:** PASS. The wrong-app test still finds the API's sentence.
- [ ] **Step 5: Commit** with the subject `feat(desktop): sign-in form with inline errors and a plain server status [14.5]`.

### Task 15: Choose a new password

**Files:**

- Modify: `src/lib/auth/authStore.ts`, `src/lib/auth/authStore.test.ts`, `src/lib/auth/AuthContext.tsx`, `src/lib/auth/passwordChange.ts`, `src/lib/auth/passwordChange.test.ts`, `src/views/ChangePasswordView.tsx`
- Modify (e2e): `e2e/session.e2e.ts`

**Interfaces:**

- Produces:
  - The auth store getter `temporaryPassword: string | null`.
  - `useAuth().temporaryPassword`.
  - `passwordRules(newPassword: string, oldPassword: string): { longEnough: boolean; differs: boolean }`
  - `checkPasswordChange(v: { currentPassword: string; newPassword: string; confirmPassword: string; current: "temporary" | "current" }): FormCheck<ChangePasswordDto>`
- Removed: `passwordChangeProblem`.

- [ ] **Step 1: Write the failing tests.** In `authStore.test.ts`, use the file's `owner` and `setup()`.

```ts
const newOwner = { ...owner, mustChangePassword: true } as AuthUser;
const signInNewOwner = async () => {
  const { store } = setup({ signIn: { status: "signedIn", user: newOwner } });
  await store.signIn({
    email: "new.owner@footconnect.local",
    password: "Temp-1234",
  });
  return store;
};

it("keeps the password of a must-change sign-in in memory", async () => {
  expect((await signInNewOwner()).temporaryPassword).toBe("Temp-1234");
});
it("never keeps the password of a normal sign-in", async () => {
  const { store } = setup({});
  await store.signIn({
    email: "owner@footconnect.local",
    password: "password123",
  });
  expect(store.temporaryPassword).toBeNull();
});
it("forgets the temporary password once the password is changed", async () => {
  const store = await signInNewOwner();
  store.setUser(owner);
  expect(store.temporaryPassword).toBeNull();
});
it("forgets the temporary password on sign-out", async () => {
  const store = await signInNewOwner();
  await store.signOut();
  expect(store.temporaryPassword).toBeNull();
});
```

```ts
it("ticks the two rules as the owner types", () => {
  expect(passwordRules("abc", "Temp-1234")).toEqual({
    longEnough: false,
    differs: true,
  });
  expect(passwordRules("Temp-1234", "Temp-1234")).toEqual({
    longEnough: true,
    differs: false,
  });
});
it("names every problem next to its field", () => {
  expect(
    checkPasswordChange({
      currentPassword: "",
      newPassword: "short",
      confirmPassword: "other",
      current: "temporary",
    }),
  ).toEqual({
    ok: false,
    problems: [
      { field: "current-password", message: "Enter your temporary password." },
      { field: "new-password", message: "Use at least 8 characters." },
      { field: "confirm-password", message: "The two passwords don't match." },
    ],
  });
  expect(
    checkPasswordChange({
      currentPassword: "Temp-1234",
      newPassword: "Temp-1234",
      confirmPassword: "Temp-1234",
      current: "temporary",
    }),
  ).toEqual({
    ok: false,
    problems: [
      {
        field: "new-password",
        message:
          "Choose a password that is different from your temporary password.",
      },
    ],
  });
  expect(
    checkPasswordChange({
      currentPassword: "",
      newPassword: "a-new-password-1",
      confirmPassword: "a-new-password-1",
      current: "current",
    }),
  ).toEqual({
    ok: false,
    problems: [
      { field: "current-password", message: "Enter your current password." },
    ],
  });
});
it("builds the change-password body", () => {
  expect(
    checkPasswordChange({
      currentPassword: "Temp-1234",
      newPassword: "a-new-password-1",
      confirmPassword: "a-new-password-1",
      current: "temporary",
    }),
  ).toEqual({
    ok: true,
    input: { currentPassword: "Temp-1234", newPassword: "a-new-password-1" },
  });
});
```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/desktop test src/lib/auth`. **Expected:** FAIL.
- [ ] **Step 3: Implement** the store change, the check and the view.
  - **The store:** a closure variable `temporaryPassword`.
    - Set it in `signIn` after `settle`, when the signed-in user has `mustChangePassword`. Otherwise set it to `null`.
    - Clear it in `signOut`, in `restore`, and in `setUser` when `!user.mustChangePassword`.
    - Never write it to storage.
  - **`checkPasswordChange`:**
    - The limits are `PASSWORD_MIN_LENGTH` and `PASSWORD_MAX_LENGTH` from `@footconnect/shared`. Over the maximum: "Use at most N characters."
    - The same-as-current message for `current: "current"` is "Choose a password that is different from your current one."
    - The `input` is `changePasswordSchema.parse({ currentPassword, newPassword })`.
  - **`ChangePasswordView`:**
    - `current` is `"temporary"` when `user.mustChangePassword`, otherwise `"current"`.
    - When `current === "temporary"` and `temporaryPassword` is set, hide the first field and use the remembered value. Otherwise show the field, labelled "Temporary password" or "Current password".
    - The h1 is "Choose a new password".
    - The description is "You signed in with a temporary password. Choose one only you know." (forced) or "Change the password for your account." (voluntary).
    - Fields: "New password" (id `new-password`), with the two rules from `passwordRules` ticking live underneath, and "Type it again" (id `confirm-password`).
    - Submit: "Save and continue" (forced) or "Save password". On the forced screen, also a ghost button "Sign out instead".
  - **`session.e2e.ts`,** the temporary password test. It reloads the page (`openPath(page, "/")`) before saving, and a reload clears the remembered password, so the test covers both paths:
    - After sign-in, expect "You signed in with a temporary password." and `getByLabel("Temporary password", { exact: true })` to have a count of 0.
    - After the reload, fill `getByLabel("Temporary password", { exact: true })` with the temporary password. It replaces the "Current password" fill.
    - Fill "New password" (exact) and "Type it again", then click "Save and continue".
- [ ] **Step 4: Run** the task verification, then `pnpm --filter @footconnect/desktop test:e2e --grep "temporary password"`. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(desktop): first password without retyping the temporary one [14.5]`.

### Task 16: Pitch form rules

**Files:**

- Modify: `src/lib/pitchForm.ts`, `src/lib/pitchForm.test.ts`

**Interfaces:**

- Produces:
  - **Option labels:**
    - `SURFACE_OPTIONS`: "Artificial turf", "Natural grass", "Indoor parquet", "Concrete".
    - `FORMAT_OPTIONS`: "5v5", "7v7", "11v11".
    - `BUFFER_OPTIONS`: 0 "None", 5 to 45 "N minutes", 60 "1 hour".
    - `LEAD_TIME_OPTIONS`: 0 "Up to kick-off", 30 "30 minutes before", 60 "1 hour before", 120 "2 hours before", 180 "3 hours before", 240 "4 hours before", 360 "6 hours before", 720 "12 hours before", 1440 "24 hours before", 2880 "48 hours before".
  - **Amenities:**
    - `AMENITY_OPTIONS` in display order: LIGHTING, CHANGING_ROOMS, SHOWERS, LOCKERS, PARKING, CAFE, WIFI.
    - `AMENITY_LABELS: Record<(typeof AMENITY_OPTIONS)[number], string>`: "Floodlights", "Changing rooms", "Showers", "Lockers", "Parking", "Café", "Wi-Fi".
  - **Forms:** `durationLabel(minutes: number): string` returns "60 min". `PitchInfoForm` replaces `lat` and `lng` with `mapPosition: string`.
  - **Functions:**
    - `parseMapPosition(text: string): { lat: number; lng: number } | null`
    - `formatMapPosition(lat: number, lng: number): string` returns `"36.7538, 3.0588"`.
    - `parsePriceDzd(text: string): number | null`: digits and spaces only; returns a whole number of dinars.
    - `nextGameOptionRow(rows: readonly GameOptionRow[], key: string): GameOptionRow`
    - `checkNewPitch(form: NewPitchForm): FormCheck<CreatePitchInput>`
    - `checkPitchDetails(form: PitchDetailsForm): FormCheck<UpdatePitchInput>`
  - Removed: `buildCreatePitchInput`, `buildPitchDetailsUpdate`, `FormResult`.

- [ ] **Step 1: Write the failing tests**

```ts
const valid: NewPitchForm = {
  name: "Stade E2E",
  description: "",
  address: "Route de Ben Aknoun",
  city: "Algiers",
  mapPosition: "36.7576, 3.0122",
  surface: "ARTIFICIAL_TURF",
  amenities: [],
  bufferMinutes: 0,
  leadTimeMinutes: 120,
  gameOptions: [
    { key: "1", format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: "3000" },
  ],
};

it("reads the map position in the forms Google Maps copies", () => {
  for (const text of [
    "36.7538, 3.0588",
    "36.7538,3.0588",
    "  36.7538 ,  3.0588 ",
    "(36.7538, 3.0588)",
    "36.7538 3.0588",
  ]) {
    expect(parseMapPosition(text)).toEqual({ lat: 36.7538, lng: 3.0588 });
  }
  for (const text of [
    "",
    "36.7538",
    "36,7538, 3,0588",
    "abc, def",
    "36.7538, 3.0588, 12",
  ]) {
    expect(parseMapPosition(text)).toBeNull();
  }
});
it("explains an impossible position", () => {
  expect(checkNewPitch({ ...valid, mapPosition: "136.7, 3.05" })).toEqual({
    ok: false,
    problems: [
      {
        field: "new-pitch-map-position",
        message:
          "Latitude goes from -90 to 90 and longitude from -180 to 180. Check the order of the two numbers.",
      },
    ],
  });
});
it("reads a price in whole dinars", () => {
  expect(parsePriceDzd("8500")).toBe(8500);
  expect(parsePriceDzd(" 8 500 ")).toBe(8500);
  for (const text of ["", "8,500", "85.5", "-5", "abc"])
    expect(parsePriceDzd(text)).toBeNull();
});
it("builds the createPitch body from a valid form", () => {
  expect(checkNewPitch(valid)).toEqual({
    ok: true,
    input: {
      name: "Stade E2E",
      description: undefined,
      address: "Route de Ben Aknoun",
      city: "Algiers",
      lat: 36.7576,
      lng: 3.0122,
      surface: "ARTIFICIAL_TURF",
      amenities: [],
      bufferMinutes: 0,
      leadTimeMinutes: 120,
      photos: [],
      gameOptions: [
        {
          format: "FIVE_A_SIDE",
          durationMinutes: 60,
          price: { amountMinor: 300_000, currency: "DZD" },
        },
      ],
    },
  });
});
it("returns every problem, in field order", () => {
  expect(
    checkNewPitch({
      ...valid,
      name: "S",
      mapPosition: "36.7576",
      gameOptions: [{ ...valid.gameOptions[0], priceDzd: "" }],
    }),
  ).toEqual({
    ok: false,
    problems: [
      {
        field: "new-pitch-name",
        message: "Enter a name of at least 2 characters.",
      },
      {
        field: "new-pitch-map-position",
        message:
          "Paste both numbers with a comma between them, like 36.7538, 3.0588.",
      },
      {
        field: "option-price-1",
        message: "Game Option 1: enter a price above 0, in whole dinars.",
      },
    ],
  });
});
it("refuses two Game Options with the same Format and length", () => {
  const rows = [
    { key: "1", format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: "3000" },
    { key: "2", format: "SEVEN_A_SIDE", durationMinutes: 90, priceDzd: "8000" },
    { key: "3", format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: "3500" },
  ] as const;
  expect(checkNewPitch({ ...valid, gameOptions: [...rows] })).toEqual({
    ok: false,
    problems: [
      {
        field: "option-format-3",
        message:
          "Game Option 3 repeats Game Option 1. Change its Format or length.",
      },
    ],
  });
});
it("asks for a Game Option when none is left", () => {
  expect(checkNewPitch({ ...valid, gameOptions: [] })).toEqual({
    ok: false,
    problems: [
      { field: "add-option", message: "Add at least one Game Option." },
    ],
  });
});
it("suggests an unused Format and length for a new row", () => {
  expect(
    nextGameOptionRow(
      [
        {
          key: "1",
          format: "FIVE_A_SIDE",
          durationMinutes: 60,
          priceDzd: "3000",
        },
      ],
      "2",
    ),
  ).toEqual({
    key: "2",
    format: "FIVE_A_SIDE",
    durationMinutes: 90,
    priceDzd: "",
  });
});
```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/desktop test src/lib/pitchForm.test.ts`. **Expected:** FAIL.
- [ ] **Step 3: Implement** the rules.
  - **`parseMapPosition`:** strip the surrounding parentheses and spaces, then split on a comma or on spaces. Read it only when there are exactly two parts, each matching `^-?\d+(\.\d+)?$`.
  - **`nextGameOptionRow`:** try the formats in `FORMAT_OPTIONS` order and the durations in the order 60, 90, 120, 30, 150, 180. Return the first unused pair. When all 18 are taken, return 5v5 and 60 min; the duplicate check then explains it.
  - **`checkNewPitch` field order:** name, description, address, city, map position, then each Game Option row (duplicate first, then price), then `add-option`.
  - **`checkNewPitch` messages:**

    | Field        | Rule            | Message                                                                                          |
    | ------------ | --------------- | ------------------------------------------------------------------------------------------------ |
    | Name         | under 2         | Enter a name of at least 2 characters.                                                           |
    | Name         | over 100        | Keep the name to 100 characters or fewer.                                                        |
    | Description  | over 1000       | Keep the description to 1,000 characters or fewer.                                               |
    | Address      | under 5         | Enter the street address, at least 5 characters.                                                 |
    | Address      | over 200        | Keep the address to 200 characters or fewer.                                                     |
    | City         | under 2         | Enter the city.                                                                                  |
    | City         | over 100        | Keep the city to 100 characters or fewer.                                                        |
    | Map position | empty or unread | Paste both numbers with a comma between them, like 36.7538, 3.0588.                              |
    | Map position | out of range    | Latitude goes from -90 to 90 and longitude from -180 to 180. Check the order of the two numbers. |

  - **`checkPitchDetails`:** the same rules and messages, with the id prefix `pitch-details-`. Keep the current behaviour of sending an emptied description as `""`.
- [ ] **Step 4: Run** the test again. **Expected:** PASS. `PitchInfoFields`, `NewPitchForm` and `PitchDetailsEditor` fail the typecheck until Task 17 moves them over, so commit this task together with Task 17.

### Task 17: The New Pitch form and the Details tab

`PitchInfoFields` is shared by New Pitch and the Details tab, and `BookingRuleFields` by New Pitch and the Booking settings tab. This task changes both, so it moves the Details tab with them and updates every e2e label they change.

**Files:**

- Modify: `src/components/pitches/PitchInfoFields.tsx`, `BookingRuleFields.tsx`, `NewPitchForm.tsx`, `PitchDetailsEditor.tsx`, `src/views/NewPitchView.tsx`, `src/views/PitchesView.tsx` (the link copy)
- Create: `src/components/pitches/PitchPreviewCard.tsx`, `src/components/forms/DiscardChangesDialog.tsx`
- Modify (e2e): `e2e/pitches.e2e.ts`

**Interfaces:**

- Consumes: Task 16's helpers, plus `FieldProblem`, `problemFor` and `FormErrorSummary` (Task 13).
- Produces:
  - `PitchInfoFields(props: { value: PitchInfoForm; onChange: (patch: Partial<PitchInfoForm>) => void; idPrefix: string; problems: readonly FieldProblem[] })`
  - `BookingRuleFields`, props unchanged.
  - `DiscardChangesDialog(props: { open: boolean; onKeepEditing: () => void; onDiscard: () => void; title: string })`

- [ ] **Step 1: Update `pitches.e2e.ts` first,** for the creation part:
  - Click `getByRole("link", { name: "New Pitch" })`.
  - Fill `getByLabel("Name", { exact: true })` with "Stade E2E", `getByLabel("Street address")` with "12 Rue Didouche Mourad", and `getByLabel("Map position")` with "36.7538, 3.0588".
  - Click "Create Pitch" with the price still empty, then expect `getByText("Game Option 1: enter a price above 0, in whole dinars.")`.
  - Fill `getByLabel("Price").first()` with "3000".
  - Click `getByRole("button", { name: "Add Game Option" })` and fill `getByLabel("Price").nth(1)` with "4500".
  - Click "Create Pitch". Expect the h1 "Stade E2E", "Visible to Players" and "from 3,000 DZD", as today. The Pitch summary sits above the tabs, so it shows on every tab.
  - Expect `getByRole("tab", { name: "Operating Hours" })` to have `aria-selected="true"`, and `getByText("Stade E2E is created. Set its Operating Hours so Players can book it.")`. These replace the old assertion that the Details tab is selected.

  Then the edit part:

  - Click `getByRole("tab", { name: "Details" })` first, because a new Pitch opens on Operating Hours.
  - Rename with `getByLabel("Name", { exact: true })`. The button is "Save Pitch details", and the toast is `getByText("Pitch details saved.")`.
  - The Lead Time field is `getByLabel("Latest booking before kick-off")`, both for `selectOption("240")` and for the `toHaveValue("240")` check after the reload.

- [ ] **Step 2: Build the form.**
  - **`PitchInfoFields`:** shadcn `FieldSet`, `FieldLegend`, `Field`, `FieldLabel`, `FieldDescription` and `FieldError`.
    - **About the Pitch:**
      - Name.
      - Ground, a `NativeSelect` from `SURFACE_OPTIONS`.
      - Description: "Optional", with a counter "N / 1000".
      - "On site": a `Checkbox` grid from `AMENITY_LABELS`.
    - **Where it is:**
      - Street address.
      - City.
      - Map position, with the help text "In Google Maps, right-click the Pitch and click the two numbers at the top of the menu to copy them, then paste them here." When `parseMapPosition` reads it, show "Latitude `<lat>`, longitude `<lng>`" under it.
  - **`BookingRuleFields`:** `NativeSelect`s labelled "Buffer after each Booking" and "Latest booking before kick-off".
    - Help under the Buffer: "Kept free after each Booking for the changeover."
    - Help under the Lead Time: "The Lead Time: how close to kick-off a Team can still book."
  - **`NewPitchForm`:**
    - **Initial state:** the name, description, address and map position are empty; the city is "Algiers"; the ground is `ARTIFICIAL_TURF`; no amenities; Buffer 0; Lead Time 120; one row `{ key: "1", format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: "" }`.
    - **Each Game Option row:** a Format `NativeSelect` (id `option-format-<key>`), a length `NativeSelect` (id `option-duration-<key>`, labels from `durationLabel`), and a price `InputGroup` with the addon "DZD" (id `option-price-<key>`, label "Price").
    - **Removing rows:** a remove `Button` (icon `Trash2`, `aria-label="Remove Game Option N"`) shows when there is more than one row.
    - **Adding rows:** "Add Game Option" (id `add-option`) appends `nextGameOptionRow(rows, nextKey)`. Under it: "This Pitch will host `<Formats>`."
    - **Footer:** "Next, you set Operating Hours. Players can't book until you do.", then Cancel and Create Pitch.
    - **Cancel:** opens `DiscardChangesDialog` (title "Discard this new Pitch?") when the form differs from the initial state. Otherwise it navigates to `/pitches`.
    - **On success:**
      - `invalidatePitchQueries`.
      - `toast.success("<name> is created. Set its Operating Hours so Players can book it.")`.
      - Navigate to `/pitches/$id` with `search: { tab: "operating-hours-closures" }`.
  - **`PitchPreviewCard`,** headed "How Players see it":
    - The name, or "Your Pitch name".
    - "`<city>`".
    - "from `<formatDzd(lowest price × 100)>`".
    - The Format chips, the ground and the amenities.
  - **`NewPitchView`:** `PageHeader` with its breadcrumb, then a grid with the form (`1fr`) and a 320 px aside holding `PitchPreviewCard`.
  - **`PitchesView`:** the link "+ Add New Pitch" becomes "New Pitch", with a `Plus` icon.
  - **`PitchDetailsEditor`:** `PitchInfoFields` with the id prefix `pitch-details-`. Start from `formatMapPosition(pitch.lat, pitch.lng)`, check with `checkPitchDetails`, and show problems and the summary as in Task 13. The button is "Save Pitch details", and saving shows the toast "Pitch details saved." Remove its `FormBanner` and `useSaveMessage`.
- [ ] **Step 3: Run** the task verification, then `pnpm --filter @footconnect/desktop test:e2e --grep "Pitch"`. **Expected:** PASS. The Booking settings button and its status message are unchanged until Task 18.
- [ ] **Step 4: Commit** Tasks 16 and 17 together, with the subject `feat(desktop): New Pitch and Pitch details with inline errors, map position paste and a preview [14.5]`.

### Task 18: The Booking settings tab

**Files:**

- Modify: `src/components/pitches/PitchBookingSettingsEditor.tsx`
- Modify (e2e): `e2e/pitches.e2e.ts` (the Booking settings save)

**Interfaces:**

- Consumes: `BookingRuleFields` (Task 17).

- [ ] **Step 1: Update `pitches.e2e.ts`:** the button is "Save booking rules", and the status check becomes `getByText("Booking rules saved.")`.
- [ ] **Step 2: Implement:** `PitchBookingSettingsEditor` keeps `BookingRuleFields`. Its button becomes "Save booking rules", and saving shows the toast "Booking rules saved." Remove its `FormBanner` and `useSaveMessage`.
- [ ] **Step 3: Run** the task verification, then `pnpm --filter @footconnect/desktop test:e2e`, the whole suite, since this is the end of the slice. **Expected:** PASS.
- [ ] **Step 4: Commit** with the subject `feat(desktop): booking rules save with a toast [14.5]`. Then finish the slice.

---

## Part 6: Slice 14.6, the remaining forms

### Task 19: Game Options editor

**Files:**

- Modify: `src/lib/pitchForm.ts`, `src/lib/pitchForm.test.ts`, `src/components/pitches/PitchGameOptionsEditor.tsx`

**Interfaces:**

- Produces: `checkGameOptionDraft(draft: { format: MatchFormat; durationMinutes: number; priceDzd: string }, active: readonly { id: string; format: MatchFormat; durationMinutes: number }[], editingId?: string): FormCheck<CreateGameOptionInput>`. The field ids are `game-option-format` and `game-option-price`.

- [ ] **Step 1: Write the failing tests**

```ts
const active = [
  { id: "g1", format: "FIVE_A_SIDE", durationMinutes: 60 },
] as const;
it("refuses a second active Game Option with the same Format and length", () => {
  expect(
    checkGameOptionDraft(
      { format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: "3000" },
      active,
    ),
  ).toEqual({
    ok: false,
    problems: [
      {
        field: "game-option-format",
        message: "This Pitch already has an active 5v5, 60 min Game Option.",
      },
    ],
  });
});
it("lets an edited Game Option keep its own Format and length", () => {
  expect(
    checkGameOptionDraft(
      { format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: "3500" },
      active,
      "g1",
    ),
  ).toEqual({
    ok: true,
    input: {
      format: "FIVE_A_SIDE",
      durationMinutes: 60,
      price: { amountMinor: 350_000, currency: "DZD" },
    },
  });
});
it("asks for a price in whole dinars", () => {
  expect(
    checkGameOptionDraft(
      { format: "SEVEN_A_SIDE", durationMinutes: 90, priceDzd: "8,5" },
      active,
    ),
  ).toEqual({
    ok: false,
    problems: [
      {
        field: "game-option-price",
        message: "Enter a price above 0, in whole dinars.",
      },
    ],
  });
});
```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/desktop test src/lib/pitchForm.test.ts`. **Expected:** FAIL.
- [ ] **Step 3: Implement** `checkGameOptionDraft`. Then move the editor to the shadcn fields: `NativeSelect`, the `InputGroup` with "DZD", and `FieldError`. Use the check for both the add form and price edits, passing `editingId` when editing. Toasts replace its `FormBanner` and `useSaveMessage`.
- [ ] **Step 4: Run** the task verification. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(desktop): Game Options editor uses the form pattern [14.6]`.

### Task 20: Operating Hours and Closures

**Files:**

- Modify: `src/components/pitches/OperatingHoursEditor.tsx`, `src/components/pitches/PitchClosures.tsx`, `src/components/pitches/PitchOperatingHoursAndClosures.tsx`

**Interfaces:**

- Consumes: `addOperatingHoursRule` and `findRuleConflict` (`src/lib/operatingHours.ts`), unchanged.

- [ ] **Step 1: Move the editors to the shadcn fields.** Use `Field`, `NativeSelect` and `Input`. The existing error strings from `addOperatingHoursRule` and from the Closure form move from banners into a `FieldError` under the fieldset they belong to: "Add hours" or "Add a Closure". Saves show toasts.
- [ ] **Step 2: Run** the task verification, then `pnpm --filter @footconnect/desktop test:e2e --grep "Pitch"`. **Expected:** PASS.
- [ ] **Step 3: Commit** with the subject `feat(desktop): Operating Hours and Closures use the form pattern [14.6]`.

### Task 21: Admin forms and clean-up

**Files:**

- Modify:
  - `src/lib/adminPitchOwners.ts`, `src/lib/adminPitchOwners.test.ts`
  - `src/components/admin/pitch-owners/CreatePitchOwnerForm.tsx`
  - `src/components/admin/disputes/DisputeReasonField.tsx`
  - `src/components/admin/disputes/MatchResultDisputeDetail.tsx` (the reason field's `label` prop)
  - `src/components/admin/disputes/BookingOutcomeDisputeDetail.tsx` (its `<select>` becomes a `NativeSelect`, with labels unchanged; its reason field's `label` prop)
- Delete: `src/components/pitches/FormBanner.tsx`, `src/components/pitches/pitchFieldStyles.ts`, `src/components/pitches/useSaveMessage.ts`. Only delete each once grep finds no importer. `ErrorAlert.tsx` stays: `PitchOwnersList` and `TemporaryPasswordReveal` still use it, and `CreatePitchOwnerForm` moves to the shadcn `Alert`.
- Modify (e2e): `e2e/admin.e2e.ts`

**Interfaces:**

- Produces: `checkCreatePitchOwner(v: { email: string; displayName: string }): FormCheck<CreatePitchOwnerDto>`, with the field ids `owner-email` and `owner-display-name`.
- Removed: `parseCreatePitchOwnerInput` and `ParseCreatePitchOwnerResult`. `createPitchOwnerErrorMessage` stays.

- [ ] **Step 1: Write the failing tests**

```ts
it("asks for an email address and a display name", () => {
  expect(checkCreatePitchOwner({ email: "", displayName: " " })).toEqual({
    ok: false,
    problems: [
      {
        field: "owner-email",
        message: "Enter the Pitch Owner's email address.",
      },
      {
        field: "owner-display-name",
        message: "Enter the Pitch Owner's display name.",
      },
    ],
  });
});
it("explains an email address it can't read and a name that is too long", () => {
  expect(
    checkCreatePitchOwner({ email: "lina@", displayName: "x".repeat(51) }),
  ).toEqual({
    ok: false,
    problems: [
      {
        field: "owner-email",
        message: "Enter an email address like name@example.com.",
      },
      {
        field: "owner-display-name",
        message: "Keep the display name to 50 characters or fewer.",
      },
    ],
  });
});
it("builds the create body with trimmed values", () => {
  expect(
    checkCreatePitchOwner({
      email: " Lina@FootConnect.local ",
      displayName: " Lina Hamidi ",
    }),
  ).toEqual({
    ok: true,
    input: { email: "lina@footconnect.local", displayName: "Lina Hamidi" },
  });
});
```

- [ ] **Step 2: Run** `pnpm --filter @footconnect/desktop test src/lib/adminPitchOwners.test.ts`. **Expected:** FAIL.
- [ ] **Step 3: Implement** the check, the forms and the e2e changes.
  - **`checkCreatePitchOwner`:** `createPitchOwnerSchema` (`@footconnect/shared`) builds the input: it trims and lowercases the email, and trims the display name to 1 to 50 characters.
  - **`CreatePitchOwnerForm`:** labels "Email address" and "Display name", inline problems, and `FormErrorSummary` with the action "create this Pitch Owner". The one-time password panel (`TemporaryPasswordReveal`) and its "Shown once" status stay as they are.
  - **`DisputeReasonField`:** `Field`, `Textarea` and the counter "N / 500", kept exactly as the e2e test reads it. Both callers pass the label "Reason for the resolution" instead of "Resolution Rationale & Audit Reason (1 - 500 characters)\*". The reason message from `adminDisputes.ts` stays.
  - **`admin.e2e.ts`:**
    - After the empty submit, expect `getByText("Fix 2 things to create this Pitch Owner")` instead of the single alert.
    - "Email address \*" becomes "Email address", and "Display name \*" becomes "Display name".
    - The 409 message and "Resolution reason is required (1-500 characters)." are found with `getByText`.
    - `/Resolution Rationale/` becomes "Reason for the resolution".
  - Delete the three files once nothing imports them.
- [ ] **Step 4: Run** the task verification, then `pnpm --filter @footconnect/desktop test:e2e`. **Expected:** PASS.
- [ ] **Step 5: Commit** with the subject `feat(desktop): Admin forms use the form pattern; drop hand-made form styles [14.6]`. Then finish the slice.

---

## Finishing a slice

1. **Checks:** run the Verification line from Global Constraints. Slice 14.1 runs `pnpm gate:client` instead. Then run `pnpm --filter @footconnect/desktop test:e2e`, which needs Windows, Docker and Rust. Report any failure with its output; never skip it.
2. **Screenshots:** take before and after screenshots of every screen the slice changes, at 1280 × 800, plus 1024 × 640 for 14.2 and 14.4. Save them the way the mobile audit did: `docs/design/desktop-revamp-2026-12/before/` and `after/`, named `<screen>-<width>.png` (for example `today-1280.png`). To drive the window over CDP, start it with `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9223`.
3. **Pull request:** open a PR into `dev` that names the slice issue (`Closes #<n>`), shows the screenshots and lists the e2e changes. End the PR body with "🤖 Generated with [Claude Code](https://claude.com/claude-code)". Commit and push only when the owner asks.
4. **File list:** list every file created, moved or deleted in the slice, with its full path (root `CLAUDE.md`).
