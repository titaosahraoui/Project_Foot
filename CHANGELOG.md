# Changelog

What changed in each platform release. Versions follow [semantic versioning](https://semver.org). The dashboard's installer has its own version: see [Releases](CONTRIBUTING.md#releases).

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
