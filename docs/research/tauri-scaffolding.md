# Research: scaffolding `apps/desktop` (Tauri 2 + Vite + React + shadcn/ui + TanStack Router)

Ticket: #107 (map #105). Researched 2026-12-04. Facts and options only; the structure decisions belong to the grilling ticket (#111).

## 1. Current versions (npm / crates.io / GitHub, 2026-12-04)

| Package | Version | Note |
| --- | --- | --- |
| `tauri` (crate) | 2.13.0 | crates.io `max_stable_version` |
| `tauri-build` (crate) | 2.8.0 | |
| `@tauri-apps/cli` | 2.13.0 | no install script: ships prebuilt binaries as `optionalDependencies` (`@tauri-apps/cli-win32-x64-msvc`, …), so nothing to add to `allowBuilds` in `pnpm-workspace.yaml` |
| `@tauri-apps/api` | 2.13.0 | |
| `@tauri-apps/plugin-updater` | 2.14.1 | |
| `@tauri-apps/plugin-process` | 2.4.0 | usually paired with the updater for `relaunch()` |
| `@tauri-apps/plugin-http` | 2.10.0 | only relevant if the session-model ticket picks Rust-side HTTP |
| `@tauri-apps/plugin-store` | 2.5.1 | only relevant for token storage options |
| `create-tauri-app` | 4.7.5 | |
| `tauri-apps/tauri-action` | `action-v1.0.0` (2026-06-29), used as `@v1` | v1 dropped Tauri v1 support; see section 6 |
| `vite` | 8.4.1 | repo already uses `^8.3.7` in `apps/landing` |
| `@vitejs/plugin-react` | 6.3.1 | |
| `tailwindcss` / `@tailwindcss/vite` | 4.3.5 | `@tailwindcss/vite` peer: `vite ^5.2 || ^6 || ^7 || ^8` |
| `shadcn` (CLI) | 4.24.1 | |
| `tw-animate-css` | 1.4.0 | |
| `radix-ui` (unified) | 1.8.1 | only if `-b radix` is chosen |
| `@tanstack/react-router` | 1.170.46 | peer: React >= 18 |
| `@tanstack/router-plugin` | 1.170.0 | peer: `vite >= 6` |
| `@tanstack/react-router-devtools` | 1.167.4 | (`@tanstack/router-devtools` is the older name) |
| `@tanstack/react-query` | 5.108.4 | `apps/web` uses `^5.62.7` |
| `Swatinem/rust-cache` | v2.9.3 | |
| `pnpm/action-setup` / `actions/setup-node` / `actions/checkout` | v6.1.1 / v7.2.0 / v7.0.1 | our `ci.yml` pins `@v4` for all three |

## 2. Tauri 2 inside the pnpm / Turborepo workspace

### Project layout

