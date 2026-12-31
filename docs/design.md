# FootConnect Product Design

**Status:** Living design. It describes what is built on `dev`. A mark such as _(spec #282)_ names the issue that added a rule, not work in progress.
**Pilot market:** Algiers, Algeria. Blida and Oran are built but not open _(spec #282)_
**Vocabulary:** [`GLOSSARY.md`](../GLOSSARY.md) · **Decisions:** [`adr/`](adr/) · **System shape:** [`architecture.md`](architecture.md)

## Purpose

FootConnect is competitive amateur football infrastructure, not a general football social network. It helps local Teams repeatedly complete this loop:

> Create a Team → publish availability → find a suitable opponent → agree to play → book a Pitch → play → verify the result → update Elo and reliability → play again.

Pitch Owners take part in a connected business loop:

> List a Pitch with Game Options → receive Booking requests → host the match → report outcomes and the score → build reliable demand → receive more Bookings.

FootConnect succeeds when real Teams in Algiers can complete both loops without off-platform coordination for any step except payment.

## Goals

- Captains can create and manage a recognizable competitive Team.
- Teams can publish when, where and in which Format they want to play.
- FootConnect recommends eligible local opponents with simple, explainable ranking.
- Captains agree to play before any pitch inventory is involved.
- The Organizer books an exact Slot after acceptance, at a fixed price the Pitch Owner set.
- Pitch inventory is protected against overlapping Bookings and Direct Bookings.
- Pitch Owners get objective information about each Team's booking reliability.
- Match scores are verified through both Captains and the Pitch Owner.
- Team Elo and records update exactly once per verified match.
- Every Player has a Player Elo that moves only on a Verified Result, shown on their player card. _(spec #236)_
- Opponents are chosen by the Players a Team has now, through its Strength. _(spec #236)_
- A Captain gets a whole Team together with one link. _(spec #314)_
- Every Player hears about a match and says whether they're coming, early enough for the Captain to act. _(spec #312)_
- People are reminded before a deadline, not only told after it. _(spec #311)_
- The dashboard is the only calendar a Pitch Owner needs, with customers from outside FootConnect in it. _(spec #313)_
- A Pitch Owner knows in under a minute what they earned, what they're owed and when their Pitches are empty. _(spec #315)_
- Each app serves one audience, with complete and recoverable lifecycle experiences.

## Non-goals

- Social feed, follows, posts, comments, reactions and general-purpose chat
- Online payments, deposits, commissions or Stripe integration
- Inferred player skill other than Player Elo
- Goals, assists, cards, Player of the Match or other player performance claims
- Sportsmanship stars, written reviews or subjective reputation
- Automatic opponent assignment
- Leagues, seasons or seasonal card tiers. [Tournaments](#tournaments-spec-360-361) are groups, then a knockout. Divisions are permanent: they have no seasons, resets or rewards.
- Dynamic pitch pricing
- Owner employees, staff permissions, invoices or advanced CRM. A Direct Booking keeps a customer's name and phone for that booking only; there is no customer list
- Self-service Pitch Owner sign-up or emailed invite links
- One search across several cities, and cities other than Algiers, Blida and Oran _(spec #282)_
- Full Arabic or French localization during the pilot

## Pilot Constraints and Defaults

- The pilot market is Algiers. Distance is shown in kilometres.
- FootConnect knows three [cities](#cities-spec-282). Which of them are open is API configuration: the pilot opens Algiers only. _(spec #282)_
- Prices use DZD. Money is stored as an integer minor-unit amount with an explicit currency code.
- Timestamps are stored in UTC and shown in `Africa/Algiers`.
- Players and Teams start at 1000 Elo. Once Players are rated, a Team starts at its Lineup's average Player Elo instead. _(spec #236)_ A Team with no verified match shows **Unranked**.
- An opponent search starts with its [city's](#cities-spec-282) radius, or 10 km from an older app that sends no city. _(spec #282)_ The default Strength range is ±150.
- Formats are 5v5, 7v7 and 11v11.
- Game Option Durations run from 30 to 180 minutes in 30-minute steps. _(spec #11)_
- Operating Hours and Slots start on the half-hour. _(spec #11)_
- A Pitch's Buffer defaults to 0 minutes and its Lead Time to 2 hours. _(spec #11)_
- Availability must begin at least six hours in the future.
- A challenge response is due at the earlier of 24 hours after creation or four hours before the proposed window starts.
- The Organizer must request a Booking by the earlier of 24 hours after acceptance or two hours before the proposed window starts.
- A Pitch Owner must respond to a Booking request by the earlier of 12 hours after creation or one hour before the requested start.
- Score submissions are due 48 hours after the scheduled match ends.
- A cancellation within six hours of the scheduled start is late.
- Product thresholds are named domain configuration values, so operators can adjust them without changing lifecycle code.

## Roles and Authority

Every account holds exactly one Role: Player, Pitch Owner or Admin ([ADR 0002](adr/0002-single-role-accounts-admin-provisioned-owners.md)). Each app serves one audience. The API rejects a sign-in from the wrong app with a specific error code. _(spec #10)_

### Player (mobile app)

- Registers openly on mobile. Registration always creates a Player.
- Manages their profile and player card, joins Teams and appears in lineups.
- Can delete their own account at any time. See [Deleting an account](#deleting-an-account).
- Can't challenge, book, submit Team scores or manage Team availability unless they're the Team's active Captain.

### Captain (a position on a Team, not a Role)

- Manages the roster, formation, starting lineup and Team availability.
- Sends and responds to challenges. Sending a challenge makes them the **Organizer** for that match.
- Submits the Team's independent score and responds to booking-outcome disputes.
- A Team has one active Captain. The Captain must transfer captaincy before leaving, or choose a new Captain while deleting their account.
- Can propose to host a Tournament on a Pitch Owner's Pitches, once their Team has a Verified Result. The **Host** is a position on the Tournament, not a Role. [Who does what](#tournaments-spec-360-361) there is split with the Pitch Owner. _(spec #361)_

### Pitch Owner (dashboard)

- Created only by an Admin, with a one-time temporary password that must be changed at first sign-in.
- Manages only their own Pitches: Game Options, Operating Hours, Closures, Buffer and Lead Time.
- Records customers who book by phone or at the venue as Direct Bookings, so Players aren't offered that time. _(spec #313)_
- Confirms or declines Booking requests, and can cancel a confirmed Booking with a reason. An owner cancellation never counts against either Team.
- Marks payment as _Paid at venue_ or _Waived_, and can undo the mark.
- Hosts Tournaments of their own, and answers a Player who proposes one. In a Player's Tournament they have the schedule and the scores, and the Host has the Teams. _(spec #360, #361)_
- Sees what their Pitches took, what is still owed and which hours stay empty. _(spec #315)_
- Reports each Team's booking outcome and submits an independent match score.
- Can't alter Captain submissions or change Elo directly.

### Admin (dashboard)

- Creates Pitch Owners and issues new temporary passwords. Issuing one signs the owner out everywhere.
- Resolves disputed booking outcomes and match results, always with a resolution reason.
- Can't silently rewrite original submissions or reports. Every admin action is audited.
- Staff create the first Admin with a command-line bootstrap script that is safe to re-run.

## Core Domain Model

### Team and identity

- `Team`: identity, logo, home city _(spec #282)_, home location, preferred Formats and active Captain.
- `TeamMembership`: active or historical membership and Team role.
- `Invitation`: a pending invitation for a Player to join a Team.
- `TeamLink`: the Team's one link, with its Team code and when it expires. See [Team links](#team-links-spec-314) _(spec #314)_.
- `TeamLineup`: formation and ordered player positions for the Team.
- `MatchLineupSnapshot`: immutable participating players and formation recorded for a scheduled match. Its source says whether the Captain submitted it or it is the Team's saved Lineup, kept at kick-off _(spec #236)_.
- `MatchReply`: a Player's Reply to a match for one Team, In or Out, and who set it. No row means no Reply _(spec #312)_.

Player cards show profile information, verified appearances, the Player Elo and the Team's competitive record. They never show unverified goals, assists or Player of the Match.

### Team links _(spec #314)_

- A Team has one link at a time. Only its Captain can see, create or reset it, and a new Captain takes over the same one.
- It lasts 7 days. A reset replaces it at once, and the old code stops working.
- Its Team code has eight random characters, from the same set as Player codes, shown as `K7M4-QX9P`.
- Any Player with the code sees the Team first: name, logo, city, Division, number of Players and Captain. They join only by asking to, at once and as a member.
- Joining accepts a personal invitation to that Team, if one was waiting. Someone who left can return, and someone already in the Team stays as they are.
- An expired, reset, wrong or archived Team's code gets the same answer, so a code reveals nothing.
- **When the Captain removes a Player, the link is reset** in the same transaction. When a Player leaves by themselves, it stays.
- **The web page:** the link leads to the marketing site's `/en/join`, or `/join` in French. It shows the code with **Copy**, **Open FootConnect**, the stores, and what to do after signing up. The code comes after a `#`, so no server receives it, and the page doesn't name the Team, because the site never calls the API (ADR 0003). Without a code it says where to get one.
- Joining, by link or by invitation, waits for an archive, a removal or an account deletion under way, and then follows what it left.

| Endpoint | What it does |
| --- | --- |
| `GET /teams/:id/link` | The Team's link for its Captain, or null |
| `POST /teams/:id/link` | The Team's link, made now if it has none |
| `POST /teams/:id/link/reset` | A new link in place of the old one |
| `POST /teams/links/lookup` | The Team a code belongs to |
| `POST /teams/links/join` | Joins it, and returns the Team |

### Cities _(spec #282)_

| City    | Centre (lat, lng) | Starting radius |
| ------- | ----------------- | --------------- |
| Algiers | 36.7538, 3.0588   | 25 km           |
| Blida   | 36.4700, 2.8300   | 15 km           |
| Oran    | 35.6971, -0.6308  | 20 km           |

- A Player says where they play: one to three cities, in the order they chose. An empty list means the app hasn't asked yet.
- A Team has one home city, chosen when it's created. A Team created without one is in Algiers, as are all Teams from before cities. It decides the Team's Leaderboard and Rank, whatever the Team's position. _(spec #282)_
- The API refuses a city that isn't open.
- **The centre for a search in a city:** the Captain's saved position if it's within the city's starting radius of its centre, otherwise the city's centre. The API works it out when a window is published or its city changes; any other edit leaves the centre and the radius alone. A new Captain who edits a window a former Captain published makes it theirs by changing its message, or if it has none: its centre is then worked out for them. While the former Captain's message stays, so does the window's link to them, and another city uses that city's centre. _(spec #296)_
- **A window's city** starts as the Team's home city. The Captain can choose that or one of their own cities. Choosing another resets the radius to that city's.
- **The agreed area of a challenge** is the challenger window's city: its centre (rounded to two decimals) and its starting radius. It lists the Pitches and checks the Booking, so the two always agree. The radius a Captain chooses limits opponents, not Pitches.
- **Older apps** publish a window with an origin and no city. It shows its Team's home city, and so do its challenges. A Booking made before challenges had a city still counts as inside the area it was agreed in, though its distance is now from the city's centre.
- A Player's saved position is optional and rounded to two decimals (about 1 km) before it's stored. Their profile returns it to them alone, and it's used only inside the API, to find and rank opponents.

### Matchmaking

- `TeamAvailability`: Team, creator, time window, Format, city (empty when only an origin was sent) _(spec #282)_, origin, radius, Strength range, message and status (`OPEN`, `MATCHED`, `CANCELLED`, `EXPIRED`).
- `MatchChallenge`: challenger, challenged Team, both availability records, Organizer, snapshotted agreed conditions (time, Format, and the city with its centre and radius _(spec #282)_), response deadline, booking deadline and status (`PENDING`, `ACCEPTED`, `DECLINED`, `CANCELLED`, `EXPIRED`).

Acceptance means the Teams agreed to play within the stored conditions. It doesn't reserve a Pitch or create a match.

### Pitch inventory ([ADR 0001](adr/0001-fixed-price-game-options.md))

- `Pitch`: owner, location, surface, amenities, active state, Buffer and Lead Time.
- `GameOption`: a Format, a Duration and a fixed Price, for example `5v5 · 60 min · 4 000 DZD`. Options are deactivated, never deleted. Two active options on one Pitch can't share the same Format and Duration. To change the Format or Duration, deactivate the option and create a new one.
- **Supported Formats** are exactly the Formats of a Pitch's active Game Options. Players only see Pitches with at least one active Game Option.
- **Operating Hours** (`PitchAvailabilityRule`): weekly recurring local-time windows.
- **Closure** (`PitchBlock`): a specific window when the Pitch is out of service.
- **Slot:** derived, never stored. A Slot is a window for one Game Option. It starts on the half-hour, sits inside Operating Hours and after the Lead Time, and overlaps no Closure, and no Blocking Booking or Direct Booking plus its Buffer.

A Pitch has no hourly price and no size of its own: Game Options replaced both. _(spec #11)_

### Booking

- `Booking`: exact UTC start/end, Pitch, chosen Game Option with a snapshot of its Format, Duration and Price, Organizer, Team, challenge, status and owner response deadline. Later edits to the Game Option never change an existing Booking.
- Booking states: `PENDING_OWNER_CONFIRMATION`, `CONFIRMED`, `DECLINED`, `CANCELLED_BY_TEAM`, `CANCELLED_BY_OWNER`, `EXPIRED`. Pending and confirmed Bookings are **Blocking Bookings**.
- Offline payment states: `UNPAID`, `PAID_AT_VENUE`, `WAIVED`. FootConnect never moves money.
- `BookingOutcomeReport`, `BookingTeamOutcome` and `BookingOutcomeDispute`: the owner's report, one outcome per Team, the Captain's response and any admin resolution.
- `TeamReliability`: a projection derived from Bookings, used for discovery and display.

### Direct Booking _(spec #313, [ADR 0011](adr/0011-a-lock-keeps-bookings-and-direct-bookings-apart.md))_

- `DirectBooking`: a customer from outside FootConnect. It has a Pitch, a start, a Duration, a Price and the customer's name. A phone number, a Format and a note are optional. A Game Option fills in the Format, Duration and Price, which are copied, and the owner can change the Price.
- It starts on the half-hour, from today on (including hours already past today), and lasts 30 to 180 minutes in steps of 30. Lead Time doesn't apply.
- It can't overlap a Blocking Booking, another Direct Booking or a Closure. The refusal names what is there. Outside Operating Hours, or inside the Buffer after another, the owner is warned and decides.
- States: `BOOKED`, `CANCELLED`, `DID_NOT_COME`. Only `BOOKED` occupies its time, including the Buffer. **Didn't come** is for one that has started; before that, it's cancelled. Neither can be undone.
- Payment uses the same three states. After "Didn't come" it stays Unpaid until the owner waives it. A cancelled one has no payment to mark.
- It has no Teams and no match, so it never counts in reliability or Elo. Players only see that the Slot isn't offered.
- Only the Pitch's owner can read or change it: no other owner, no Player and no Admin.
- The customer's name, phone number and note are erased 12 months after it ends. The time, Price and payment stay.
- Adding a Closure over one lists it, as it does for Bookings.

### Weekly Booking _(spec #313)_

- `WeeklyBooking`: one customer on the same Pitch, weekday and time, until an end date at most 26 weeks from today. All its dates are created at once, as Direct Bookings.
- Before saving, a check lists every date with its clashes or warnings. A clashing date is left out only when the owner agrees. Saving runs the same check with the Pitch locked: if something new is there, nothing is saved and the new list comes back.
- One date changes, moves or is cancelled as a Direct Booking. The customer, Price and note can also change for **this and the following** dates. Earlier dates, and those that are paid, cancelled or didn't come, stay as they are. To move the whole group, stop it and add a new one.
- **Stop** cancels the dates to come that aren't marked Paid at venue. It can't be undone.
- **Extend** adds the dates after the end date, none before today, with the same check. They get the Price and customer of the latest change to the following dates.
- Today warns when one to three dates are left. With none left it has ended, and can still be extended until its customer is erased.
- The customer it keeps for Extend is erased 12 months after its last date ends.

### Tournaments _(spec #360, #361)_

A Pitch Owner's competition for 8 or 16 Teams: groups of up to 4, then a knockout. The whole spec is [`design/tournaments-2026-12.md`](design/tournaments-2026-12.md). The API runs one from publication to the final, with its Walkovers, changes and deadlines. In the dashboard, a Pitch Owner publishes one, answers its Teams, makes the Draw and runs it to the final. In the Player app, a Player finds one, follows it and plays its matches, and a Captain asks to enter, withdraws and disputes a score, or hosts one of their own. Who hears what is under [Messages about a Tournament](#messages-about-a-tournament).

- `Tournament`: Host, City, name, Format, match length, places, Entry Fee, prize, note and closing date. States: `OPEN`, `DRAWN`, `CANCELLED`.
- `TournamentMatch`: its stage, where each Team comes from ("A1", "Winner of match 13"), and the Pitch and time it holds from publication ([ADR 0013](adr/0013-a-tournament-match-holds-its-time-until-its-teams-are-known.md)). Later its two Teams, its Booking and its score. Cancelling the Tournament frees every time to come and cancels the matches that haven't started, without a cost for any Team. Those that have can still get their score, and nobody goes on.
- `TournamentEntry`: one per Team and Tournament. States: `ASKED`, `ACCEPTED`, `DECLINED`, `WITHDRAWN`, `REMOVED`. The Entry Fee uses the same three payment states as a Booking, and the Host can always undo the mark.

**The terms**

- Entries close at least 48 hours before the first match. The Host can move the closing date until the Draw, also after it has passed.
- The Entry Fee, prize and Format are locked once a Team has been accepted, or its Entry Fee is marked Paid at venue. They stay locked when an accepted Team withdraws. Undoing the mark, before any Team is accepted, unlocks them.
- The match length and the number of places never change, because every match time depends on them. The Host cancels and publishes another.

**A Player's Tournament** _(spec #361, [`design/player-tournaments-2026-12.md`](design/player-tournaments-2026-12.md))_

A Player can host one with a Pitch Owner's agreement. Until entries open it is a Tournament Proposal: a `Tournament` in the state `PROPOSED`, `OFFERED`, `DECLINED`, `REFUSED` or `EXPIRED`. Only its Host and that Pitch Owner can see it, and no command of a Tournament works on it.

- **Who can propose one:** the Captain of an active Team with a Verified Result, who hosts no other. One counts from the proposal until its last match, unless it is declined, refused, expired or cancelled. A Host who stops being Captain stays the Host.
- **The proposal** goes to the owner of one Pitch: name, Format, places, first and last day, the evenings that suit, and a message. The Pitch needs a Game Option in that Format. The first day is at least 7 days away, and there are at least 5 evenings for 8 Teams or 6 for 16. It holds no time.
- **The Pitch Owner has 3 days** to decline it with a reason, or to make an offer: a time for every match, on their Pitches in the same City, and one Price for all of it. The days and evenings asked for are a wish, which nothing checks. The first match is at least 4 days away, because the Host has 48 hours to answer and entries close 48 hours before it.
- **The offer holds its times** from the moment it is sent. It can't change: the Pitch Owner withdraws it, which frees the times and gives them 3 more days, and makes another.
- **The Host has 48 hours** to confirm or refuse. Confirming sets the Entry Fee, the prize and the closing date, and opens the Tournament with its times. An answer names the offer it was looking at, so nobody confirms one they haven't seen.
- A proposal the Host takes back is `REFUSED` too. Whatever nobody answers in time expires, and its times are free again. Until the job has run they stay held, but it can't be answered any more.

Once it's open, the two share it. One function in `packages/shared` says what each can do in each state (`tournamentActions`): the API checks it, and both apps show their buttons by it.

|                 | The Host                                                                                          | The Pitch Owner                                                       |
| --------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Until the Draw  | Changes the name, Entry Fee, prize, note and closing date. Answers and removes Teams. Makes the Draw. Cancels | Moves matches. Cancels                                    |
| After the Draw  | Changes the name and the note                                                                     | Moves matches. Enters scores and no-shows. Removes a Team. Cancels    |
| In every state  | Marks the Entry Fees                                                                              | Marks the Price                                                       |

- Where the rest of this section says that the Host moves a match, or removes a Team after the Draw, it's the Pitch Owner in a Player's Tournament. A Pitch Owner who hosts their own does both columns.
- The Format can't change, because the offer was made for it. The Host's own Team can enter, like any other.
- **Two amounts.** The Teams pay the Entry Fee to the Host, who gives the prize. The Host pays the Price to the Pitch Owner, whatever Teams entered, and also when it's cancelled unless the Pitch Owner waives it. Only the Host and the Pitch Owner see the Price. FootConnect collects neither.
- **When the Host deletes their account,** the Pitch Owner becomes the Host of a Tournament that isn't over. A proposal or an offer ends.

**Who sees it**

- A Player's list has the Tournaments they host, and those their Teams are in or wait for, in any City, and then the others open for entries in the Player's own cities. One that is over or cancelled stays 30 days for its Host and the Teams that were in it.
- Any Player can open any Tournament, with its Teams, groups, knockout and scores. Teams still waiting for an answer aren't shown. A Player's own Teams also show their Entry, its payment, and why they were removed.

**Entries**

- A Captain asks for an active Team whose Home city is the Tournament's City. Before asking, they can see the matches the Team already has on the Tournament's days, and another Tournament that stops it. A match that starts before 06:00 counts with the evening before, and one at the same time as a Tournament match counts too.
- The Host sees the Team's Division, reliability, and Strength for the Format, then accepts or declines while entries are open.
- A Team can wait for an answer from several Tournaments, but isn't accepted in two that have a day in common, counted from the first match to the final.
- Until the Draw, a Team can withdraw, and ask again. A Team that was declined or removed can't ask again.
- When entries close, those still unanswered are declined. If the Host then moves the closing date, they wait for an answer again.

**The Draw**

- The Host starts it once entries have closed, with at least 6 of 8 Teams, or 12 of 16. A repeated Draw returns the first one.
- The Teams are ordered by Strength and dealt out in steps of one per group, at random within each step. Between equal Strengths, the order is random too.
- With empty places, some groups have 3 Teams. The matches of an empty place are deleted, and their times become Slots again.
- **If the Host does nothing for 12 hours after entries close,** FootConnect makes the Draw. With too few Teams, or once the first match's time has passed, it cancels the Tournament instead.
- An Entry still unanswered is declined. An archived Team is withdrawn.
- The random seed and each Team's Strength are stored, so the same groups can be worked out again.

**Its matches**

- A match whose two Teams are known has a confirmed Booking and a match like any other, with Lineups, Replies and reminders. The Booking has no Organizer: `organizerUserId` is the Pitch Owner, also when a Player hosts. Its Price is 0 and its payment is Waived. It has no challenge.
- The group matches get theirs at the Draw, and a knockout match as soon as the scores decide both its Teams.
- Reporting an outcome, marking a payment and cancelling are refused on it, with a message for the apps that still offer them. So is submitting a score, unless the Captains have been asked for it.
- A Team can't request an ordinary Booking over one of its Tournament matches, and a Pitch Owner can't confirm one. A knockout match whose Teams aren't known blocks nobody.

**Its scores** _([ADR 0012](adr/0012-the-pitch-owner-scores-tournament-matches.md))_

- The Pitch Owner enters the score once the match has ended. It counts for the Tournament at once, and it also records that both Teams came.
- A knockout match that ended level needs its Shootout. For Elo it's a draw.
- For 24 hours either Captain can dispute the score with a reason. A score has one dispute: once a Captain has opened it, the other can't add theirs. After that it's the Verified Result, method `PITCH_OWNER`, and Elo moves. A dispute goes to an Admin, and Elo waits for them.
- The Admin's score takes its place in the table and in who goes through. A match that hasn't started then gets the right Teams, with a new Booking, and both Teams are told. A match that has started keeps its Teams. The group's other place then goes to whichever of the group's first two Teams isn't in a started match, so no Team is in two matches. If both could have it, the Team already there stays.
- A knockout match whose Booking was cancelled can have lost its time to something else. It then gets its Teams and no Booking, until the Host moves it to a free time.
- **When the Pitch Owner forgets the score,** both Captains are asked for it 12 hours after the match, and have 12 hours. Each gives theirs, with the Shootout if there was one, without seeing the other's. If the two are the same, it's the Verified Result at once, method `CAPTAINS_AGREED`. If not, an Admin decides. Until they agree, the Pitch Owner can still enter it.

**No-shows and withdrawals**

| What happens | In the Tournament | Reliability |
| --- | --- | --- |
| The Pitch Owner reports that a Team didn't come | A Walkover for the other | A no-show, which its Captain can dispute for 24 hours |
| Neither Team came | Both lose 0–3. In the knockout, their next opponent goes through. In the final, nobody wins | A no-show for each |
| A Team withdraws after the Draw, or is archived | The matches it played stand, and the rest are Walkovers. Their times are Slots again | One late cancellation, however many matches were left |
| The Host removes a Team, with a reason | The same | Unchanged |

- A no-show or a score can be entered only once the match's time is over. The no-show counts for the Tournament at once.
- **An Admin who decides that a Team did come** changes the Walkover too. If both came, the match has no score again, and the Captains are asked for it.
- A Walkover whose time has passed stays, also when its winner leaves later. A Team with no match left can't withdraw or be removed.
- An archived Team withdraws through a job right after, because archiving locks the Team before the Tournament.

**Changes by the Host**

- Until it kicks off, a match can move to any free time on the Pitch Owner's Pitches in the same City, with a reason. The calendar is checked again as when publishing, and the old time is free.
- The Booking moves with it, so the Lineups already set and the Replies stay. The two reminders are sent again for the new time.
- A move is refused when a Team has another match then, would play twice in one day, or would have dates in common with another Tournament it's in. A knockout match still comes after those that decide its Teams.
- If the new time is less than 24 hours away, missing the match doesn't count for reliability.
- When late scores decide a knockout match's Teams only after its time, it still gets its Booking, because it may have been played. The Pitch Owner enters its score, or the Host moves it. The Captains are asked for the score 12 hours after the Teams were known, then an Admin. Once someone gives it, the match can't be moved.
- A Closure over a Tournament match to come is refused. The Host moves the match first.

**One Team per Player**

- The first match whose kept Lineup includes a Player decides their Team for the whole Tournament. A match that wasn't played decides nothing.
- When two Teams with a Player in common meet, the Player is kept with the Team whose Captain set its Lineup first, or with the home Team when neither did.
- A Captain can't put someone who has played for another Team in a Lineup. At kick-off, the saved Lineup is kept without them, as it is for Players who are Out.

**The group table**

- 3 points for a win, 1 for a draw. Equal Teams are separated by goal difference, goals scored, the points in the matches between them, then lots.
- FootConnect draws the lots from the Draw's stored seed, and only once the group is over. The table says which Teams they separated.
- The first two go through. With 8 places: A1 v B2, B1 v A2. With 16: A1 v B2, C1 v D2, B1 v A2, D1 v C2.
- A Walkover counts as 3–0. If neither Team came, both lose 0–3.

### Insights _(spec #315)_

What a Pitch Owner's Pitches bring in over a period of 1 to 100 days, for all of them or one. Only the owner can read it: no other owner and no Admin.

- **Days** are Algiers days, and a Booking belongs to the day it starts.
- **What counts:** a confirmed Booking, and a Direct Booking that wasn't cancelled. Pending, declined, expired and cancelled ones count for neither money nor occupancy. A Tournament match counts only for occupancy: nobody requests it or pays it, so it's in no amount, no other number and no export. _(spec #360)_
- **Tournaments** have a line of their own, and are in neither Taken nor Unpaid. It adds up the Entry Fees of the Tournaments the Pitch Owner hosts, and the Price of those a Player hosts, whose Entry Fees count nowhere. Taken: everything marked paid, also by a Team that left or for a Tournament that was cancelled. Unpaid: the Entry Fees of accepted Teams, unless the Tournament was cancelled, and every Price that isn't waived. They belong to the day of the Tournament's first match and to no Pitch, so the line is left out when one Pitch is chosen. _(spec #360, #361)_

| Number               | Meaning                                                                                                                 |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Taken                | Prices marked Paid at venue                                                                                             |
| Unpaid               | Prices still Unpaid once the time has ended. A customer who didn't come stays here until the owner waives it            |
| Waived               | Prices waived                                                                                                           |
| Still to come        | Prices still Unpaid, of Bookings that haven't ended                                                                     |
| Bookings             | How many, split into FootConnect and Direct                                                                             |
| Occupancy            | Booked time ÷ open time, in all and for each hour of the week                                                           |
| Requests             | Bookings asked for in the app: received, confirmed (also when cancelled later), declined, expired with their value, and cancelled by the Team before an answer. By the day they would start |
| Time to answer       | The median from request to confirm or decline                                                                           |

- **Open time** is Operating Hours minus Closures. **Booked time** is the part inside it, and time booked twice counts once. Only time that has passed counts. Without open time there is no percentage.
- The Buffer isn't booked time, so it can lower occupancy.
- Past figures use today's Operating Hours, because changing them replaces the old ones.
- For occupancy, a Booking across midnight gives each day its own part.
- A Pitch that is switched off takes part in occupancy only in a period when it had Bookings.
- **Compared with before:** Taken and Bookings in percent, and occupancy in points, over as many days as have come. On 12 January, January is compared with 1 to 12 December. Whole months are compared from the start of the months before them, and any other period, such as a week, from the start of the one of the same length before it. When the months before are shorter, the comparison starts earlier, so the days are as many. With no Bookings in that period, nothing is compared.
- **The Bookings behind the numbers** can be read page by page, all of them for the export or only the unpaid ones for their list. They have the customer's name but not their phone number.

### Match and result

- `Match`: Teams, confirmed Booking, scheduled window, designated Captain snapshots (they change only when that Captain deletes their account) and state (`SCHEDULED`, `AWAITING_RESULTS`, `CONSENSUS_PENDING`, `VERIFIED`, `DISPUTED`, `CANCELLED`, `NO_SHOW`).
- `MatchResultSubmission`: one hidden, immutable score from each designated Captain and the Pitch Owner. A [Tournament](#tournaments-spec-360-361) match has only the Pitch Owner's, which isn't hidden, or the two Captains' when the Pitch Owner forgot it.
- `MatchResult`: the verified or admin-resolved score and how it was verified.
- `MatchResultDispute`: disputing party, reason, state and admin resolution.

### Ratings

- `TeamRating`: current Team Elo, matches played, wins, draws and losses, and the Team's Division, empty while Unranked _(spec #236)_.
- `RatingHistory`: one row per participating Team per verified match, with the rating before, expected score, actual score, change and rating after. A unique match-and-Team constraint prevents applying a rating twice.
- `PlayerRating`: current Player Elo, Division (empty during Placement) and rated matches played. No row means 1000 and no rated matches. _(spec #236)_ `seenMatches` is how many of those matches the Player has seen the result of. _(spec #260)_
- `PlayerRatingHistory`: one row per rated Player per verified match, with the Team they played for, the K-factor and which rated match it was for them. A unique match-and-Player constraint prevents rating a Player twice. _(spec #236)_ It also keeps the Division before and after the match: both empty for matches 1 to 3, and no Division before for match 4. _(spec #260)_

## Opponent Recommendation

Recommendation only assists. FootConnect never forces two Teams into a match.

An opponent is eligible when:

- It's a different Team.
- Both Teams are active and have an active Captain.
- Their open availability windows overlap.
- Their Formats match.
- The distance is within both Teams' accepted radius.
- The gap in [Strength](#strength-spec-236) for the Format is within both Teams' accepted range. _(spec #236)_
- Neither Team is already committed through the same availability window.

Eligible Teams are ranked from 0 to 100: `round(100 × (0.65 × level + 0.35 × distance))`.

- `level = 1 − min(strengthGap / mutualRange, 1)`
- `distance = 1 − min(km / mutualRadius, 1)`, with `km` rounded up to whole kilometres, because the scores are public and would otherwise give away a Captain's saved position _(spec #282)_

Format and availability are hard eligibility rules, not score padding. Each result explains the Strength gap, distance, Format, time overlap and the opponent's reliability label. It also carries the Team Elo gap, which picks nobody.

Sending a challenge runs the same eligibility check again on current data. Accepting one doesn't.

## Signing in with Google or Apple

For Players only. Each method can be off, per platform. _(spec #296, [ADR 0009](adr/0009-a-proven-address-beats-an-unverified-password.md))_

- One Google or Apple account opens one FootConnect account. It's recognised by its permanent identifier, so a changed address changes nothing. An account has at most one of each.
- The first sign-in creates a Player, with the name Google or Apple gives. When none arrives, the app asks.
- **The address already has an account registered with a password:** its password connects the two, and both work from then on. If the Player doesn't know it and Google runs the address (Gmail or Google Workspace), they can take the address over: the password, every session and every other connected account are removed.
- An account first opened with Google or Apple, or already taken over, is never handed over, whether or not it has a password now: the sign-in is refused. The Player signs in the way they did before.
- The address of a Pitch Owner or Admin is refused, and that account doesn't change.
- The buttons are above the email form on Sign in and Create account: Apple then Google on iPhone, Google on Android. A method that is off, or that this build can't run, is greyed out with "Coming soon". When the API can't be reached the button stays usable, and says so when tapped. Closing Google's or Apple's sheet shows no error.
- "What's your name?" and "You already have an account" are one page after the button. Taking an address over asks once more first. _(#301)_

### Sign-in methods in Profile

A Player can add and remove Google, Apple and a password. _(#302)_

- **The last one can't be removed**, even by two requests at once.
- **Adding one takes a confirmation**: the account's password, or a fresh sign-in with a Google or Apple account already connected to it. So an open session isn't enough to add another way in.
- A Google or Apple account already connected to another Player is refused. Its address doesn't have to match the account's.
- **A password** is added after a fresh Google or Apple sign-in. An account whose email is hidden by Apple can't have one, because nobody could type the address.
- **Removing one** signs out the account's other sessions. Removing Apple also tells Apple that FootConnect is disconnected.

## Deleting an account

A Player deletes their own account in the app, after giving their password, or signing in with Google or Apple once more if they have none. It happens at once and can't be undone. The same email can register again, as a new Player with nothing restored. _(spec #296, [ADR 0008](adr/0008-deleting-an-account-erases-the-person-and-keeps-the-matches.md))_

**What goes:** name, email, password, picture, bio, position, skill level, cities, location, sessions, connected Google and Apple accounts, notifications, the phones that receive pushes and their switches, their Replies, and the messages and reasons they wrote. Apple is told that FootConnect is disconnected. The reason in an open dispute stays until an Admin resolves it, then goes too.

**What stays:** Bookings, matches, submitted scores, results, and Elo and rating history. Past Lineups and matches show **Deleted player**. A score they submitted still counts towards Result Consensus.

**Their Teams:**

- A Player who isn't Captain leaves the Team.
- A Captain chooses a new Captain for each Team that has other Players. The new Captain takes over the Team's open windows, challenges, Bookings, scores still to submit and outcomes still to answer.
- A Tournament they host goes to its Pitch Owner, unless it's over. A proposal or an offer still waiting for an answer ends. What they wrote to the Pitch Owner and to the Teams is erased, but the Tournament keeps its name and prize. _(spec #361)_
- A Team with no other Player is archived. Its open windows and challenges are cancelled, and so are its Bookings that haven't started. The other Team and the Pitch Owner are told. A late cancellation counts against the archived Team, as it always does.

Everything happens in one transaction, or nothing does. Pitch Owners and Admins can't delete their own accounts.

Someone who no longer has the app writes to the address on the site's "Delete your account" page. Staff then run the same deletion with [`delete-player`](operations/pilot-api.md#deleting-a-players-account), which refuses Pitch Owners and Admins. _(#298)_

## Matchmaking and Booking Lifecycle

1. A Captain publishes Team availability.
2. FootConnect returns eligible recommended opponents.
3. The Captain sends a challenge that references the agreed play conditions.
4. The other Captain accepts, declines or lets it expire.
5. On acceptance, the challenging Captain becomes the Organizer.
6. The Organizer books in three steps: _(spec #13)_
   1. **Pitch:** Pitches within the agreed area that offer the challenge's Format, each showing its "from" price.
   2. **Game Option:** that Pitch's options in the agreed Format. This step is skipped when only one option exists.
   3. **Slot:** Slots for that option inside the challenge's agreed window, grouped by day.
7. A confirmation screen shows the Pitch, Format, Duration, Slot and Price, all from the server. Sending is idempotent.
8. Booking creation rechecks every constraint and conflict inside a transaction. A pending Booking is a real request that blocks its window, not a pre-checkout hold.
9. The Pitch Owner confirms or declines before the response deadline.
10. Confirmation atomically creates one scheduled match and its participant snapshots.
11. After a decline, expiry or owner cancellation, the Organizer gets a one-tap **Book again** that keeps the challenge's Format and window, until the booking deadline passes.
12. If the booking deadline passes first, no match is created and the challenge can no longer be booked. An accepted challenge whose Booking is waiting for the Pitch Owner or confirmed doesn't expire.

When a Slot is taken mid-flow, the app refreshes the Slots and keeps the chosen option. When the option is deactivated, it returns to the options list. When the Pitch no longer fits, it returns to the Pitch list. The opposing Captain sees the same Booking status, without the actions.

PostgreSQL enforces non-overlapping Blocking Booking ranges per Pitch. Application checks give friendly errors and alternatives, but the database constraint is the final concurrency guard. Between Bookings and Direct Bookings, which are two tables, the guard is a lock on the Pitch ([ADR 0011](adr/0011-a-lock-keeps-bookings-and-direct-bookings-apart.md)).

## Booking Outcome and Reliability

Within 24 hours after the scheduled end, the Pitch Owner reports an outcome for each Team:

- `COMPLETED`
- `NO_SHOW`
- `LATE_CANCELLATION`
- `EXCLUDED_OWNER_CANCELLATION`

If the owner cancelled, both Teams receive `EXCLUDED_OWNER_CANCELLATION`. Otherwise each Team is assessed on its own: a Team that turned up gets `COMPLETED` even when its opponent didn't.

Each Team outcome stays pending for a 24-hour Captain response window. The Captain can accept the outcome or dispute it with a reason. An undisputed outcome finalizes when the window ends. A disputed outcome doesn't affect reliability until an Admin resolves it.

Reliability counts only resolved, Team-caused outcomes:

- A completed Booking earns 1 point.
- A late cancellation earns 0.25 points.
- A no-show earns 0 points.
- Withdrawing from a Tournament after its Draw is one late cancellation. Missing a Tournament match that was moved less than 24 hours before it doesn't count. _(spec #360)_
- Owner cancellations are excluded.
- Reliability % = earned points ÷ resolved Team-responsible Bookings × 100.
- With fewer than three such Bookings the Team shows `NEW`. The completed, late-cancellation and no-show counts always appear beside the label.

Reliability and Elo answer different questions. Reliability says whether a Team honours Bookings; Elo says how it plays.

## Three-party Result Consensus

Both designated Captains and the Pitch Owner independently submit the final home and away score. A party can't see other submissions until they've submitted or the window has closed. Each party submits once; corrections go through an audited admin workflow.

1. Three identical submissions verify immediately as `UNANIMOUS`.
2. Two identical and one different submission create `MAJORITY_PENDING`, with a 24-hour dispute window for the dissenting party. Without a dispute, the result verifies as `MAJORITY`.
3. Three different submissions are `DISPUTED` immediately.
4. If the owner misses the deadline but both Captains agree, the result verifies as `CAPTAINS_AGREED`.
5. If one party is missing and the two submitted scores agree, the system waits for the deadline and then opens the same 24-hour provisional-majority window.
6. Fewer than two agreeing submissions at the deadline go to admin review.

A result verifies only after both Team outcomes resolve as `COMPLETED`. Any other outcome turns score consensus into an admin dispute, so Elo never moves for a match the reliability workflow says wasn't played. Admin resolution records the chosen score, reason, resolver and time, and never deletes original submissions.

## Elo

A Team has two numbers: **Team Elo**, earned from its results, and **Strength**, which says who is in it ([ADR 0007](adr/0007-a-team-has-two-visible-numbers.md)). Each Player has a **Player Elo**. The API rates Players and chooses opponents by Strength, and the app shows all three. _(spec #236)_

### Team Elo

- Initial rating 1000, K-factor 32.
- Expected score: `1 / (1 + 10 ^ ((opponentRating − teamRating) / 400))`.
- Actual score: 1 for a win, 0.5 for a draw, 0 for a loss.
- Change: `round(K × (actual − expected))`.

Both changes are calculated from the pre-match ratings and applied in one transaction. They sum to zero, with any rounding correction applied symmetrically. Reprocessing the same result returns the existing history unchanged. Only verified results move Elo, records, history and leaderboards.

A Team's starting Elo is set when its first result is verified: the rounded average Player Elo of its Lineup before that match, or 1000 if it kept none. The match's change is then added. Players joining or leaving never move Team Elo. _(spec #236)_

### Player Elo _(spec #236)_

- A Player starts at 1000 and has one Elo across all their Teams and Formats. They keep it when they leave a Team.
- A Player is rated for a match when they have a position in their Team's kept Lineup and the result is verified.
- The expected score uses the formula above, with the average Player Elo of each Lineup before the match.
- Change: `K × (actual − expected)`, rounded to a whole number with halves away from zero, so both sides match. K is 64 for a Player's first four rated matches and 32 after that. An Elo never goes below 0.
- If the opponents kept no Lineup, their Team Elo before the match stands in for their average (1000 before its first result).
- If a Player's own Team kept no Lineup, its Players aren't rated for that match. A Lineup left with nobody to rate counts as no Lineup.
- A Player named in both Lineups of a match isn't rated and is left out of both averages.
- Results count in the order they're verified, not the order the matches were played, as for Team Elo.

**Placement** is a Player's first four rated matches. Until the fourth, the app shows Placement ("Placement 2/4" on Profile, "Placement 2 of 4" on a player card) in place of the number, and the API doesn't send it. The Player still counts in Strength and Lineup averages with their current value.

**The Lineup at kick-off:** if a Captain hasn't submitted a Lineup by kick-off, the match keeps the Team's saved Lineup for that Format, if it was last changed before kick-off. Players who have left the Team, and Players who are Out, are dropped and their positions stay empty: they get no Appearance and aren't rated. With no saved Lineup, or nobody left in it, nothing is kept and nobody on that Team is rated.

### Replies _(spec #312)_

A **Reply** says whether a Player will play in a match: In or Out.

- A match takes Replies from when it's scheduled until kick-off. After that they can only be read.
- Every active member of either Team can reply, the Captain included, and change it until kick-off.
- The match's Captain can answer for a Player of their Team. The Player can change it.
- A Player in both Teams can be In for one only. Saying In for one makes the other Out. That Out shows as their own, whoever answered, so it doesn't say what happened in the other Team.
- **Only the Team's own Players see its Replies**: not the other Team, the Pitch Owner or an Admin. A Captain who has left the Team can't see or set them, though the match still names them. From kick-off, the Lineup the match kept is visible as before, so someone who compares it with the saved Lineup can see who was dropped.
- A Player who leaves the Team no longer counts.
- **A Lineup the Captain sets always wins,** even with a Player who is Out. Replies only change the saved Lineup a match keeps at kick-off.
- **No Reply changes nothing.** The Player stays in the saved Lineup.

| Endpoint | What it does |
| --- | --- |
| `GET /matches/:id/replies/:teamId` | The Team's Players, each with their Reply or null, and the counts of In, Out and no Reply |
| `PUT /matches/:id/replies/:teamId/:userId` | Sets your own Reply, or a Player's as Captain, and returns the same |
| `GET /matches/mine`, `GET /matches/:id` | `viewerReplies` carries the viewer's own Reply and their Team's counts, for each Team of the match they're in |

### Strength _(spec #236)_

- For a Format, the average Player Elo of the Team's best active members: 5, 7 or 11 of them, rounded.
- A missing place counts as 1000, like a new Player.
- It uses the whole roster, so leaving a strong Player out of the saved Lineup doesn't lower it.
- It decides opponent eligibility and the level part of the fit score. Recommendations and challenges carry both Teams' Strength for their Format.
- The range a Captain accepts is stored as `eloTolerance`, a name from when Team Elo picked opponents. The app calls it the Strength range, from "Within 50" to "Within 500".
- The app shows Strength wherever a Captain chooses an opponent, with the gap in words ("40 above you"). Against an API that doesn't send Strength, it shows Team Elo and says so.

### Divisions _(spec #236, badges spec #260)_

Players and Teams share six Divisions. Limits and names live in `packages/shared/src/division.ts`.

| Level | Name     | Elo            |
| ----- | -------- | -------------- |
| 1     | Iron     | below 800      |
| 2     | Bronze   | 800 to 899     |
| 3     | Silver   | 900 to 999     |
| 4     | Gold     | 1000 to 1099   |
| 5     | Platinum | 1100 to 1199   |
| 6     | Diamond  | 1200 and above |

- **First Division:** a Player's comes from their Elo after the fourth rated match, a Team's after its first Verified Result.
- **Going up:** as soon as the Elo reaches the next band.
- **Going down:** only when the Elo is more than 25 points below the current Division's lower limit. Gold is kept down to 975.

The badge is the **Stitched ball** beside the Division's word, one item for a screen reader ("Gold Division"). A pentagon gains one football panel per Division, clockwise from the upper right: Iron is the pentagon alone, Bronze has one panel, and Diamond is the whole ball. Empty panels stay visible. The number of panels tells Divisions apart; the colour only follows the metal (grey, bronze, silver, gold, teal, blue-violet), and it is never lime.

It has two drawings: a flat one under 28 points, and a full one from there, with raised, stitched panels, a ring, empty panels as dashed outlines, and a star in the middle of Diamond.

**The full badge beside the number** shows on Profile, Home's scoreboard (also on a Team's page) and Your standing, with the Division's word, a bar in the badge's metal and the distance to the next Division. Diamond says "The top Division", with no bar. Inside the 25-point cushion the bar is empty and the distance counts from the real Elo. Iron's bar covers its last 100 Elo. With no Division yet, it is an empty ball: "Placement 2/4" with four pips for a Player, "Unranked" for a Team. The pips are never panels, because a panel means a Division.

**The ladder** is a native form sheet with the six Divisions, Diamond first, each with its badge and Elo range. Profile opens the Player's, Your standing the Team's. Yours is bigger, with your Elo, the bar and the distance; the higher ones say how far they are ("+157"). It ends with "You keep Gold down to 975 Elo" ("The Team keeps …"), except in Iron. In Placement or Unranked, the empty ball's words are on top and no row is marked. Its rules live in `apps/mobile/src/lib/division-standing.ts`.

### Promotions _(spec #260)_

A Promotion is a move to a higher Division. A Player's first Division, at the end of Placement, isn't one, but it waits to be seen in the same way.

The history row whose match number equals `seenMatches` holds the Division and Elo the Player last saw. Something is waiting when the Division they hold now is higher, or when they hold one and `seenMatches` is below 4. What happened in between doesn't count: going up and back down is nothing, and two Divisions up over two matches is one Promotion. If a row this needs is missing or has no Division, nothing is waiting.

The match shown is the latest unseen one that lifted the Player from below their current Division to it or above. For a first Division with no later rise, it's the match that ended Placement.

| Endpoint | What it does |
| --- | --- |
| `GET /ratings/me/promotion` | The waiting Promotion or first Division, or null: the kind, the Divisions, the Elo last seen and now, the match, both Teams and the score. It always gives the Player's latest match number and `seenMatches`. A first Division has no earlier Elo, and nothing is sent during Placement |
| `POST /ratings/me/seen` | Takes the match number the app was given and raises `seenMatches` to it. Never lower, and never past the matches played, so a repeated or late call can't hide a newer Promotion |
| `GET /matches/:id` | `viewerPlayerRating` carries `divisionBefore` and `divisionAfter` for that match |

Both `/ratings/me` endpoints are for Players only. The API sends Division levels, never names.

- **A Player rated in a match can always view it,** with its Lineups and scores, even after leaving the Team, and sees it from the side of the Team it rated them for. They can do nothing else there.
- **Matches from before this shipped** count as seen. Only each Player's latest has a Division after, and none has one before, so "no Division before" means a first Division only for match 4.
- `rebuild-player-ratings` and the seed fill both Divisions, leave everything seen and notify nobody.

**The stitch** is the Promotion's animation, full screen over everything. It plays by itself, once, and again from the match page.

1. The Elo counts past the line.
2. The new panel flies in and is stitched on. Several land one after another, 0.17 seconds apart.
3. Its metal spreads over the whole ball.
4. "Promoted to Gold", "93 Elo to Platinum" and the lime Continue arrive, about 1.4 seconds in for one Division up. The last sparks settle about a second later.

- **One sequence for all Divisions.** Only the finish grows: more sparks each time, floodlight beams from Gold up, a second burst for Diamond, which says "The top Division".
- **A first Division** says "Placement done" and "You start in Gold". It starts from the empty ball: the pentagon lands, then each panel. The Elo appears at the last landing, without counting and with no change, because it was hidden during Placement.
- **An Elo below the new Division's lower limit,** inside the cushion, also appears without counting and with no change.
- **Ending:** a tap anywhere skips to the finished screen. It never closes by itself, and nothing loops.
- **Haptics:** success when the last panel lands, a tick for each earlier one, none after a skip.
- **Reduce Motion or a screen reader:** the finished screen at once, with no landing haptics. It reads as one item, then Continue: "Promoted to Gold, up from Silver. Elo 1007, up 15. 93 Elo to Platinum. Atlas Hydra FC 3, Kouba Stars 1."

Its lengths live in `apps/mobile/src/lib/promotion-timeline.ts` and its words in `promotion-words.ts`.

**When it plays.** The app asks for a waiting Promotion when it opens and when it comes back from the background, and waits for a quiet moment. If the page changes while a Promotion is waiting or the request is in flight, the app checks again on the next quiet page. It does the same when the request fails. Another device may have shown it, or a later result may have erased the rise.

- **A quiet moment** is the first three seconds or so after opening the app, coming back to it or arriving on a normal page, once the page has settled and before the Player touches it. After that they are taken to be reading, and it waits for the next arrival.
- **Never** during sign-in, on a form or a sheet, or in the Booking flow. A dialog, an open choice list, the match Lineup editor, a half-filled Captain's action, an unsaved Lineup or the keyboard also hold it back on a normal page.
- **Seen** means the finished screen appeared, played through or skipped. If the app is inactive or in the background at the finish, it waits until the finished screen is in front again before remembering it and sending the match number it was given. Otherwise it does both immediately. If the app closes before that, it plays next time. The phone's own way back skips first, so the finished screen always appears.
- **With nothing waiting** and unseen matches, the app marks those seen when it asks. That records a drop.
- **If marking fails,** it doesn't play again until the app is reopened. The app marks it again the next time it asks.
- **Another Player** signing in on the same phone starts from nothing: what was asked for the last one is dropped.
- **An API without these endpoints** plays nothing.

The rules live in `apps/mobile/src/lib/quiet-moment.ts` and `waiting-promotion.ts`.

## Product Experiences

### Player mobile app

Tabs: **Home, Play, Team, Profile** ([ADR 0006](adr/0006-player-app-draws-its-own-tab-bar.md), decided in #200). Notifications is not a tab: it opens from a bell in Home's top bar and pushes onto Home's stack, with the unread count in the bell's accessible name.

**Navigation (Spec 16, #213).**

- **The bar:** a floating glass capsule above the home indicator, drawn by the app on React Navigation's JavaScript bottom-tab navigator. A lime pill springs to the selected tab, badges pop when their count changes, and each switch gives a light haptic tick. Home's badge counts actions due (Captains only) and Team's counts invitations. Glass shows on iOS 26 and later; elsewhere the bar is a dark see-through surface.
- **Pages open in the tab you're in.** Each tab's stack registers the shared pages: Matches, Match (with its score sheets), Challenge, Team, Leaderboard, the Booking flow, the Booking outcome, and the pages Home links to: the Team card sheet, a window's opponents, the window editor, Create Team and Invitations. Back returns to where you were, tapping the current tab returns to its first screen, and the tab bar stays on pushed pages. A notification opens its page in the stack of the tab you're in; its link never names a tab.
- **Pages that live in one tab:** Play's availability list and Challenges. Every link on Home pushes onto Home's stack.
- **Bars:** a glass top bar with the title and at most one action, over the stadium at night. The bar floats, so every page stops above it and the home indicator, except Home, which scrolls under both bars.

- **Home** (Spec 16, #221): the active Team (the first one you captain, otherwise your first Team). Its top bar carries the Team's crest, Elo and Rank, and whether you're its Captain, next to the bell. Then, in order:
  - **The standing, as a scoreboard:** the full Division badge (92 points) beside the Elo, big and counting up, with the Division's word; Rank as "3 of 7" ("in Oran" under it, or "Top of Oran" for first place, by the Team's home city); the bar and "57 Elo to Platinum", and the last change; form as the last five W/D/L letters, oldest first; the W-D-L record; and reliability. An Unranked Team has the empty ball, "Unranked" and "First Division after one verified match" in place of the Elo and Rank. A tap opens the Leaderboard. It never shows a rating change that didn't happen.
  - **Needs your action** (Captains only): a deck of cards you swipe, from the viewer action queue (answer a challenge, book a Pitch or book again, submit or review the score, review a Booking outcome), soonest deadline first. The first card holds the screen's one lime button: the first action the app knows leads the deck. A kind it doesn't know is a plain card that opens Notifications. With nothing due, the deck holds "Find an opponent".
  - **Next match:** a matchday card with both crests, the Tournament and stage of a Tournament match ("Hydra Cup · Semi-final"), the kick-off with its day, the Pitch and Format, and the status, with "Are you in?" (until kick-off), Set lineup and Directions under it. With no match, an empty card; it holds an outline "Find an opponent" when the deck already has actions.
  - **Opponents for your window** (Captains only; a Player's Home leaves them out): the active Team's next open window and its first three opponents, each with its crest, Strength and the gap to yours ("69 above you"). A tap opens the **Team card**.
- **Team card:** a native form sheet that opens from every opponent, on Home and on Play. It shows the other Team's crest, then its Strength as the main number with the gap to yours, over Elo ("Unranked" before its first Verified Result), Rank, W-D-L and reliability. Then why it fits your window ("Close in level (Strength within 70), 3 km away, same Format and time"), and the challenge's time and Format. "Add a message" opens a field. The lime **Send challenge** sends from the sheet, gives the success haptic, and opens the challenge's page in the tab you're in; **Team page** opens the full page.
- **Team** (Spec 16, #216): the same Team Home shows. Its top bar carries the Team's crest, name, number of Players and "You're the Captain", with one action, **Your Teams**: a native form sheet listing your Teams (a tap shows that Team), Invitations with its count, **Have a Team code?** and New Team. Then, in order:
  - **The standing,** as Home's scoreboard. A tap opens the Leaderboard in the Team tab's stack.
  - **Tournaments it has won,** a line each: "Winner, Hydra Ramadan Cup 2027". A tap opens the Tournament. _(spec #360)_
  - **The Lineup:** "Lineup" with the formation code (1-2-1, 2-3-1, 4-4-2) and the Format chips (5v5, 7v7, 11v11). It opens on the next match's Format, otherwise the most recently saved Lineup's, otherwise 5v5. The pitch is drawn from above at night, taller than it is wide (0.62 for 5v5 and 7v7, 0.74 for 11v11), with a player card on every position and no two cards touching.
  - **Player cards:** portrait. The big-number slot shows the Player Elo, with the position code small under it. Each card holds the picture or initials, the surname as on a shirt, a **C** for the Captain, the Division badge and "N MP" (verified Appearances). During Placement the position code keeps the big slot, and "Placement 2 of 4" takes the badge's place. The card sits over a band coloured by line: keeper amber, defence blue, midfield teal, attack red, bench grey, never lime. An empty position is a dashed outline with its code, plus a "+" for the Captain. Each card is one item for a screen reader.
  - **Editing (Captain only):** a tap on a card opens the pick sheet with every Player's card, where each is now ("Now at LB. Choosing moves them here") and Clear position. The new card springs in with a haptic tick. **Save Lineup** floats above the tab bar as the screen's one lime button while the Lineup differs from the saved one; until it's complete it is grey and says what's missing ("4 of 5 positions chosen", "Choose a goalkeeper"), and a tap opens the position left to fill. A haptic confirms the save. A Player reads the Lineup: "The Captain's 1-2-1 Lineup", or "The Captain hasn't set a Lineup for this Format yet."
  - **Below the Lineup:** the bench as cards with its count, or "Every Player is in the Lineup"; the next match as a matchday card; the Captain's actions in a titled panel; and the roster as a list, with each Player's position in the Lineup or Bench.
  - **Invite your Team** (Captain only) _(spec #314)_: "Anyone with this link can join. Expires Sunday.", the QR code, the Team code, **Share link**, **Copy** and **New link**, which asks first because the old link stops working. It is the first of the Captain's actions, above "Invite a Player". While nobody else is in the Team, as right after creating it, it comes first on the page, with Share link in lime. Opening it makes a link when the Team has none. A build without the site's address (`EXPO_PUBLIC_SITE_URL`) has no QR code and shares only the code.
  - **No Team:** "No Team yet", with Create a Team in lime, Invitations and **Have a Team code?**
- **Join a Team** _(spec #314)_: from **Have a Team code?**, a field for the code, which also takes a pasted link or message. Then the Team: crest, name, city, Players, Division and Captain, with **Join this Team** in lime and **Not now**. Nothing else joins a Team. Someone already in it goes to its page. A code that doesn't work says so without a reason; ten tries a minute, then "Too many tries. Wait a minute."
  - **From a link:** any address ending in `/join#` and a code that opens the app shows its Team at once. Our own builds answer `footconnect://join#<code>`, which the site's Join page opens, and the Team link itself, without the page, once the domain is connected (#333). Expo Go answers neither. Signed out, the app keeps the code on the phone for up to an hour, and shows the Team after sign-in or sign-up. When "Where do you play?" is due, it comes first, at once: the Player tapped a link, so it doesn't wait for a quiet moment or a Promotion.
- **Team page:** any Team opened from elsewhere (the Leaderboard, a Team card, a new Team) shows the same page, read-only unless you captain it. Create Team and Invitations are restyled in the Stadium direction: the name and the home city (the Captain's first city to start with) on a raised panel, and each invitation as a card with the Team's crest, Join and Decline.
- **Play** (Spec 16, #217): the Matchday hub, for the same Team Home shows. Its top bar carries the Team's crest, "Play", and the Team's name with "Captain". Then, in order:
  - **Your open window, as a scoreboard:** the kick-off big, then the day, the end time and the Format. A Captain also sees the number of opponents counting up and the screen's one lime button, **Find an opponent**, which opens the window's opponents, or the window editor when no window is open. A Player sees the window without the count or the button.
  - **Opponents** (Captains only): a strip of crest tiles, each with the Team's name, Strength with the gap to yours, distance and the fit score as a number with a bar. "See all" opens Opponents; a tile opens the Team card.
  - **The Opponents page:** the window as a scoreboard, then each opponent with its Strength, the gap to yours, the fit score and why it fits. With none, it says "No Team within 150 Strength yet." and offers **Change the window** in lime, which opens the window editor.
  - **Challenges** (the Team in the top bar): a Received/Sent switch with its counts, then the first four challenges in order: waiting for an answer (soonest deadline first), then upcoming accepted challenges by kick-off, then earlier ones, newest kick-off first. An accepted challenge keeps ACCEPTED after its match, so "earlier" goes by kick-off. Each row shows the other Team's crest with FROM or TO, the time and Format, the status as a word plus an icon, and, while it waits, the time left to answer in place of the Strength. "All" opens Challenges, in the same order.
  - **Matches:** the next three, each with the kick-off big, both crests, the Pitch and the status. "All" opens Matches.
  - **Tournaments** _(spec #360, #369)_: your Teams' first, then the others open for entries in your cities. Each row has the dates, City, Format, Entry Fee, places taken and where it stands, or where your Entry does until the Draw. It also shows under "No Team yet". A Captain who can host one has **Host a tournament** under the list; another reads why they can't yet. A proposal or an offer of yours comes first, with the time left to answer it. _(spec #361)_
  - **New window and Edit window** ask for the city (the Team's or one of the Captain's own) and say whether the search starts from the Captain's location or the city's centre. _(spec #282)_
  - **Availability:** open windows with their opponent counts, New window and Past windows. Only a Captain opens a window's opponents; a Player's window board and rows don't open.
  - Availability, the window editor, Opponents and Challenges share the same rows, panels and switch. The editor's **Strength range** says how far an opponent's Strength can be from yours, and what Strength is.
- **Tournament** _(spec #360, #369)_: a page in the tab you're in, from Play or the winner's Team page. In order:
  - **The top:** its name, where it stands, the Host's reason if it was cancelled, and the winner.
  - **Your Entry:** Waiting for the Host, Accepted, Declined, Withdrawn or Removed by the Host, with the Entry Fee's payment. Its Captain has **Withdraw**, which first says what it costs: nothing before the Draw; after it, a 3–0 Walkover for every match left and one late cancellation. If the Draw is made while the question is open, nothing is sent and the Captain reads the new cost.
  - **Facts:** dates, closing date, Format, Entry Fee, prize, Host, note and Pitches. It says who collects the Entry Fee, and that FootConnect doesn't: "Yacine B., a Player, collects the Entry Fee and gives the prize." Its Host also reads the Price and whether it's paid.
  - **Before the Draw:** every possible date with its stage and kick-offs, then the Teams accepted.
  - **After it:** each group's table, with a line under the first two; the knockout by round, where an unknown Team is "Winner of semi-final 1"; then the group matches by evening. A kick-off after midnight is under the evening before, and names its own date. Your Team has its crest's band. Only your own matches open.
  - **Ask to enter** is docked in lime, for a Captain with a Team that can. Its sheet shows every date the Team could play and what it already plays then, before the button that sends. A Team already in a Tournament with dates in common can't ask, and the sheet names it.
  - The table has no columns: each Team is one row and one item for a screen reader, so it holds at the largest text size.
  - **For its Host** _(spec #361, #382)_, a card says what they have to do and by when: accept Teams, make the Draw, or change the closing date when too few are in. It has Edit and Cancel. Below are the Teams waiting, with **Accept** and **Decline**, then the Teams, each with its Entry Fee to mark and **Remove**. **Make the draw** is docked in lime once entries are closed with enough Teams, and asks first. After the Draw the page is the same as for everyone, with the Entry Fees and "Edit the name and note" at the end. Entry Fees to give back, to Teams that left or after a cancellation, have a list of their own.
- **Host a tournament** _(spec #361, #382)_: from Play.
  - **The form:** a name, Format, 8 or 16 Teams, a Pitch from the Captain's cities, the days and evenings that suit, and a message. It starts filled in, so a Captain adds only a name and a Pitch. It says what happens next before the button that sends.
  - **Your proposal:** where it stands, the time left as a draining bar, and what was asked for. The Host can take it back, and propose another once it's over.
  - **The offer:** the Price, large, with its share for each place, then every match time by evening. **Confirm and open entries** opens a form for the Entry Fee, the prize, the closing date and a note, which says that the Price is now owed whatever Teams enter. **Refuse** asks first.
- **Challenge** (Spec 16, #217): Versus.
  - **The hero:** the status as a large chip with its line; both crests face to face, tagged You, Challenger or Opponent, each with its Strength for the challenge's Format; the kick-off and its day between them; and the gap in words ("El Biar Sporting is 40 stronger than you", "Level on Strength").
  - **The deadline:** while it waits for an answer, a bar drains from when the challenge was sent to `responseDeadline`, amber in its last fifth. Words always say the time left ("You have 5 h 10 min left to answer").
  - **Facts:** Kick-off, Format, Area ("Algiers, within 25 km of the centre") and the challenger's message, each with an icon.
  - **Once accepted:** the Booking's status chip and line; while a Pitch is still to be booked, a bar counting down from the acceptance to `bookingDeadline`; the Pitch Owner's answer window; and Cancel the Booking, which asks first.
  - **Docked above the tab bar:** the one lime button, **Accept** while it waits for your answer, then **Book a Pitch** (or **Book again**) when the Booking is yours to make. **Decline** and **Cancel challenge** are outline buttons, each asking first. A Player sees no docked buttons.
  - **Accept** gives the success haptic and a "Challenge accepted" card that says who books the Pitch, by when; VoiceOver announces it.
- **Match** (Spec 16, #218): Scoreboard.
  - **The hero:** the status chip; both crests, tagged You, Home or Away; between them the kick-off clock with its day and the time to go ("in 1d 2h"), LIVE with a pulsing dot while it's played, dashes while scores are due, or the agreed score with "Full time" once verified; and the state's line under them.
  - **Before kick-off:** "Lineup locks in" drains in the hero, from the Booking to the lineup deadline, amber in its last fifth. The Captain also reads "Your Lineup is what counts your Players' Appearances."
  - **"Are you in?",** here and under Home's next match, until kick-off: **In** and **Out**, one tap each. The chosen one has a white fill and a check, never lime. It changes at once, and goes back with a message if saving fails. When the Captain answered, "Set by your Captain" sits under it. A Player in both Teams is asked for each. _(spec #312)_
  - **Who's coming,** the viewer's own Team only: "5 in · 1 out · 2 no reply", then the names under In, Out and No reply. Until kick-off the Captain taps a name to set In or Out, and reads "One short for 5v5" while fewer Players are In than the Format needs. After kick-off it can only be read, and shows only if somebody answered. It never shows for a cancelled match or a no-show. _(spec #312)_
  - **Verified:** a result card with WIN, DRAW or LOSS (the word carries it; the colour only follows). The viewer's Team Elo counts up from `ratingBefore` to `ratingAfter`, then `ratingChange` appears with its sign ("+12 Elo", "−12 Elo"). Under it, what the match did to the viewer's own Player Elo: "You +14", "Placement 3 of 4", or "Placement done, Elo 1040" for the match that ends Placement. There is no line when the viewer wasn't rated.
  - **Your Division,** under the result card, only when the match changed the viewer's own Division: "Promoted to Gold" or "You start in Gold", which replay the stitch with that match's own numbers, or "Down to Silver", which doesn't open. A replay can be opened any time and marks nothing as seen. A match from before Promotions shipped shows no line, because "You start in" needs match 4. _(spec #260)_
  - **Panels:** Lineups side by side (position codes and names, the formation code, and Change for the Captain while the Lineup can still be set); Booking (Pitch, Slot, Game Option, Price with payment, Directions and Cancel the Booking, which asks first); and the Timeline.
  - **Setting the Lineup (Captain only):** a sheet that starts from the Lineup set for the match, otherwise the Team's saved Lineup for the Format. Players who are Out, or have left the Team, start outside it and their positions open empty. Each Player shows In, Out or No reply, on the pitch and in the list for a position, where In comes first and Out last. Saving with someone Out asks first: "Yacine B. said Out. Keep them in the Lineup?" _(spec #312)_
  - **Docked above the tab bar:** the state's one action. **Set lineup** or **Submit the score** in lime, or **Dispute** as an outline button (never lime). Before kick-off with nothing to do, **Directions**; a cancelled match offers **Open the challenge**.
  - **In a Tournament** _(spec #360, #370)_, the hero also names the Tournament and the stage, and a tap opens the Tournament. There's no Price, Game Option or challenge.
    - **After the match** it says that the Pitch Owner enters the score. Once entered, everyone sees the score between the crests, with any Shootout under it ("4–3 on penalties"). For a Captain, a bar drains the time left to dispute it, above **Dispute**. Both go the moment the time is up. A Player reads until when a Captain can.
    - **When the Pitch Owner forgot it,** each Captain gets **Submit the score**. For a level knockout match the score sheet also asks for the penalties.
    - **Once verified,** a match decided on penalties is a DRAW, as it is for Elo, and the line names who won them.
  - **The score sheet:** a native form sheet with both crests and a big score under each, typed on the number pad or changed with − and +. Each change springs the number with a haptic tick. A read-back ("Atlas Hydra FC win 3–1", "… and … draw 2–2") sits above the lime **Submit the score**, which gives the success haptic when sent.
  - **The dispute sheet:** a native form sheet with the score the others agreed on, or the Pitch Owner's in a Tournament, between both crests, then "What happened?" for an Admin. **Dispute the score** is an outline button.
- **Booking flow** (Spec 16, #219): Step by step, from the Challenge page's Book a Pitch or Book again, in the tab you're in. Choose a Pitch, the Game Option and the Slot are three pushed pages. Each has:
  - **a glass top bar:** "Book a Pitch" over "Step n of 3 · Choose a …". Steps keep their numbers, so a skipped Game Option step goes from 1 to 3.
  - **the match strip:** both crests, the kick-off big with its day, the Format and the end time. On step 1, "Book by" drains from the acceptance to `bookingDeadline`, amber in its last fifth.
  - **the step meter:** three segments, with "1. Pitch · 2. Game Option · 3. Slot" carrying the state, never lime. It reads as one item ("Step 2 of 3: Pitch, chosen. Game Option, now. Slot, next.").
  - **Pitches:** cards with the name and address, the distance "From city centre" and the "From" price as big numbers, and the surface. A Pitch with no fitting Game Option stays listed, greyed, with a lock and the reason. Tapping a Pitch moves on; step 1 has no docked button.
  - **Game Options:** tiles with the Format, the duration big and the price. One too long for the window is greyed with "Longer than your N-min window". When only one fits, the step is skipped.
  - **Slots:** big time tiles grouped by Algiers day, whatever the phone's time zone.
  - **A choice:** a white ring or fill, a check and the word "Chosen", never lime.
  - **Docked:** the lime Continue, then "Review Booking · 19:00". Until there's a choice it is grey and says what's missing ("Choose a Slot").
- **Booking review:** a native form sheet with both crests and the Slot's kick-off between them, the Price big with "Pay at the Pitch", then the Pitch and the Game Option as rows with icons. The lime **Send Booking request** gives the success haptic and a "Request sent" moment, then the Challenge page shows the new state. On a failure, a red panel says why and the lime button becomes the way out: "Choose another Slot", "Choose another Game Option", "Choose another Pitch" or "Back to the challenge" (or Send Booking request again after a network failure). **Not now** is an outline button.
- **Booking outcome:** a native form sheet with what the Pitch Owner reported for your Team, the deadline, the owner's note and your Team's reliability now. The lime **Accept** gives the success haptic; **Dispute** (outline) asks what happened, for an Admin.
- **Matches:** Upcoming and Past behind a switch, each row with the kick-off big, both crests, the Tournament and stage if it has one, the Pitch and the status. A past row adds its result and the Elo change at the time.
- **Notifications** (Spec 16, #220): the Inbox, behind Home's bell in Home's stack. Challenge, Booking, outcome, score, dispute, Elo, Division and Tournament events, each linking to the action it needs.
  - **The scoreboard:** "Unread 2 of 3", the count counting up, with an outline **Mark all as read**, or "You're all caught up".
  - **Cards** grouped by Today, Yesterday and Earlier, by the Algiers day. Each has an icon tile in its kind's colour (challenge, Booking, match, Booking outcome, Elo, Division, Team, Tournament, or a plain bell for a kind the app doesn't know; never lime), the kind and the time, the title and the body. An unread card is raised, with a white dot and **NEW**; it reads as "New, Challenge, …".
  - **Opening one** marks it read and opens its page in the stack you're in. When its challenge, match, Booking or Tournament answers 404, the card says "This is no longer available."; any other failure says "Couldn't open this. Try again."
  - No lime button on this screen.
- **Profile** (Spec 16, #220): the Player card, the Profile tab's first screen.
  - **The portrait card:** a band in the position's line colour with the position code big and its word, and the avatar; the name big with the email; Skill level as four pips and a word, the cities with a pin and "Location on" or "Location off", never a coordinate; the bio; then **Player Elo** in a block of its own, counting up beside the full Division badge (104 points), with the Division's word, the bar and "57 Elo to Platinum"; then Teams and Captain of along the bottom. During Placement the block shows the empty ball, "Placement 2/4", four pips and "2 more matches to your first Division". A tap on the block opens the Player's **ladder**.
  - **Edit profile** is the lime button. It opens the whole form as a full-height form sheet in Profile's stack: Name; Position and Skill level as tiles (tap the chosen one again to unset); About you with its character count; Picture link; where you play (the city tiles, then **Use my location**). The lime **Save** gives the success haptic and returns with a "Profile saved" chip.
  - **No cities yet:** a callout (an icon, a title and a sentence that wraps) takes the lime **Choose your cities**, which opens the sheet at where you play, and Edit profile becomes an outline button.
  - **Player code** (Spec 20, #299): the code big in its own panel, with outline **Copy** and **Share** buttons. A screen reader spells it out.
  - **Then:** Your Teams as crest rows (your role, W-D-L, Elo big), which open the Team in Profile's stack, and outline **Sign-in methods**, **Notifications** (grey, "Coming soon", until push is switched on for this kind of phone) and **Sign out**, which asks first, with a plain **Delete account** button and a **Privacy policy** link under it. Create account has the same link.
- **Sign-in methods** (Spec 20, #302): opened from Profile, in Profile's stack. A row each for Apple, Google and the password, saying whether it's connected, with an outline **Add** or **Remove**. The last one has no Remove and says "Your only way to sign in"; one that is off says "Coming soon". Add opens a panel that asks for the password, or says which sign-in comes first, with a lime **Continue**. Remove asks once more and says what is left to sign in with.
- **Notifications settings** (Spec 21, #320): opened from Profile, in Profile's stack.
  - **On this phone:** "On"; "Off", with the lime **Turn on notifications**, which shows the phone's prompt; or "Not allowed", with an outline **Open settings**, once the phone won't ask again.
  - **What it tells you:** the four switches. They work only while notifications are on, and never change the Inbox.
- **The notifications offer** (Spec 21, #320): a sheet, "Know when they answer", with the lime **Turn on notifications** and a plain **Not now**.
  - **When:** at the first quiet moment after the Player publishes a window, sends or accepts a challenge, or joins a Team. A waiting Promotion and "Where do you play?" go first. It never comes up while notifications are on, refused for good or not switched on yet.
  - **Not now** hides it for 14 days, and the second time for good; Profile still has it. Closing the sheet or refusing the phone's prompt counts as Not now. The app remembers this per Player, on the phone.
  - The phone's prompt appears only after a tap on **Turn on notifications**, here or in Profile.
- **Delete account** (Spec 20, #297): opened from Profile, in Profile's stack. It says what goes and what stays, names the Teams that will be archived, and asks for a new Captain for each Team that has other Players. Then comes the password, or a line saying they sign in with Google or Apple once more, and an outline **Delete account**, which asks once more. Afterwards sign-in says "Your account was deleted."
- **Where do you play?** (Spec 19, #284): a full-height sheet that comes up by itself for a Player with no cities: after sign-up, and for existing Players when they next open the app.
  - **When:** only at a quiet moment, and only once the API has said no Promotion waits. An API that has no cities, or can't list the open ones, means no question. Every Player needs a city, so it stays until one is saved: no grabber, swipe or back button. Only when saving fails does **Not now** appear; the question then comes back on a later page.
  - **The cities** as wide tiles: white with a check when chosen, or "Coming soon" and not selectable. At least one is needed to save.
  - **Use my location** is optional. The phone's prompt comes only from this button, once per tap, for approximate location while using the app. The app rounds the position to about 1 km before sending it. The states are finding, found (kept on Save), on (**Update**, **Remove**), refused, refused for good (**Open settings**), Location Services off, and not found after 15 seconds. Outside every chosen city, it says searches start from the city centre.
- **Leaderboard** (Spec 16, #220): Podium and table, in the tab you're in.
  - **One per city** (Spec 19, #286): it opens on your Team's home city, or on Algiers without a Team. A switch above the table goes to the other open cities; with only one there is no switch. In another city your standing and your pinned row are left out, because your Team isn't ranked there.
  - **Your standing:** your crest and Team; the full Division badge (84 points) beside the Team Elo, counting up, with the Division's word, the bar and the distance to the next, which opens the Team's **ladder**; then Rank "3 of 7" with the gaps ("26 Elo to No. 2, Kouba Stars", "21 Elo ahead of No. 4, …"), or "Top of Oran". An Unranked Team has the empty ball and its words, and no Rank.
  - **The podium:** the top three on plinths (2, 1, 3), with crests, names, Elo, Division and the rank big on the plinth.
  - **The table:** rank, crest, name, matches played and W-D-L, and Elo big over the Division.
  - **Your row, never lime:** a band and left edge in your crest's colour, bolder type and a white **YOU** tag, the same on the podium. While it's off screen it is pinned above the tab bar; a Team below the rows loaded is pinned with its Rank from the Team's rating, and an Unranked Team with words instead of a rank.

The mobile app shares the dashboard's **Stadium-at-Night** visual language and, from Spec 16, its own **Stadium** direction ([brief](design/player-app-stadium-2026-12.md)): glass bars, scoreboards, crests, and motion and haptics that Reduce Motion turns off. Sign in and Register are **Floodlit**: the mark, a big Barlow title and the form on a raised panel, with each field's problem under it and API problems in a red panel. Every screen has loading, error and empty states, readable text at large system font sizes, and touch targets that work pitch-side on small phones.

### Pitch Owner dashboard _(spec #12)_

The dashboard is organised around the owner's day. There's no public sign-up, and the sign-in page explains how to get an account.

1. **Today** (home): the day's numbers (Bookings, next kick-off, paid at the venue, actions due), a board with a lane per Pitch over its Operating Hours, with a list view, and a Needs your action panel listing requests, Tournament Proposals, outcomes, scores, Teams waiting to enter a Tournament, and Draws to make, by deadline. The numbers, the board and the list include Direct Bookings and Tournament matches.
2. **Requests:** every pending Booking, most urgent first, with confirm and decline-with-reason. Each request shows both Teams' reliability. The badge counts everything here that waits for the owner.
   - **Tournament proposals** _(spec #361)_ come first, for a Pitch Owner: what the Host asks for, their Team with its reliability, and the time left to answer. **Decline** asks for a reason. An offer that waits for its Host stays here with its Price and its times, and can be withdrawn.
   - **Make an offer**, in two steps: the schedule of a New tournament, filled in from the proposal, then one Price, which starts as the total of the Game Options. It says from when a match can start and why, and what happens once it's sent.
3. **Schedule:** a week calendar per Pitch showing Operating Hours, Closures, pending and confirmed Bookings, Direct Bookings and Tournament matches. The times an offer holds have a dashed outline and "Held for an offer", and aren't counted as Bookings.
4. **Tournaments** (Pitch Owners only): the current ones by first match, and the past ones. _(spec #360)_
   - **New tournament**, in three steps: the details, the schedule, and a review before publishing. FootConnect proposes a time for every match, and the owner can move any of them. Clashes stop the owner. Warnings, such as a match outside Operating Hours, need "Publish anyway".
   - A Tournament's page shows its Teams (waiting, accepted, declined), each with its Division, Strength, reliability and Entry Fee, and its schedule. The owner accepts, declines and marks each Entry Fee there or from Needs your action.
   - Making the Draw, changing the closing date, removing a Team and cancelling each say what they change first. Removing and cancelling ask for a reason. Cancelling names the Teams that have paid.
   - After the Draw, the page also has the group tables, the knockout and the winner.
   - **A match** has its own mark and the word "Tournament" on Today and Schedule. Until its Teams are known it says "Group A, match 5" or "Semi-final 1". It opens a panel with its stage, both Teams, the score with any penalties, who didn't come, and **Move match**. A move asks for a reason, a clash stops it, and warnings need "Move anyway".
   - **A Player's Tournament** says who hosts it and that they collect the Entry Fee, and shows the Price, which the owner marks as paid or waived. The buttons are the owner's half of [Who does what](#tournaments-spec-360-361): the Entry Fees are there to read, and answering Teams and making the Draw stay with the Host. _(spec #361)_
   - An Admin can't read Tournaments, so on Today and Schedule they see these matches as Bookings, once both Teams are known.
5. **Pitches:** create and edit Pitches, Game Options, Operating Hours, Closures, Buffer and Lead Time. The owner is warned when a Pitch has no active Game Option and is therefore invisible to Players.
6. **Insights** (Pitch Owners only): what the Pitches, or one of them, brought in this week, this month, last month or in the last 3 whole months. The choice stays in the address. _(spec #315)_
   - Taken, Unpaid, Occupancy and Bookings, with the change from [the period before](#insights-spec-315), the money still to come, and a line for the Entry Fees and Prices of Tournaments.
   - **When your Pitches are full:** occupancy for each hour of the week. Every open hour shows its percentage, or a dash while it's still to come, so the shade is only extra help. The arrow keys move between the hours.
   - Requests by what became of them, with the value of the expired ones and the usual time to answer.
   - **Unpaid:** the Bookings behind the Unpaid number, the latest first. Each opens the same panel as on Today. Marking one as paid takes it off the list, and the totals follow.
   - **Export** saves the Bookings of the period as one CSV file, where the owner chooses: day, time, Pitch, Format, source, Teams or customer, Price, payment and state. It opens in Excel with French settings, and the prices of each payment (Paid, Unpaid, Waived, Still to come) add up to the page's numbers. A name that Excel would run as a formula gets an apostrophe in front, so it stays text.
   - Notes say that past figures use today's Operating Hours, and which Pitches can't reach 100% because of their Buffer.
   - With no Bookings to show or compare with, the page also says what will appear, with a link to add a Pitch or a booking.
7. **Admin** (Admins only): Pitch Owners (create, see onboarding status, issue a new temporary password) and Disputes (booking outcomes and match results, with evidence, audit history and resolution input).

The dashboard refreshes its Bookings and the Requests badge every 15 seconds, and Insights every minute. When a Booking request arrives, an alert inside the dashboard names the Teams and the Pitch, and stays until the owner opens Requests, closes it, or the request is no longer waiting. Requests already waiting at sign-in raise none. _(#277)_

When the dashboard's window isn't in front, a Pitch Owner also gets a **Windows alert** for a new Booking request, for a request with 1 hour left to answer, for a confirmed Booking a Team cancelled, and, with a Player's Tournament, for a new proposal, one with 12 hours left, what became of an offer, and becoming its Host. Several at once become one alert with a count. The alert says what happened and promises no click; the same news waits inside the dashboard. With the window in front, only the dashboard shows it. What happened before sign-in raises none, and neither Admins nor a signed-out window get any. _(spec #311)_

Closing the window hides it for a signed-in Pitch Owner, and the dashboard stays in the tray, next to the clock. The first time, a Windows alert says so. For an Admin, or signed out, it quits. The tray icon opens the window, and its menu has **Open** and **Quit**; starting the dashboard again opens the window that's already running. **Settings**, in a Pitch Owner's account menu, holds "Keep running when I close the window" (on) and "Start with Windows" (off). _(spec #311)_

Every Booking opens into one shared detail view. That view holds every action: confirm or decline, payment marking, owner cancellation, outcome report and score submission.

**New booking** adds a Direct Booking in a panel at the right. It opens from a button on Today and Schedule, from Ctrl+K, and from a click on a free part of the board, which fills in the Pitch and the half-hour and puts the cursor on the customer's name. The Pitch's first Game Option is chosen, so a name and Enter are enough. When the time is refused, the form says what is there. It opens a Booking or Direct Booking over the form, which keeps what was typed; for a Closure it links to the Pitch's Closures, which leaves the form. Outside Operating Hours, or inside the Buffer, the button becomes **Add anyway**. A click outside doesn't close it. _(spec #313)_

A Direct Booking has its own colour, a phone icon and the word **Direct**, and its own panel: payment, Change, Cancel booking and, once it has started, Didn't come. One whose customer didn't come leaves the board and the count, but stays in the list and the Schedule so its payment can be settled. Until it's waived, its Price still counts as expected. _(spec #313)_

**Repeat every Tuesday** in New booking makes it a Weekly Booking, until a day that starts at 26 dates and can be changed. The form then lists every date: those already taken or closed with what is there, those outside Operating Hours or inside the Buffer, and the free ones. If any date isn't free, the first press of the button only asks, and the button then says what it will do, such as **Leave out 1, add 25**. If the list changes before it's saved, nothing is saved and the owner is asked again. _(spec #313)_

The dates of a Weekly Booking carry a repeat icon. **Change** asks whether it's for this date, or this and the following ones; for the following ones only the customer, Price and note can change. The panel also shows how long the group still runs, with **Extend** and **Stop**. Today lists the Weekly Bookings with one to three dates left, each with **Extend**. _(spec #313)_

## Notifications and Deadlines

Domain state stays in PostgreSQL. BullMQ delivers expiries, deadlines, reminders and notifications. Every job re-reads current state and is safe to retry. A lost or delayed notification never changes a lifecycle outcome.

Events include:

- Challenge received, accepted, declined, cancelled and expired
- Booking requested, confirmed, declined, cancelled and expired
- A match scheduled, cancelled or about to start, who has replied, and a Player of the Lineup who is Out: [Messages about a match](#messages-about-a-match) below
- A Tournament that opens, its Entries, its Draw, its moved matches and its scores: [Messages about a Tournament](#messages-about-a-tournament) below
- Outcome reported, accepted, disputed and resolved
- Score requested, and submitted by another party. When the other Captain submits, the message gives the reader's own deadline if they still have a score to submit: "Your opponent submitted a score. Submit yours by Sunday 21:30." _(spec #311)_ The Captains of a Tournament match are asked for a score only when the Pitch Owner forgot it.
- A deadline approaching: the four reminders below
- Majority awaiting dispute
- Result disputed and resolved
- Team Elo updated, to both Captains
- A Promotion or a first Division, to that Player, Captain or not. One event per match lists them all, and each gets one notification that opens the match, with that match's own Elo. A first Division leaves the change out, because it would reveal the Elo that Placement hid. A drop or an ordinary result sends none. _(spec #260)_
- A Captain invites a Player: "Atlas Hydra FC invited you", to that Player. Inviting them again while they haven't answered sends nothing. _(spec #314)_
- A Player joins, by link or by accepting: "Yacine B. joined Atlas Hydra FC", to the Captain. It's deleted when that Player deletes their account. _(spec #314)_

### Reminders before a deadline

_(spec #311)_

| Waiting for                                     | Who is reminded                             | When                                 |
| ----------------------------------------------- | ------------------------------------------- | ------------------------------------ |
| An answer to a challenge                        | The challenged Team's Captain               | 2 hours before the response deadline |
| A Booking request after a challenge is accepted | The Organizer                               | 2 hours before the booking deadline  |
| A Team's score                                  | Each Captain whose Team hasn't submitted it | 12 hours before the score deadline   |
| The Pitch Owner's answer to a Booking request   | The Pitch Owner                             | 1 hour before their deadline         |

- Each is sent once, and only while the action is still to be done.
- When the whole time to act is under 4 hours, there is no reminder: the first notification was recent.
- The worker rebuilds the reminders when it starts. One that is late is still sent before the deadline, never after it.

### Messages about a match

_(spec #312)_

| When                            | Who is told                                                                             | Message                                                  |
| ------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| The match is scheduled          | Every Player except the Captains "Booking confirmed" goes to                            | "Casbah United, Tue 20:00 at Hydra Arena. Are you in?"   |
| 24 hours before kick-off        | Players with no Reply                                                                   | The same question                                        |
| 24 hours before kick-off        | Each Captain, about their own Team                                                      | "5 in, 1 out, 2 no reply for Tuesday"                    |
| 2 hours before kick-off         | Everyone except Players who are Out                                                     | "Kick-off at 20:00, Hydra Arena"                         |
| A Player in the Lineup says Out | Their Captain                                                                           | "Yacine B. is out. They were in your Lineup."            |
| The match is cancelled          | Players who were told about it or are In, and aren't Out. "Booking cancelled" goes to the Captains | "Casbah United, Tue 20:00 at Hydra Arena, is cancelled." |

- Each message is sent once, to the Players in the Teams at that moment. A Player in both Teams gets it once.
- The 24-hour messages are skipped when the match was scheduled less than 30 hours before kick-off.
- "In the Lineup" means the Lineup set for the match, or the saved one if none is set. A Captain isn't told about themselves, or about a Reply they set. A Player who says In and then Out again is announced again.
- The counts and "is out" go to the Captain the match was scheduled with, who sets its Lineup, while they are in the Team. Once they have left, they go to the Team's Captain.
- The worker rebuilds both reminders when it starts. A late 24-hour message is still sent until 2 hours before kick-off, and a late 2-hour one until kick-off.
- A match cancelled before its first message was sent sends none, and pushes about it that are still waiting are dropped. "Is out" is deleted when that Player deletes their account. The date is added when the match is six days away or more.

### Messages about a Tournament

_(spec #360, #370, #361)_

| When                                                | Who is told                                                                                        | Push group              |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------- |
| It opens                                            | Captains of active Teams with that Home city and a saved Lineup for its Format, or no Lineup at all | Challenges and Bookings |
| An Entry is accepted, declined or open again, or a Team removed | The Team's Captain, with the reason for a removal                                       | Challenges and Bookings |
| It is cancelled                                     | The Captains of the Teams in it, with the reason. A Player who hosts and the Pitch Owner too, unless they did it | Challenges and Bookings |
| The Draw is made                                    | Every Player of each Team, with their group matches                                                | Match day               |
| A Team reaches a knockout match                     | Every Player of the Team: "Hydra Cup, semi-final: … Are you in?"                                    | Match day               |
| A match is moved                                    | The Captains, and Players who aren't Out, with the reason                                          | Match day               |
| The Pitch Owner enters a score                      | Both Captains, with the score and until when they can dispute it                                   | Match day               |

While a Player's Tournament is a proposal:

| When                                                             | Who is told                                                        | Push group              |
| ---------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------- |
| A proposal arrives, and 12 hours before it expires               | The Pitch Owner                                                    | None                    |
| An offer arrives, and 12 hours before it expires                 | The Host, with the Price                                           | Challenges and Bookings |
| The proposal is declined, or expires                             | The Host, with the Pitch Owner's reason                            | Challenges and Bookings |
| The Host confirms or refuses the offer, or lets it expire        | The Pitch Owner                                                    | None                    |

Once a Player's Tournament is open:

| When                                       | Who is told                                                                                   | Push group              |
| ------------------------------------------ | --------------------------------------------------------------------------------------------- | ----------------------- |
| A Team asks to enter                       | The Host, but not for their own Team                                                          | Challenges and Bookings |
| Entries close                              | The Host: make the Draw by then, or too few Teams entered and it will be cancelled            | Challenges and Bookings |
| The Host deletes their account             | The Pitch Owner, who is the Host now, and the Captains of the Teams in it                     | Challenges and Bookings |

- These name the Team and the Tournament, never the Player: their account can be deleted, and the messages stay.
- Taking a proposal back, or withdrawing an offer, sends nothing. The Host of a Tournament isn't told that it opens.
- A Team has no preferred Format of its own, so its saved Lineups stand for it.
- An Entry nobody answered is declined when entries close or at the Draw, and its Captain is told then. They are told again if the Host moves the closing date and it waits for an answer once more.
- A knockout match that moves before both its Teams are known tells nobody. They first hear of it with its new time.
- A Walkover sends no message.
- The message about the Draw takes the place of "Are you in?" for each group match. A Player in two of the Teams gets one, with both groups. The reminders 24 hours and 2 hours before kick-off stay.
- Nobody hears the same thing twice. A Captain told that the Tournament is cancelled, or that their Team was removed, gets no "is cancelled" for each match. The Team's other Players do, for the matches they had heard of.
- A Tournament cancelled before a message about its opening or its Draw was sent sends none.
- The first three rows and the Draw open the Tournament, the others the match. An app from before these messages opens the Inbox.
- What a Pitch Owner who hosts has to do isn't a message: Teams to answer, a Draw to make and too few Teams are in Needs your action.

### Pushes to a Player's phone

_(spec #311, [ADR 0010](adr/0010-pushes-go-through-expo.md). Off until each platform is switched on.)_

| Group                       | Events                                                                                                                           |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Challenges and Bookings** | Challenge received, accepted, declined, cancelled, expired. Booking confirmed, declined, cancelled, expired. Their two reminders. A Tournament that opens or is cancelled, a Team's Entry, and, for a Player who hosts, the answers of the Pitch Owner, Teams that ask and the end of entries |
| **Match day**               | Every message about a match, a Tournament's Draw, moved matches and scores, score requested and its reminder, a majority or a dispute, a Booking outcome to review |
| **Results**                 | Team Elo updated, Promotion, first Division, result or outcome resolved                                                          |
| **Your Teams**              | An invitation to a Team, a Player who joined yours _(spec #314)_                                                                  |

- Each group has a switch, on at first. It stops the push, never the Inbox. "Your opponent submitted a score" is never pushed.
- A push is dropped 2 hours after what it tells happened, once it has been read in the Inbox, or when its deadline has passed.
- From 23:00 to 08:00 in Algiers, pushes arrive without sound.
- A phone receives the pushes of one account: the last one that signed in there. Signing out stops them. Ending the account's other sessions stops them everywhere, until the app opens again.
- A phone where the app hasn't opened for 60 days is forgotten.
- **Opening a push** marks its notification read and opens the page its Inbox card opens, or the Inbox when the card has no page. Signed out, the page opens after sign-in, and only for the account the push was sent to.
- With the app open, nothing covers the screen: the bell's count updates at once. The app's icon shows the same count.

### Deleted accounts

A deleted Player gets no notifications, not even those already on their way. After a Captain deletes their account, new events go to the Captain who took over.

## Error Handling and Recovery

- Validation failures return field-level errors from the shared Zod contracts.
- Authorization failures distinguish unauthenticated, wrong Role, wrong app and wrong resource owner.
- Stale lifecycle commands return the current state instead of applying an invalid transition.
- Slot conflicts return a conflict response with refreshed alternatives.
- Idempotent retries return the earlier result.
- Failed jobs retry with bounded backoff and keep a dead-letter record.
- A failed cross-module transaction rolls back everything.
- Every action screen offers a recoverable state with retry or refresh.

## Security, Privacy and Audit

- Captains act only for Teams they currently captain. Pitch Owners act only on their own Pitches, Bookings and matches.
- Admin endpoints require the Admin Role and a human-readable reason.
- Temporary passwords are shown once and never stored in readable form. An owner who hasn't changed theirs can't do anything else.
- Score submissions stay hidden until the viewer submits or the window closes. The notification says who submitted a score, never the score. The Pitch Owner's score of a Tournament match is never hidden.
- Every Player has a **Player code**: six characters, shown as `K7M-4QX`, without look-alikes. It never changes. A Captain invites with an email address or a code, typed in any case, with or without the dash. A deleted Player's code finds nobody, and is never given to anyone else. _(spec #296)_
- A Team code lets anyone join, so it is random, expires, and travels in the request's body, never in its address. _(spec #314)_
- Discovery shows the city and a distance rounded up to whole kilometres, never another user's coordinates. Every `approximateArea`, and `agreedOriginLat` and `agreedOriginLng` on a Booking, is a city's centre. _(spec #282)_
- A Direct Booking's customer, also on its Weekly Booking, is shown only to the Pitch's owner, never logged, and erased after 12 months. _(spec #313)_
- Deleting an account erases the person and keeps the matches. See [Deleting an account](#deleting-an-account).
- An identity token from Google or Apple signs in once. It must be made for our own app and carry a code the API issued in the last 15 minutes.
- Rate limits protect authentication, including a signed-in account giving its password, invitations (10 a minute per Captain, found or not), Team codes (10 a minute per Player, looked up or joined, found or not), challenges, Booking requests, score submissions and disputes.
- The audit trail covers:
  - Role changes and owner provisioning
  - Captain transfers
  - Booking outcomes
  - Result submissions and resolutions
  - Rating application
  - Reliability changes

## Testing Expectations

- **Unit:** recommendation eligibility and score, transition tables, Slot derivation (half-hour grid, Buffer, Lead Time, Closures), late-cancellation classification, reliability and `NEW`, consensus cases, Elo (win, draw, upset, rounding, idempotency).
- **Integration (real PostgreSQL):**
  - Authorization and ownership on every mutation
  - Wrong-app sign-in
  - Concurrent overlapping Bookings, also with Direct Bookings and Closures
  - Atomic Booking confirmation and match creation
  - Atomic outcome and reliability update
  - Atomic result and two-Team rating update
  - Uniqueness of submissions and rating history
  - Job retries against records that already transitioned
- **End to end:**
  - The full loop from Team creation to a verified result and an Elo update
  - A Slot conflict followed by an alternative
  - An owner decline followed by Book again
  - A no-show dispute resolved by an Admin
  - A majority score with a dispute
  - A missing owner score with matching Captain scores

## Pilot Acceptance

FootConnect is ready for the Algiers pilot when automated evidence shows each of the following:

- A Captain can create a Team with a valid roster and lineup.
- Two eligible Teams can discover each other through overlapping availability and agree to play without reserving a Pitch early.
- The Organizer can book a fixed-price Game Option Slot and get a conflict-free, owner-confirmed Booking.
- An Admin can provision a Pitch Owner who can then list a bookable Pitch.
- The owner can record outcomes and payment and submit the score. Both Captains can submit hidden scores.
- Consensus or an audited admin decision produces one verified result, and one atomic, idempotent operation updates both Teams' Elo.
- Reliability reflects only resolved Team-responsible outcomes.
- The mobile, owner and admin surfaces expose every required action and recovery path.
