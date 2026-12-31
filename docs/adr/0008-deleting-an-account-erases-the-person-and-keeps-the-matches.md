# Deleting an account erases the person and keeps the matches

> **Status:** accepted on 27 December 2026, for Spec 20 (#296).

When a Player deletes their account, everything that says who they are goes at once: name, email, picture, bio, position, cities, location, Sign-in methods, sessions and notifications. The account's row stays, empty, and past Lineups and matches show **Deleted player**. The rest of a match stays as it was.

We can't delete the row. A match, its Booking and its result belong to two Teams and a Pitch Owner, and other Players' Elo was calculated from them. Today the database would delete all of it along with the Player.

Deletion is immediate and can't be undone. The same email can register again, as a new Player with nothing restored.

## A new Captain takes over what is unfinished

A match keeps the Captain it was scheduled with, and that is still true when captaincy is transferred. Deletion is the one exception. A Captain who deletes their account chooses a new Captain for each Team that has other Players, and that Captain takes over its open windows, challenges, Bookings, scores still to submit and outcomes still to answer. Otherwise nobody on the Team could submit the score of a match already booked.

A Team with no other Player is archived, and its open windows, challenges and upcoming Bookings are cancelled. A late cancellation counts against that Team as it always does.

## The Pitch Owner takes over a tournament

_Added on 31 December 2026, for Spec 27 (#380)._

A Player can host a tournament (Spec 27). When its Host deletes their account, its Pitch Owner becomes the Host in the same transaction, because Teams have entered and paid, and the matches are on their Pitches. Nobody has to accept it, and the Captains are told. A proposal or an offer has no Teams yet, so it ends instead, and its times are free. A tournament that is over keeps its Host, who shows as **Deleted player**.

The name and the prize stay, because the Teams entered for them. The Host's message, note and reasons are erased, the reasons also in the messages others got. A push that has left for a phone, or is leaving as the account goes, can't be called back. The tournaments are locked before the Teams, like everywhere else ([ADR 0011](0011-a-lock-keeps-bookings-and-direct-bookings-apart.md)).

## Considered Options

- **Delete the row**: rejected because it deletes other people's matches and results.
- **A waiting period**, such as 14 days to change your mind: kinder after a mistake, but it needs a pending state on every screen and a scheduled job. We ask for the password, or a fresh Google or Apple sign-in, instead.
- **Refuse while the person is a Captain or has matches coming up**: rejected because both stores require that people can delete their account themselves, and a Captain could be stuck for weeks.

## Consequences

- An account's row no longer means a person exists. Code that signs people in, invites them or notifies them has to check that the account isn't deleted.
- Results a deleted Player submitted still count towards Result Consensus.
- Their Player Elo history stays, without a name. The privacy policy must say what is kept and why.
- Text they wrote in a dispute is needed until an Admin resolves it, so it's erased then.
