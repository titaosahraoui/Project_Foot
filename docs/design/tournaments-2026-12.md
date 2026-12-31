# Spec 26: Pitch Owner tournaments

> **Status:** approved by the owner on 30 December 2026. Tracked in #360. Vocabulary: `GLOSSARY.md`. Built (#363 to #370).
>
> Tournaments hosted by a Player are Spec 27: [`player-tournaments-2026-12.md`](player-tournaments-2026-12.md).

## Why

A Pitch Owner has empty hours, and filling them today takes one challenge and one Booking per match. A Team that wants to play regularly has to find an opponent every time.

A tournament settles both at once. The owner fills 15 or 31 matches in one go, and every Team gets several matches with dates known in advance.

FootConnect ruled tournaments out until now, in `docs/design.md` and `docs/architecture.md`. This spec reverses that.

## Goals

- A Pitch Owner publishes a tournament with its whole schedule in under 10 minutes.
- Every Team that enters gets at least two matches, and three when the tournament is full.
- Teams know every possible date before they enter.
- The group table and the next round are up to date as soon as the Pitch Owner enters a score.
- Tournament matches count for Elo and reliability like any other match.

The first tournaments are meant for Ramadan 2027, expected to start on 8 February.

## Non-goals

- Tournaments hosted by a Player. That's Spec 27.
- Leagues, seasons, one-day events, and knockout without groups.
- Teams from outside FootConnect.
- Moving money. Entry fees and prizes are shown, never collected or paid out.
- Top scorers, Player of the Tournament, trophies or badges.
- A public web page or a link to share. ADR 0003 keeps the marketing site away from the API.
- A match for third place.
- Limits by Division or Strength.

## What would make this a failure

- Two groups arrive for the same Pitch at the same time because a tournament match wasn't held.
- A Team is sent through, and then sent back after its next match has started.
- A Host changes the fee or the prize after Teams have paid.
- Teams suspect the draw was arranged.
- A tournament stops because one person forgot to do something.

## The words

In `GLOSSARY.md`: **Tournament**, **Host**, **Entry**, **Entry Fee**, **Draw** and **Walkover**.

The person who runs a tournament is its **Host**, never its Organizer, which is the challenging Captain. In this spec the Host is always the Pitch Owner.

## Approaches considered

### The structure

| Structure                               | Matches, 8 Teams | Matches, 16 Teams | Each Team plays at least |
| --------------------------------------- | ---------------- | ----------------- | ------------------------ |
| **Groups of 4, then knockout (chosen)** | 15               | 31                | 3                        |
| Knockout only                           | 7                | 15                | 1                        |
| League, where everyone plays everyone   | 28               | 120               | 7, or 15 with 16 Teams   |

### Who decides the score

See [ADR 0012](../adr/0012-the-pitch-owner-scores-tournament-matches.md).

### Holding the Pitch time

A match's time is held from publication, but its Teams aren't known until the draw, or until the round before has been played. A Booking always has two Teams.

| Approach                                                                                     | Trade-off                                                                                                                                          |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A tournament match holds the time, and gets a Booking once both Teams are known (chosen)** | Outcomes, reliability, Lineups, Replies and reminders work as they are. A Booking can then exist without a challenge, and a third table holds time |
| Bookings without Teams, filled in later                                                      | One table and one database rule, but everything that reads a Booking assumes two Teams                                                             |
| Closures                                                                                     | Quick, but a Closure means "out of service", and occupancy would be wrong                                                                          |
| A match without a Booking                                                                    | Outcomes and reliability hang on the Booking, so both would need a second version                                                                  |

## Rules

### The tournament

1. It has a name, one Format, one match length, 8 or 16 places, an Entry Fee (which can be 0), a prize as text, an optional note, and a date when entries close.
2. It belongs to the City of its Pitches. All its Pitches belong to the same Pitch Owner.
3. A Pitch Owner needs no approval from an Admin to publish one.
4. Entries close at least 48 hours before the first match.
5. **Once the first Team is accepted, the Entry Fee, prize, Format, match length and number of places are locked.** The name, note, closing date and match times can still change.
6. Every Player who plays in that City can see it, with its groups, table and results.

### The schedule

