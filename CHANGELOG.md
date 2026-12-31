# Changelog

What changed in each platform release. Versions follow [semantic versioning](https://semver.org). The dashboard's installer has its own version: see [Releases](CONTRIBUTING.md#releases).

## Unreleased

Specs 18 to 27, merged into `dev` since 1.1.0. A Team fills up from one link, Players say whether they're coming, and a Pitch Owner runs every customer, every payment and whole tournaments from the dashboard.

### Players (mobile app)

- **Tournaments:** Play lists the tournaments open in the Player's cities. A Captain asks to enter after seeing every possible date, and every Player follows the groups, the table and the knockout. The Pitch Owner enters the scores, and a Captain has 24 hours to dispute one. Players hear about the draw, their matches and every change.
- **Host a tournament:** a Captain whose Team has a Verified Result proposes one to a Pitch Owner, who offers the times and one Price. The Captain then sets the Entry Fee and the prize, answers the Teams, marks who has paid and makes the draw. The Host collects the Entry Fee and gives the prize; FootConnect doesn't.
- **Team links:** a Captain shares one link, QR code or Team code, and any Player who has it can join for 7 days. A personal invitation now reaches the Player's Inbox, and the Captain is told when someone joins.
- **Replies:** every Player of both Teams is told about a match and answers In or Out in one tap. The Captain sees who is coming, can answer for a Player, and is told when someone in the Lineup is Out.
- **Reminders** reach Captains before a challenge, a Booking request or a score is due.
- **Promotions:** reaching a higher Division plays an animation once, and the match page can replay it. Each Division has its own badge, with the distance to the next one and a ladder. Level 4 is now called Gold and level 5 Platinum; they were Platinum and Emerald.
- **Cities:** Players choose where they play, and can add an approximate location, in place of typing coordinates. Each Team has a Home city, opponent searches start from a city, and each city has its own Leaderboard. The app knows Algiers, Blida and Oran.
- **Accounts:** a Player can delete their account, and a Captain chooses who takes over. Every Player has a Player code that a Captain can type in place of an email. Profile lists the Sign-in methods.
- **Ready but switched off:** Google and Apple sign-in, and pushes with a switch for each kind. The app says "Coming soon" until each is on.

### Pitch Owners and Admins (Windows dashboard)

- **Tournaments** for 8 or 16 Teams, in groups and then a knockout. FootConnect proposes the schedule, makes the draw, keeps the tables and decides who goes through. The owner answers the Teams, marks the Entry Fees paid, and enters or moves each match.
- **A Player's tournament** arrives as a proposal among the Requests. The owner declines it, or offers a time for every match and one Price. Then the Host answers the Teams, and the owner keeps the schedule and the scores.
- **Direct Bookings** record customers who call or walk in, and **Weekly Bookings** the groups that play every week. Players aren't offered that time.
- **Insights** shows what the Pitches took, what is unpaid, which hours stay empty and what became of the requests, for a week up to three months. It exports the Bookings to a file for Excel.
- **Alerts:** the dashboard refreshes itself every 15 seconds and announces new requests. With another window in front, Windows shows the alert.
- **The tray:** closing the window keeps a Pitch Owner's dashboard running next to the clock. It can also start with Windows.
- One app bar replaces the Windows title bar.

### Marketing site

- A privacy policy, "Delete your account" and the Join page a Team link leads to, in French and English.

### Platform

- A match that keeps the saved Lineup leaves out Players who are Out: they get no Appearance and aren't rated.
- A Booking and a Direct Booking can't take the same time: whoever takes time locks the Pitch first ([ADR 0011](docs/adr/0011-a-lock-keeps-bookings-and-direct-bookings-apart.md)).
- Deleting an account erases the person and keeps the matches ([ADR 0008](docs/adr/0008-deleting-an-account-erases-the-person-and-keeps-the-matches.md)). Staff can do it with `delete-player`.
- A Direct Booking's customer details are erased 12 months after it ends.
- `pnpm local-world` starts a private, seeded world for both apps. The seed refuses any database or Redis that isn't on the same computer.
- Sixteen database migrations. The merge to `main` applies those the pilot doesn't have yet.

### Fixed

- The Player app stopped loading pages after 15 minutes, until it was reopened.
- A notification showed the other Captain's score before the reader had submitted their own.
- The Team that sent a challenge wasn't told when the other Team cancelled the confirmed Booking.
- A Player who belongs to both Teams in a match could see their Elo change under the wrong Team. A match's Captain still sees it from their own Team's side.

### Known limits

- Google and Apple sign-in (#303), pushes (#321) and Team links that open the app without the web page (#333) wait for keys, a domain, our own builds and a check on real phones: see [the pilot runbook](docs/operations/pilot-api.md).
- No check on a real phone is recorded for the ladder, the Promotion animation, searching by city, deleting an account, Player codes, Sign-in methods, Replies, Team links or tournaments.
- The pilot API sleeps most of the time, because GitHub runs the keep-alive far less often than asked. Asleep, it sends no reminders: see [what the free plans mean](docs/operations/pilot-api.md#what-the-free-plans-mean).
- Nothing tells a Captain to submit the score when a match ends. They first hear about it when somebody else submits one, or from the reminder 12 hours before the deadline.
- The privacy policy doesn't mention the customers of Direct Bookings yet, and nobody qualified has checked what Algerian law asks for (#313). Both are due before the first real customer is entered.
- A Player with exactly four rated matches at the release sees "You start in" on a match from before it.

## 1.1.0 (2026-12-24)

Every Player now has an Elo, and opponents are chosen by who is in the Team.

### Marketing site

- The home page plays a live 3D match in a full stadium, and the scroll moves the camera through it. Low-power devices and visitors who prefer reduced motion get still images of the same scenes.
- The home page describes Strength, which picks opponents, and says that Players have an Elo too.

### Players (mobile app)

- Player cards and Profile show your Player Elo with its Division, or "Placement 2 of 4" during your first four rated matches. On Profile it replaces Best Elo.
- Home, the Team tab and the Leaderboard show each ranked Team's Division.
- A verified match shows what it did to your own Player Elo, under the Team's change.
- Opponents, the Team card and challenges show each Team's Strength, with the gap to yours in words when you choose an opponent or open a challenge.
- Availability has a Strength range in place of the Elo tolerance, up to 500. With no opponent in range, the page offers to change the window.

### Platform

- A Verified Result now rates every Player in the two Lineups, along with both Teams. The API sends Player Elo and Divisions, and hides a Player's number during their first four rated matches.
- Opponents are chosen by Strength, the average Player Elo of a Team's best Players for the Format, instead of Team Elo. The same check runs when a challenge is sent.
- A match keeps a Team's saved Lineup at kick-off when its Captain submitted none.
- A Team's starting Elo comes from its first Lineup.
- A merge to `main` now deploys the pilot API once CI passes, and applies pending database migrations.
- The pilot API uses the Supabase project `FootConnect`. Its own project was deleted.

### Known limits

- Results verified before this release don't count towards Player Elo until the owner runs [`rebuild-player-ratings`](docs/operations/pilot-api.md#rebuilding-player-ratings).
- The Player Elo, Division and Strength screens haven't been checked on a real iPhone, and the marketing site's live match hasn't been checked on a real phone.
- A Player who belongs to both Teams in a match can see their own Elo change under the wrong Team.
- The known limits of 1.0.0 still apply.

## 1.0.0 (2026-12-22)

The first release: the whole competitive loop, ready for a pilot in Algiers.

### Players (mobile app)

- Create a Team, invite Players, transfer the Captaincy and set a Lineup for each Format.
- Publish availability and get opponents ranked by Elo and distance, with the reasons for each.
- Send, accept and decline challenges, each with a deadline.
- Book a Pitch in three steps: Pitch, Game Option and Slot. Book again after a decline.
- Submit the score, dispute it, and see the Elo change once it's verified.
- Follow the Algiers Leaderboard, a Player card and an in-app Inbox.

### Pitch Owners and Admins (Windows dashboard)

- Run the day from Today, Requests, Schedule and Pitches.
- Set fixed-price Game Options, Operating Hours, Closures, Buffer and Lead Time.
- Confirm or decline Booking requests, record payment at the venue, and report outcomes and scores.
- As an Admin, create Pitch Owner accounts and resolve disputed outcomes and results.

### Platform

- Three-party score verification, zero-sum Team Elo and a reliability record for each Team.
- The database itself prevents overlapping Bookings, and repeating a command is safe.
- A worker handles deadlines, expiries, reminders and notifications.
- A marketing site in French and English.
- An onboarding guide, contribution rules and a security policy.

### Known limits

- The Player app isn't in the app stores. It runs through Expo, and hasn't been checked on Android.
- The Inbox, Player card and Leaderboard redesign (#220) still needs its check on a real iPhone.
- The dashboard's installer isn't code-signed, so Windows shows a warning, and no installer has been released yet.
- Dashboard updates download from this repository's releases. The repository is now private, so they need a new home before the first installer ships.
