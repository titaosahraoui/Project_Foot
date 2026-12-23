# Player Elo, Team Strength and Divisions

> **Status:** approved by the owner on 23 December 2026. Spec 17, issue #236. Plan: `player-elo-divisions-2026-12-plan.md`. Starting point: the owner's Excalidraw drawing "Elo rating system".

## Why

If strong Players create a new Team today, it starts at 1000 Elo and is matched with weak Teams. It wins easily, and its opponents have a bad evening. The same happens when strong Players join an existing low-Elo Team. The Team's number says nothing about who is in it.

We fix this by rating every Player and choosing opponents by **who is in the Team**, not only by what the Team has won.

## Goals

- Every Player has an Elo that moves only on a Verified Result.
- Opponents are chosen by the Players a Team has now.
- Players and Teams have a Division badge that is worth climbing and doesn't flip every week.
- Every number that picks an opponent is visible and explained.

## Non-goals

- Individual match stats: goals, assists, Player of the Match.
- A separate Elo per Format.
- Seasons, resets and rewards.
- A Leaderboard of Players.
- Elo for substitutes. The Lineup records only the starting positions.
- Final Division names and badge artwork. The names below are placeholders.
- Detecting new accounts made to hide a strong Player.

## What would make this a failure

- A Captain sees an opponent and can't tell why it was suggested.
- A Team climbs the Leaderboard without playing.
- A Player plays and gets no credit because the Captain forgot the Lineup.

## Approaches considered

| Approach                                                                               | Trade-off                                                               |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| **A. One number.** A new Team starts at its Players' average, then Elo does everything | Simplest, but strong Players can still join an existing low-Elo Team    |
| **B. Two visible numbers.** Team Elo is earned; Team Strength picks opponents          | One more number to explain. Covers both cases                           |
| **C. Hidden MMR plus visible points**                                                  | Most flexible, but breaks our rule that recommendations are explainable |

**Picked: B**, by the owner on 23 December 2026. A strong Team's first 12 matches were simulated, counting the matches where it had at least a 75% chance of winning:

| Case                               | Today | A   | B   |
| ---------------------------------- | ----- | --- | --- |
| Strong Players create a new Team   | 9.4   | 2.2 | 2.2 |
| Strong Players join a low-Elo Team | 9.4   | 9.4 | 2.2 |

## The words

These go into `GLOSSARY.md`.

- **Player Elo:** a Player's rating. One per Player, across all their Teams and Formats.
- **Team Elo:** a Team's rating, earned only from its Verified Results. It sets the Team's Rank.
- **Strength:** the average Player Elo of a Team's best Players for a Format. It picks opponents. Strength is derived, never recorded.
- **Placement:** a Player's first four rated matches, before their Elo and Division show.
- **Division:** a named band of Elo, shown as a badge. Avoid "Rank" and "tier": Rank already means the Leaderboard position.

## Rules

### Player Elo

1. A Player starts at 1000.
2. A Player is rated for a match when they have a position in their Team's kept Lineup and the result is verified.
3. The expected score uses today's Elo formula, with the **average Player Elo of each Lineup** before the match.
4. Change: `K × (actual − expected)`, rounded to a whole number, with halves rounded away from zero so both sides match. `K` is 64 for a Player's first four rated matches and 32 after that.
5. So teammates get the same change, except that a Player in Placement gets about double.
6. Draws and losses use the same formula. A win against a weaker Lineup is worth less: with K 32, +16 when level, +20 against 100 points stronger, +12 against 100 points weaker.
7. If the opponents have no kept Lineup, their Team Elo before the match stands in for their average (1000 before its first result).
8. If a Player's own Team has no kept Lineup, its Players aren't rated for that match. A Lineup left with nobody to rate counts as no Lineup.
9. A Player named in both Lineups of the same match isn't rated and is left out of both averages.
10. A Player keeps their Elo when they leave a Team.
11. Results count in the order they're verified, not the order the matches were played, as for Team Elo today.

### Placement

- Until the fourth rated match, the app shows "Placement 2 of 4" instead of a number. The API doesn't send the hidden number either.
- The Player still counts in Strength and Lineup averages with their current value.

### Team Elo

