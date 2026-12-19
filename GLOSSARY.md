# FootConnect

A platform where amateur football teams find opponents, agree to play, and book pitches run by independent pitch owners.

## Language

### People

**Role**:
The single kind of account a person holds: Player, Pitch Owner or Admin. An account has exactly one Role.
_Avoid_: Account type, user type

**Player**:
An account that plays on teams, challenges opponents and books pitches through the mobile app.

**Team**:
A group of Players who play matches together under one Captain.
_Avoid_: Squad, club

**Captain**:
A Player who leads a specific team. Captain is a position within a team, not a Role.

**Lineup**:
The formation a Team plays in one Format, with a Player in each position, set by its Captain. Each match keeps the Lineup set for it before kick-off.
_Avoid_: Field, tactics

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
A time window for a specific Game Option on a Pitch. It starts on the half-hour, falls within Operating Hours, respects the Lead Time, and overlaps no Closure and no Blocking Booking (including its Buffer). Slots are derived, never recorded.
_Avoid_: Availability, opening

**Buffer**:
The changeover time a Pitch Owner reserves after each Blocking Booking before the Pitch can be booked again.
_Avoid_: Gap, padding

**Lead Time**:
The minimum notice between now and the start of a Slot, so the Pitch Owner has time to confirm.
_Avoid_: Notice period, cutoff

### Bookings

**Booking**:
A request by an Organizer to use a Pitch for an exact time window for an agreed match, along with its outcome once the Pitch Owner confirms it.
_Avoid_: Reservation

**Blocking Booking**:
A Booking that is awaiting the Pitch Owner's confirmation or is confirmed, and therefore occupies its time window.

### Results

**Verified Result**:
The single score a Match ends with, reached by Result Consensus (Unanimous, Majority or Captains Agreed) or by Admin resolution. Only a Verified Result moves Elo and reliability.
_Avoid_: Final score, confirmed result

**Rank**:
A Team's position on the Algiers Leaderboard, among Teams with at least one Verified Result. A higher Elo ranks first; between equal Elo, the Team with more wins.
_Avoid_: Position (taken by the Lineup), standing (as the counted term)

**Unranked**:
A Team with no Verified Result yet, so it has no Rank.
