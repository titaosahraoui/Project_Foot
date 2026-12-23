# A Team has two visible numbers: Team Elo and Strength

> **Status:** accepted on 23 December 2026 in #236, for Spec 17. Rules: [`design.md`](../design.md#elo). Full reasoning: [`design/player-elo-divisions-2026-12.md`](../design/player-elo-divisions-2026-12.md).

Every Player gets an Elo, and a Team shows two numbers. **Team Elo** is earned from the Team's Verified Results and sets its Rank. **Strength** is the average Player Elo of its best Players for a Format, and it picks the Team's opponents. Until now, Team Elo did both jobs. A new Team of strong Players started at 1000 and was matched with weak Teams, and so was a weak Team that strong Players had just joined. The Team's number said nothing about who was in it.

Strength is visible on purpose. FootConnect recommends opponents and says why each one fits, so a Captain has to see the number that picked them.

We simulated a strong Team's first 12 matches and counted those where it had at least a 75% chance of winning:

| Case                               | Before | One number (A) | Two numbers (B) |
| ---------------------------------- | ------ | -------------- | --------------- |
| Strong Players create a new Team   | 9.4    | 2.2            | 2.2             |
| Strong Players join a low-Elo Team | 9.4    | 9.4            | 2.2             |

## Considered Options

- **A. One number**: a new Team starts at its Players' average, then Team Elo does everything. It's the simplest to explain, but it does nothing when strong Players join an existing low-Elo Team.
- **B. Two visible numbers**: chosen. It covers both cases, at the cost of one more number to explain.
- **C. A hidden rating plus visible points**: the most flexible, and common in games. Rejected because an opponent picked by a hidden number can't be explained.

## Consequences

- Players joining or leaving a Team change its Strength at once, and never its Team Elo or Rank. A Team can't climb the Leaderboard without playing.
- A new Team's first Team Elo is its Lineup's average, not always 1000. The average Team Elo is therefore no longer fixed at 1000, though each match still sums to zero between the two Teams.
- Strength is derived from the roster each time and never stored, so it can't go stale. Lists of opponents have to work it out in a batch.
- Strength uses the whole roster, not the saved Lineup, so a Captain can't lower it by leaving strong Players out.
- A strong Player on a new account still counts as 1000 until results say otherwise.
- The app has to use one word for each number everywhere: "Elo" for what was earned, "Strength" for what picks opponents.
