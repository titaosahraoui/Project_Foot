# FootConnect

A platform where amateur football teams find opponents, agree to play, and book pitches run by independent pitch owners.

## Language

### People

**Role**:
The single kind of account a person holds: Player, Pitch Owner or Admin. An account has exactly one Role.
_Avoid_: Account type, user type

**Player**:
An account that plays on teams, challenges opponents and books pitches through the mobile app.

**Sign-in method**:
A way a Player gets into their account: a password, Google or Apple. One account can have several.
_Avoid_: Login provider, social login

**Player code**:
A short code that identifies one Player. The Player shares it with a Captain, who uses it to invite them to a Team.
_Avoid_: Friend code, user ID, username

**Deleted player**:
What a past Lineup or match shows in place of a Player who deleted their account. The person's details are gone; the match and its result stay.
_Avoid_: Deactivated account, former player (someone who left a Team)

**Team**:
A group of Players who play matches together under one Captain.
_Avoid_: Squad, club

**Team link**:
A link that lets any Player join one Team until it expires. It carries the Team's **Team code**, which can also be typed.
_Avoid_: Invitation (which is for one Player), Player code, invite code

**Captain**:
A Player who leads a specific team. Captain is a position within a team, not a Role.

**Lineup**:
The formation a Team plays in one Format, with a Player in each position, set by its Captain. Each match keeps the Lineup its Captain set for it before kick-off. If the Captain set none, it keeps the Team's saved Lineup for that Format, provided it was last changed before kick-off, without the Players whose Reply is Out.
_Avoid_: Field, tactics