- The formula, K 32 and the zero-sum rule stay as they are.
- **New:** a Team's starting Elo is set when its first result is verified. It is the rounded average Player Elo of its Lineup before that match, or 1000 if it has none. The change from the match is then added.
- A Team stays Unranked until its first Verified Result, as today.
- Players joining or leaving never move Team Elo.

### Strength

- For a Format, take the Team's active members with the highest Player Elo: 5, 7 or 11 of them. Strength is their average, rounded.
- A missing place counts as 1000, like a new Player.
- It uses the whole roster, so leaving a strong Player out of the saved Lineup doesn't lower it.
- Strength replaces Team Elo in two places:
  - **Eligibility:** the gap must fit both Captains' ranges.
  - **The fit score:** still `round(100 × (0.65 × level + 0.35 × distance))`, with `level` worked out from the Strength gap.
- The same check runs again when a challenge is sent, as today.

### Divisions

Players and Teams use the same six. The names are placeholders.

| Level | Placeholder name | Elo            |
| ----- | ---------------- | -------------- |
| 1     | Iron             | below 800      |
| 2     | Bronze           | 800 to 899     |
| 3     | Silver           | 900 to 999     |
| 4     | Platinum         | 1000 to 1099   |
| 5     | Emerald          | 1100 to 1199   |
| 6     | Diamond          | 1200 and above |

- **First Division:** a Player's comes from their Elo after the fourth rated match, a Team's after its first Verified Result.
- **Going up:** as soon as the Elo reaches the next band.
- **Going down:** only when the Elo is more than 25 points below the current Division's lower limit. Platinum is kept down to 975.
- **Why six:** in a simulated season of 40 Teams playing weekly, Players spread over the Divisions as 0 / 10 / 34 / 39 / 15 / 1% after 26 weeks, and 3 / 13 / 30 / 32 / 18 / 4% after 52. Three more Divisions at the top would sit empty.
- **Why the cushion:** without it, a Player changed Division 1.3 times every 10 matches. With it, 0.5 times.

### The Lineup at kick-off

- If a Captain hasn't submitted a Lineup by kick-off, the match keeps the Team's saved Lineup for that Format.
- Only a saved Lineup last changed before kick-off counts, so nobody can edit it after the match.
- Players who have left the Team are dropped, and their positions stay empty.
- With no saved Lineup, nothing is kept and nobody on that Team is rated.
- This also gives those Players their Appearance.

## What Players see

- **Player card (Team tab):** the Player Elo takes the big-number slot, with the position code smaller and the Division badge. During Placement, the position code stays big, with "Placement 2 of 4".
- **Profile:** Player Elo with its Division badge replaces **Best Elo**, which is really a Team's number.
- **Home and Leaderboard:** the Division badge sits beside Team Elo.
- **Opponents, Team card and Challenge page:** Strength is the main number, with the gap in words: "Strength 1180, 40 above you". The Team card also keeps Elo, Rank and record. An Unranked Team therefore shows a real number instead of 1000.
- **Availability:** "Elo tolerance" becomes "Strength range", with choices such as "Within 150".
- **No opponents found:** the page says no Team is within the range and offers to widen it.
- **Match page, once verified:** the viewer's own change under the Team's: "You +14", or "Placement 3 of 4".
- **Badges:** always a word plus a shape, never colour alone, and never lime.

The desktop dashboard shows no Elo today and doesn't change.

## How it fits the code

### Data

| Change                    | Detail                                                                                                                                          |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| New `PlayerRating`        | User, rating (1000), matches played, Division level (empty during Placement). Created at the first rated match; no row means 1000 and 0 matches |
| New `PlayerRatingHistory` | Player, Team, match, before, expected, actual, K, change, after. Unique per match and Player                                                    |
| `TeamRating`              | Adds the Division level, empty while Unranked                                                                                                   |
| `MatchLineupSnapshot`     | Adds a source: submitted by the Captain, or taken from the saved Lineup. For the second, `submittedById` is the match's designated Captain      |

### Modules

- **`ratings`** owns both Elos, Divisions and the pure rules. `applyVerifiedResult` also receives each side's Player ids and updates Teams and Players in the same transaction. It locks Team rows first, then Player rows, each in id order. A retry returns the earlier result.
- **`matches`** owns kept Lineups. `verifyMatchResult` passes the Player ids to `ratings`. A new `lineup-lock` lifecycle job runs at kick-off, queued where `result-deadline` is queued today and included in startup reconciliation. Verification runs the same step first, in case the worker was down.
- **`teams`** works out Strength from the roster, in a batch, with Player ratings from `ratings.service`.
- **`matchmaking`** asks `teams` for Strength instead of asking `ratings` for Team Elo.
- **Division limits and names** live in one file in `packages/shared`, so renaming them is a one-file change.

