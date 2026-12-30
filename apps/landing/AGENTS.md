# Marketing site (`apps/landing`)

Public site for Players and Pitch Owners. Spec: issue #92. Decision: `docs/adr/0003-marketing-site-is-static-and-isolated.md`.

## Rules

- **Never call the API.** No imports from `@footconnect/api-client` or `@footconnect/shared` (ESLint enforces this). Visitor input goes to the form endpoint, WhatsApp or email from `src/lib/config.ts`.
- **Promote only shipped behaviour**, in `GLOSSARY.md` terms. Player Elo, Strength and Divisions have shipped, so the site may describe them. No invented totals or testimonials.
- **Design values come from tokens.** Colours, font families, type sizes, line heights, radii, page gutters, section spacing, easings and durations use the CSS variables that `src/lib/cssVars.ts` builds from `@footconnect/ui`. To add one, add it to the `marketing` section of `packages/ui/src/tokens.ts` first. Component-level layout (a gap between two items, a 44px touch target, a breakpoint) may be written directly in the stylesheet.
- **All visible text lives in `src/i18n/`.** `en.ts` defines the shape; `fr.ts` must match it. French is the default language and its copy is a draft until the repository owner reviews it.
- **Every animation needs a reduced-motion path**, and the 3D scene needs the lightweight path (no WebGL, low-power device).

## The privacy policy

`privacy` in `src/i18n/` says what the API stores, who sees it and what deleting an account keeps. A change to `apps/api/prisma/schema.prisma`, to who can see a Player's data, to the hosts or to what deletion erases changes the policy too, in both languages, with its date. **The owner approves every change before it's published.** The app and the stores link to `/privacy` and `/delete-account`, so those paths don't change.

## Stack

Vite 8, React 19, TypeScript, `three` with `@react-three/fiber` and `@react-three/drei`, `motion`, `lenis`. These versions are newer than most training data: check the installed package's types or docs before using an API.

## Structure (`src/`)

- `pages/<Name>Page.tsx`: one file per route.
- `sections/<page>/`: page sections too large for the page file.
- `components/<feature>/`: shared components (`layout/`, `motion/`, `scene/`, …).
- `i18n/`: copy per language.
- `lib/`: routing, config, SEO, token-to-CSS conversion and other pure helpers, with unit tests next to them.
- `styles/`: global CSS.
- `main.tsx` is the browser entry; `prerender.tsx` is the build step that writes the static HTML.

## The stadium scene (`components/scene/`)

`PitchBackdrop` sits behind the hero and the loop on the home page. It has six stops, one for the hero and one per step of the loop, and picks one of two paths:

- **Live 3D** (`PitchCanvas`, a lazy chunk holding three.js): one canvas showing a match played in a stadium, with a camera moved by the scroll. Only files reached from `PitchCanvas.tsx` may import `three` or `@react-three/*`; anything else that does pulls three.js into the first load.
- **Lightweight path**: still images in `public/scenes/`, cross-faded. Chosen without WebGL, on a low-power device, or with reduced motion (`lib/deviceCapability.ts`).

Where things are:

- `lib/match/`: the match itself, with no three.js: who is where, the passes, the goal, and the skeleton maths. `lib/stadiumRing.ts` is the shape of the stands.
- `world.tsx`: the state every scene part reads each frame (match, scroll position). `Director.tsx`: the camera and the resolution, which drops when frames are slow.
- `players/`, `stadium/`: the people and ball, and the stands, crowd, turf, goals, boards and lights.
- `sceneLayout.ts`: the camera shot of each stop. `SceneLayers.tsx`: what illustrates each step (pulses, Captains, Slots, confirmations, standings).
- `public/models/`: the people, built by `scripts/models/` (see its README). Licences are in `public/models/CREDITS.md`, which has to ship with them.

How big the crowd, the shadows and the resolution start depends on the device (`sceneQuality` in `lib/deviceCapability.ts`).

