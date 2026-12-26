# Dashboard App Bar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Windows title bar of the dashboard with an app bar the dashboard draws itself, so window and app look like one piece.

**Architecture:** The window opens without decorations. The window buttons and a drag strip live in their own small React root, so they survive a crash of the app. `OwnerShell` draws the app bar above the sidebar and a page panel that scrolls by itself; `PlainScreen` frames the screens without a sidebar.

**Tech Stack:** Tauri 2.13 window API, React 19.2, TanStack Router, Tailwind 4.3, shadcn on Base UI 1.9, Vitest 5, Playwright over CDP.

**Spec:** issue #278.

**Branch:** `feat/278-dashboard-app-bar`, worktree `.worktrees/278-app-bar`, one PR into `dev`. Paths below are relative to `apps/desktop` unless they start with `docs/`.

## Global Constraints

- The app bar is 44 px high, in the sidebar colour, with no line under it.
- No new Rust. No new colour token. No edits to `src/components/ui/`.
- Only `src/lib/appWindow.ts` may import `@tauri-apps/api/window`.
- Permissions added, and no others: `core:window:allow-close`, `core:window:allow-minimize`, `core:window:allow-toggle-maximize`, `core:window:allow-start-dragging`.
- Button names, exactly: `Minimize`, `Maximize` or `Restore`, `Close`. The window title stays `FootConnect Dashboard`; its minimum stays 1024 × 640.
- Hover uses `accent`. Close turns `destructive`.
- **Check after each task:** `pnpm --filter @footconnect/desktop typecheck`, `lint`, `test` and `build`, then the end-to-end tests the task names. They need Windows, Docker and Rust.
- **#277 is being built in another checkout** and also changes `e2e/fixtures.ts`. Keep the change there small, and rebase on `dev` before the PR.

## Stacking order

One table, because three tasks depend on it. Nothing between these and the root may create a stacking context.

| Layer | z-index |
| --- | --- |
| Root drag strip | 30 |
| App bar | 40 |
| Skip link, dialogs, sheets, menus (already set) | 50 |
| Window buttons | 60 |

Base UI's invisible modal backdrop has no z-index, so the app bar and the window buttons already sit above it.

## Review Focus

1. **A panel is open and the owner minimizes or maximizes.** The window responds and the panel stays open. Test: Task 4, "the window buttons work while the Booking panel is open".
2. **The keyboard scrolls the page right after it opens.** Today the document scrolls, so Page Down works at once. An inner panel loses that unless we handle it. Tests: Task 3, `pageScroll.test.ts` and "Page Down scrolls the page panel".
3. **The window changes state without our button** (snap, Win + arrow, double-click), sometimes in quick succession. The icon shows the final state. Test: Task 1, "keeps the newest answer when an older one arrives late".
4. **The app itself crashes.** The window can still be closed. Test: Task 1, "the window buttons stay when the app fails to render".
5. **Moving between Admin pages, which share one shell.** The next page starts at its top. Test: Task 3, "an Admin page opens at its top".

---

### Task 1: Window without decorations, with its own buttons

**Files:**
- Create: `src/lib/windowState.ts`, `src/lib/windowState.test.ts`, `src/lib/appWindow.ts`
- Create: `src/components/layout/WindowChrome.tsx`
- Create: `e2e/window.e2e.ts`
- Modify: `index.html`, `src/main.tsx`, `src/index.css`, `eslint.config.mjs`, `e2e/fixtures.ts`
- Modify: `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`

**Interfaces:**
- Produces, in `windowState.ts`:

```ts
/** The Tauri window calls, passed in so the rules are tested without Tauri. */
export interface WindowPort {
  minimize(): Promise<void>;
  toggleMaximize(): Promise<void>;
  close(): Promise<void>;
  isMaximized(): Promise<boolean>;
  onResized(handler: () => void): Promise<() => void>;
}
/** Follows whether the window is maximized. Reads once at creation, then after every resize. */
export function createWindowState(port: WindowPort): {
  subscribe(listener: () => void): () => void;
  getSnapshot(): boolean;
};
```

