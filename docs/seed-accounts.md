# Seed accounts

The development world built by the reset-and-seed command (spec #103). The source of truth is `apps/api/src/dev/seed-world.ts`; update this page when it changes.

## The local world

One command starts a private copy of this world for both apps: PostgreSQL, Redis, the API, the lifecycle worker, the dashboard and Expo. It needs Docker. The dashboard also needs Windows and Rust (`apps/desktop/AGENTS.md`, under Running); without them, the rest still starts.

```bash
pnpm local-world                # the first start seeds it; later starts keep its data
pnpm local-world --fresh        # deletes its data and seeds it again
pnpm local-world --no-desktop   # without the dashboard
```

When the QR code appears, scan it with the phone on the same Wi-Fi to open the app in Expo Go. Press `c` to show the code again. The dashboard opens in its own window; the first build takes a few minutes. Both apps always use this world's API, whatever their `.env` files say.

- It ignores the database and Redis in `.env`, which may point at the live pilot.
- It shares nothing with the integration tests, so running them never touches its data.
- It uses port 4000, so stop `pnpm dev` first. Ctrl+C stops Expo, the dashboard, the API and the worker. Closing the dashboard window leaves the rest running.
- On Windows, stop it before `pnpm typecheck` or `pnpm install`: a running API locks the Prisma file they regenerate.
- The API shows only warnings and errors, so the QR code stays on screen.
- All three cities are open, whatever `OPEN_CITIES` says in `.env`.
- `pnpm dev` is different: it uses the database in `.env` and applies no migrations.
- The dashboard uses port 1420, and writes its output to a log file whose path is shown at the start.
- PostgreSQL and Redis keep running in Docker. To stop them: `docker compose -f apps/api/docker-compose.local.yml stop`.
- "After a fresh seed" in an iPhone checklist means `pnpm local-world --fresh`.

### Follow a Booking through both apps

1. On the phone, sign in as `captain.a@footconnect.local`. Atlas Hydra FC has an accepted challenge against El Biar Sporting: book Hydra Arena for it.
2. In the dashboard, sign in as `owner@footconnect.local` and stay on Today. Within about 15 seconds of the request, an alert names the two Teams. Open Requests from it and confirm the Booking.
3. On the phone, the bell on Home shows the confirmation within about 35 seconds. El Biar Sporting's Captain (`captain.e@footconnect.local`) gets it too.

### Try the cities

Spec #282. Start from `pnpm local-world --fresh`.

- **A Player who has no cities yet:** sign in as `player.a2@footconnect.local`. The app asks "Where do you play?" once it opens. Every Algiers Player is in the same state until they answer.
- **A new Player:** sign up, choose Oran, create a Team there and publish a window for the evening in 6 days, 19:00 to 21:00. It finds Sidi El Houari FC and Akid Lotfi Stars. In Blida, the same evening finds Bab Essebt FC and Ouled Yaich United.
- **Location refused:** the same, without "Use my location" or with the prompt refused. The search starts from the city's centre and finds the same Teams.
- **From Algiers to Oran:** sign in as `captain.a@footconnect.local` and choose Algiers and Oran. Edit Atlas Hydra FC's open window, in 6 days at 19:00, and change its city to Oran. It finds both Oran Teams, and any Team you made there with an open window that evening.
- **Leaderboards:** eight ranked Teams in Algiers, two in Oran and two in Blida. No Team is on two of them.
- **A Booking in Oran:** as `captain.a`, after the step above, challenge Akid Lotfi Stars. Accept as `captain.k@footconnect.local`, then sign back in as `captain.a`, the Organizer, and book Front de Mer Five. Confirm it in the dashboard as `owner3@footconnect.local`.

### Try a Team link

Spec #314. For the QR code and the link, set `EXPO_PUBLIC_SITE_URL` in `apps/mobile/.env` first, for example `https://footconnect.example`. Without it, the app shares only the code.

1. Sign in as `captain.a@footconnect.local` and open the Team tab. **Invite your Team** is under Captain's actions: share the link, and read the QR code with another phone's camera. It leads to the site's Join page: to see it, run `pnpm --filter @footconnect/landing dev` and open `http://localhost:3100/en/join#<code>`. **Open FootConnect** there does nothing in Expo Go: it needs our own build.
2. Sign out, create an account and answer "Where do you play?". In the Team tab, open **Have a Team code?** and type the code. The Team shows first; **Join this Team** joins it.
3. The Captain finds "New Player" in the Inbox, and it opens the Team.
4. **A code through sign-up:** sign out, and open `exp://<this computer's address>:8081/--/join#<code>` from the phone's Notes or Safari. Create an account: after "Where do you play?", the Team shows.

### Try a tournament

Spec #360. Start from `pnpm local-world --fresh`. The tournaments are listed under [Tournaments](#tournaments). On the phone, Play lists them for the Players of their Teams, and those open for entries for everyone who has chosen Algiers.

1. In the dashboard, sign in as `owner@footconnect.local` and open Tournaments. **Casbah Night Cup** has two Teams waiting for an answer and three accepted, one of them paid.
2. Accept both. That makes five Teams, one short of the 6 a draw needs.
3. On the phone, sign in as `captain.a@footconnect.local` and open Casbah Night Cup from Play. **Ask to enter** shows every date first. Accept Atlas Hydra FC in the dashboard, then pull the page down on the phone: it's Accepted, and **Withdraw** is free until the draw.
4. **Hydra Arena Cup** is in its groups. As `captain.a`, **Withdraw** now says what it costs. As `player.a2`, who isn't Captain, there is no button.
5. **Indoor Five Trophy** is finished. Bab El Oued FC's Team page (`captain.f`) says "Winner, Indoor Five Trophy".
6. In the dashboard, the Groups and Knockout tabs of Hydra Arena Cup and Indoor Five Trophy show the tables and who goes through.
7. On Today, Needs your action has a match of Hydra Arena Cup without a score. **Enter the score** opens its panel. Choose "Didn't come" for a Team to give the other a Walkover.
8. In Hydra Arena Cup, open a match to come from the Schedule tab and choose **Move match**. It asks for a reason. A time that is taken is refused, and one outside Operating Hours needs "Move anyway".
9. In its Teams tab, **Remove** takes a Team out. The other Teams win its remaining matches 3–0.
10. Insights shows the Entry Fees taken and unpaid in a line of their own.

Its matches and messages, on the phone:

1. As `captain.n@footconnect.local`, Home's next match is one of Hydra Arena Cup, with its name and "Group A". Matches and the match page say so too, and a tap on the name opens the tournament.
2. As `captain.a`, Notifications has "The draw is made" with the Team's three group matches, "New tournament" for each one open for entries, and "The score is in" for the 1–2 defeat to Kouba Stars.
3. "The score is in" opens the match: the Pitch Owner's score, the time left to dispute it and **Dispute**. As `player.a2`, the same page has no button.
4. As `captain.f`, Home asks for the score the owner forgot. When `captain.b` gives the same one, it's Verified. Entering it in the dashboard first also works: both Captains are then told.
5. In the dashboard, move a match, remove a Team or cancel the tournament, each with a reason. The Captains find it in Notifications within about 25 seconds.

### Try a Player's tournament

Spec #361. A Player hosts it, on a Pitch Owner's Pitches. The dashboard's half, as `owner@footconnect.local`:

1. **Requests** has two. **Kouba Stars Cup** waits for an answer. Its badge counts it with the Booking request.
2. **Make an offer** opens the schedule, filled in from the proposal. **Propose times**, then **Next: review**: the Price starts at 75,000 DZD, 15 matches at 5,000. Send it, and it waits for its Host.
3. On Schedule, four weeks ahead, the times of an offer have a dashed outline. **Withdraw the offer** on Requests frees them.
4. **Casbah Derby Cup** has an offer that waits for `captain.b`.
5. In Tournaments, **El Biar Five Cup** says who hosts it, and that they collect the Entry Fee. Mark the Price as paid. There are no buttons for the Teams or the draw: they're the Host's, `captain.e`.

The Player's half, on the phone:

1. As `captain.d@footconnect.local`, open **Host a tournament** under Tournaments in Play. The form is filled in but for the name and the Pitch. Send it, and it's the first row in Play, waiting for the Pitch Owner. **Take the proposal back** ends it.
2. As `captain.b`, that first row is the offer for **Casbah Derby Cup**. It shows the Price, its share for each place, and every match time. **Confirm and open entries** asks for the Entry Fee, the prize and the closing date.
3. As `captain.e`, open **El Biar Five Cup**. Accept Bab El Oued FC, mark an Entry Fee as paid or waive it, and remove a Team with a reason. The draw needs 6 Teams and closed entries.
4. As `captain.h`, whose Team has no Verified Result, Play says why there is no button.

### Try the notifications offer

Spec #311. Expo Go can't receive pushes, so the app shows a prompt of its own in place of the phone's, and none arrives. What would be sent is in the API's log.

1. Sign in as `captain.a@footconnect.local`, answer "Where do you play?", then publish a window. The offer comes up on the next page that stays still for a moment.
2. **Not now** hides it for 14 days. The app remembers this per Player, on the phone, also after a fresh seed. Sign in as another Captain to see it again.
3. **Profile → Notifications** shows it on, off or not allowed. Reloading the app forgets the answer to the prompt.

## Test Promotions

Gives a Player a Promotion to look at (spec #260). Start the local world first, then in another terminal:

```bash
pnpm test-promotion --player player.a2 --case up
```

| Case | What happens | What is waiting |
| --- | --- | --- |
| `up` | One Division up, Silver to Gold | A Promotion |
| `up-two` | Silver to Platinum over two matches | One Promotion, two Divisions up |
| `first` | The fourth rated match, a win | A first Division, Gold |
| `diamond` | Platinum to Diamond | A Promotion |
| `drop` | Gold to Silver | Nothing |
| `up-and-down` | Silver to Gold and back to Silver | Nothing |

- It puts the Player's Elo just short of the line, then verifies real matches with full Lineups, so the match page and the notifications are real too. Everyone else in both Lineups is rated as well.
- Any Player with a Team works, in any order and as often as you like. It rewrites that Player's rating: `first` removes their matches after the third from it, and a new Player plays the missing ones first.
- It always uses the local world, never the database in `.env`. It refuses a database or Redis that isn't on this computer.

## The seed command

The local world runs this for you. Use it for a local database of your own, set in `.env`.

```bash
pnpm --filter @footconnect/api prisma:seed            # dry run: shows the target database and row counts
pnpm --filter @footconnect/api prisma:seed --confirm  # empties every table and the lifecycle queue, then rebuilds
```

- It refuses any database or Redis that isn't on this computer, even with `--confirm`.
- Every account uses the password **`password123`**.
- Every account holds exactly one Role. Players sign in on the mobile app, Pitch Owners and the Admin on the desktop dashboard.
- Dates are relative to the day the command runs. Re-run it when the in-flight states have lapsed (`pnpm local-world --fresh` in the local world).
- If you run the command yourself, restart the lifecycle worker afterwards so it schedules the seeded deadlines.
- The command refuses to run unless `NODE_ENV` is `development` or `test`.

## Staff

| Email | Name | Role | Use it to test |
| --- | --- | --- | --- |
| `admin@footconnect.local` | Nadia Benali | Admin | The open result dispute (Casbah United v Kouba Stars), provisioning Pitch Owners |
| `owner@footconnect.local` | Karim Haddad | Pitch Owner | Three Pitches, three months of Direct Bookings, four tournaments, one of them a Player's, a proposal and a Booking request to answer, tonight's and tomorrow's matches, a score to confirm, a disputed match |
| `owner2@footconnect.local` | Samir Bouzid | Pitch Owner | One Pitch with history only. Confirms that an owner cannot see another owner's Bookings |
| `owner3@footconnect.local` | Abdelkrim Mansour | Pitch Owner | The Pitch in Oran, with history only |
| `owner4@footconnect.local` | Leila Ferroukhi | Pitch Owner | The Pitch in Blida, with history only |

## Core owner's Pitches

| Pitch | Surface | Game Options | Buffer | Lead Time | Hours (Algiers) | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| Hydra Arena | Artificial turf | 5-a-side 60 min 6,000 DZD and 90 min 8,500 DZD; 7-a-side 60 min 8,000 DZD and 90 min 11,000 DZD | 15 min | 2 h | Every day 09:00 to 23:00 | Every amenity, three photos |
| Casbah Indoor Five | Indoor parquet | 5-a-side 60 min 5,000 DZD | None | 24 h | Every day 18:00 to 23:00 | The minimal configuration |
| El Biar Grass Park | Natural grass | 7-a-side 90 min 12,000 DZD; 11-a-side 90 min 20,000 DZD; 11-a-side 120 min (deactivated) | 30 min | 4 h | Sun to Thu 16:00 to 22:00, Fri and Sat 10:00 to 20:00 | Pitch Block in 7 days, 16:00 to 20:00 |

The second owner has Kouba Five Center: artificial turf, 5-a-side 60 min 4,500 DZD and 90 min 6,500 DZD, every day 16:00 to 23:00.

Every Team is 5-a-side, so no seeded Team can book the 7-a-side or 11-a-side Game Options. They exist for the owner's configuration screens and Pitch filtering.

## Three months of Direct Bookings

Spec #315. The core owner's three Pitches have about 765 Direct Bookings over the past 91 days, up to yesterday, so Insights has something to show. They are the same on every run of the same day.

- Weekday mornings are nearly empty. Evenings, and Thursday to Saturday, are the busiest.
- Most are paid. Some are waived, some customers didn't come, and most of what is still owed is from the last two weeks.
- They have invented customers' names and no phone numbers.
- Six requests for Hydra Arena and Casbah Indoor Five never became Bookings: four expired and two were declined.
- Hydra Arena and El Biar Grass Park have a Buffer, so they can't reach 100%.

## Pitches in Oran and Blida

Both are artificial turf with no Buffer and a Lead Time of 2 hours, open every day 09:00 to 23:00.

| Pitch | City | Owner | Game Options |
| --- | --- | --- | --- |
| Front de Mer Five | Oran | `owner3` | 5-a-side 60 min 5,000 DZD and 90 min 7,000 DZD |
| Mitidja Five | Blida | `owner4` | 5-a-side 60 min 4,500 DZD and 90 min 6,500 DZD |

## Core Teams

Eight verified matches against each other over the past eight weeks, on Hydra Arena and Casbah Indoor Five. Both have a clean reliability record.

### Atlas Hydra FC (Team A): 3 wins, 3 draws, 2 losses

| Email | Name | Position |
| --- | --- | --- |
| `captain.a@footconnect.local` | Yacine Belkacem (Captain) | GK |
| `player.a2@footconnect.local` | Riad Mansouri | LB |
| `player.a3@footconnect.local` | Sofiane Cherif | RB |
| `player.a4@footconnect.local` | Amine Zerrouki | CM |
| `player.a5@footconnect.local` | Walid Hamdi | ST |

### Casbah United (Team B): 2 wins, 3 draws, 3 losses

| Email | Name | Position |
| --- | --- | --- |
| `captain.b@footconnect.local` | Mehdi Boudiaf (Captain) | GK |
| `player.b2@footconnect.local` | Anis Khelifi | LB |
| `player.b3@footconnect.local` | Nassim Ferhat | RB |
| `player.b4@footconnect.local` | Lotfi Saadi | CM |
| `player.b5@footconnect.local` | Ilyes Messaoud | ST |
| `player.b6@footconnect.local` | Badis Cherfaoui | ST, not in the saved Lineup |

Badis played the last two derbies in Ilyes's place. With 2 rated matches of 4, `player.b6` is the Player to sign in as for **Placement**.

## Background Teams

They fill the leaderboard, opponent recommendations and Pitch history. Emails follow the same pattern: `captain.<letter>@footconnect.local` and `player.<letter>2` to `player.<letter>5`.

| Letter | Team | Captain | Notes |
| --- | --- | --- | --- |
| c | Kouba Stars | Rachid Taleb | Challenged Casbah United; in the disputed match |
| d | Cheraga United | Tarek Bensalem | Plays tonight; has an open availability |
| e | El Biar Sporting | Hamza Brahimi | One late cancellation; accepted Atlas Hydra's challenge |
| f | Bab El Oued FC | Farid Amrani | Opponent in the Booking awaiting the owner |
| g | Ben Aknoun Tigers | Omar Larbi | Two no-shows, one of them in a tournament; owes a score against Atlas Hydra |
| h | Bir Mourad Rais FC | Ismail Benyoucef | New Team: no matches, no reliability history |
| i | Algiers Select | Malik Hadj (`player.f2`) | New Team of strong Players: no matches as a Team |
| n | Birkhadem Athletic | Mahfoud Derradji | Plays only in tournaments. With 2 rated matches of 4, its Players are in Placement |

Teams C to G share 16 verified matches outside tournaments.

**Algiers Select has no accounts of its own.** Its Players also play for other Teams: `player.f2` (Captain), `player.f3` and `player.f4` from Bab El Oued FC, `player.c2` and `player.c3` from Kouba Stars.

## Teams in Oran and Blida

Emails follow the same pattern, and each Player has chosen their Team's city. Each pair played four verified matches against each other, so everyone is past Placement. All four Teams have an open window in 6 days at 19:00.

| Letter | Team | City | Captain | Record |
| --- | --- | --- | --- | --- |
| j | Sidi El Houari FC | Oran | Houari Belarbi | 2 wins, 1 draw, 1 loss |
| k | Akid Lotfi Stars | Oran | Reda Bouchikhi | 1 win, 1 draw, 2 losses |
| l | Bab Essebt FC | Blida | Merouane Dahmani | 1 win, 1 draw, 2 losses |
| m | Ouled Yaich United | Blida | Billel Guenane | 2 wins, 1 draw, 1 loss |

## Ratings

Every Player and Team starts at 1000, and the real rating functions replay the verified matches in order. The results are the same on every run.

| Team | Team Elo | Its Players' Elo |
| --- | --- | --- |
| Bab El Oued FC | 1118 | 1137, the highest |
| Kouba Stars | 1032 | 1059 |
| Atlas Hydra FC | 1011 | 1017 |
| Casbah United | 989 | 983; `player.b5` 997; `player.b6` hidden |
| Birkhadem Athletic | 985 | Hidden |
| Cheraga United | 981 | 978 |
| El Biar Sporting | 960 | 962 |
| Ben Aknoun Tigers | 924 | 878 |
| Bir Mourad Rais FC | Unranked | Not rated yet |
| Algiers Select | Unranked | 1137 and 1059, an average of 1106 |
| Sidi El Houari FC (Oran) | 1014 | 1023 |
| Akid Lotfi Stars (Oran) | 986 | 977 |
| Ouled Yaich United (Blida) | 1015 | 1027 |
| Bab Essebt FC (Blida) | 985 | 973 |

## In-flight states

One live example of each stage of the loop, all in Algiers. Oran and Blida have open windows only.

| # | State | Who | Sign in as |
| --- | --- | --- | --- |
| 1 | Open availability, no challenge yet | Atlas Hydra FC, in 6 days at 19:00. Bir Mourad Rais, Algiers Select and Cheraga are open the same evening | `captain.a` to see recommendations |
| 2 | Challenge awaiting an answer | Kouba Stars challenged Casbah United, in 5 days | `captain.b` to accept or decline |
| 3 | Accepted challenge awaiting a Booking | Atlas Hydra FC v El Biar Sporting, in 4 days | `captain.a` to book a Pitch |
| 4 | Booking awaiting the owner | Casbah United v Bab El Oued FC at Hydra Arena, in 7 days | `owner` to confirm or decline |
| 5 | Confirmed match tomorrow | Atlas Hydra FC v Casbah United at Casbah Indoor Five, 19:00. Atlas Hydra FC has set no Lineup for it | Either Captain, or `owner` |
| 5b | Confirmed match tonight | Kouba Stars v Cheraga United at Casbah Indoor Five, 21:00 | `owner`, for the Today view |
| 6 | Played match awaiting scores | Atlas Hydra FC v Ben Aknoun Tigers at Hydra Arena. The owner entered 2-1 | `captain.a` or `captain.g` to submit a score |
| 7 | Disputed result | Casbah United v Kouba Stars: three different scores | `admin` to resolve |

## Tournaments

Spec #360 and #361. All 5-a-side, on the Pitches of `owner@footconnect.local`, who hosts the first three, one in each stage. The source is `apps/api/src/dev/seed-tournaments.ts`. Day 0 is the day of the seed.

| Tournament | Stage | Where and when | Entry Fee, prize |
| --- | --- | --- | --- |
| Casbah Night Cup | Open for entries until day 13 at 20:00 | Casbah Indoor Five, days 16 to 20, 18:00 to 22:00 | 6,000 DZD; "80 000 DZD and a cup" |
| Hydra Arena Cup | In its groups | Hydra Arena, days -1, 2, 3, 9 and 10, 15:00 to 21:00 | 8,000 DZD; "100 000 DZD" |
| Indoor Five Trophy | Finished | Casbah Indoor Five, days -14, -13, -11, -9 and -8 | 5,000 DZD; "50 000 DZD" |
| El Biar Five Cup, hosted by `captain.e` | Open for entries until day 20 at 20:00 | Hydra Arena, days 23 to 27, 17:00 to 23:00 | 15,000 DZD; "30 000 DZD and a cup". Price 90,000 DZD, unpaid |
| Casbah Derby Cup, hosted by `captain.b` | An offer, waiting 48 hours for the Host | Hydra Arena, days 30 to 34, 17:00 to 23:00 | Price 85,000 DZD |
| Kouba Stars Cup, hosted by `captain.c` | A proposal, waiting 48 hours for the Pitch Owner | Asked for: Casbah Indoor Five, between days 24 and 37, on Thursday, Friday or Saturday | None yet |

**Casbah Night Cup:** Kouba Stars (paid), Cheraga United and Bab El Oued FC are in. Ben Aknoun Tigers and Bir Mourad Rais FC wait for an answer. Atlas Hydra FC and Casbah United can still ask, as `captain.a` and `captain.b`.

**Hydra Arena Cup:** 8 Teams, and 8 group matches to come. Four were played yesterday:

| Group | Teams | Yesterday |
| --- | --- | --- |
| A | Kouba Stars, Atlas Hydra FC, Birkhadem Athletic, Ben Aknoun Tigers | Kouba Stars 2-1 Atlas Hydra FC; Birkhadem Athletic 1-3 Ben Aknoun Tigers |
| B | Bab El Oued FC, Casbah United, Cheraga United, El Biar Sporting | Cheraga United 1-1 El Biar Sporting; Bab El Oued FC v Casbah United has no score |

- The three scores can be disputed for 72 hours, longer than the real 24, so they don't lapse during a day of testing.
- The Pitch Owner forgot the fourth score, so both Captains (`captain.f`, `captain.b`) have been asked for it. They have 12 hours from the seed. Then it goes to the Admin.

**Indoor Five Trophy:** six Teams in two groups of three. Ben Aknoun Tigers didn't come to one match, a Walkover for El Biar Sporting. Kouba Stars beat El Biar Sporting 4-3 in a Shootout after a 1-1 semi-final. Bab El Oued FC won the final 2-0 against Kouba Stars.

**El Biar Five Cup:** El Biar Sporting, the Host's own Team (paid), and Cheraga United are in. Bab El Oued FC waits for the Host's answer.

A Player hosts one tournament at a time, so `captain.b`, `captain.c` and `captain.e` can't propose another. `captain.a`, `captain.d`, `captain.f`, `captain.g` and `captain.n` can. `captain.h`, whose Team has no Verified Result, can't.

**Replies** _(spec #312)_:

| Match | Team | In | Out | No Reply |
| --- | --- | --- | --- | --- |
| Tomorrow | Atlas Hydra FC | `captain.a`, `player.a2` | `player.a5`, who is in the saved Lineup: at kick-off the match keeps it without them | `player.a3`, `player.a4` |
| Tomorrow | Casbah United | `captain.b`, `player.b2`, `player.b3` (set by the Captain) | `player.b6` | `player.b4`, `player.b5` |
| Tonight | Kouba Stars | `captain.c`, `player.c2` to `player.c4` | Nobody | `player.c5` |
| Tonight | Cheraga United | `captain.d`, `player.d3` | `player.d2`, who still plays: the Captain has set the Lineup | `player.d4`, `player.d5` |

Deadlines for states 1 to 4 sit at least 48 hours out, which is longer than the 24 hours the product normally allows, so they do not lapse during a day of testing. State 6 follows the real rule: scores are due 48 hours after the final whistle.

Each state comes with its notifications (challenge received, challenge accepted, Booking requested, Booking confirmed, score requested, result disputed, a tournament's score entered). History has none. When the worker starts, it sends the opening of the two tournaments open for entries, the draw of Hydra Arena Cup, the proposal and the offer.

## External image hosts

Avatars and Team logos point at `api.dicebear.com` and Pitch photos at `picsum.photos`. Both are placeholder services and receive only the fictional names above.
