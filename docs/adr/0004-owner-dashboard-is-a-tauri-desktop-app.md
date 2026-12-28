# The owner dashboard is a Windows Tauri desktop app, not a Next.js web app

> **Status:** the cutover is done (Spec 12, #131): `apps/web`, Next.js and the API's `web` surface and refresh cookie are gone.
>
> **Later change (Spec 21, #318):** closing the window no longer always quits. For a signed-in Pitch Owner it hides the window and the app stays in the tray, so Windows alerts keep arriving. Admins and a signed-out app still quit, and a Pitch Owner can turn it off in Settings. OS notifications, the tray icon and starting with Windows are therefore no longer out of scope. They use Tauri's tray and three official plugins (`notification`, `single-instance`, `autostart`), so the Rust side stays minimal. Offline mode is still out of scope.

The dashboard that Pitch Owners and Admins use moves from the Next.js web app (`apps/web`) to a Windows desktop app built with Tauri 2 (`apps/desktop`: React, TypeScript, Vite, shadcn/ui themed from `@footconnect/ui`, TanStack Router). One app serves both Roles, behind the same Role gate the web app has today: it rejects Player accounts, and the API's role checks remain the real enforcement (ADR 0002). It is a faithful port of Spec 3's information architecture (Today, Requests, Schedule, Pitches, Admin) and its current flows, not a redesign. `apps/desktop` is built next to `apps/web` until it reaches parity, and then `apps/web` and Next.js are deleted in one cutover. No hosted web dashboard remains.

We chose this to prepare for venue equipment. Pitch Owners will connect cameras, and a vision model will detect players and the ball to produce match stats. That needs access to local devices, files and processes that a browser tab does not give. The camera and vision work is a separate future effort and not part of this decision, but nothing here may foreclose it.

## Considered Options

- **Keep Next.js and ship it as a static export inside Tauri**: rejected because the dashboard would still carry App Router conventions with no server behind them. Server components, route handlers and middleware don't work in a static export, so Next.js would add build complexity for features we can't use. Vite with TanStack Router is the plain single-page app that Tauri expects.
- **Run the web dashboard and the desktop app side by side**: rejected because two clients for the same Roles would double the work on every dashboard change. Camera features would only exist on the desktop app anyway, so owners would end up with two dashboards that don't match.
- **Electron**: rejected because it ships a full Chromium and Node.js runtime with every install, which makes installers and updates larger than Tauri's, which uses the WebView2 runtime that Windows already has. Tauri also leaves room for native vision code later.

## Consequences

- **Windows only** for the pilot. macOS and Linux builds would be a new decision.
- **Rust stays minimal**: the Tauri shell, official plugins, and one small credential-store command that keeps the refresh token in Windows Credential Manager. Whether vision runs in Rust or in a Python sidecar is decided by the vision effort.
- **Distribution** is an installer plus the Tauri updater, published to GitHub Releases. Code signing is a separate decision.
- **Sessions change.** The webview runs at `http://tauri.localhost`, which is cross-origin to the API, so the current `SameSite=Lax` refresh cookie is never sent. The desktop app sends a new `surface: "desktop"` (with the same Roles as `web`), receives its refresh token in the response body instead of a cookie, and stores it in Windows Credential Manager. The API adds `http://tauri.localhost` to its CORS origins.
- **Docs and tooling follow the cutover.** `CLAUDE.md`, `AGENTS.md`, `docs/architecture.md`, `GLOSSARY.md`, `pnpm gate:client` and CI all mention `apps/web` or a "web dashboard". They are updated when `apps/web` is deleted, not before. Until then, "web dashboard" in ADR 0002 means this desktop app.
- **Offline mode and native extras** (OS notifications, tray icon, launch at startup) are out of scope for parity. Offline writes would also conflict with PostgreSQL owning lifecycle state.