1. The Host chooses the Pitches, the days, the hours and the match length. FootConnect proposes a time and Pitch for every match, around what is already on the calendar. The Host can move any of them before publishing.
2. No Team can play twice on the same day, and each knockout round comes on a later day than the round before. So 8 Teams need at least 5 days, and 16 Teams at least 6.
3. A match can't overlap a Blocking Booking, a Direct Booking, a Closure or another tournament match. The Host sees what is there.
4. A match can sit outside Operating Hours, across midnight or inside the Buffer. The Host is warned and decides, as with a Direct Booking. A normal Slot can't cross midnight, and Ramadan evenings do.
5. All times are held as soon as the tournament is published, the knockout rounds included. Players are no longer offered those Slots.

### Entering

1. A Captain asks to enter for a Team whose Home city is the tournament's City. The Host accepts or declines, and sees the Team's Division, Strength and reliability.
2. The Host marks each Entry Fee as Paid at venue or Waived, and can undo it. A fee can be marked before or after accepting. One fee covers all of a Team's matches, which have no Price of their own.
3. A Team can't enter two tournaments whose dates overlap.
4. A Captain is warned, before asking, about matches the Team already has on the tournament's days.
5. Requests still unanswered when entries close are declined.
6. Until the draw, a Team can withdraw freely, and the Host can accept another in its place.

### The draw

1. It takes place after entries close, with at least 6 of 8 Teams, or 12 of 16.
2. The Host starts it. FootConnect orders the Teams by Strength for the Format, then deals them out: the strongest go to different groups, then the next strongest, and so on, at random within each step. Nobody can edit or repeat it.
3. When a tournament is short, groups have 3 or 4 Teams. The matches of an empty place are dropped, and their times become ordinary Slots again.
4. **If the Host does nothing for 12 hours after entries close,** FootConnect makes the draw. With too few Teams, it cancels the tournament instead, unless the Host has moved the closing date.

### Groups and knockout

1. In a group, everyone plays everyone once. 3 points for a win, 1 for a draw, 0 for a loss.
2. The top two of each group go through. Between equal points: goal difference, then goals scored, then the match between the Teams, then a random draw by FootConnect, which is recorded.
3. The winner of one group plays the runner-up of another, so two Teams from the same group can't meet again before the final. With 8 Teams: A1 v B2 and B1 v A2. With 16: A1 v B2 and C1 v D2 in one half, B1 v A2 and D1 v C2 in the other.
4. A knockout match that ends level goes straight to penalties, with no extra time. The Pitch Owner enters the shootout as well: "2–2, 4–3 on penalties". For Elo it's a draw.

### Scores

1. The Pitch Owner enters the score, or reports a no-show. It counts at once, for the table and the next round, and both Teams see it.
2. Each Captain has 24 hours to dispute it with a reason. After that it's the Verified Result, and Elo moves. A dispute goes to an Admin, and Elo waits.
3. If an Admin changes the score, the group table is corrected. Who went through changes only if the next match hasn't started: the right Team then takes the place, and both Teams are told.
4. The score is due 12 hours after the match ends. After that, the two Captains are asked. If they agree, their score counts as Captains Agreed. If they don't, an Admin decides.

### No-shows and withdrawals

A **Walkover** is a match awarded 3–0 without being played. It counts in the table and never moves Elo.

| What happens                                    | In the tournament                                                                           | Reliability                                           |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| A Team doesn't come                             | Walkover for the opponent                                                                   | A no-show, as today                                   |
| Neither Team comes                              | Both lose 0–3. In the knockout, their next opponent goes through. In the final, nobody wins | A no-show for each                                    |
| A Team withdraws after the draw, or is archived | Played matches stand, and the rest are Walkovers. Their times become ordinary Slots again   | One late cancellation, however many matches were left |
| The Host removes a Team, with a reason          | The same                                                                                    | Unchanged, so a Host can't use it to damage a Team    |

A Captain can't cancel a single tournament match. They withdraw, or the Team doesn't come.

### Changes by the Host

1. The Host can move a match to any free time on their Pitches until it kicks off, with a reason. Both Teams are told at once. If the new time is less than 24 hours away, missing it doesn't count for reliability.
2. The Host can cancel the whole tournament at any time, with a reason. The times left are freed, no Team's reliability suffers, matches already played keep their Elo, and nobody wins. The Host sees which Teams have paid. Refunds happen outside FootConnect.

### Players and clashes