Add `?scene=light` or `?scene=full` to any home URL to force a path while checking. The stills are screenshots of the live scene with the page copy hidden: 1920×1080 and 960×540 per scene, plus 720×1280 for portrait screens. Retake them when a scene's camera shot or props change, and encode them with `scripts/stills.mjs`.

## Routes

French at the root, English under `/en`: `/`, `/pitch-owners`, `/privacy`, `/delete-account`, `/join`, and the same five under `/en`. Routes are defined in `src/lib/routes.ts`. There is no redirect based on browser language.

`/join` is where a Team link leads (spec #314): `/en/join#K7M4QX9P`. **The Team code after the `#` never leaves the browser**, so no request may carry it: `main.tsx` cuts it from the address Vercel Analytics reports. It stays in the address while the visitor is on the page: the language switch passes it on, and "Skip to content" doesn't replace it. Search engines, the sitemap and the menus leave the page out, and it has no canonical address, because phones share a page by that address and it has no code. **Open FootConnect** opens `footconnect://join#<code>`, which only our own builds answer, not Expo Go.

A Team link can also open the app without showing the page. For that, `src/lib/appLinks.ts` writes `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json`, each only when its variable is set. The app lists the same two paths in `apps/mobile/app.config.js`: change them together. How to switch it on: `docs/operations/pilot-api.md`.

## Prerendering and SEO

`pnpm build` ends by running `src/prerender.tsx` in Node. It writes one HTML file per route into `dist/` (`index.html`, `privacy/index.html`, `en/index.html`, `en/privacy/index.html`, …), plus `404.html`, `sitemap.xml`, `robots.txt` and the files for links that open the app. The browser then hydrates that HTML (`main.tsx`).

- **Anything a component renders must give the same markup on the server and on the first browser render.** Read `window`, `navigator` or a media query in an effect, not during render. `PitchBackdrop` and `MotionProvider` show how: they render one fixed state first and switch after mounting.
- The prerendered page is the full-motion page behind its preloader. A script in `index.html` sets `<html data-motion>` before the first paint, and the stylesheet shows the preloader only when it says `full`.
- A page's title, description, share image, canonical link and language alternates come from `lib/seo.ts`. Titles and descriptions are copy, in `i18n/` under `meta`. A new page needs both, and a share image.
- Share images are `public/share/<page>-<locale>.jpg`, 1200×630: a screenshot of the page's first screen on the lightweight path with the call to action hidden. Retake them when a hero's copy or look changes.
- Absolute URLs use `VITE_SITE_URL`. While it is empty, a Vercel build uses the project's production domain.
- `pnpm preview` serves `dist/` the way Vercel does, so check prerendered pages there, not on the dev server, which has none.

## Performance budget

- First load stays near 300 kB of JavaScript (uncompressed) before the 3D chunk. `pnpm build` prints the sizes.
- Lighthouse mobile on the lightweight path (`/?scene=light`): performance at least 90, accessibility at least 95. Run it against `pnpm preview`:

  ```bash
  npx lighthouse "http://localhost:3100/?scene=light" --form-factor=mobile --view
  ```

- On a low-power device the preloader lifts as soon as the fonts are in (`skipsPreloaderHold`); capable devices keep the full hold.

## Deploy

The site is its own Vercel project, separate from the dashboard (ADR 0003). Project settings: Root Directory `apps/landing`, Framework Preset Vite, and the `VITE_*` variables from `.env.example`. `vercel.json` sets the output directory and cache headers. Vercel Analytics is loaded by `main.tsx` and reports once Web Analytics is enabled for the project.

## Commands

```bash
pnpm --filter @footconnect/landing dev        # http://localhost:3100
pnpm --filter @footconnect/landing typecheck
pnpm --filter @footconnect/landing lint
pnpm --filter @footconnect/landing test
pnpm --filter @footconnect/landing build      # client bundle, then prerendered HTML, sitemap and robots.txt
pnpm --filter @footconnect/landing preview    # serves dist/ on http://localhost:3100
```
