# PROTOTYPE: where the full badge shows

Map #250, ticket #259. Throwaway: never merge this branch. It builds on `prototype/promotion-animation`.

**Question:** which places give the Stitched ball room, what about Placement and Unranked, and can a Player see the whole ladder?

**Answer (25 December 2026): A, Beside the number**, with the ladder as a sheet for Players and Teams.

- **A, Beside the number:** full badge on Profile, Home and Your standing; the ladder is a sheet
- **B, Ladder on the card:** a strip of all six; no extra page
- **C, One big moment:** a hero on Profile only; the ladder is a page to climb
- **0:** the new badge at today's sizes

Files: `places.tsx` (which version, the words), `parts.tsx` (the three layouts), `Ladder.tsx`, `Stage.tsx` (pages and pink controls). The app's own `PlayerCard`, `StandingBoard` and `YourStanding` draw the versions, so they switch in the signed-in app too.

On web: `?v=A&p=home&s=4&fr=1&ladder=1&bare=1`.

Run: `pnpm install`, `pnpm exec turbo run build --filter='./packages/*'`, then `pnpm --filter @footconnect/mobile start`.