- Produces, in `appWindow.ts`: `appWindow: WindowPort` and `windowState`, both built from `getCurrentWindow()`.
- Produces: CSS variables `--app-bar-height: 44px` and `--window-controls-width: 138px` on `:root` in `index.css`.
- Produces, in `e2e/fixtures.ts`: `RunningApp.exited: Promise<void>`, the promise `launch()` already holds.

- [ ] **Step 1: Write the failing unit tests** in `windowState.test.ts`, with a fake port whose `isMaximized` answers are resolved by hand:
  - "starts as not maximized, then reads the window": snapshot is `false`; after the first answer `true`, it is `true` and listeners ran once.
  - "reads again after each resize": call the `onResized` handler, answer `false`, snapshot is `false`.
  - "keeps the newest answer when an older one arrives late": two resizes; answer the second `true`, then the first `false`; snapshot stays `true`.
  - "keeps the last state when the window cannot be read": reject an answer; snapshot is unchanged and nothing is thrown.
  - "does not notify when nothing changed": same answer twice, one notification.

- [ ] **Step 2: Run them.** `pnpm --filter @footconnect/desktop test windowState`. Expected: FAIL, module not found.

- [ ] **Step 3: Implement `createWindowState`.** Number each read and ignore any answer that isn't the latest. Run the tests again. Expected: PASS.

- [ ] **Step 4: Write `appWindow.ts` and its lint rule.** In `eslint.config.mjs`, add the pattern `@tauri-apps/api/window` with the message "Reach the window only through src/lib/appWindow.ts.", and add `src/lib/appWindow.ts` to the files where the rule is off.

- [ ] **Step 5: Turn off the title bar.** In `tauri.conf.json` add `"decorations": false` and `"shadow": true` to the window. In `capabilities/default.json` add the four permissions and name the window buttons in its description.

- [ ] **Step 6: Build `WindowChrome`.** Two fixed parts:
  - a full-width strip, `--app-bar-height` high, z-30, with `data-tauri-drag-region`. Tauri's own script handles dragging and double-click.
  - three `<button type="button">`, 46 px wide and full height, top right, z-60, with lucide `Minus`, `Square` or `Copy` (restore), and `X`. Each has an `aria-label` and a visible inset focus ring.
  - Each button calls `preventDefault()` on `mousedown`, so a click doesn't take focus from an open dialog. Keyboard focus still works.

- [ ] **Step 7: Mount it in its own root.** Add `<div id="window-chrome"></div>` after `#root` in `index.html`. In `main.tsx`, render `<WindowChrome />` there with a second `createRoot`. It comes last in the page, so the skip link stays the first stop.

- [ ] **Step 8: Write the end-to-end tests** in `window.e2e.ts`:
  - "the window buttons maximize, restore and close the app": click Maximize, expect a `Restore` button; click it, expect `Maximize`; click Close, then `await app.exited`.
  - "double-clicking the top strip maximizes the window": dispatch `mousedown` with `{ button: 0, detail: 2, bubbles: true }` on the drag strip and expect `Restore`. A real mouse double-click would start an operating system drag.
  - "the window buttons stay when the app fails to render": remove `#root` from the page with `page.evaluate`, then maximize. Expect `Restore`.

- [ ] **Step 9: Run** `pnpm --filter @footconnect/desktop test:e2e --grep "window|strip"`. Expected: PASS.

- [ ] **Step 10: Commit.** `feat(desktop): draw the window buttons in the app (#278)`

### Task 2: Sign in, password and startup screens

**Files:**
- Create: `src/components/layout/PlainScreen.tsx`
- Modify: `src/views/LoginView.tsx`, `src/views/ChangePasswordView.tsx`, `src/components/auth/StartupScreen.tsx`, `src/main.tsx`
- Test: `e2e/window.e2e.ts`

**Interfaces:**
- Consumes: `--app-bar-height` from Task 1.
- Produces: `PlainScreen({ children, className }: { children: ReactNode; className?: string })`. It renders the space under the strip, then `UpdateBanner`, then `<main id="main-content">`, in a column exactly as high as the window. Only `<main>` scrolls. Center the content with auto margins, so tall content is never cut off at the top.

- [ ] **Step 1: Write the failing test** "sign in fills the window without a scrollbar". At 1024 × 640 (`page.setViewportSize`), expect:

