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
