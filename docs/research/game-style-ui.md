# Game-style UI for the Player app (issue #203)

**Question.** What makes EA Sports FC (the FIFA lineage) feel dynamic and gamified on a phone, and how much of it can FootConnect's Player app reproduce in Expo Go on an iPhone, given the settled rules (dark only, lime for the one primary action, Inter + Barlow Condensed, status = word + icon, no new features)? This note lists options and clashes only. It recommends nothing.

**Verification key.** `[fetched]` = page text read in full for this note. `[search-summary]` = the claim comes from a search-result summary of a primary page that could not be fetched. `[unverified]` = no primary source found. Several EA help pages and the Skia docs timed out or returned 404 to the fetch tool, so those claims are marked.

---

## Findings

### 1. Patterns in EA FC / Ultimate Team

- **Player cards with a rating and a tier.** Base items are Bronze, Silver or Gold. FC 27 dropped the Common/Rare labels so that Holographic items are easier to tell apart ([EA FC 27 ratings deep dive](https://www.ea.com/games/ea-sports-fc/fc-27/news/pitch-notes-fc27-ratings-deep-dive) `[fetched]`; [FC 27 FUT deep dive](https://www.ea.com/games/ea-sports-fc/fc-27/news/pitch-notes-fc27-fut-deep-dive) `[fetched]`). Tiers follow overall rating: Bronze 47–64, Silver 65–74, Gold 75+ in FC 25 ([EA Help: Item types](https://help.ea.com/en/articles/ea-sports-fc/fc-25/items/) `[search-summary]`).
- **Special card visuals.** Holographic items carry an "animated foil effect". Pristine Holographic items show a stylised name font. Player items can appear as 3D objects in the Gallery Hub ([FUT deep dive](https://www.ea.com/games/ea-sports-fc/fc-27/news/pitch-notes-fc27-fut-deep-dive) `[fetched]`).
- **Hubs.** FC 27 adds a Gallery Hub (a 3D environment around your Club, console and PC only) and a Campaign Hub that shows "what's live and where to go next" in one place ([FUT deep dive](https://www.ea.com/games/ea-sports-fc/fc-27/news/pitch-notes-fc27-fut-deep-dive) `[fetched]`).
- **Levels, points and reward ladders.** Season Points (SP, formerly XP) come from Objectives. SP raises your Reward Level, which unlocks Season Pass rewards. Level and SP reset at season end ([EA Help: Objectives](https://help.ea.com/en/articles/ea-sports-fc/ultimate-team-objectives/) `[search-summary]`). FC 27 gives 15–100 SP per eligible match, with a cap of 850 SP a day ([FC 27 launch update](https://www.ea.com/games/ea-sports-fc/fc-27/news/pitch-notes-fc27-launch-update) `[search-summary]`). The Season 3 pass shows 30 levels ([FC 27 Season 3](https://www.ea.com/games/ea-sports-fc/fc-27/news/fc-27-season-3-pl-barclaysmen) `[search-summary]`).
- **Weekly rank and rewards.** Division Rivals pays rewards by Division and Rank, released weekly and claimable in game ([EA Help: Rivals](https://help.ea.com/en/articles/ea-sports-fc/ultimate-team-rivals/) `[search-summary]`). FC 25 changed Rivals to points so draws count (5 wins = 15 points) ([FC 25 launch update](https://www.ea.com/games/ea-sports-fc/fc-25/news/pitch-notes-fc-25-football-ultimate-team-launch-update) `[search-summary]`).
- **Rewards after a match.** End of Match Rewards give Match Coins and SP ([FUT deep dive](https://www.ea.com/games/ea-sports-fc/fc-27/news/pitch-notes-fc27-fut-deep-dive) `[fetched]`).
- **Packs.** EA publishes pack odds, shown on an in-game Pack Probability screen ([FUT deep dive](https://www.ea.com/games/ea-sports-fc/fc-27/news/pitch-notes-fc27-fut-deep-dive) `[fetched]`; [Pack probabilities](https://www.ea.com/en-au/games/ea-sports-fc/news/fc-pack-probabilities) `[search-summary]`). Pack **opening** is a chance-based reveal.
- **Streaks, sound, haptics, tap motion, transitions.** Not found on any EA primary page I could read. The FUT deep dive says it "doesn't describe pack-opening or transition animations". `[unverified]` Any claim that EA FC uses a particular sound, haptic or tap animation would come from play experience, not from a source.
- **Cadence.** Rewards recur on a weekly clock and daily caps. There are no streak rules in the sources found. `[unverified]`

### 2. Mapping to the loop: what the API really sends

Checked in `packages/shared/src/*.ts`, `docs/design.md` and `GLOSSARY.md` in this worktree.

**Sent today (usable without new features):**
- Team Elo, matches played, wins, draws, losses: `teamRatingSummarySchema`, `teamCompetitiveSummarySchema` (`rating.ts`, `team.ts`).
- Leaderboard rank, with team name, logo, rating, record and reliability: `leaderboardEntrySchema` (`rating.ts`).
- Per-match Elo history: `ratingBefore`, `ratingChange`, `ratingAfter`, `opponent`, the match score (`ratingHistoryEntrySchema`, `rating.ts`). A "form" strip, or Elo-change "reveal" values, can be derived from it.
- Reliability: counts (`completed`, `lateCancellations`, `noShows`), `percentage`, and a `label` of `NEW | RELIABLE | AT_RISK` (`teamReliabilitySummarySchema`, `booking.ts`). `NEW` applies below 3 resolved Bookings ([docs/design.md](../design.md), Booking Outcome and Reliability).
- Match state: `SCHEDULED, AWAITING_RESULTS, CONSENSUS_PENDING, VERIFIED, DISPUTED, CANCELLED, NO_SHOW`, plus `viewerActions` and `resultDeadline` (`match.ts`).
- Viewer action queue (Captain): `CAPTAIN_ANSWER, CAPTAIN_BOOK, CAPTAIN_BOOK_AGAIN, CAPTAIN_SCORE, CAPTAIN_MAJORITY, CAPTAIN_REVIEW`, each with `deadline` and `canAct` (`booking.ts`).
- Player card: `displayName`, `avatarUrl`, `primaryPosition` (GK/DEF/MID/FWD/FLEX), `teamRole`, `verifiedAppearances`, `cardTheme: "FOOTCONNECT_BASE"` (`team.ts`). `User` also has `skillLevel` (`user.ts`).
- Recommendations carry an explanation of Elo difference, distance, Format, overlap and reliability (`recommendationExplanationSchema`, `matchmaking.ts`).
- Home may show an Elo change only for a real, verified result: "It never shows a rating gain that didn't happen" ([docs/design.md](../design.md), Player mobile app).

**Not sent (would be new data or new features):**
- Team colours or kit, short codes (e.g. "ALG"): none in `teamSchema`. Only `name` and `logoUrl`.
- Previous rank or rank movement: `leaderboardEntrySchema` has `rank` only. It could be derived by diffing two fetches, which would be client state, not API data.
- Streaks, XP, levels, Season Points, badges, rewards, coins: no schema. Streaks could be derived from rating history (consecutive wins), but no rule defines them.
- Tiers or rarity: none in the API. A client-side Elo band is possible, but `docs/design.md` lists "seasonal card tiers" as a non-goal. Elo bands are not seasonal, so whether they count is an owner call.
- Per-player rating (OVR) and stats: none. Non-goals bar "Individual Elo or inferred player skill" and "goals, assists, cards, Player of the Match".
- Seasons, tournaments, leagues: non-goals ([docs/design.md](../design.md), Non-goals).
- Pack opening: no data to open. A reveal has to be a score or Elo reveal, not a loot reveal. Loot or chance is not in the product (payments and a store are out of scope).

### 3. Feasibility in Expo Go on SDK 58 (iPhone)

Installed (`apps/mobile/package.json`): `expo ~58.0.19`, `react-native 0.88.0`, `react 19.3.0`, `react-native-reanimated 4.7.1`, `react-native-worklets 0.13.0`, `react-native-svg 15.16.0`, `react-native-screens ~4.30.0`, `@react-navigation/native-stack ^7.17.5`. **Not installed:** `expo-haptics`, `expo-audio`, `expo-linear-gradient`, `@shopify/react-native-skia`, `lottie-react-native`, `react-native-gesture-handler`.

| Library | Expo Go (SDK 58) | Source |
| --- | --- | --- |
| Reanimated (incl. layout, entering and exiting) | Yes. Recommended 4.7.1, matches the installed version. Needs `react-native-worklets`. No Babel setup. Not compatible with remote JS debugging on JSC. | [Expo Reanimated](https://docs.expo.dev/versions/v58.0.0/sdk/reanimated/) `[fetched]` |
| Gesture Handler | Yes. Recommended `~3.3.0`. | [Expo Gesture Handler](https://docs.expo.dev/versions/v58.0.0/sdk/gesture-handler/) `[fetched]` |
| expo-linear-gradient | Yes. | [Expo LinearGradient](https://docs.expo.dev/versions/v58.0.0/sdk/linear-gradient/) `[fetched]` |
| @shopify/react-native-skia | Yes. Recommended 2.14.0. | [Expo Skia](https://docs.expo.dev/versions/v58.0.0/sdk/skia/) `[fetched]` |
| expo-audio | Yes ("Included in Expo Go"). iOS plays in silent mode by default (`playsInSilentMode: true`). | [Expo Audio](https://docs.expo.dev/versions/v58.0.0/sdk/audio/) `[fetched]` |
| expo-haptics | The SDK 58 page does not say whether Expo Go supports it. It lists iOS 10+ support. `[unverified for Expo Go]` | [Expo Haptics](https://docs.expo.dev/versions/v58.0.0/sdk/haptics/) `[fetched]` |
| lottie-react-native | **Not** on Expo's list of third-party libraries included in Expo Go. Libraries off that list need a development build. The SDK 58 Lottie page returned 404. | [Third-party libraries in Expo Go](https://docs.expo.dev/versions/latest/sdk/third-party-overview/) `[fetched]` |

- **Skottie** is a Skia feature that plays Lottie JSON. It might serve as a no-dev-build Lottie route, but its page returned 404 to the fetch tool, so this is `[unverified]`. See the [Skia docs](https://shopify.github.io/react-native-skia/docs/skottie/).
- **Expo Go rule.** Expo Go includes only native libraries shipped with the Expo SDK, plus libraries with no custom native code ([Expo docs, via search](https://docs.expo.dev/workflow/customizing/) `[search-summary]`). Expo calls Expo Go "limited and not useful for building production-grade projects" ([Set up your environment](https://docs.expo.dev/get-started/set-up-your-environment/) `[fetched]`).
- **Reanimated layout animations.** There are built-in presets for fade, bounce, slide, zoom, flip, rotate, roll, LightSpeed, pinwheel and stretch. Caveats: a component with its own `nativeID` does not run its entering animation under the New Architecture, and `.springify()` ignores time-based modifiers ([Reanimated entering/exiting](https://docs.swmansion.com/react-native-reanimated/docs/layout-animations/entering-exiting-animations/) `[fetched]`). Whether they run on the UI thread is not stated on that page. Interaction with native-stack and FlatList was not found. `[unverified]`
- **Navigation transitions.** Native-stack `animation` accepts `default, fade, fade_from_bottom, flip, simple_push, slide_from_bottom, slide_from_right, slide_from_left, none`. `animationDuration` is iOS only, and cannot be set for modal, formSheet or pageSheet ([React Navigation native stack](https://reactnavigation.org/docs/native-stack-navigator/) `[fetched]`).
- **RN 0.88.** No user-facing breaking changes. New event dispatching is the default. `fontVariationSettings` for variable fonts is new. `RCTUseAssetCatalog` is opt-in. Animated `addListener` fires again for natively driven derived values ([RN 0.88 post](https://reactnative.dev/blog/2026/10/19/react-native-0.88) `[fetched]`). I found no documented 0.88 or SDK 58 breakage for Reanimated, Skia or Lottie. Absence of evidence is not a guarantee. The Expo Go build is the only real check, as the project memory notes.
- **Shared element transitions.** I could not confirm their status in Reanimated 4.7. `[unverified]`

### 4. Clashes with the settled rules

| Rule | Game patterns that break it |
| --- | --- |
| **Dark only** | Metallic and foil card tiers that depend on bright gold or a light card face. Light flash or "burst" reveal frames. Light-on-dark is fine, but full-white flashes are a clash and a contrast and photosensitivity concern. |
| **Lime for the ONE primary action** | Tier colours (gold, silver, bronze) are the main EA signal and are a second accent family. Lime-coloured progress bars, rank pills, "claim" buttons and glow rings would spend lime on non-actions. Pulsing or glowing CTAs everywhere dilute "one" primary. |
| **Inter + Barlow Condensed** | EA-style cards use a heavy condensed display face for the big rating. Barlow Condensed already fits. A stylised name font (as on Pristine Holographic cards) and any third face would clash. RN 0.88 variable-font support is an option, but the installed fonts are static Google Fonts packages (`@expo-google-fonts/*`). |
| **Status = word + icon** | A tier, rank or form shown only as card colour, glow or a coloured dot breaks it (compare WCAG 1.4.1, [Use of Color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) `[fetched]`, Level A). Form pips (W/D/L) and rank arrows need a word or icon beside them. |
| **No new features** | Levels, XP, Season Points, streaks, rewards, daily caps, packs, coins, Objectives, Reward Levels, badges and tiers all need rules and data the API lacks. Seasons and "seasonal card tiers" are non-goals. Individual OVR, player stats and Player of the Match are non-goals. Pack opening has nothing to open. |

### 5. Accessibility and cost

- **Reduce Motion in Reanimated.** Animations default to `ReduceMotion.System`. With the setting on, `withSpring` and `withTiming` jump to the target. Entering, keyframe and layout animations jump to their end state. Exiting animations and shared transitions are omitted ([Reanimated accessibility](https://docs.swmansion.com/react-native-reanimated/docs/guides/accessibility/) `[fetched]`). `useReducedMotion` reads the value at app start and is not reactive ([useReducedMotion](https://docs.swmansion.com/react-native-reanimated/docs/device/useReducedMotion/) `[fetched]`).
- **Reduce Motion for everything else.** `AccessibilityInfo.isReduceMotionEnabled()` and the `reduceMotionChanged` event are reactive ([React Native AccessibilityInfo](https://reactnative.dev/docs/accessibilityinfo) `[fetched]`). Skia canvases, Lottie, native-stack transitions, haptics and sound do not follow Reanimated's setting. The native-stack page does not say they follow Reduce Motion `[unverified]`, so each would need its own guard.
- **Standards.** WCAG 2.3.3 (AAA): interaction-triggered motion must be disableable unless essential ([WCAG 2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html) `[fetched]`). WCAG 1.4.3 (AA): text contrast 4.5:1, large text 3:1. Large is 18 pt, or 14 pt bold ([WCAG 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) `[fetched]`). Non-text elements (charts, rings) fall under 1.4.11.
- **Contrast risk.** Foil, gradient and glow backgrounds put text over a changing background. The ratio then varies by pixel, so gradients behind text need testing at the worst point. Not measured here.
- **Apple HIG.** The HIG pages for [playing haptics](https://developer.apple.com/design/human-interface-guidelines/playing-haptics) and [motion](https://developer.apple.com/design/human-interface-guidelines/motion) returned only titles to the fetch tool. I could not verify the HIG's wording, so I make no HIG claims here. `[unverified]`
- **Haptics on iOS.** Haptics do nothing if Low Power Mode is on, the Taptic Engine is off in settings, the camera is active, or dictation is active ([Expo Haptics](https://docs.expo.dev/versions/v58.0.0/sdk/haptics/) `[fetched]`). Haptic feedback therefore cannot be the only signal.
- **Sound.** `expo-audio` plays in silent mode by default on iOS (`playsInSilentMode: true`). A UI sound that must respect the mute switch needs that flag changed ([Expo Audio](https://docs.expo.dev/versions/v58.0.0/sdk/audio/) `[fetched]`).
- **UI thread vs JS thread.** Reading a shared value on the JS thread blocks until the UI thread returns it. Transform and opacity are cheaper than layout props (`top`, `width`, `margin`). Docs guideline: "several dozen" animated components are fine, roughly 100 on low-end Android and 500 on iOS. For heavier effects they suggest Reanimated with Skia ([Reanimated performance](https://docs.swmansion.com/react-native-reanimated/docs/guides/performance/) `[fetched]`).
- **iOS refresh.** 120 fps on iPhone needs `CADisableMinimumFrameDurationOnPhone` in Info.plist (same page). Expo Go ships its own Info.plist, so this cannot be set there. `[inferred, unverified]`
- **Skia.** Reanimated shared and derived values can be passed directly as Skia props, with no `createAnimatedComponent` ([Skia animations, via search](https://shopify.github.io/react-native-skia/docs/animations/animations/) `[search-summary]`; that page returned 404 on fetch). Per-frame cost, and cost on older phones, `[unverified]`: no primary benchmark found.
- **Lottie.** Needs a dev build here (see §3). Cost on old phones: no primary source found. `[unverified]`
- **Old phones.** No primary source in scope measures a "slow phone". The only quantified guidance is the Reanimated view-count guideline above.

---

## Table: game pattern → data → API → Expo Go → rule clash

| Game pattern | Data it needs | Exists in API? | Expo Go OK? | Rule it clashes with |
| --- | --- | --- | --- | --- |
| Team card with a big rating (Elo as OVR) | `competitive.rating`, `name`, `logoUrl` | Yes | Yes (View, Text, Reanimated) | None for a plain card. Foil or gold finish: dark-only, lime |
| Tier or rarity (Bronze/Silver/Gold) | A tier threshold rule | No (client-side Elo bands possible) | Yes | Lime-only; status needs word + icon; may touch the "seasonal card tiers" non-goal |
| Rating count-up on a verified result | `ratingBefore`, `ratingChange`, `ratingAfter` | Yes, once verified | Yes (Reanimated) | None, if never shown before verification |
| Progress bar toward the next tier or level | Level or XP rule | No | Yes | No new features; lime-only |
| Team colours / kit / short code on cards | Colour fields, short code | No | Yes | No new features |
| Form strip (last N results W/D/L) | `ratingHistory` entries with results | Yes (derived on the client) | Yes | Status = word + icon (not colour only) |
| Rank and rank movement on leaderboard | `rank`; previous rank | `rank` yes; previous rank no | Yes | No new features (previous rank) |
| Reliability as a meter or badge | `percentage`, `label` | Yes | Yes | Status = word + icon; lime-only |
| Hub tiles on Home (Next match, Needs your action, Recommended) | Next match, action queue, recommendations | Yes | Yes | Lime on only one tile |
| Streaks (win streak, play streak) | Streak rule | No (could derive from history, no rule exists) | Yes | No new features |
| Daily or weekly rewards, Season Pass, Objectives | Reward and objective model | No | Yes | No new features; non-goals (seasons, coins) |
| Pack-opening reveal | Loot to open | No | Skia/Reanimated yes; Lottie needs dev build | No new features |
| Score-reveal moment (full-time) | Verified `matchResult` | Yes | Yes | Dark-only (flash); Reduce Motion |
| Challenge accepted / Book again celebratory moment | `challengeStatus`, queue item types | Yes | Yes | Lime-only; haptic and motion guards |
| Screen transitions, tap motion everywhere | none | n/a | Yes (native-stack `animation`, Reanimated) | Reduce Motion; low-end cost |
| Haptics on tap and result | none | n/a | `[unverified]` for Expo Go | iOS settings can silence it; needs a non-haptic signal |
| Sound on tap and result | Audio assets | n/a | Yes (expo-audio) | Silent-mode flag; new assets |
| Lottie flourishes | Animation files | n/a | **No** (dev build) | Cost on low-end phones `[unverified]` |
| Gradients and foil shimmer on cards | none | n/a | Yes (`expo-linear-gradient`, Skia) | Dark-only; text contrast |
| Individual player OVR, stats, Player of the Match | Per-player rating and stats | No | Yes | Non-goal; no new features |

---

## Open for the owner

Which rule gives way, if any, for each pattern group. No recommendation is made here.

1. **Lime for the ONE primary action.** Tier colours, progress fills and glow all pull towards a second accent. Decide whether tiers, rank or Elo get a non-lime palette, or stay neutral.
2. **No new features.** Levels, XP, streaks, rewards, packs and badges all need rules, data and (for streaks and levels) new API fields. The loop supports Elo, rank, reliability, form, results and the action queue. Decide whether "gamified" means presenting existing data with game polish, or adding game mechanics.
3. **Non-goals in `docs/design.md`.** "Seasonal card tiers", seasons, individual Elo and player stats. Elo bands as tiers sit near the first. Decide whether they count.
4. **Status = word + icon.** Tier, form and rank cues built on colour or glow need a word and an icon beside them.
5. **Dark only.** Foil and flash effects tend toward light surfaces and bright flashes. Decide the brightness ceiling for reveal moments.
6. **Fonts.** The big-rating look fits Barlow Condensed. Decide whether stylised name or card fonts are out of bounds.
7. **Expo Go as the check.** Lottie is outside Expo Go. Haptics is unconfirmed for Expo Go on the SDK 58 page. Decide whether a dev build is acceptable for the pilot, or whether Reanimated, Skia and gradients are the ceiling.
8. **Reduce Motion policy.** Reanimated defaults handle its own animations only. Decide whether Skia, native-stack, sound and haptics also follow Reduce Motion.
9. **Old-phone budget.** No primary benchmark exists. Decide the target device, then test on it in Expo Go.

---

## Sources

EA:
- [FC 27 FUT deep dive](https://www.ea.com/games/ea-sports-fc/fc-27/news/pitch-notes-fc27-fut-deep-dive) (fetched)
- [FC 27 ratings deep dive](https://www.ea.com/games/ea-sports-fc/fc-27/news/pitch-notes-fc27-ratings-deep-dive) (fetched)
- [FC 27 launch update](https://www.ea.com/games/ea-sports-fc/fc-27/news/pitch-notes-fc27-launch-update) (search summary)
- [FC 27 Season 3](https://www.ea.com/games/ea-sports-fc/fc-27/news/fc-27-season-3-pl-barclaysmen) (search summary)
- [FC 25 launch update](https://www.ea.com/games/ea-sports-fc/fc-25/news/pitch-notes-fc-25-football-ultimate-team-launch-update) (search summary)
- [Pack probabilities](https://www.ea.com/en-au/games/ea-sports-fc/news/fc-pack-probabilities) (search summary; fetch 404)
- [EA Help: Item types](https://help.ea.com/en/articles/ea-sports-fc/fc-25/items/) (search summary; fetch timed out)
- [EA Help: Objectives](https://help.ea.com/en/articles/ea-sports-fc/ultimate-team-objectives/) (search summary; fetch timed out)
- [EA Help: Rivals](https://help.ea.com/en/articles/ea-sports-fc/ultimate-team-rivals/) (search summary; fetch timed out)

Expo, React Native, React Navigation, Reanimated, Skia:
- [Expo Reanimated](https://docs.expo.dev/versions/v58.0.0/sdk/reanimated/), [Gesture Handler](https://docs.expo.dev/versions/v58.0.0/sdk/gesture-handler/), [LinearGradient](https://docs.expo.dev/versions/v58.0.0/sdk/linear-gradient/), [Skia](https://docs.expo.dev/versions/v58.0.0/sdk/skia/), [Audio](https://docs.expo.dev/versions/v58.0.0/sdk/audio/), [Haptics](https://docs.expo.dev/versions/v58.0.0/sdk/haptics/)
- [Third-party libraries in Expo Go](https://docs.expo.dev/versions/latest/sdk/third-party-overview/), [Set up your environment](https://docs.expo.dev/get-started/set-up-your-environment/), [Custom native code](https://docs.expo.dev/workflow/customizing/) (search summary)
- [React Native 0.88 release post](https://reactnative.dev/blog/2026/10/19/react-native-0.88), [AccessibilityInfo](https://reactnative.dev/docs/accessibilityinfo)
- [React Navigation native stack](https://reactnavigation.org/docs/native-stack-navigator/)
- [Reanimated accessibility](https://docs.swmansion.com/react-native-reanimated/docs/guides/accessibility/), [useReducedMotion](https://docs.swmansion.com/react-native-reanimated/docs/device/useReducedMotion/), [Performance](https://docs.swmansion.com/react-native-reanimated/docs/guides/performance/), [Entering/exiting](https://docs.swmansion.com/react-native-reanimated/docs/layout-animations/entering-exiting-animations/)
- [Skia animations](https://shopify.github.io/react-native-skia/docs/animations/animations/) (search summary; fetch 404), [Skottie](https://shopify.github.io/react-native-skia/docs/skottie/) (not read; fetch 404)

Standards and Apple:
- [WCAG 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), [WCAG 2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html), [WCAG 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)
- Apple HIG [playing haptics](https://developer.apple.com/design/human-interface-guidelines/playing-haptics) and [motion](https://developer.apple.com/design/human-interface-guidelines/motion): page text not retrievable, so **no claims taken from them**

Repo (this worktree): `apps/mobile/package.json`, `apps/mobile/AGENTS.md`, `docs/design.md`, `GLOSSARY.md`, `packages/shared/src/{rating,team,match,booking,matchmaking,user}.ts`.

Gaps: no EA source found for streaks, sound, haptics, tap animation or pack-opening animation; Expo Go haptics support and Skottie are unconfirmed; Apple HIG wording unverified; no primary benchmark for low-end iPhone cost of Skia or Lottie.