1. A Player can play for only one Team per tournament. The first tournament match whose kept Lineup includes them decides which.
2. A Captain can't put a Player who has already played for another Team in the Lineup. If the saved Lineup has one, it's kept without them, as it already is for Players who are Out.
3. FootConnect only knows the Lineup, so it can't see a substitute. The Captains and the Host settle that at the venue.
4. A Team can't book an ordinary match that overlaps one of its scheduled tournament matches.

### The winner

The tournament page shows the winner. The Team's page gets one line: "Winner, Hydra Ramadan Cup 2027".

## What people see

### The dashboard

**Tournaments,** a new item in the sidebar, after Schedule

```
Tournaments                                      [ New tournament ]

Hydra Ramadan Cup 2027      5v5 · 60 min · 8 places
Entries close Sat 6 Feb 20:00      6 accepted · 3 waiting · 4 paid

  Teams | Schedule | Groups | Knockout

  Waiting for your answer
  Atlas Hydra FC    Gold · Strength 1043 · 96% reliable   [ Decline ] [ Accept ]
  Casbah United     Silver · Strength 982 · New           [ Decline ] [ Accept ]

  Accepted (6 of 8)
  Kouba Stars       Platinum · Strength 1120     Paid at venue
  Bab Ezzouar SC    Gold · Strength 1015         [ Mark as paid ]
```

**New tournament,** in three steps: the details, the schedule, then a review before publishing

```
Schedule                                         2 of 3

Pitches   [x] Hydra Arena A   [ ] Hydra Arena B
Days      [ Mon 8 Feb ] to [ Fri 12 Feb ]   every day
Hours     [ 21:00 ] to [ 01:00 ]
          Outside your Operating Hours after 00:00

Mon 8 Feb    21:00  A1 v A2     22:00  A3 v A4
             23:00  B1 v B2     00:00  B3 v B4
Tue 9 Feb    21:00  A1 v A3     …
Thu 11 Feb   21:00  A1 v B2     22:00  B1 v A2     Semi-finals
Fri 12 Feb   21:00  Final

15 matches · 1 clash: Tue 9 Feb 22:00, Karim (Direct)

                                [ Back ] [ Review ]
```

- **Today** and **Schedule** show tournament matches with their own mark and the word "Tournament", never colour alone. A match whose Teams aren't known yet says "Semi-final 1".
- A tournament match opens the same kind of side panel as a Booking, with the stage, both Teams, the score and **Move**. It has no Price or payment.
- **Needs your action** also lists Teams waiting for an answer, a draw to make and scores to enter.
- **Insights** has a **Tournaments** line, with the Entry Fees taken and unpaid. It isn't added to Taken. Matches count in occupancy.

### The Player app

- **Play** gets a **Tournaments** section: the ones your Team is in first, then those open in your Cities. There's no fifth tab.
- **The tournament page** has the dates, Format, Entry Fee, prize, Host and Pitch, then the Teams, groups, knockout and matches. Your own Team is marked. It says the Entry Fee is paid at the venue and that FootConnect doesn't handle it.
- **The Captain's one lime button** is **Ask to enter**. Before sending, it shows every date the Team could play, and any clash. Later, the page has **Withdraw**, which says what it costs.
- **The next tournament match** appears on Home and in Matches like any other, with the tournament's name and the stage. Lineup, Replies and reminders work as they do today.
- **After a tournament match,** the match page shows the Pitch Owner's score with the time left to dispute it, in place of Submit score.

### Notifications

| When                                                     | Who is told                                                                   | Push group              |
| -------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------- |
| A tournament opens                                       | Captains of Teams with that Home city whose preferred Formats include its own | Challenges and Bookings |
| An Entry is accepted or declined, or the Team is removed | The Captain                                                                   | Challenges and Bookings |
| The tournament is cancelled                              | The Captains of the Teams in it                                               | Challenges and Bookings |
| The draw is made                                         | Every Player of each Team: one message with their group matches               | Match day               |
| A Team reaches a knockout match                          | Every Player of the Team, with "Are you in?"                                  | Match day               |
| A match is moved                                         | The Captains, and Players who aren't Out                                      | Match day               |
| A score is entered, with the time left to dispute it     | Both Captains                                                                 | Match day               |
| A Team asks to enter, a draw is due, too few Teams       | The Host, in Needs your action                                                | None                    |

The message about the draw replaces the "Are you in?" of each group match. The reminders 24 hours and 2 hours before kick-off stay. There's no new push switch.

