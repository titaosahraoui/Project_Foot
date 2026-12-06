# Owner dashboard desktop app (`apps/desktop`)

The Pitch Owner and Admin dashboard as a Windows desktop app (Tauri 2). It is being ported from `apps/web` and replaces it at cutover. Decision: `docs/adr/0004-owner-dashboard-is-a-tauri-desktop-app.md`. Conventions: issue #111. Session model: issue #110. Parity checklist: `docs/research/web-parity-inventory.md`.

## Rules

- **API calls only through `src/lib/api.ts`** (`@footconnect/api-client` with TanStack Query). Never call `fetch` for the API.
- **Query keys only from `src/lib/queryKeys.ts`.** Every query, invalidation and loader builds its key there. No inline keys.
- **Design values only from token variables.** Colours, radii and fonts come from the CSS variables `src/lib/themeVars.ts` builds from `@footconnect/ui`. To add one, add the token to `packages/ui/src/tokens.ts` first, then map it in `themeVars.ts` and `index.css`. Tailwind's default palette is switched off, so `bg-zinc-800` does not exist.
- **shadcn primitives are added with the CLI, never hand-edited**: `pnpm dlx shadcn@latest add <name>` from `apps/desktop`. They land in `src/components/ui/` and pick up the theme by themselves. Wrap or compose them in `components/<feature>/` instead of changing them.
- **`invoke` only in `src/lib/credentials.ts`** (ESLint enforces this). It is the only bridge to Rust.
- **Gates are for UX.** `beforeLoad` redirects keep users on pages that make sense for them; the API's role checks are what refuse access (ADR 0002).
- **Typed links**: `<Link to="/pitches/$id" params={…}>` and `navigate({ to })`, never string `href`s built by hand.
- **`src/routeTree.gen.ts` is generated** by the router plugin when Vite runs. It is committed; never edit it.
- **Rust stays minimal**: the Tauri shell, official plugins and the credential commands. Anything else is a new decision (ADR 0004).
- Use `GLOSSARY.md` terms in code and copy: _Team_, _Booking_, _Game Option_, _Pitch Owner_.

## Stack

Tauri 2.13 (WebView2), Vite 8, React 19.2, TypeScript, TanStack Router 1.170 (file-based) and TanStack Query 5, Tailwind CSS 4.3, shadcn CLI 4 on Base UI 1.9 (style `base-vega`), lucide icons, Vitest 5. Rust side: `tauri` 2.13, `tauri-plugin-updater`, `tauri-plugin-process`, `keyring-core` with `windows-native-keyring-store`.

**These versions are newer than most training data.** Check the installed package's types, or its docs for this version, before using an API. In particular, shadcn's Base UI components differ from the Radix ones in most examples (for instance `render` props instead of `asChild`), and Tailwind 4 has no `tailwind.config.js`. Base UI ships its docs in `node_modules/@base-ui/react/docs/`.

## Structure

```
apps/desktop/
├── src/
│   ├── main.tsx            theme, auth store, router, providers
│   ├── index.css           Tailwind + the @theme inline bridge to the token variables
│   ├── routeTree.gen.ts    generated, committed, never edited
│   ├── routes/             thin route files: createFileRoute + beforeLoad/loader
│   │   ├── __root.tsx      router context { queryClient, auth }
│   │   ├── login.tsx
│   │   ├── _authenticated.tsx            session and password-change gates
│   │   └── _authenticated/
│   │       ├── index.tsx                 Today
│   │       ├── change-password.tsx
│   │       └── admin/route.tsx           Admin gate, renders <Outlet/>
│   ├── views/              page bodies (<Name>View.tsx)
│   ├── components/
│   │   ├── ui/             shadcn primitives (CLI only)
│   │   └── <feature>/      feature components
│   └── lib/                api, auth/, credentials, queryKeys, themeVars, pure helpers + tests
└── src-tauri/              standalone Cargo project (no Rust workspace)
    ├── src/main.rs         as generated
    ├── src/lib.rs          plugins and commands
    ├── src/credentials.rs  the three Credential Manager commands, with tests
    ├── build.rs            declares the commands so capabilities govern them
    ├── capabilities/default.json
    ├── icons/              from apps/mobile/assets/icon.png (`pnpm tauri icon`)
    └── tauri.conf.json
```

Routes use directory form: `pitches/$id/index.tsx` and `pitches/$id/availability.tsx` are siblings, so the Pitch page is not a layout around its children. A layout route is `<name>/route.tsx`.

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
pnpm --filter @footconnect/desktop test             # Vitest (lib/)
pnpm --filter @footconnect/desktop typecheck
pnpm --filter @footconnect/desktop lint
pnpm --filter @footconnect/desktop build            # frontend only, no Rust (what Turbo and CI run)
cd apps/desktop/src-tauri && cargo test             # Rust tests (credentials)
VITE_API_URL=https://… pnpm --filter @footconnect/desktop tauri build   # NSIS installer
```

The package has no `dev` script on purpose, so the root `pnpm dev` never needs Rust. Turbo builds the frontend only.

To drive the window from a script, start it with `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9223` and connect over CDP.

The updater's endpoint and signing key, and the release workflow, are not set up yet (`plugins.updater` in `tauri.conf.json` is empty).