### API

Fields are only added, so the released app keeps working.

- **Player cards and `GET /ratings/players/:userId`:** Elo and Division (both empty during Placement), and matches played out of 4. Any signed-in Player can read them.
- **Team rating, Team summary and Leaderboard rows:** Division.
- **Recommendations:** your Strength, each opponent's Strength, the Strength gap and its part of the fit score. `eloDifference` stays as the real Team Elo gap. `eloScore` stays and carries the Strength part.
- **Challenges:** both Teams' Strength for the challenge's Format.
- **Verified match detail:** the viewer's own Player change, empty if they weren't in the Lineup.
- `eloTolerance` keeps its name in the database and the API. Only its label changes.

### Existing data

- Team Elo and its history stay untouched. Each Team with a Verified Result gets a Division from its current Elo.
- A command, `rebuild-player-ratings`, replays every Verified Result in order through the real rules and fills in Player Elo from the Lineups already kept. Without `--confirm`, it only reports what it would do. It can be run again safely.
- The database is shared with the live pilot, so the owner approves the migration and this command before they run there.

### Seed

The development world gets Player Elo from the real rules. It also gains a Player in Placement and an Unranked Team made of strong Players, so the case behind this spec can be checked on the phone.

### Documents to update

- `GLOSSARY.md`: the five words above, and the Lineup entry's new kick-off rule.
- `docs/design.md`: goals, starting Elo, the fit score, the Elo section and the screens. Its non-goal "seasonal card tiers" stays, with a note that Divisions are permanent and have no seasons.
- A new ADR: why a Team has two visible numbers.
- Marketing site, French and English, once this ships: it says opponents have "a close Elo". ADR 0003 rules out Player ratings and tiers on the site, so that slice amends it.

## Testing

- **Unit tests, written first:** Player change (win, draw, loss, Placement, mixed Lineup, rounding), Division moves at each limit and at the cushion, Strength (short roster, more Players than places).
- **Integration tests:**
  - Team and Player Elo move together, once, including on a retry and on two results at the same moment that share a Player
  - a missing Lineup on one side or both, and a Player in both Lineups
  - a Team's starting Elo
  - the kick-off step when the Captain submitted, forgot, edited too late or has no saved Lineup, and when the worker was down
  - a strong new Team, and strong Players joining a weak one, are no longer offered weak opponents
  - the rebuild command gives the same numbers as live play
- **Screens:** the owner's iPhone check, as in Spec 16.

## Slices

1. `[17.1]` #237: Rules, tables, shared contracts, glossary and ADR.
2. `[17.2]` #238: Rating Players on a Verified Result, Team starting Elo, the Lineup at kick-off, the rebuild command and the seed.
3. `[17.3]` #239: Matchmaking on Strength.
4. `[17.4]` #240: App: Player Elo, Placement and Divisions on the Team tab, Profile, Home, Leaderboard and Match page.
5. `[17.5]` #241: App: Strength on opponents, Team card, Challenge and availability, then the marketing copy.

Each slice needs the one before it, except that 17.3 and 17.4 can run side by side after 17.2.

## Known limits

- **New accounts:** we know nothing about a strong Player who signs up fresh. Placement barely helps: 8.6 one-sided matches out of 12, instead of 9.4.
- **At launch everyone is new.** In the simulated first year, about a third of all matches were still one-sided, because ratings need months to settle.
- **Player Elo is an estimate.** Teammates share results, so Players who always play together have nearly the same number.
- **Joining late:** strong Players can still join after a challenge is sent. We don't check again when it's accepted.
- **Strong Teams have fewer opponents** in a small pilot. Captains can widen their range to 500.

The simulations are simplified models with assumed skill levels. Compare them with real pilot numbers after two or three months.

## Left to the builder

- The badge's placeholder shape and the exact layout of the Player card, checked on the owner's iPhone.
- File names inside each module, following the structure in `CLAUDE.md`.