```ts
const sizes = await page.evaluate(() => {
  const main = document.querySelector("#main-content")!;
  return { page: document.documentElement.scrollHeight - innerHeight, main: main.scrollHeight - main.clientHeight, top: main.getBoundingClientRect().top };
});
expect(sizes).toEqual({ page: 0, main: 0, top: 44 });
```

- [ ] **Step 2: Run it.** Expected: FAIL, `top` is 0.

- [ ] **Step 3: Implement `PlainScreen` and use it** in the three screens in place of their `<main className="flex min-h-screen …">`. Remove `UpdateBanner` and `sidebarShown` from `main.tsx`. Two small effects, both intended: the banner now also shows on a password change opened from the account menu, and on "can't reach FootConnect".

- [ ] **Step 4: Run** the new test and `session.e2e.ts`. Expected: PASS.

- [ ] **Step 5: Commit.** `feat(desktop): run the plain screens to the top edge (#278)`

### Task 3: The app bar and the scrolling page panel

**Files:**
- Create: `src/components/layout/AppBar.tsx`, `src/lib/pageScroll.ts`, `src/lib/pageScroll.test.ts`
- Modify: `src/components/layout/OwnerShell.tsx`, `AppSidebar.tsx`, `PageHeader.tsx`, `src/components/brand/LogoLockup.tsx`
- Test: `e2e/shell.e2e.ts`

**Interfaces:**
- Consumes: the CSS variables from Task 1; `useCommandMenu()`, `SidebarTrigger`, `AlgiersClock`, `LogoLockup`.
- Produces: `AppBar()`, a `<header data-slot="app-bar">`. Its two controls, the sidebar toggle and Search, carry `data-app-bar-tool`. Task 4 uses both attributes.
- Produces, in `pageScroll.ts`:

```ts
/** Where a key moves the page panel, or null when the key does not scroll. */
export function pageScrollTarget(
  key: { key: string; shiftKey: boolean },
  panel: { scrollTop: number; clientHeight: number; scrollHeight: number },
): number | null;
```

- [ ] **Step 1: Write the failing unit tests** for a panel with `scrollTop` 500, `clientHeight` 600 and `scrollHeight` 2000. A page is 90% of the height.

| Key | Target |
| --- | --- |
| `PageDown`, `" "` | 1040 |
| `PageUp`, Shift + `" "` | 0 |
| `End` | 1400 |
| `Home` | 0 |
| `ArrowDown` | 540 |
| `ArrowUp` | 460 |
| `a` | null |

  Also: `PageDown` from 1300 gives 1400.

- [ ] **Step 2: Run them.** Expected: FAIL. Implement `pageScrollTarget`. Expected: PASS.

- [ ] **Step 3: Write the failing end-to-end tests** in `shell.e2e.ts`:
  - "the app bar holds the logo, the sidebar toggle, Search and the clock": inside `[data-slot="app-bar"]`, all four are visible, and Search opens the palette. `#main-content` has no Search button and no clock.
  - "nothing in the app bar overlaps at the smallest window": at 1024 × 640, sidebar open and then collapsed, the boxes of the logo, toggle, Search, clock and window buttons don't intersect and stay inside the window.
  - "Page Down scrolls the page panel": at 1024 × 640 on Today, press `PageDown` without clicking first. `#main-content` has `scrollTop > 0`, `window.scrollY` is 0, and the h1 is still in view.
  - "an Admin page opens at its top": as the Admin at 1024 × 640, add a 2000 px high block to `#main-content` with `page.evaluate`, scroll it to 300, and open Disputes from the sidebar. Expect `scrollTop` 0.

- [ ] **Step 4: Build `AppBar`** and move the logo, toggle, Search and clock into it. Left to right: logo, toggle, Search centered in the free space (at most 360 px wide), clock, then empty space `--window-controls-width` wide. Use `data-tauri-drag-region="deep"`, so the logo, clock and gaps drag while the buttons don't. `PageHeader` keeps the title and its breadcrumb or context line. Remove `SidebarHeader` from `AppSidebar`, and the collapsed-sidebar class and comment from `LogoLockup`.

