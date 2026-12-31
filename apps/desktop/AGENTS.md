# Owner dashboard desktop app (`apps/desktop`)

The Pitch Owner and Admin dashboard as a Windows desktop app (Tauri 2). It replaced the old browser dashboard at the Spec 12 cutover (#131). Decision: `docs/adr/0004-owner-dashboard-is-a-tauri-desktop-app.md`. Venue install steps: `docs/operations/desktop-install.md`. Conventions: issue #111. Session model: issue #110.

## Rules

- **API calls only through `src/lib/api.ts`** (`@footconnect/api-client` with TanStack Query). Never call `fetch` for the API.
- **Query keys only from `src/lib/queryKeys.ts`.** Every query, invalidation and loader builds its key there. No inline keys.
- **Design values only from token variables.** Colours, radii and fonts come from the CSS variables `src/lib/themeVars.ts` builds from `@footconnect/ui`. To add one, add the token to `packages/ui/src/tokens.ts` first, then map it in `themeVars.ts` and `index.css`. Tailwind's default palette is switched off, so `bg-zinc-800` does not exist.
- **shadcn primitives are added with the CLI, never hand-edited**: `pnpm dlx shadcn@latest add <name>` from `apps/desktop`. They land in `src/components/ui/` and pick up the theme by themselves. Wrap or compose them in `components/<feature>/` instead of changing them.
- **`invoke` only in `src/lib/credentials.ts`** (ESLint enforces this). It is the only bridge to Rust.
- **The window only through `src/lib/appWindow.ts`** (ESLint enforces this): minimize, maximize, close, hiding in the tray and whether it is maximized.
- **Windows alerts only through `src/lib/windowsAlert.ts`** (ESLint enforces this).
- **Start with Windows only through `src/lib/autostart.ts`** (ESLint enforces this).
- **Files only through `src/lib/saveFile.ts`** (ESLint enforces this). The save dialog is what allows writing: it adds the one file the owner chose, so never give the `fs` permissions a scope.
- **Gates are for UX.** `beforeLoad` redirects keep users on pages that make sense for them; the API's role checks are what refuse access (ADR 0002).
- **Typed links**: `<Link to="/pitches/$id" params={…}>` and `navigate({ to })`, never string `href`s built by hand.
- **`src/routeTree.gen.ts` is generated** by the router plugin when Vite runs. It is committed; never edit it.
- **Rust stays minimal**: the Tauri shell, the tray, official plugins and the credential commands. Anything else is a new decision (ADR 0004).
- Use `GLOSSARY.md` terms in code and copy: _Team_, _Booking_, _Game Option_, _Pitch Owner_.

## Stack

Tauri 2.13 (WebView2), Vite 8, React 19.2, TypeScript, TanStack Router 1.170 (file-based) and TanStack Query 5, Tailwind CSS 4.3, shadcn CLI 4 on Base UI 1.9 (style `base-vega`), lucide icons, Vitest 5. Rust side: `tauri` 2.13, `tauri-plugin-updater`, `tauri-plugin-process`, `tauri-plugin-single-instance`, `tauri-plugin-notification`, `tauri-plugin-autostart`, `tauri-plugin-dialog`, `tauri-plugin-fs`, `keyring-core` with `windows-native-keyring-store`.

**These versions are newer than most training data.** Check the installed package's types, or its docs for this version, before using an API. In particular, shadcn's Base UI components differ from the Radix ones in most examples (for instance `render` props instead of `asChild`), and Tailwind 4 has no `tailwind.config.js`. Base UI ships its docs in `node_modules/@base-ui/react/docs/`.

## Structure

```
apps/desktop/
├── src/
│   ├── main.tsx            theme, auth store, router, providers
│   ├── index.css           Tailwind + the @theme inline bridge to the token variables
│   ├── routeTree.gen.ts    generated, committed, never edited
│   ├── routes/             thin route files: createFileRoute + beforeLoad/loader
│   │   ├── __root.tsx      router context { queryClient, auth }, the skip link
│   │   ├── login.tsx
│   │   ├── _authenticated.tsx            session and password-change gates
│   │   └── _authenticated/
│   │       ├── index.tsx                 Today
│   │       ├── requests/                 the list, and $id/offer.tsx (Pitch Owners only)
│   │       ├── schedule.tsx, pitches/
│   │       ├── tournaments/              Pitch Owners only (route.tsx): the list, /new, and one at $id/
│   │       ├── insights.tsx              Pitch Owners only; the period and the Pitch are in the address
│   │       ├── change-password.tsx       (no navigation)
│   │       └── admin/route.tsx           Admin gate, renders <Outlet/>; /admin opens /admin/pitch-owners
│   ├── views/              page bodies (<Name>View.tsx)
│   ├── hooks/              CLI-generated with the shadcn primitives (use-mobile), never edited
│   ├── components/
│   │   ├── ui/             shadcn primitives (CLI only)
│   │   ├── brand/          LogoLockup (the kick-off mark and wordmark)
│   │   ├── layout/         WindowChrome (window buttons, drag strip), AppBar, OwnerShell (app bar, sidebar and
│   │   │                   <main id="main-content">), PlainScreen (screens without a sidebar), AppSidebar,
│   │   │                   AccountMenu, PageHeader, CommandMenu (Ctrl+K), AlgiersClock
│   │   └── <feature>/      feature components
│   └── lib/                api, auth/, credentials, queryKeys, themeVars, pure helpers + tests
├── e2e/                    end-to-end smoke suite (see below)
│   ├── runner/             run.ts (the test:e2e command) and config.ts (pure parts + tests)
│   ├── fixtures.ts         the shared app window over CDP, Credential Manager and API helpers
│   └── *.e2e.ts            Playwright tests
└── src-tauri/              standalone Cargo project (no Rust workspace)
    ├── src/main.rs         as generated
    ├── src/lib.rs          plugins and commands
    ├── src/tray.rs         the tray icon, its menu, and opening the window
    ├── src/credentials.rs  the three Credential Manager commands, with tests
    ├── build.rs            declares the commands so capabilities govern them
    ├── capabilities/default.json
    ├── icons/              from packages/ui/brand/kickoff-mark.svg (see packages/ui/brand/README.md)
    └── tauri.conf.json
```

**Live data.** `components/bookings/NewRequestAlert.tsx`, mounted once in `_authenticated.tsx`, refreshes the action queue and raises the new-request alert. Booking lists refresh through `refetchInterval: LIVE_REFRESH_MS` (`lib/liveRefresh.ts`); use it for any new Booking list, except on Insights, which reads months of Bookings and has its own (`INSIGHTS_REFRESH_MS`).

**Direct Bookings (#328).** `BookingPanelsProvider` (`components/bookings/BookingPanels.tsx`), mounted in `_authenticated.tsx`, holds the New booking panel and the panel of one Direct Booking. Open them from anywhere with `useBookingPanels()`. Only a Pitch Owner may call the Direct Booking endpoints (an Admin gets a 403), so check `hasDirectBookings` before querying. The rules and words are in `lib/directBookings.ts`.

**Weekly Bookings (#329).** Their dates are Direct Bookings, so they share the panels and the query key prefix. `useWeeklyDates` (`components/bookings/`) checks the dates of a new or extended one as the form changes, and saves only once the owner has agreed to the exact list of clashes and warnings on screen. The check never carries the customer's details, because it is cached. The rules and words are in `lib/weeklyBookings.ts`.

**Tournaments (#367, #368).** `views/TournamentsView.tsx`, `TournamentView.tsx` and `NewTournamentView.tsx`, with `components/tournaments/`. The rules and words are in `lib/tournaments.ts`, those of the New tournament form in `lib/newTournament.ts`, and those of a match in `lib/tournamentMatches.ts`.

- `useNewTournament` holds the times of a tournament before it's published. They belong to the Pitches, days, hours, places and match length they were proposed for, so changing one of those hides them, and changing it back brings them back. The API checks them against the calendar every 15 seconds while they are on screen.
- A clash, or times the API refuses, stops the owner before the review and before publishing. Warnings need "Publish anyway", which counts only for the warnings on screen: they are checked once more, and nothing is sent when they have changed.
- After a lost answer the check pauses, because the published tournament's own matches would look like clashes. "Try again" sends the same request with the same key.
- `EntryActions` (accept, decline, the Entry Fee) is the same on a tournament's page and in Needs your action. Needs your action also reads `getTournamentsToAnswer`: when it or the action queue fails, the other still shows, and only the count is unavailable.
- The query keys of published tournaments start with `queryKeys.tournamentsAll()`, so one invalidation refreshes the list, the page and Needs your action. Matches take time from the Pitches and Entry Fees count in Insights, so publishing and every command on a tournament or a match go through `refreshTournaments`, which also calls `invalidateOwnerBookingQueries`. A paid mark refreshes Insights.
- The panel of one match is held by `BookingPanelsProvider` too: `openTournamentMatch(tournament, matchId, focusAfter)`. A score or a move can take away what opened the panel, now or once the page has refreshed, so `focusAfter` is the id of something on the page that stays and can take the focus.
- `useTournamentCommand` runs its commands. It doesn't wait for the refresh, because no panel closes while a command is pending.
- The API says what a match allows (`hasTime`, `canMove`, `missingScore`), so never work that out here. Whether a Team can still be removed is the one rule copied from it (`hasMatchesLeft`, the API's `isStillIn`).
- A tournament match with two Teams also has a Booking. Today and Schedule read the matches with `getTournamentMatches` and leave those Bookings out (`ordinaryBookings`).
- The API refuses an Admin, as for Insights. An Admin's Today and Schedule show the Bookings of the matches instead.
- A day field is a `DayInput`: without a latest day, Chromium takes years of six digits.

**A Player's tournament (#381).** Requests lists the proposals (`components/tournaments/TournamentProposals.tsx`) and `views/TournamentOfferView.tsx` makes the offer. Their rules and words are in `lib/tournamentProposals.ts`.

- What the Pitch Owner can do comes from `ownerActions` (`lib/tournaments.ts`), the shared `tournamentActions` for them. Never compare the state or the Host in a component to show a button.
- A proposal isn't in the list of tournaments. `proposalsQuery` (`lib/tournamentQueries.ts`) reads those that wait for the owner or for the Host, and an offer brings the times it holds. Requests, its badge, Needs your action and Schedule share it. An offer is never on Today: its first match is at least 4 days away, and it waits 2.
- An offer is the schedule step of a New tournament, with the Price as its second step. `useNewTournament` runs both. The Host chooses the closing date later, so an offer goes by the earliest one, which moves on with the clock: times are proposed for an hour later (`offerCloses`) and checked against the real limit (`earliestClosing`).
- A Pitch's `city` is part of its address. Its City is `cityAt` its position, as in the API (`pitchesInCity`).

**Insights (#335, #336).** `views/InsightsView.tsx` and `components/insights/`; the periods, words and grid rules are in `lib/insights.ts`, the exported file in `lib/insightsExport.ts`. The API works out every number, so never add one up here.

- One answer holds the numbers, the hours and the requests, so they load, fail and retry as one. The Pitch list is a second area, and the unpaid Bookings a third.
- Text that someone typed goes through `typedText` in the exported file, so Excel never runs a name as a formula.
- The numbers change with any Booking: `invalidateOwnerBookingQueries` refreshes them, and an open page asks again each minute (`INSIGHTS_REFRESH_MS`).
- The API refuses an Admin, so `getOwnerNavItems` leaves Insights out for them and `pitchOwnerGate` sends them home.
- A `validateSearch` must set what it rejects to `undefined`, not leave it out: the router lays the result over the raw address, so a key left out comes back.

**Windows alerts (#317).** `components/bookings/OwnerAlerts.tsx`, mounted beside it, tells a Pitch Owner about new requests, 1-hour reminders, cancellations and Players' tournaments while they use another app. Each time the action queue is read, it also reads `GET /notifications`; `lib/ownerAlerts.ts` holds the rules and the words. It calls `showWindowsAlert` only when `isWindowInFront()` (`lib/appWindow.ts`) is false. Only an installed build shows it under FootConnect's name: `tauri dev` borrows PowerShell's, and an exe copied out of `target/debug` shows no banner at all.

**Timers in the background (#317).** wry doesn't tell WebView2 that the window is minimized, so the page stays `visible` and Chromium never slows its timers: the 15-second refresh keeps its pace without any browser flag. Measure again if a WebView2 or wry update changes that.

**Owner pages** wrap themselves in `<OwnerShell>` and start with `<PageHeader title=…>`, which holds the title and the breadcrumb or a context line such as Today's date, and takes page buttons as `actions`. The app bar above them holds the logo, the sidebar toggle, Search (Ctrl+K opens the command palette) and the Algiers clock. The account menu (who is signed in, their Role, a Pitch Owner's Settings, Change password, Sign out) sits in the sidebar footer, with the update card. The Admin pages use the same shell; the sidebar's Admin group links them. Navigation items live in `lib/ownerNavigation.ts` as typed paths with icon keys: Today, Requests, Schedule, Pitches, with Tournaments (after Schedule) and Insights for a Pitch Owner; the active item follows its `isRouteActive`, because Disputes also covers match result disputes. The window's minimum width (1024 px) keeps the sidebar on screen; it collapses to icons with Ctrl+B.

**The window (#278).** The window has no Windows title bar (`decorations` is off); the app draws its own.

- `WindowChrome` holds the window buttons and a strip that moves the window. `main.tsx` mounts it in a React root of its own (`#window-chrome`), so the window can be closed even when the app fails to render.
- `--app-bar-height` and `--window-controls-width` in `index.css` are the space it takes. `OwnerShell` fills it with `AppBar`; every screen without a sidebar wraps itself in `PlainScreen`, which leaves it empty and shows the update banner below it.
- The document never scrolls. `<main id="main-content">` does, so the scrollbar stays clear of the window buttons. `OwnerShell` sends page keys there when the focus is on the app bar, the sidebar or nothing (`lib/pageScroll.ts`), and leaves them to the browser after a click inside the page, so the Pitch board still scrolls, and returns to the top on a new page.
- Stacking order: drag strip 30, app bar 40, dialogs, sheets, menus and the skip link 50, window buttons 60. `index.css` starts dialogs' backdrops and sheets below the app bar, and turns off its buttons (`data-app-bar-tool`) while one is open, so the bar then only moves the window.

**Closing, the tray and one instance (#318).**

- Every way of closing the window (its button, Alt+F4, the taskbar) asks `hideOnClose` in `lib/appWindow.ts`. `lib/keepRunning.ts` holds the rule: hide for a signed-in Pitch Owner whose setting is on, otherwise destroy the window, which quits the app. The first hide on a PC raises a Windows alert.
- The tray icon is made in Rust (`tray.rs`), so it opens and quits the app even when the page has failed. Its **Quit** always quits.
- `single-instance` is registered before every other plugin. A second start opens the running window and exits.
- One instance runs per app identifier. `tauri dev` adds `.dev` to it and the end-to-end suite builds with its own, so neither is swallowed by an installed dashboard in the tray. Two `tauri dev` still share one.
- "Keep running" is in `localStorage`. "Start with Windows" is Windows' own startup entry, named after the product, with "(dev)" added in `tauri dev`. Turning it on there registers the development build, so turn it off again.

Routes use directory form: `pitches/$id/index.tsx` is the Pitch page, so any route added under `pitches/$id/` is its sibling, not a child it lays out. A layout route is `<name>/route.tsx`. The old dashboard's `/pitches/$id/availability` redirect was dropped on purpose (#124): a desktop app receives no old links.

## Sessions

The desktop app signs in with `surface: "desktop"` (Pitch Owners and Admins). The API returns the refresh token in the response body and never sets a cookie.

- The access token stays in memory (`lib/api.ts`). The refresh token lives in **Windows Credential Manager**, under service `FootConnect` and an account named after the API host (`localhost:4000`), so dev, test and pilot builds never share a session.
- `lib/auth/session.ts` holds the rules: restore at launch, renew every 10 minutes, store each rotated token right away, delete it **only** on a 401 or 403, keep it on any other failure (the app offers a retry), and always delete it on sign-out.
- `lib/auth/authStore.ts` keeps the signed-in user outside React, so route gates read it at the moment they run. Components use `useAuth()`.

## Configuration

`VITE_API_URL` is the API base URL (`.env.example`). `tauri dev` and a plain `vite build` fall back to `http://localhost:4000`; `tauri build` fails without it, so an installer never points at a developer's machine. The value is baked into the bundle.

The API must allow the webview's origin: `http://tauri.localhost` in an installed build (`useHttpsScheme` is off), `http://localhost:1420` in development.

## Running

One-time setup on Windows:

1. **Microsoft C++ Build Tools** with the "Desktop development with C++" workload.
2. **Rust** through rustup, with the `stable-msvc` toolchain (`rustup default stable-msvc`).
3. **WebView2 Runtime**, already present on Windows 10 (recent) and 11.

```bash
pnpm --filter @footconnect/api dev                  # the API on :4000
pnpm --filter @footconnect/desktop tauri dev        # Vite on :1420 + the app window
pnpm --filter @footconnect/desktop test             # Vitest (lib/ and the e2e runner's pure parts)
pnpm --filter @footconnect/desktop typecheck
pnpm --filter @footconnect/desktop lint
pnpm --filter @footconnect/desktop build            # frontend only, no Rust (what Turbo and CI run)
cd apps/desktop/src-tauri && cargo test             # Rust tests (credentials)
VITE_API_URL=https://… pnpm --filter @footconnect/desktop tauri build   # NSIS installer
```

The package has no `dev` script on purpose, so the root `pnpm dev` never needs Rust. Turbo builds the frontend only.

To drive the window from a script, start it with `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9223` and connect over CDP.

## End-to-end smoke suite

A Playwright suite in `e2e/` that drives the real app (WebView2, Credential Manager, the route gates, the API over CORS) through WebView2's debug port. Spec #130, runner and session suite #137, area tests #138.

**Prerequisites:** Windows, Docker running, and the Rust setup above. No Supabase or Upstash: the runner refuses to start unless every database and Redis URL points at localhost.

```bash
pnpm --filter @footconnect/desktop test:e2e                   # the whole suite
pnpm --filter @footconnect/desktop test:e2e --grep "restart"  # extra arguments go to Playwright
```

The runner (`e2e/runner/run.ts`) does two things at once. It builds a debug app with the test API baked in (`tauri build --debug --no-bundle`, into `src-tauri/target/e2e` so it never rebuilds over `tauri dev`; the first build in a checkout takes minutes, later ones seconds). Beside it, it starts the integration Docker services (`apps/api/docker-compose.test.yml`), creates, migrates and seeds a database of its own (`footconnect_e2e_<pid>`) with the unified seed (`docs/seed-accounts.md`), and starts the API on a test port (4100 or the next free one) with `NODE_ENV=development`. Then it opens the app **once**, runs Playwright against that window and tears everything down, even on failure: it closes the app, stops the API, drops the database, deletes the `localhost:<test port>.FootConnect` Credential Manager entry and the WebView2 profile, and stops the containers if it started them. Leave the window open until the suite ends. Your own `localhost:4000` session is never read or written. Logs and failure traces land in `e2e/.output/`.

- **One window** (`e2e/fixtures.ts`): no test opens or closes the app. A test starts with `dashboard.as(accounts.pitchOwner)`, which loads Today afresh and signs in only if another account, or none, is signed in, or with `dashboard.signedOut()`. Playwright projects group the tests by account, so stay on the group's account where you can. A reload stands in for a restart: it restores the session from Credential Manager the same way. The run stops after three failures. `testSession.isStored()` reads Credential Manager through `cmdkey`. `testApi` does setup the app has no screen for; it is the one place outside `src/lib/api.ts` that calls the API with `fetch`, because it stands in for another client, not the app. Seeded accounts and the seed password are named once, in `fixtures.ts`; update them with `docs/seed-accounts.md`.
- **Tests** are `e2e/*.e2e.ts`. Select by role and visible text; use `data-testid` only where text is ambiguous. The runner's pure parts (`e2e/runner/config.ts`) have Vitest tests that run with `pnpm test`.
- **Shared seed data**: the whole suite runs on one seeded database. A test that answers a seeded open item (`requests.e2e.ts` confirms the Booking request) goes in the `answer-seed` Playwright project in `e2e/playwright.config.ts`, which runs after the rest; `new-request.e2e.ts`, which makes a new Booking request, runs after that. `window-close.e2e.ts` hides the shared window, starts the app a second time, then closes it for good, so it runs last of all. A test that maximizes or resizes the window puts it back. The Pitch Owner can submit a match score only after the match has ended, so `match-fixture.e2e.ts` checks the seeded played match and the score the owner already entered, not the submit form.
- **When to run it:** before a PR that changes a desktop flow, and as the cutover gate (Spec 12, #131). It is not part of `pnpm test`, Turbo or CI.
- A debug build never checks for updates, so the suite does not reach GitHub.

## CI, releases and updates

**CI.** The Ubuntu `build` job typechecks, tests and builds the frontend on every PR. The `desktop` job in `.github/workflows/ci.yml` runs on `windows-latest` only when a PR or push changes `apps/desktop/src-tauri/**`, `ci.yml` or the version of an `@tauri-apps/*` package in `pnpm-lock.yaml`; otherwise it is skipped. It makes a **debug** installer with `tauri build --debug`, a placeholder `VITE_API_URL` and `src-tauri/tauri.ci.conf.json` (updater artifacts off, since CI has no signing key), then runs `cargo test`. The optimised build happens only in `desktop-release.yml`. CI also runs on pushes to `dev`, because PRs can only read caches saved there.

**Releasing.** Bump `version` in `src-tauri/tauri.conf.json` (and `Cargo.toml`), merge, then push the tag `desktop-v<version>`. `.github/workflows/desktop-release.yml` fails unless the tag equals that version, builds the NSIS installer with `tauri-action@v1`, and creates a **draft** GitHub Release holding the installer, its `.sig` and `latest.json`. Check the draft, then publish it by hand. The repository variable `VITE_API_URL` (the pilot API URL) is required; the build fails without it. Releases belong to the desktop app: any other release in this repo must be marked **prerelease**, so it never becomes `releases/latest` (#112).

**In-app update.** At launch, once the launch session step has finished (restored, signed out or unreachable), `lib/updates.ts` calls the updater's `check()` against `https://github.com/titaosahraoui/Project_Foot/releases/latest/download/latest.json`. If an update exists, `UpdateBanner` offers "Restart to update", which downloads, installs (NSIS per-user, no UAC) and relaunches. It checks again each time the window is opened from the tray, because the app can run there for weeks. A failed check is logged and ignored; nothing checks while the owner works; `tauri dev` and `tauri build --debug` never check. The updater and process plugins are imported only in `lib/updates.ts` (ESLint enforces this).

**Updater key custody (#112).** Generate the key pair once with `pnpm --filter @footconnect/desktop tauri signer generate`. The public key goes in `plugins.updater.pubkey` (committed). The private key and its password are stored in three places: the GitHub secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, the maintainer's password manager, and an encrypted offline copy. **Never commit the private key.** Losing it means installed apps can no longer verify updates, so the app must be reinstalled by hand at every venue. A local `tauri build` needs both variables set, because `createUpdaterArtifacts` is on.

**Code signing is off for the pilot.** `bundle.windows.signCommand` is deliberately **absent**: Tauri runs any value there, and an empty string fails the bundle step ("program path has no file name"), so the hook cannot sit in the config as an empty placeholder. When a revisit trigger fires (listed in #112, with the SSL.com OV + eSigner plan), add `"signCommand"` under `bundle.windows`. Until then venue installs follow `docs/operations/desktop-install.md` (SmartScreen, Smart App Control).
