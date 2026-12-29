# Pushes to phones go through Expo's push service

> **Status:** accepted on 28 December 2026, for Spec 21 (#311).

A Player's phone has to say when something needs them. Apple and Google each run the only service that can reach their phones. We send both through Expo's push service, which passes them on.

Expo is one request and one access token for iPhone and Android, and the app is already built with Expo. In exchange, the texts of notifications pass through one more company, and Expo promises no uptime.

## Rules that follow

- **PostgreSQL decides what is sent.** The transaction that writes an Inbox notification also writes one `PushDelivery` for each of the Player's phones. A separate loop in the worker sends them. A push that is lost or late never changes a lifecycle outcome, and its notification is in the Inbox either way.
- **At least once, shown once.** A worker takes a delivery before it sends it, so two workers never send the same one. If it stops between sending and saving, the push goes again. Each carries its notification's id, so the second replaces the first on the phone.
- **No old news.** A push is dropped 2 hours after what it tells happened, counted from the event, not from when we got round to it. A challenge that expired while the worker was down expired at its deadline. Expo gets the same limit. One already read in the Inbox, or whose group the Player switched off, is dropped too.
- **One account per phone.** Registering a phone takes it from the account that had it, with everything still on its way there. Only a session that can still be renewed can register one, so a phone that was signed out can't come back.
- **Off unless switched on, for each platform.** A process with push off still writes the deliveries and leaves them alone, because local development can share the pilot's database and would otherwise swallow the pilot's pushes. For the same reason, writing pushes to the log instead of sending them only works with a database on the same computer.
- **A phone's address is private.** With it, and without the access token, anyone could send to that phone. It stays out of URLs, and we never log it for a real push.

## Considered Options

- **Apple's and Google's services directly**: one company fewer. It means two protocols, two sets of keys to renew and two kinds of errors, for the same result. The deliveries are ours, so moving later changes one file, `expo-push.ts`, and the addresses the app sends.
- **Expo's server library**: it adds batching, compression and retries. We need two requests, and our retries have to live in PostgreSQL.
- **SMS**: reaches every phone, and every message costs money.