- [ ] **Step 5: Lay out `OwnerShell`.** `SidebarProvider` becomes a column exactly as high as the window: `AppBar`, then a row holding `AppSidebar` and `SidebarInset`. Those two must stay direct siblings, because the panel's margins depend on it.
  - The sidebar is `fixed`: start it below the app bar and shorten it by the same height, through `className`.
  - `SidebarInset` has no top margin and scrolls vertically. Its children must not shrink.
  - When `pathname` changes, set the panel's `scrollTop` to 0.
  - On `keydown` while `document.activeElement` is `<body>` and the event isn't already handled, scroll to `pageScrollTarget` and prevent the default.

- [ ] **Step 6: Run** the unit tests, then `shell`, `today`, `schedule`, `pitches` and `admin` end-to-end tests. Expected: PASS.

- [ ] **Step 7: Commit.** `feat(desktop): one app bar above the sidebar and page (#278)`

### Task 4: Panels and dialogs below the bar

**Files:**
- Modify: `src/index.css`
- Test: `e2e/window.e2e.ts`

**Interfaces:**
- Consumes: `[data-app-bar-tool]` from Task 3 and shadcn's `data-slot` names.

- [ ] **Step 1: Write the failing tests:**
  - "the Booking panel opens below the app bar": open the seeded request from "Needs your action", as `today.e2e.ts` does. The top of `[data-slot="sheet-content"]` and of `[data-slot="sheet-overlay"]` is 44, and the panel's bottom is the window's height.
  - "the window buttons work while the Booking panel is open": click Maximize and expect Restore, with the dialog still visible. Restore it, then double-click the strip over Search as in Task 1. The window maximizes, the panel stays open and no palette opens. Find the buttons with `includeHidden: true`: Base UI hides everything outside an open dialog from assistive technology.
  - Repeat the first click with the command palette open.

- [ ] **Step 2: Run them.** Expected: FAIL, the panel's top is 0.

- [ ] **Step 3: Add the rules to `index.css`,** outside any `@layer` so they win over the generated classes:
  - The overlays (`dialog-overlay`, `alert-dialog-overlay`, `sheet-overlay`) start at `--app-bar-height`.
  - `sheet-content` starts there too, and is shorter by the same height.
  - While one of those overlays is in the page, `[data-app-bar-tool]` has `pointer-events: none`, so a press there reaches the bar and drags the window.

- [ ] **Step 4: Run the whole suite.** `pnpm --filter @footconnect/desktop test:e2e`. Expected: PASS.

- [ ] **Step 5: Commit.** `feat(desktop): open panels and dialogs below the app bar (#278)`

### Task 5: Documentation, screenshots and the real window

**Files:**
- Modify: `AGENTS.md` in `apps/desktop` only. Its `CLAUDE.md` just points to it.
- Create: `docs/design/desktop-app-bar-2026-12/before/` and `after/`

- [ ] **Step 1: Update the guide.** Describe the app bar, `WindowChrome` and its separate root, `PlainScreen`, the slimmer `PageHeader`, the page panel as the scroll area, the stacking order, and the `appWindow.ts` rule.

- [ ] **Step 2: Take screenshots** of sign in, Today, Today with the Booking panel, and Schedule, at 1280 × 800 and 1024 × 640. Capture the whole window from the desktop, since a page screenshot misses the old title bar. Take the "before" set from a build of `dev`.

- [ ] **Step 3: Check the real window on Windows 11,** at 100% and 150% scaling, and record each result in the PR:
  - Drag by an empty part, the logo and the clock. Drag to the top and side edges to snap. Win + each arrow key.
  - Drag a maximized window down to restore it.
  - Resize from every edge and corner, including the one beside Close. It stops at 1024 × 640.
  - Maximized, nothing is cut off at the edges and the taskbar stays visible.
  - The corners are rounded, with a shadow and no bright line around the window.
  - The taskbar and Alt+Tab show the name and icon.
  - Tab reaches the window buttons with a visible ring. The skip link is the first stop.

  Anything that can't be checked is reported as not checked, never as passed.

- [ ] **Step 4: Run** `pnpm typecheck && pnpm lint && pnpm test`, `pnpm gate:client` and the full desktop end-to-end suite on the rebased branch. Expected: PASS.

- [ ] **Step 5: Commit** `docs(desktop): describe the app bar (#278)` and open the PR into `dev`, closing #278.
