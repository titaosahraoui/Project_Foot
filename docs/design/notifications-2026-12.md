# Spec 21: Push notifications and Windows alerts

> **Status:** approved by the owner on 28 December 2026. Tracked in #311. Vocabulary: `GLOSSARY.md`.
>
> **Built** in slices #316 to #321. This is the spec as it was approved; `docs/design.md` has the current rules. Pushes stay off until they work on a real phone (#321).

## Why

Every step of the loop has a deadline, but FootConnect only tells people when they're already looking.

- **Players** must open the app to learn that a challenge or a confirmed Booking arrived.
- **Pitch Owners** get an alert inside the dashboard (#277). If its window is behind another one, or closed, a request can expire unseen.
- `docs/design.md` promises "deadline approaching" events for Bookings and scores. The code doesn't send them.

## Goals

- A Player's phone tells them when something needs them, and one tap opens it.
- A Pitch Owner hears about a request while the dashboard is minimised or its window is closed.
- People are reminded before a deadline, not only told after it.
- A lost or late notification never changes a lifecycle outcome, as today.

## Non-goals

- SMS, WhatsApp, email or a phone app for Pitch Owners. Which channel Pitch Owners read has to be decided first.
- Marketing messages.
- Choosing notifications one event at a time.
- Alerts while the venue's computer is off.
- An Inbox in the dashboard.

## What would make this a failure

- A phone shows a score its owner isn't allowed to see yet.
- A Player gets the same push twice, or thirty old ones after the API was down.
- The next person to sign in on a phone gets the previous Player's notifications.
- The system prompt appears before the Player knows why, and they refuse for good.
- A test on a developer's computer sends a push to a real phone.
- A venue thinks the dashboard is closed when it's still running.

## Fix first: a notification reveals the hidden score

When a Captain submits a score, the other Captain is told "A score (3 - 1) was submitted by your opponent." The Pitch Owner's score is sent to both Captains the same way. `docs/design.md` says a score stays hidden until the viewer submits or the window closes.

The body becomes "Your opponent submitted a score. Submit yours by Sunday 21:30." or, for the Pitch Owner's, "The Pitch Owner submitted a score." The event also stops carrying the score. This doesn't depend on the rest and can ship by itself.

## Approaches considered

**Reaching phones**

| Approach                               | Trade-off                                                                                                                 |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Expo's push service (chosen)**       | One request for iPhone and Android, and it fits the app's build. Texts pass through Expo, and it has no guaranteed uptime |
| Apple's and Google's services directly | One company fewer, but two protocols and two sets of keys to run                                                          |
| Texts by SMS                           | Works on every phone, but every message costs money                                                                       |

**Reaching the venue's computer**

| Approach                                                         | Trade-off                                                                                    |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| **Windows alerts, with the dashboard kept in the tray (chosen)** | Works with the refresh the dashboard already does. Nothing arrives while the computer is off |
| Windows alerts only while the window is open                     | Smaller, but misses a closed window, which is the common case                                |

## Reminders before a deadline

All go to one Captain, except the owner's. Each is sent once, and only if the action is still due.

| Waiting for                                     | Reminder                                            |
| ----------------------------------------------- | --------------------------------------------------- |
| An answer to a challenge                        | 2 hours before the response deadline                |
| A Booking request after a challenge is accepted | 2 hours before the booking deadline                 |
| A Team's score                                  | 12 hours before the score deadline                  |
| The Pitch Owner's answer to a request           | 1 hour before their deadline, on the dashboard only |

When the whole time to answer is under 4 hours, there's no reminder: the first notification was recent.

## The Pitch Owner's computer

**Windows alerts** appear when the dashboard's window isn't in front:

- a new Booking request: "New Booking request · Atlas Hydra FC vs Casbah United · Pitch A, Tue 20:00"
- a request with 1 hour left to answer
- a confirmed Booking cancelled by a Team

Several at once become one alert with a count. With the window in front, the alert inside the dashboard is enough.

Tauri's official plugin documents no click event on Windows. So the alert never promises one: it says what happened, and the alert inside the dashboard, with **Open Requests**, is waiting when the window opens.

**Staying in the tray**

- Closing the window hides it, and FootConnect stays next to the clock. The first time, a Windows alert says so.
- The tray icon's menu has **Open** and **Quit**. A click opens the window.
- Starting FootConnect again opens the window that's already running.
- **Settings**, in the account menu: "Keep running when I close the window" (on) and "Start with Windows" (off).
- Signed out, there are no alerts, and closing the window quits.

Admins get no Windows alerts, and closing the window quits for them too.

## The Player's phone

### What is pushed

| Group                       | Events                                                                                                                           |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Challenges and Bookings** | Challenge received, accepted, declined, cancelled, expired. Booking confirmed, declined, cancelled, expired. Their two reminders |
| **Match day**               | Match reminder, score requested and its reminder, a majority or a dispute that needs you, a Booking outcome to review            |
| **Results**                 | Team Elo updated, Promotion, first Division, result or outcome resolved                                                          |

"The other Captain submitted a score" stays in the Inbox only.

- Each group has a switch in Profile. All start on. A switch stops the push, never the Inbox.
- From 23:00 to 08:00 in Algiers, pushes arrive without sound.
- The app's icon shows the Inbox's unread count.
- With the app open, nothing covers the screen. The bell's count updates at once.

### Asking

The system prompt comes only from a button. The app offers it after an action that starts a wait: publishing a window, sending or accepting a challenge, or joining a Team.

```
Know when they answer
FootConnect can tell you when a Captain
accepts, a Pitch is booked, or a deadline
is close.

[ Turn on notifications ]
  Not now
```

- **Not now** hides the offer for 14 days. After the second one, it's only in Profile.
- It appears only at a quiet moment, never over a Promotion or "Where do you play?".
- **Profile → Notifications** shows on, off or refused, and the three switches. If the prompt was refused for good, **Open settings** opens the phone's settings.

### Opening one

A tap opens the same page as the card in the Inbox and marks it read, also when the app was closed. If the Player is signed out, the page opens after sign-in, and only for the account it was sent to.

## How it fits the code

### Data

| Change             | Detail                                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| New `PushDevice`   | Player, push address (unique), platform, last seen                                                                        |
| New `PushDelivery` | Notification, device, state (waiting, sent, failed, dropped), Expo's ticket, attempts. Unique per notification and device |
| `User`             | The three switches, on by default                                                                                         |

### Rules

- **Where:** a new nested folder, `modules/notifications/push/`. `processOutbox` writes the Inbox notification and its `PushDelivery` rows in one transaction. A separate loop in the worker sends the waiting rows.
- **No duplicates:** the unique pair means a retried event adds nothing. A crash between sending and saving can repeat one push, so each carries the notification's id as its `collapseId`.
- **No old news:** a push still waiting after 2 hours is dropped, as is one already read in the Inbox. Expo gets the same limit.
- **Receipts** are checked after 15 minutes, as Expo asks. `DeviceNotRegistered` deletes the device.
- **One account per phone:** registering moves the address to the account that's signed in. Signing out removes it. Ending sessions, as a password change does, removes all the account's devices; an app still signed in registers again when it next opens. A device not seen for 60 days is removed.
- **Deleting an account** removes devices, deliveries and switches explicitly, because the account's row stays (ADR 0008).
- **Switched on by configuration,** per platform, off by default. Local worlds use a stand-in that writes to the log.
- **A process with push off still writes the delivery rows** and leaves them alone. Local development can share the pilot's database, and its worker would otherwise swallow the pilot's pushes.
- **Reminders** are three new lifecycle jobs, rebuilt at startup like the others. Each re-reads the state before sending.

### Dashboard

- Three official plugins, `notification`, `single-instance` (registered first) and `autostart`, plus Tauri's tray. ADR 0004 gets a note: closing no longer means quitting.
- New requests come from the action queue, as now. Cancellations come from `GET /notifications`, which the Pitch Owner already receives and the dashboard never reads.
- **To measure early:** WebView2 may slow down timers in a hidden window. The 15-second refresh has to keep running there.
- The end-to-end suite must still open one window and leave none behind.

## What can and can't be checked now

|                                         | Now                                                                           | Later, in [21.6]                                       |
| --------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------ |
| Windows alerts and tray                 | Windows, with an installed build. In development they carry PowerShell's name |                                                        |
| The offer, the switches and the wording | Expo Go on the owner's iPhone                                                 |                                                        |
| Push on iPhone                          | Tests with a stand-in for Expo                                                | Needs our own build, so the Apple Developer membership |
| Push on Android                         | Tests with a stand-in for Expo                                                | Needs a Firebase project, a build and an Android phone |

Until [21.6], the offer never appears by itself, and Profile's row says "Coming soon", as the Google and Apple buttons do.

## Needed from the owner

- [ ] The Apple Developer membership (Spec 20 needs it too)
- [ ] A Firebase project for Android, and an Android phone for an hour
- [ ] An Expo access token for the pilot API
- [ ] Approval of a line in the privacy policy: notification texts pass through Expo, and Apple or Google

## Documents to update

`docs/design.md` (notifications, Profile, dashboard), `docs/architecture.md`, `docs/operations/pilot-api.md` (switching on), `docs/operations/desktop-install.md`, ADR 0004, a new ADR for Expo's push service, and the privacy policy in both languages.

## Slices

### [21.1] API: keep the score hidden, and deadline reminders

- [ ] No notification or event contains a score before the reader may see it. The integration test that expects one is corrected
- [ ] Each reminder is sent once, not after the action is done, and not when the time to answer is under 4 hours
- [ ] A worker that was down sends no reminder for a deadline that has passed

### [21.2] Dashboard: Windows alerts

- [ ] The three alerts appear with the window minimised or behind another one, and not when it's in front
- [ ] Requests already waiting at sign-in raise none, as today
- [ ] After 30 minutes minimised, a new request still alerts within a minute

### [21.3] Dashboard: tray, one instance, start with Windows

- [ ] Closing hides, Quit quits, and a second start opens the first window
- [ ] After 30 minutes hidden in the tray, a new request still alerts within a minute
- [ ] An update still installs and restarts from the tray

### [21.4] API: devices, delivery and switches

- [ ] A retried event, or two workers at once, sends one push per device
- [ ] After three hours down, no old push is sent
- [ ] Signing in as someone else on a phone stops the first account's pushes there
- [ ] With push off, rows are written and nothing is sent. The local world can't reach Expo

### [21.5] App: the offer, Profile → Notifications, and opening a push

- [ ] The system prompt never appears without a tap on **Turn on notifications**
- [ ] The app opens in Expo Go on both platforms, without the push library
- [ ] Every notification type opens the same page from a push as from the Inbox
- [ ] **On the owner's iPhone,** in the local world: the offer's look and timing, and Profile

### [21.6] Switch push on, checked on real phones (for a human)

- [ ] iPhone and Android: a push with the app open, in the background and closed
- [ ] Permission refused, then turned on in the phone's settings

Every slice also passes `pnpm typecheck && pnpm lint && pnpm test`, and the API integration tests or `pnpm gate:client` where it touches them.

## Release

Migrations only add tables and columns. Installed apps and dashboards keep working. [21.1], [21.2] and [21.3] are useful by themselves, before any phone can receive a push.
