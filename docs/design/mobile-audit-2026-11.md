# Mobile audit and design brief (#17, parent #14)

Status: **awaiting repository owner approval.** #17 closes only after approval.

## Method and coverage

- Expo web at 390×844, logged in as three accounts: a captain (dev player, team "Audit Algiers FC"), an accepted member, and a pending invitee. Screenshots are in `docs/design/mobile-audit-2026-11/`.
- Captured: Home (captain, member), Squad list (captain), Team detail (captain, member), Invitations (pending), Profile (complete, incomplete), Algiers Leaderboard (existing).
- **Not captured:** Invitations empty state, loading and error states on Team detail, a Home ranking-area close-up, and a Team detail scrolled below the roster. The code was read for these states, but no visual check was made.

## Numbered problems

1. **Wrong role on Home.** The Home team card shows a hard-coded `CAPTAIN` badge (`HomeScreen.tsx:287`). The accepted member sees CAPTAIN on a team they don't captain. (`home-member.png`)
2. **Unranked teams look rated.** Unranked teams show "1000 ELO" on Home, in the Squad list, and on Team detail ("COMPETITIVE ELO 1000"), with no Unranked label on the list card. `TeamsListScreen.tsx` falls back to `1000` when there is no rating. (`home-captain.png`, `team-list-captain.png`, `team-detail-captain.png`)
3. **Hard-coded tier.** The Profile tier reads "Gold Division" with a gold card for a player with zero matches (`ProfileScreen.tsx:155,166`). (`profile-complete.png`, `profile-incomplete.png`)
4. **Unexplained header text.** The Team detail header reads "Squad Tactical", not the team name. I could not find this string in `apps/mobile/src`, so its source is unknown. (`team-detail-captain.png`)
5. **Tab label wraps.** "Tactics & Lineup" breaks over two lines in the tab bar; labels are small and tight at 390 px.
6. **Settings visible to members?** A member sees the Settings tab on Team detail. Confirm whether that is intended.
7. **Vocabulary drift.** The screen header says "Squads", the tab says "Teams", the glossary says **Team**, and the Team detail has "Squad Tactical". Ticket #18 covers the rename; the audit confirms it is visible.
8. **Team list card is thin.** Each card shows player count, ELO, and a record badge, but no captain marker, rank, or rating status.
9. **Incomplete profile has no cue.** Position and skill show "Not set" with no progress or "complete your profile" prompt. The card still shows overall 78 and a tier. (`profile-incomplete.png`)
10. **Profile numbers are unclear.** The ELO line shows "1000 0" with an amber "0" delta that has no label. The "0 APPS" badge has no explanation.
11. **Invitations lack context.** An invitation shows only the team name and "Invited by …". Add member count, captain, and sent date.
12. **Cold-load state.** Expo web shows a full-screen spinner with no copy for several seconds (`a02-home-captain.png` before the second capture).
13. **Test data in dev views.** The Leaderboard shows fixture names such as "Home Team D defe9d06". This is a dev-data issue, not a design one, but it makes screenshots misleading.
14. **Contrast to measure.** Muted text (`textMuted #8e9379`) on the dark surface is likely below AA for small labels. Measure before restyling.

## Proposed fixes per screen

Tokens come from `@footconnect/ui` (`colors.brand`, `colors.primaryContainer`, `colors.textMuted`, `colors.surfaceContainerLow`). New token proposed: **`colors.statusUnranked`** (amber-grey) for the Unranked chip, so Unranked is never shown as a number.

**Home (team card)**
- Derive the role badge from the viewer's membership: `CAPTAIN` only for captains, `MEMBER` otherwise.
- Show `UNRANKED` in place of the ELO number until verified matches exist, with "Base Elo 1000 applies once ranked" beneath.
- Keep one "Rankings" entry point (see Leaderboard recommendation).

**Squad list**
- Header "Teams" (matches the tab and glossary).
- Card: name, captain marker, rank or `UNRANKED` chip, record, and player count.

**Team detail**
- Header shows the team name, with a back action and the same role badge logic as Home.
- Tab label: "Tactics" with the full name in the screen title, so it fits on one line.
- Show Settings only to captains (pending confirmation of intent).

**Invitations**
- Each card shows member count, captain, and sent date.
- Empty state: "No pending invitations. Ask a captain to invite you." with a link to Create squad.

**Profile**
- Completion bar at the top with missing fields listed ("Add your position and skill level").
- Replace the static "Gold Division" with the computed tier, or show "Unranked" until matches exist.
- Label the ELO delta ("last match +24") and explain the "APPS" badge in one line.

**Loading and error states (all screens)**
- Skeleton cards in place of the full-screen spinner, with a short line of copy.

## Leaderboard layout for M12

Teams ranked by rating **within one Format**, with the viewer's team pinned.

```
┌────────────────────────────────────┐
│ ← Algiers leaderboard              │
│ [ 5v5 ] [ 7v7 ] [ 11v11 ]          │  segmented control; default = your team's Format
│ 42 ranked · 3 unranked (explain ⓘ) │
├────────────────────────────────────┤
│ YOUR TEAM                          │  pinned row, always visible
│ #7  EL KHELIJ FC      1316 ELO ▲24 │
├────────────────────────────────────┤
│ #1  FC BAB EL OUED    1420  8W1D0L │
│ #2  HYDRA ATHLETIC    1350  6W2D1L │
│ …                                  │
├────────────────────────────────────┤
│ UNRANKED · not yet listed          │
│ Audit Algiers FC — 0 verified      │
│ matches. Ranked after N matches.   │
└────────────────────────────────────┘
```

- **Unranked** is explained inline: a team needs a minimum number of verified matches to be ranked (N, to confirm; see decision 4). The matches still needed appear on the team's row.
- Rows are sorted by rating within the selected Format. Ties break on wins.

**Navigation recommendation:** keep the Leaderboard as a single entry in the **Teams** tab (it already exists there as "Algiers Leaderboard"), and reduce Home to one "Rankings" shortcut that opens the same screen. Two entry points lead to the same data, so the duplicate should go.

## Decisions needed from the owner

1. Approve the `statusUnranked` token, or name another.
2. Confirm Settings should be captain-only.
3. Confirm the Leaderboard entry point (Teams tab plus a Home shortcut).
4. Confirm the minimum number of verified matches before a team is ranked (N above). I did not find this number in the code during the audit, so it needs your decision.