_As built (#370):_ a Team has no preferred Formats, so a tournament is announced to the Captains of Teams with a saved Lineup for its Format, or with no saved Lineup.

## How it fits the code

### Data

| Change                | Detail                                                                                                                                                                      |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New `Tournament`      | Host, Pitch Owner, City, name, Format, match length, places, Entry Fee and currency, prize, note, closing date, state, when it was drawn, the winner                        |
| New `TournamentEntry` | Tournament, Team, state (asked, accepted, declined, withdrawn, removed), payment, group and place. One per Team and tournament                                              |
| New `TournamentMatch` | Tournament, stage, group, number, where each Team comes from ("A1", "Winner of match 13"), Pitch, start, end, its Booking once it has one, the shootout score, and Walkover |
| `Booking.challengeId` | Becomes optional. A Booking has a challenge or a tournament match, never both, checked by the database                                                                      |
| Verification method   | A new `PITCH_OWNER`, beside `UNANIMOUS`, `MAJORITY`, `CAPTAINS_AGREED` and `ADMIN_RESOLVED`                                                                                 |

A tournament's Booking is created confirmed, with a price of 0 and payment Waived. It's left out of every amount, of the requests and of the export in Insights. Its organizer is the Host, and the ordinary cancel command refuses it.

### No double bookings

- `tournament_matches` gets the same kind of exclusion constraint as `bookings` and `direct_bookings`, for rows that hold time.
- Publishing, moving a match and creating its Booking follow ADR 0011: lock the Pitch's row, then read its calendar. Several Pitches are locked in the order of their ids, so two tournaments can't deadlock.
- Once a tournament match has its Booking, the Booking holds the time and the tournament match stops. Both change in one transaction, so the time is never free and never counted twice.
- `findBlockingRanges` in `bookings.service.ts` includes tournament matches. Slots and the Booking check read from there, so both follow. The checks made by Direct Bookings, Weekly Bookings and Closures need the same.
- A new ADR records that a Booking can exist without a challenge and that a third table holds time.

### Modules

- A new module, `modules/tournaments/`. The schedule, the draw, the table and who goes through are pure functions with unit tests.
- It uses `bookings.service`, `matches.service`, `teams.service` (`getTeamStrengths`), `pitches.service` (`lockPitch`) and `notifications.service`, and never their tables.
- `matches.service.scheduleMatches` creates the matches from the tournament's Bookings, together, so participants, reminders and the kept Lineup are the same as today. `announceMatches` then sends "Are you in?" for each match, except the group matches of the draw, which has a message of its own.
- `verifyMatchResult` stays the only way to a Verified Result. `matches.service` tells `tournaments.service` when a score is entered, verified or changed.
- The worker gets the closing date, the 12 hours for the draw, the 12 hours for the score and the 24 hours for a dispute. PostgreSQL holds the state, and every job can run twice. Only a tournament match asks its Captains for a score (`requestMatchScores`).
- Publishing, accepting, drawing, withdrawing, moving and cancelling take an idempotency key. The draw's random seed is stored with it.
- Contracts: a new `packages/shared/src/tournament.ts`.
- Local world: one tournament open for entries, one in its groups, and one finished.

## Details filled in while writing

The interview didn't cover these. They follow the closest existing rule, and can be changed before the slice that builds them.

- A match that starts after midnight and before 06:00 counts with the evening before, for "no Team plays twice on the same day".
- When the Host moves the closing date after entries have closed, the first match must still be 48 hours away. The Host may have to move the first day's matches too.
- The Captains have 12 hours to give a score the Pitch Owner forgot. The Pitch Owner can still enter it until they agree.
- In Insights, an Entry Fee belongs to the day of the tournament's first match.
- A knockout match that a Team might reach doesn't block an ordinary Booking. The Captain is warned.
- Two places in a tournament can't be asked for by the same Team, and a declined Team can't ask again.
- A fee can be marked before accepting, so the Entry Fee, prize and Format are also locked once a Team has paid. They stay locked if the Team withdraws. Undoing the mark of a Team that was never accepted unlocks them, so a mistake can be corrected.
- The match length and the number of places can't change at all, because every time depends on them. The Host cancels and publishes another.
- A Team can wait for an answer from two tournaments with dates in common. The second Host can't accept it.

## Decisions for the owner

- [ ] Whether Algerian rules allow paid entry with a cash prize, and whether a public tournament needs a permit. Neither has been checked. Both need someone qualified before the first tournament opens
- [ ] Who the first Host is, so that the schedule can be tried on real Operating Hours
- [ ] When this is released. Specs 18 to 25 are on `dev` and would go out with it. To play on 8 February, entries close by 6 February, so Teams need the app in January

- [ ] What keeps the pilot API awake. Asleep, it runs no deadline: the draw, a forgotten score and the end of a dispute all wait until someone opens an app. A free uptime service that pings `/health` is enough (`docs/operations/pilot-api.md`)

## Documents to update

When it ships: `GLOSSARY.md` (Booking, Slot and Buffer, which don't mention tournament matches yet), `docs/design.md` (the non-goal, Pilot Constraints, Booking, Three-party Result Consensus, Replies, Insights, Notifications, both apps), `docs/architecture.md` (Deferred, collision safety), `CLAUDE.md` and `AGENTS.md` (the module list and the specs), `apps/desktop/AGENTS.md` (navigation), and a new ADR for a Booking without a challenge. The new words and ADR 0012 come with this spec.

## Slices

### [26.1] API: publish a tournament and hold its times

- [ ] The proposed schedule never has a Team playing twice on one day, for 8 and 16 places, one or more Pitches, and hours across midnight
- [ ] A tournament and a Booking request for the same time, sent together, never both succeed. The same with a Direct Booking and a Closure. The tests run them many times in parallel
- [ ] A Slot disappears when a tournament is published, and returns when it's cancelled
- [ ] Another Pitch Owner, a Player or an Admin can't publish or change one

### [26.2] API: entries and the draw

- [ ] The fee, prize, Format, match length and places can't change once a Team is accepted
- [ ] Two requests for the last place never both succeed
- [ ] With 6, 7 and 8 Teams, and with 12 to 16, every group has 3 or 4 Teams and the strongest are in different groups
- [ ] A repeated draw returns the first one
- [ ] A Team can't be in two tournaments with overlapping dates

### [26.3] API: matches, scores and the table

- [ ] Drawn matches have a Booking, a match, Lineups and Replies like any other, and no challenge
- [ ] The table is right for each tie-break, in order, and for a Walkover
- [ ] A level knockout match needs a shootout score, and moves Elo as a draw
- [ ] The score counts at once. Elo moves once, 24 hours later, or when an Admin resolves a dispute
- [ ] An Admin's correction changes who went through only before the next match starts
- [ ] Amounts, requests and the export in Insights don't change

### [26.4] API: withdrawals, changes and deadlines

- [ ] Each row of the table of no-shows and withdrawals, with its effect on reliability
- [ ] Moving a match checks the calendar again and frees the old time
- [ ] A cancelled tournament frees every time to come and hurts no Team
- [ ] Each deadline still works after the worker was down, and does nothing the second time
- [ ] A Player can't be in the Lineup of two Teams of the same tournament

### [26.5] Dashboard: create a tournament and manage its Teams

- [ ] A tournament with 8 places can be published with the keyboard alone in under 10 minutes
- [ ] Every clash and warning is visible before publishing
- [ ] Accepting, declining and marking a fee work from Needs your action and from the tournament

### [26.6] Dashboard: run a tournament

- [ ] Today, its list view and Schedule show tournament matches, also those without Teams yet
- [ ] A score, a shootout, a no-show and a move each take one panel
- [ ] The Tournaments line in Insights adds up to the fees marked

### [26.7] Mobile: find, enter and follow a tournament

- [ ] A Captain sees every possible date and clash before asking to enter
- [ ] The groups, table and knockout can be read at the largest text size and with a screen reader
- [ ] A Player who isn't Captain sees everything and no buttons

### [26.8] Mobile: tournament matches and notifications

- [ ] Home, Matches and the match page name the tournament and the stage
- [ ] The Pitch Owner's score can be disputed until its time is up, and not after
- [ ] The draw sends one message per Player, not one per match

Every slice also passes `pnpm typecheck && pnpm lint && pnpm test`, and the API integration tests or `pnpm gate:client` where it touches them. The dashboard is checked headless.

## Release

Three new tables, and one column that becomes optional. The API goes out before the apps.

- **Installed Player apps** keep working. A tournament match looks like any other, without its tournament. A notification about a tournament opens the Inbox. They would offer Submit score after a tournament match, so the API has to refuse it with a clear message.
- **Installed dashboards** show a tournament match once it has its two Teams. Before that they show the time as free, but can't book over it. A Pitch Owner needs the new version to host a tournament.
