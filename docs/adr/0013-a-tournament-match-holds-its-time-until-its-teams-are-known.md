# A tournament match holds its time until its Teams are known

> **Status:** accepted on 30 December 2026, for Spec 26 (#360). Holding the time is built (#363). The Booking without a challenge comes with #365.

Publishing a tournament takes the time of every match, the final included, so nobody books it meanwhile. But the Teams aren't known until the Draw, or until the round before has been played, and a Booking always has two Teams.

So a third table, `tournament_matches`, holds the time first. Once both Teams of a match are known, it gets a Booking, which holds the time from then on. That Booking has no challenge, because nobody sent one: a Booking has a challenge or a tournament match, never both and never neither, and the database checks it.

Outcomes, reliability, Lineups, Replies and reminders then work as they do for any other match, because they all read a Booking with two Teams.

## Rules that follow

- **[ADR 0011](0011-a-lock-keeps-bookings-and-direct-bookings-apart.md) covers the third table too.** Whoever takes time on a Pitch locks its row, then reads all of its calendar: Blocking Bookings, Direct Bookings, Closures and the tournament matches that hold time (`findHeldTimes`).
- **Several Pitches are locked in the order of their ids** (`pitchesService.lockPitches`), so two tournaments never wait for each other. Whoever also locks the tournament's row locks it before the Pitches.
- **`holdsTime` says whether the row holds its time.** The table's exclusion constraint looks only at those rows. Cancelling the tournament turns it off, and so does the Booking, in the transaction that creates it. The time is never free in between, and never held twice.
- **A Closure over a held match is refused.** Over a Booking, a Closure is saved and the owner is shown which Bookings it covers, so they can cancel them. A match without Teams has no Booking to show or cancel. The owner cancels the tournament, or picks another time.

## Considered Options

- **Bookings without Teams, filled in later**: one table and one constraint. Everything that reads a Booking assumes two Teams, so all of it would change.
- **Closures**: quick to build, but a Closure means the Pitch is out of service. Insights would count the hours as closed.

## Consequences

- Code that reads a Booking's challenge has to expect none, from #365 on.
- A fourth thing that takes time would have to be added to each of these checks. By then, the one table of taken times that ADR 0011 turned down is worth another look.
