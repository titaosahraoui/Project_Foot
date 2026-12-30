# A lock on the Pitch keeps Bookings and Direct Bookings apart

> **Status:** accepted on 29 December 2026, for Spec 23 (#313). [ADR 0013](0013-a-tournament-match-holds-its-time-until-its-teams-are-known.md) adds a third table, for tournament matches.

Until now, one database constraint guaranteed that no two Blocking Bookings overlap on a Pitch. Direct Bookings, for customers outside FootConnect, are a second table, because a Booking always has a challenge and two Teams. PostgreSQL can't apply one exclusion constraint across two tables.

So whoever adds time to a Pitch's calendar locks the Pitch's row first (`FOR NO KEY UPDATE`), and only then looks at what's there. Requests for one Pitch take turns. Requests for different Pitches don't wait for each other.

## Rules that follow

- **Lock first, then read.** Requesting a Booking, adding or moving a Direct Booking and adding a Closure call `pitchesService.lockPitch` before they read the calendar. A check made before the lock proves nothing.
- **PostgreSQL's default isolation (Read Committed).** Each statement after the lock sees what the other transaction saved. At a stricter level it would see the calendar as it was before waiting, and this would stop working. `withTransaction` must keep the default for these.
- **The lock comes after a challenge's.** A Booking request locks its challenge, then the Pitch. Nothing that holds a Pitch goes on to lock a challenge, so they can't deadlock.
- **Freeing time needs no lock.** Declining, cancelling, expiring and "Didn't come" only give time back.
- Each table keeps its own constraint, as the last guard within it.

The database alone no longer guarantees that a Booking and a Direct Booking don't overlap. New code that takes time on a Pitch has to follow the first rule.

## Considered Options

- **A Booking without a challenge or Teams**: one table and one constraint. Matches, outcomes, reliability, the action queue and both apps assume two Teams, so all of them would change.
- **One table of taken times** that both write to, with the constraint on it: the database would guarantee it again. It is a third record to keep right at every change of state, and existing Bookings would have to be copied into it.
- **Triggers that check the other table**: they need the same lock to be safe, in a place that is easy to miss.
