# Marketing site (`apps/landing`)

Public site for Players and Pitch Owners. Spec: issue #92. Decision: `docs/adr/0003-marketing-site-is-static-and-isolated.md`.

## Rules

- **Never call the API.** No imports from `@footconnect/api-client` or `@footconnect/shared` (ESLint enforces this). Visitor input goes to the form endpoint, WhatsApp or email from `src/lib/config.ts`.
- **Promote only shipped behaviour**, in `GLOSSARY.md` terms. No individual player ratings, tiers, invented totals or testimonials.
- **Design values come from tokens.** Colours, font families, type sizes, line heights, radii, page gutters, section spacing, easings and durations use the CSS variables that `src/lib/cssVars.ts` builds from `@footconnect/ui`. To add one, add it to the `marketing` section of `packages/ui/src/tokens.ts` first. Component-level layout (a gap between two items, a 44px touch target, a breakpoint) may be written directly in the stylesheet.
- **All visible text lives in `src/i18n/`.** `en.ts` defines the shape; `fr.ts` must match it. French is the default language and its copy is a draft until the repository owner reviews it.
- **Every animation needs a reduced-motion path**, and the 3D scene needs the lightweight path (no WebGL, low-power device).

## Stack

Vite 8, React 19, TypeScript, `three` with `@react-three/fiber` and `@react-three/drei`, `motion`, `lenis`. These versions are newer than most training data: check the installed package's types or docs before using an API.

## Structure (`src/`)

- `pages/<Name>Page.tsx`: one file per route.
- `sections/<page>/`: page sections too large for the page file.
- `components/<feature>/`: shared components (`layout/`, `motion/`, `scene/`, …).
- `i18n/`: copy per language.
- `lib/`: routing, config, token-to-CSS conversion and other pure helpers, with unit tests next to them.
- `styles/`: global CSS.

## The Pitch scene (`components/scene/`)

`PitchBackdrop` sits behind the hero and the loop on the home page and picks one of two paths:

- **Live 3D** (`PitchCanvas`, a lazy chunk holding three.js): one canvas, five scenes, a camera moved by the loop's scroll. Only files reached from `PitchCanvas.tsx` may import `three` or `@react-three/*`; anything else that does pulls three.js into the first load.
- **Lightweight path**: still images in `public/scenes/`, cross-faded. Chosen without WebGL, on a low-power device, or with reduced motion (`lib/deviceCapability.ts`).

Add `?scene=light` or `?scene=full` to any home URL to force a path while checking. The stills are screenshots of the live scene with the page copy hidden: 1920×1080 and 960×540 per scene, plus 720×1280 for portrait screens. Retake them when a scene's camera pose or props change.

## Routes

French at the root, English under `/en`: `/`, `/pitch-owners`, `/en`, `/en/pitch-owners`. Routes are defined in `src/lib/routes.ts`. There is no redirect based on browser language.

## Commands

```bash
pnpm --filter @footconnect/landing dev        # http://localhost:3100
pnpm --filter @footconnect/landing typecheck
pnpm --filter @footconnect/landing lint
pnpm --filter @footconnect/landing test
pnpm --filter @footconnect/landing build
```