The Tauri 2 project structure ([v2.tauri.app/start/project-structure](https://v2.tauri.app/start/project-structure/)) is a normal frontend folder plus `src-tauri/`:

```
apps/desktop/
  package.json, index.html, vite.config.ts, src/...
  src-tauri/
    Cargo.toml, Cargo.lock, build.rs
    tauri.conf.json          # the marker the CLI uses to find the Rust project
    capabilities/default.json # permissions the frontend may use (e.g. "updater:default")
    icons/                   # output of `tauri icon`
    src/main.rs              # desktop entry; delegates to lib.rs, don't edit
    src/lib.rs               # app code + mobile entry
```

- To add Tauri to an existing Vite app: `pnpm add -D @tauri-apps/cli@latest` then `pnpm tauri init` ([create-project, manual setup](https://v2.tauri.app/start/create-project/)). Alternatively `pnpm create tauri-app` scaffolds a fresh React-TS template.
- How the CLI finds the project (source: [`crates/tauri-cli/src/helpers/app_paths.rs`](https://github.com/tauri-apps/tauri/blob/dev/crates/tauri-cli/src/helpers/app_paths.rs)): it walks down from the current directory (or `TAURI_APP_PATH`) looking for `tauri.conf.json`, skipping gitignored paths; the frontend dir is found the same way (or `TAURI_FRONTEND_PATH`). Running `pnpm --filter @footconnect/desktop tauri …` from the app folder therefore needs no extra configuration.
- `src-tauri/` can be its own Cargo project or a member of a Rust workspace (project-structure page). There is no Rust workspace in the repo today.

### Vite configuration Tauri expects

From the Tauri Vite guide, "accurate as of Vite 8" ([v2.tauri.app/start/frontend/vite](https://v2.tauri.app/start/frontend/vite/), source `tauri-docs/src/content/docs/start/frontend/vite.mdx`):

`tauri.conf.json` (pnpm variant):

```json
{
  "build": {
    "beforeDevCommand": "pnpm dev",
    "beforeBuildCommand": "pnpm build",
    "devUrl": "http://localhost:5173",
    "frontendDist": "../dist"
  }
}
```

`vite.config`:

```js
const host = process.env.TAURI_DEV_HOST;
export default defineConfig({
  clearScreen: false,                       // don't hide Rust errors
  server: {
    port: 5173, strictPort: true,           // must match devUrl; Tauri needs a fixed port
    host: host || false,
    hmr: host ? { protocol: 'ws', host, port: 1421 } : undefined,
    watch: { ignored: ['**/src-tauri/**'] },
  },
  envPrefix: ['VITE_', 'TAURI_ENV_*'],
  build: {
    target: process.env.TAURI_ENV_PLATFORM == 'windows' ? 'chrome105' : 'safari13',
    minify: !process.env.TAURI_ENV_DEBUG,
    sourcemap: !!process.env.TAURI_ENV_DEBUG,
  },
});
```

`TAURI_DEV_HOST` / HMR on 1421 only matter for physical iOS devices; Windows-only can ignore them. `apps/landing` uses port 3100, `apps/web` (Next) uses 3000 by default, so 5173 does not collide; any fixed port works if `devUrl` matches.

### Routing in the packaged app

Tauri's asset resolver (source: [`crates/tauri/src/manager/mod.rs` `get_asset`](https://github.com/tauri-apps/tauri/blob/dev/crates/tauri/src/manager/mod.rs)) tries `path`, then `path.html`, then `path/index.html`, then **falls back to `index.html`**. So a browser-history SPA works in the bundled app without hash routing.

### Webview origin (input for the CORS / session-model ticket)

On Windows the app is served from `http://tauri.localhost` by default; `app.windows[].useHttpsScheme: true` switches to `https://tauri.localhost`. The config docs warn that changing it between releases moves IndexedDB, cookies and localStorage, so old data is lost ([`tauri-utils/src/config.rs`, `use_https_scheme`](https://github.com/tauri-apps/tauri/blob/dev/crates/tauri-utils/src/config.rs)). In dev the origin is the Vite dev server (`http://localhost:5173`).

### Fitting Turbo tasks

Facts relevant to `turbo.json` (no official Turborepo-for-Tauri guide exists; these are derived from the two tools' docs):

- Current `turbo.json`: `build` outputs `dist/**`, `.next/**`; `dev` is `persistent`, uncached, `dependsOn: ["^build"]`.
- `tauri dev` runs `beforeDevCommand` (Vite) itself and then compiles and launches the Rust shell. `tauri build` runs `beforeBuildCommand` (Vite build into `dist/`), then compiles Rust and bundles installers into `src-tauri/target/release/bundle/{nsis,msi}/`.
- Options for the scripts:
  - (a) `dev` = `vite`, `build` = `tsc --noEmit && vite build` (frontend only, cacheable `dist/**`), plus a separate `tauri` script (`"tauri": "tauri"`) run explicitly (`pnpm --filter @footconnect/desktop tauri dev|build`). Turbo never compiles Rust; `pnpm build` in CI stays Node-only (no Rust toolchain needed on ubuntu CI).
  - (b) A dedicated Turbo task (e.g. `desktop:build` / `tauri:build`) with outputs `src-tauri/target/release/bundle/**`. Caching the Rust `target/` in Turbo is large (hundreds of MB); Rust caching is normally left to `rust-cache` in CI.
  - (c) Make `dev` run `tauri dev`. Then `pnpm dev` at the root needs Rust on every developer machine, including those working only on the API or mobile.
- `src-tauri/target/` is gitignored by the Tauri template, which also keeps it out of Tailwind's automatic class scanning.

### Consuming workspace packages (`@footconnect/shared`, `@footconnect/api-client`, `@footconnect/ui`)

- All three build to `dist/` as **CommonJS** (`packages/*/tsconfig.json`: `"module": "CommonJS"`), exported via `exports["."]` → `dist/index.js`.
- `apps/landing/vite.config.ts` already documents the problem: "the package's build output is CommonJS, which Vite does not pre-bundle for linked workspace packages", and solves it with `resolve.alias` to `packages/ui/src/index.ts`.
- Options:
  - (a) Same as landing: alias each package to its `src/index.ts` (Vite compiles the TS; no `^build` needed for dev). Typecheck still goes through the package's `.d.ts` or `paths`.
  - (b) Add the packages to `optimizeDeps.include` so Vite pre-bundles the CJS `dist` (requires `^build` first, which `turbo dev` already does).
  - (c) Switch the packages to emit ESM (or dual) — touches the API (Express, CJS) and mobile consumers.
- `apps/web` uses Tailwind 4 with an `@theme` block in `globals.css` whose colours are **hand-copied hex values** from `packages/ui/src/tokens.ts`, not generated. `apps/landing` generates CSS variables from tokens at runtime (`src/lib/cssVars.ts`).

## 3. shadcn/ui with Tailwind CSS 4 and Vite

Sources: [installation/vite](https://ui.shadcn.com/docs/installation/vite), [cli](https://ui.shadcn.com/docs/cli), [components-json](https://ui.shadcn.com/docs/components-json), [monorepo](https://ui.shadcn.com/docs/monorepo), [theming](https://ui.shadcn.com/docs/theming), [changelog](https://ui.shadcn.com/docs/changelog).

### Setup into an existing Vite app

1. `pnpm add tailwindcss @tailwindcss/vite`; `src/index.css` = `@import "tailwindcss";`
2. `tsconfig.json` and `tsconfig.app.json`: `"baseUrl": "."`, `"paths": { "@/*": ["./src/*"] }`; `pnpm add -D @types/node`
3. `vite.config.ts`: `plugins: [tailwindcss(), react()]`, `resolve.alias: { "@": path.resolve(__dirname, "./src") }`
4. `pnpm dlx shadcn@latest init`, then `pnpm dlx shadcn@latest add button` → `@/components/ui/button`.

Or scaffold: `pnpm dlx shadcn@latest init -t vite` (templates: `next`, `vite`, `start`, `react-router`, `laravel`, `astro`).

### Things that changed in 2026 (likely newer than training data)

- **shadcn CLI v4** (March 2026), presets (`-p/--preset`, `shadcn preset`, `shadcn apply`, April 2026), `shadcn eject` (May 2026), **`package.json#imports` and target aliases** (May 2026).
- **Base UI is the default primitive library since July 2026** ("New projects now use Base UI by default"). `init -b <base|radix|aria>` chooses; `-b radix` keeps Radix. Radix remains supported and new components ship for both ([changelog 2026-07-base-ui-default](https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default)). React Aria became a third option (July 2026).
- `style`: `default` is deprecated; `new-york` (and the newer named styles) remain. `style`, `baseColor` and `cssVariables` cannot be changed after init.
- `-d/--defaults` = `--template=next --preset=nova`, so non-interactive init for Vite must pass `-t vite` (or run in an existing Vite app).

### `components.json` (Tailwind v4)

`$schema`, `style`, `rsc` (false for Vite), `tsx`, `tailwind.config` (**leave empty for v4**), `tailwind.css` (path of the file importing Tailwind), `tailwind.baseColor` (`neutral|stone|zinc|mauve|olive|mist|taupe`), `tailwind.cssVariables` (default true), `tailwind.prefix`, `aliases.{components,utils,ui,lib,hooks}` (backed by tsconfig `paths` or `package.json#imports`), `registries`.

### Monorepo mode

- `init --monorepo` creates `apps/web` + `packages/ui` with Turborepo. Each workspace needs its own `components.json` with matching `style`, `iconLibrary`, `baseColor`. `add` run in the app puts primitives in `packages/ui` (imported as `@workspace/ui/components/button`) and blocks in the app.
- **Conflict to note:** our `packages/ui` is already `@footconnect/ui` (design tokens, CommonJS, consumed by mobile and landing). shadcn's monorepo convention also wants `packages/ui` for shared React components + `globals.css`. Options: (a) single-app shadcn: components live in `apps/desktop/src/components/ui` (only one React DOM consumer remains after `apps/web` is deleted); (b) a new package (e.g. `packages/desktop-ui`) configured via the monorepo `components.json` aliases; (c) put components into `@footconnect/ui` (mixes React DOM code into a package mobile consumes).

### Theming shadcn from `@footconnect/ui` tokens

- shadcn components use semantic tokens: `--background/--foreground`, `--card`, `--popover`, `--primary`, `--secondary`, `--muted`, `--accent` (each with `-foreground`), `--destructive`, `--border`, `--input`, `--ring`, `--chart-1..5`, `--sidebar*`, `--radius`. Defined under `:root` (light) and `.dark`, exposed to Tailwind via `@theme inline { --color-primary: var(--primary); --radius-lg: var(--radius); … }`. Defaults are oklch, but the docs don't require it; hex works.
- Tailwind v4 `@theme inline` is needed when a theme variable references another variable ([tailwindcss.com/docs/theme](https://tailwindcss.com/docs/theme)). `--color-*: initial;` removes the default palette. A shared theme can live in a CSS file imported with `@import "../../packages/x/theme.css"` (docs recommend this for monorepos).
- Tailwind v4 scans all non-gitignored files under the CWD; files elsewhere (e.g. another package) need `@source "../../packages/…";` relative to the stylesheet ([detecting-classes](https://tailwindcss.com/docs/detecting-classes-in-source-files)).
- FootConnect is dark-only (Pitch Dark Kinetic). Options: put the dark values in `:root` and skip `.dark`; or keep `:root`/`.dark` and set `class="dark"` on `<html>`.
- Options for getting token values into CSS: (a) hand-copy hex into CSS like `apps/web/src/app/globals.css` does today (drifts); (b) generate a CSS file from `tokens.ts` at build time (a script or small Vite plugin writing `:root { --primary: … }`); (c) set variables at runtime like `apps/landing/src/lib/cssVars.ts` (flash before JS runs, but in a desktop app the bundle is local). A token-to-shadcn mapping is needed in any case, e.g. `--background` ← `colors.bgBase`, `--primary` ← `colors.brand` (`#c3f400`), `--primary-foreground` ← `colors.textOnLime`, `--card` ← `colors.surfaceContainerLow`, `--border` ← `colors.borderSubtle`.

## 4. TanStack Router with TanStack Query

Sources: [installation/with-vite](https://tanstack.com/router/latest/docs/framework/react/installation/with-vite), [file-naming-conventions](https://tanstack.com/router/latest/docs/framework/react/routing/file-naming-conventions), [code-based-routing](https://tanstack.com/router/latest/docs/framework/react/routing/code-based-routing), [external-data-loading](https://tanstack.com/router/latest/docs/framework/react/guide/external-data-loading), [authenticated-routes](https://tanstack.com/router/latest/docs/framework/react/guide/authenticated-routes), [history-types](https://tanstack.com/router/latest/docs/framework/react/guide/history-types).

- **File-based vs code-based:** docs: "Code-based routing is not recommended for most applications. It is recommended to use File-Based Routing instead." Both are fully typed; code-based needs `getParentRoute` on every `createRoute`.
- **Vite plugin:** `pnpm add -D @tanstack/router-plugin`; `tanstackRouter({ target: 'react', autoCodeSplitting: true })` **must come before `react()`**. Defaults: `routesDirectory: ./src/routes`, `generatedRouteTree: ./src/routeTree.gen.ts`. The generated file should be excluded from lint/format (our root `pnpm lint` only covers `packages/**` and `apps/api/**`; Prettier `format` covers all `.ts`).
- **Query integration:** pass `queryClient` in router context (`createRootRouteWithContext<{ queryClient: QueryClient }>()`), prefetch in `loader` (docs example: `queryClient.query({...})`), read with `useSuspenseQuery` in the component; error component can call `router.invalidate()`. SSR dehydrate/hydrate parts don't apply to a desktop SPA.
- **Auth guard:** pathless layout `src/routes/_authenticated.tsx` with `beforeLoad` throwing `redirect({ to: '/login', search: { redirect: location.href } })`; auth state passed via router context from a component inside the auth provider. Docs: a route guard is not an authorization boundary (matches ADR 0002: API role checks are the enforcement).
- **History:** browser history is the default; hash history (`createHashHistory()`) exists for hosts that can't rewrite to `index.html`. Tauri's asset fallback (section 2) means browser history works.

### Mapping today's `apps/web/src/app` routes (file-based)

| Next.js (`app/`) | TanStack file (directory form) | Note |
| --- | --- | --- |
| `layout.tsx`, `providers.tsx` | `routes/__root.tsx` | root route; providers go in `main.tsx` or root |
| `page.tsx` (Today) | `routes/index.tsx` | |
| `login/page.tsx` | `routes/login.tsx` | outside `_authenticated` |
| `change-password/page.tsx` | `routes/change-password.tsx` | |
| `requests`, `schedule`, `profile` | `routes/requests.tsx` etc. | |
| `pitches/page.tsx` | `routes/pitches/index.tsx` | |
| `pitches/new/page.tsx` | `routes/pitches/new.tsx` | static segment outranks `$id` ([route-matching](https://tanstack.com/router/latest/docs/framework/react/routing/route-matching)) |
| `pitches/[id]/page.tsx` | `routes/pitches/$id/index.tsx` | `$id` → `Route.useParams().id` |
| `pitches/[id]/availability/page.tsx` | `routes/pitches/$id/availability.tsx` | if `$id.tsx` were used for the detail page instead of `$id/index.tsx`, it would become the **parent layout** of `availability` and need an `<Outlet/>`; Next's `[id]/page.tsx` and `[id]/availability/page.tsx` are siblings. A trailing `_` (`pitches.$id_.availability.tsx`) also un-nests. |
| `matches/[id]/page.tsx` | `routes/matches/$id.tsx` | |
| `admin/layout.tsx` | `routes/admin/route.tsx` (renders `<Outlet/>`) | today a display-only Role guard; could become `beforeLoad` |
| `admin/page.tsx`, `disputes`, `match-disputes`, `pitch-owners`, `pitch-owners/create` | `routes/admin/index.tsx`, `admin/disputes.tsx`, … `admin/pitch-owners/create.tsx` | `pitch-owners/index.tsx` + `pitch-owners/create.tsx` to keep them siblings |

Equivalent flat names also work (`pitches.$id.tsx`); `(group)` folders and `-`-prefixed files (ignored by the generator, for colocated components) are available.

## 5. Windows prerequisites (developer machine)

From [v2.tauri.app/start/prerequisites](https://v2.tauri.app/start/prerequisites/):

- **Microsoft C++ Build Tools** with the "Desktop development with C++" workload (required).
- **WebView2**: preinstalled on Windows 10 1803+ and Windows 11; otherwise the Evergreen Bootstrapper (required).
- **Rust** via rustup (`winget install --id Rustlang.Rustup`); the default host triple must be the **MSVC** toolchain (`x86_64-pc-windows-msvc`); if Rust exists: `rustup default stable-msvc`.
- **VBSCRIPT** optional Windows feature: only needed to build **MSI** (`"targets": "msi"` or `"all"`); Microsoft is deprecating VBSCRIPT. NSIS (`setup.exe`) does not need it.
- Node LTS (we already require Node >= 22).

End-user installer: `bundle.windows.webviewInstallMode` defaults to `downloadBootstrapper { silent: true }` (needs internet); alternatives `embedBootstrapper` (+~1.8 MB), `offlineInstaller` (+~127 MB), `fixedRuntime` (+~180 MB), `skip` (`tauri-utils` config.rs). Bundle targets on Windows: `nsis`, `msi`.

## 6. GitHub Actions: `tauri-action`, Windows runners, caching

Sources: [tauri-action README](https://github.com/tauri-apps/tauri-action), [v1.0.0 release notes](https://github.com/tauri-apps/tauri-action/releases/tag/action-v1.0.0), [examples/](https://github.com/tauri-apps/tauri-action/tree/dev/examples), [Tauri GitHub pipeline guide](https://v2.tauri.app/distribute/pipelines/github/), [Swatinem/rust-cache](https://github.com/Swatinem/rust-cache).

- Windows job steps from the official examples: `actions/checkout`, `actions/setup-node`, `dtolnay/rust-toolchain@stable`, install frontend deps, `tauri-apps/tauri-action@v1`. `windows-latest` needs no extra system packages (MSVC and WebView2 are on the image).
- Rust cache: `swatinem/rust-cache@v2` with `workspaces: './src-tauri -> target'` for the default layout; for us that would be `apps/desktop/src-tauri -> target`. `cache-on-failure` is optional.
- pnpm: examples use npm/yarn; for pnpm add `pnpm/action-setup` + `setup-node` `cache: pnpm` (as our `ci.yml` already does). tauri-action v1 detects lockfiles **walking up the tree** ("fix issues in workspaces") and runs `pnpm tauri` (or `pnpm exec tauri` if there is no `tauri` script).
- **`projectPath: apps/desktop`** should be set when the app isn't at repo root; otherwise the action may install and use a global CLI ("can cause issues… if you have multiple `tauri.conf.json` files"). It must not be gitignored.
- **Build-only (PR check):** omit `tagName`, `releaseName`, `releaseId` and the action only builds (`examples/test-build-only.yml`). v1 also has a built-in per-bundle artifact upload.
- **Release:** `permissions: contents: write`, `GITHUB_TOKEN` in `env`, `tagName: app-v__VERSION__`, `releaseDraft: true`; `uploadUpdaterJson: true` (default) writes `latest.json`; `updaterJsonPreferNsis` defaults to `false` "for legacy reasons" (i.e. MSI preferred when both exist). If "Resource not accessible by integration": set repo Workflow permissions to read and write.
- v1 breaking changes: Tauri v1 / pre-release v2 dropped; `includeUpdaterJson` → `uploadUpdaterJson`; `assetNamePattern` → `releaseAssetNamePattern`; `includeRelease/includeDebug` removed (use `args: --debug`); no auto-init of Tauri projects; `latest.json` URLs now use the GitHub URL. Action runs on `node24`.
- **Updater** ([plugin/updater](https://v2.tauri.app/plugin/updater/)): `tauri add updater`; keys `tauri signer generate -w ~/.tauri/app.key`; CI secrets `TAURI_SIGNING_PRIVATE_KEY` (+ `_PASSWORD`) as env vars ("`.env` files do _not_ work!"); `bundle.createUpdaterArtifacts: true`; `plugins.updater.pubkey` (content, not a path); `endpoints: ["https://github.com/<owner>/<repo>/releases/latest/download/latest.json"]`; capability `updater:default`; `plugins.updater.windows.installMode` `passive` (default) / `basicUi` / `quiet`; on Windows the app exits when install runs. Losing the private key means no more updates for installed users. Code signing is separate (map #105 keeps it its own decision).
- Our current `ci.yml`: single `ubuntu-latest` job, `@v4` actions, `pnpm build` via Turbo. Whether the Windows Tauri job is a separate workflow/job, and whether `pnpm build` includes Rust, depends on the Turbo option chosen in section 2.

## Open points for the grilling ticket (#111)

- Turbo wiring: frontend-only `build` + explicit `tauri` script, vs a Turbo task that compiles Rust.
- Workspace package consumption: source alias (landing's approach) vs `optimizeDeps.include` vs ESM packages.
- shadcn location: in `apps/desktop` vs a new package (name clash with `@footconnect/ui`); `-b base|radix`; style/preset; `baseColor` is irrelevant once tokens override it but is fixed at init.
- Token → CSS variable generation: hand-copied, build-time generated, or runtime.
- Route file style (directory vs flat) and where the Role guard lives (`beforeLoad` vs component).
- Installer target(s): NSIS only (no VBSCRIPT needed) vs NSIS + MSI; WebView2 install mode.
- `useHttpsScheme` choice must be fixed before the first release (changing it later wipes local storage/cookies).

Not verified here: whether `@tauri-apps/cli` 2.13 works under pnpm 11's strict layout without hoisting (no install scripts, so likely fine); exact Vite 8 / `@vitejs/plugin-react` 6 interplay with `@tanstack/router-plugin` beyond its `vite >= 6` peer range.
