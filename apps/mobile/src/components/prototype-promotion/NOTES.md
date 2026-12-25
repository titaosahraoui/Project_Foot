# PROTOTYPE: the Promotion animation

Map #250, ticket #253. Throwaway: never merge this branch. It builds on `prototype/division-badges`.

**Question:** what does the Promotion look and feel like?

**Answer (25 December 2026): A, The stitch**, with C's line to the next Division ("93 Elo to Platinum") under the title.

Three versions, all with the Stitched ball:

- **A, The stitch:** Elo counts past the line, the new panel flies in, its metal spreads over the ball
- **B, The strike:** the old badge is kicked away, the new one flies back and lands
- **C, The climb:** the camera climbs the ladder of six badges

Files: `timeline.ts` (one clock drives everything; every length is here), `versions.tsx` (A, B, C), `pieces.tsx` (glow, beams, sparks, shine), `Stage.tsx` (words, Elo, haptics, skip, VoiceOver), `Setup.tsx` (the pink controls).

On web, `?v=A&to=4&t=900` stops a version at that millisecond. Add `first=1` or `fr=1`.

Run: `pnpm install`, `pnpm exec turbo run build --filter='./packages/*'`, then `pnpm --filter @footconnect/mobile start`.