**Reply**:
A Player's answer to whether they'll play in a match: In or Out. Until they answer, they have no Reply.
_Avoid_: Attendance, RSVP, availability (a Team's window), Appearance (counted after the match)

**Appearance**:
A Player's place in the Lineup their Team kept for a match whose result is verified. A Player keeps their Appearances for every Team, including Teams they have left.
_Avoid_: Cap, game played, match played (as the counted term)

**Pitch Owner**:
An account that operates one or more Pitches and manages them through the desktop dashboard. A Pitch Owner is never also a Player.
_Avoid_: Owner (alone, when team ownership could be meant), venue manager

**Admin**:
A FootConnect staff account that provisions Pitch Owners and resolves disputes.
_Avoid_: Manager, moderator

**Organizer**:
The Captain of the challenging team, who requests the Booking for an agreed match.
_Avoid_: Using it for the person who runs a Tournament (Host)

### Places

**City**:
A place FootConnect knows, with a centre and a starting radius for searches: Algiers, Blida or Oran. A City is open or coming soon, and only an open one can be chosen.
_Avoid_: Area, region, wilaya

**Home city**:
The one City a Team belongs to, chosen when the Team is created. A Player has no Home city: they choose one to three Cities where they play.
_Avoid_: Base, location

**Agreed area**:
Where the Organizer can book a Pitch for a challenge: the challenger window's City, around its centre. It never depends on where a Captain is.
_Avoid_: Origin, meeting point

### Pitch inventory

**Pitch**:
A single playing surface that a Pitch Owner offers for Bookings.
_Avoid_: Field, venue, arena

**Format**:
The number of players per side a game is played at: 5v5, 7v7 or 11v11.
_Avoid_: Size, mode

**Supported Formats**:
The Formats a Pitch can host: exactly the Formats of its active Game Options. A 7v7 Pitch might also host 5v5. One Booking always occupies the whole Pitch.

**Game Option**:
A bookable offer on a Pitch: a Format, a Duration and a fixed Price, set by the Pitch Owner.
_Avoid_: Hourly rate, price per slot, package

**Operating Hours**:
The weekly recurring time windows during which a Pitch can be booked.
_Avoid_: Availability rules, opening times

**Closure**:
A specific time window when a Pitch Owner takes a Pitch out of service, such as maintenance or a private event.
_Avoid_: Block, blackout

**Slot**:
A time window for a specific Game Option on a Pitch. It starts on the half-hour, falls within Operating Hours, respects the Lead Time, and overlaps no Closure, no Blocking Booking, no Direct Booking and no Tournament match (including its Buffer). Slots are derived, never recorded.
_Avoid_: Availability, opening

**Buffer**:
The changeover time a Pitch Owner reserves after each Blocking Booking, Direct Booking or Tournament match before the Pitch can be booked again.
_Avoid_: Gap, padding

**Lead Time**:
The minimum notice between now and the start of a Slot, so the Pitch Owner has time to confirm.
_Avoid_: Notice period, cutoff

### Bookings

**Booking**:
A request by an Organizer to use a Pitch for an exact time window for an agreed match, along with its outcome once the Pitch Owner confirms it. A Tournament match gets one too, confirmed at once and with a Price of 0, when both its Teams are known.
_Avoid_: Reservation

**Blocking Booking**:
A Booking that is awaiting the Pitch Owner's confirmation or is confirmed, and therefore occupies its time window.

**Direct Booking**:
Time on a Pitch that a Pitch Owner gives to a customer outside FootConnect, by phone or at the venue. It has no Teams, no match and no result. While it's booked, it occupies its time window like a Blocking Booking.
_Avoid_: Manual booking, walk-in, private booking, Closure (which takes a Pitch out of service)

**Weekly Booking**:
A set of Direct Bookings for one Customer, on the same Pitch, weekday and time, until an end date.
_Avoid_: Subscription, recurring slot, series

**Customer**:
The name, and phone number if given, on a Direct Booking. Not an account.
_Avoid_: Client, guest

### Results

**Verified Result**:
The single score a Match ends with, reached by Result Consensus (Unanimous, Majority or Captains Agreed) or by Admin resolution. In a Tournament, it's the Pitch Owner's score once the time to dispute it is over. Only a Verified Result moves Elo and reliability.
_Avoid_: Final score, confirmed result

**Team Elo**:
A Team's rating, earned only from its Verified Results. It sets the Team's Rank.
_Avoid_: MMR, points

**Player Elo**:
A Player's rating. One per Player, across all their Teams and Formats. A Player keeps it when they leave a Team.
_Avoid_: MMR, skill level (the one a Player picks for their profile)

**Strength**:
The average Player Elo of a Team's best Players for a Format. It picks the Team's opponents. Strength is derived, never recorded.
_Avoid_: Team Elo (earned from results), average Elo

**Placement**:
A Player's first four rated matches, before their Player Elo and Division show.
_Avoid_: Calibration, provisional

**Division**:
A named band of Elo, shown as a badge on a Player or a Team.
_Avoid_: Rank (the Leaderboard position), tier, league

**Promotion**:
A Player or a Team reaching a higher Division. A Player's first Division, at the end of Placement, isn't one.
_Avoid_: Rank up, level up

**Rank**:
A Team's position on its Home city's Leaderboard, among Teams with at least one Verified Result. A higher Team Elo ranks first; between equal Team Elo, the Team with more wins.
_Avoid_: Position (taken by the Lineup), standing (as the counted term)

**Unranked**:
A Team with no Verified Result yet, so it has no Rank and no Division.

### Tournaments

**Tournament**:
A competition for 8 or 16 Teams in one Format: groups of up to 4, then a knockout. Its matches are played over several days on one Pitch Owner's Pitches.
_Avoid_: Cup (except in a name), league, competition, event

**Host**:
The person who runs a Tournament: a Pitch Owner, or a Player with a Pitch Owner's agreement.
_Avoid_: Organizer (the challenging Captain), partner, manager

**Tournament Proposal**:
A Player's request to a Pitch Owner to host a Tournament on their Pitches. The Pitch Owner declines it or answers with a schedule and a Price.
_Avoid_: Partnership, application, Booking request

**Entry**:
A Team's place in a Tournament: asked for by its Captain, then accepted or declined by the Host. One per Team and Tournament. The Captain can withdraw it, freely until the Draw. The Host can remove the Team, with a reason.
_Avoid_: Registration, sign-up, participation

**Entry Fee**:
What a Team pays the Host, once, for all its matches in a Tournament. FootConnect shows it and never collects it.
_Avoid_: Price (of a Game Option or a Booking), deposit, ticket

**Draw**:
How FootConnect places the accepted Teams in groups: spread by Strength, then at random. It happens once. A match that ends level is "level" or "a draw", in lower case.
_Avoid_: Seeding, shuffle

**Shootout**:
The penalties after a knockout match that ended level. They decide who goes through, and for Elo the match stays a draw.
_Avoid_: Tie-break, penalties score

**Walkover**:
A Tournament match awarded 3–0 without being played, because a Team didn't come, withdrew or was removed. When neither Team can play it, both lose 0–3. It never moves Elo.
_Avoid_: Forfeit, default win

### Notifications

**Inbox**:
A Player's list of notifications in the app, behind the bell on Home. Everything they are told is there, pushed or not.
_Avoid_: Feed, messages

**Push**:
A notification from the Inbox that also shows on the Player's phone. A Player can switch it off by group.
_Avoid_: Alert (the Pitch Owner's, in the dashboard and on Windows)
