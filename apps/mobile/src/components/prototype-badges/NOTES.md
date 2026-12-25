# PROTOTYPE: the six Division badges

Map #250, ticket #252. Throwaway: never merge this branch.

**Question:** what do Iron, Bronze, Silver, Gold, Platinum and Diamond look like?

Three directions, plus today's badge as "0". The pink pill switches between them. The gallery opens over the app, with made-up data, so it needs no sign-in and no API. "Open the app" closes it, and the pink dot brings it back. The app's own `DivisionBadge` follows the switcher too.

- `art.ts`: the artwork, as SVG strings, with a simplified drawing under 28 points
- `Gallery.tsx`: the page and the switcher

The Divisions are renamed in `packages/shared/src/division.ts`, so the six tests that expect the old names fail on this branch.

Run: `pnpm install`, `pnpm exec turbo run build --filter='./packages/*'`, then `pnpm --filter @footconnect/mobile start`.
