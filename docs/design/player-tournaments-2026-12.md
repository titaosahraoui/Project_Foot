# Spec 27: Player tournaments

> **Status:** approved by the owner on 30 December 2026. Tracked in #361. Vocabulary: `GLOSSARY.md`. Built, in four slices: #379 to #382.
>
> It builds on Spec 26: [`tournaments-2026-12.md`](tournaments-2026-12.md). Every rule there applies here, except where this spec says otherwise.

## Why

In Spec 26 only a Pitch Owner can start a tournament. But a Captain often knows the Teams, and wants to gather them for a tournament of their own. What they don't have is a Pitch, or a way to hold one for 15 matches.

So a Player can host a tournament together with one Pitch Owner. The Player brings the Teams, the Pitch Owner brings the Pitch and keeps the score.

## Goals

- A Captain proposes a tournament from the app in under 3 minutes.
- No Team can enter before a Pitch Owner has agreed and the times are held.
- The Host's own Team can play, and no other Team has a reason to call it unfair.
- The Pitch Owner deals with one person and one amount.

## Non-goals

- A tournament without a Pitch Owner, or with several.
- Moving a tournament to another Pitch Owner.
- Negotiating in the app. The two can call each other.
- FootConnect collecting fees, paying the Pitch Owner or guaranteeing a prize.
- Letting Players sign in to the dashboard.

## What would make this a failure

- Teams enter a tournament that has nowhere to play.
- A Host collects Entry Fees and disappears, and the page never said who was collecting them.
- A Host helps their own Team through the draw, a score or a removal.
- A Pitch Owner holds 31 times for a Host who never answers.

## The words

In `GLOSSARY.md`: **Tournament Proposal**. **Host** already covers both a Pitch Owner and a Player.

"Partner" isn't a term. The Pitch Owner of a Player's tournament is **the tournament's Pitch Owner**.

## Approaches considered

| Approach                                                         | Trade-off                                                                                                |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **The Pitch Owner agrees before entries open (chosen)**          | A Host waits for an answer first, but every tournament on the page has its Pitch and its dates           |
| The Pitch Owner is optional, and each match is booked on its own | Nobody to ask, but Teams can enter a tournament with nowhere to play, and nobody neutral keeps the score |
| The Host only picks a Pitch                                      | Quick, but the Pitch Owner would receive 15 or 31 separate requests                                      |

## Rules

### Who can host

1. A Captain whose Team has at least one Verified Result.
2. One tournament at a time, counting a proposal that is waiting for an answer.
3. A Host who stops being Captain stays Host.

### Agreeing with a Pitch Owner

1. **The Player proposes** to one Pitch Owner, from one of their Pitches: name, Format, 8 or 16 places, first and last day, preferred evenings, and a message.
2. **The Pitch Owner answers** within 3 days, or the proposal expires. They decline with a reason, or make an offer: the whole schedule, built with the tool from Spec 26, and one Price for all the Pitch time. The Price starts as the total of the Game Option's Prices, and the Pitch Owner can change it.
3. **The Player confirms** within 48 hours, or the offer expires. They set the Entry Fee, the prize and when entries close, and the tournament opens.

The times are held from the moment the offer is sent. They're freed if it expires or is refused.

### Two separate amounts

| Amount     | Who pays whom                                         | Who marks it    | Where it counts                                    |
| ---------- | ----------------------------------------------------- | --------------- | -------------------------------------------------- |
| Entry Fees | Each Team pays the Host                               | The Host        | Nowhere else                                       |
| The Price  | The Host pays the Pitch Owner, whatever Teams entered | The Pitch Owner | The Tournaments line of the Pitch Owner's Insights |

The tournament page says who collects the Entry Fee, and that FootConnect doesn't handle or guarantee it: "Yacine B., a Player, collects the Entry Fee and gives the prize. FootConnect doesn't."

### Who does what

| The Host                       | The Pitch Owner                    |
| ------------------------------ | ---------------------------------- |
| Name, Entry Fee and prize      | The schedule, and moving a match   |
| Accepts or declines Teams      | Scores, shootouts and no-shows     |
| Removes a Team before the draw | Removes a Team after the draw      |
| Starts the draw                | Nothing in the draw                |
| Cancels before the draw        | Cancels at any time, with a reason |

1. The Host's Team can enter, and takes one of the places.
2. The Host's Team disputes a score like any other.
3. If the Pitch Owner cancels, the tournament ends. It doesn't move to another Pitch Owner.
4. If the Host deletes their account, the Pitch Owner takes over as Host. A proposal or an offer still waiting ends instead.
5. When nobody acts, the deadlines of Spec 26 apply: FootConnect makes the draw, or cancels with too few Teams, 12 hours after entries close.

## What people see

### The Player app

**Host a tournament,** from the Tournaments section in Play, for Captains who can. Others see why they can't yet.

```
Host a tournament

Name        [ Kouba Winter Cup          ]
Format      ( 5v5 ) ( 7v7 ) ( 11v11 )
Teams       ( 8 ) ( 16 )
Pitch       Hydra Arena A · Hydra          >
Between     [ 1 Mar ] and [ 14 Mar ]
Evenings    Mon  Tue  Wed  Thu  Fri  Sat  Sun
Message     [ optional                  ]

            [ Send to the Pitch Owner ]
```

- **The offer** shows every match time, the Price, and the Price divided by the number of places, to help set the Entry Fee. Then **Confirm and open entries**, or **Refuse**.
- **The tournament page** gets a Host's section: Teams waiting for an answer, fees to mark, the time left before entries close, and **Make the draw**. Before the draw it also has **Cancel the tournament**.
- **After the draw** the Host has nothing left to decide, and the page looks as it does for everyone.

### The dashboard

- **Requests** lists proposals next to Booking requests, each with the Host's name, their Team with its reliability, and the time left to answer. **Make an offer** opens the schedule step of Spec 26, filled in from the proposal. **Decline** asks for a reason.
- **Tournaments** marks the ones hosted by a Player, with the Host's name. It shows the Price and its payment, and the Entries without the buttons that belong to the Host.
- **Today,** **Schedule** and scores work as in Spec 26.

### Notifications

| When                                                 | Who is told                                    | Push group or alert     |
| ---------------------------------------------------- | ---------------------------------------------- | ----------------------- |
| A proposal arrives, or is about to expire            | The Pitch Owner, as for a Booking request      | Windows alert           |
| An offer arrives, or is about to expire              | The Host                                       | Challenges and Bookings |
| The proposal is declined or expires                  | The Host                                       | Challenges and Bookings |
| The Host confirms, refuses, or lets the offer expire | The Pitch Owner                                | Windows alert           |
| A Team asks to enter                                 | The Host                                       | Challenges and Bookings |
| Entries have closed: make the draw, or too few Teams | The Host                                       | Challenges and Bookings |
| The Pitch Owner takes over as Host                   | The Pitch Owner, and the Captains of the Teams | Challenges and Bookings |

The rest is as in Spec 26.

## How it fits the code

- **Data:** `Tournament` already has a Host and a Pitch Owner, which are now two people. It gains the states before it opens (proposed, offered, declined, expired), the proposal's days and message, the two deadlines, the Price, and its payment.
- **Holding the times:** the offer creates the `TournamentMatch` rows, so they hold the Pitch exactly as a published tournament does, under the same lock.
- **Authority:** one pure function says what a person can do with a tournament, from its state, its Host and its Pitch Owner. The API enforces it, and both apps use it to show buttons.
- **Deleting an account:** `users/account-deletion` hands a tournament over in its transaction, as it does matches. This extends ADR 0008.
- **Roles:** a Player still can't sign in to the dashboard, nor a Pitch Owner to the app (ADR 0002). Each has their own screens on the same API.
- **The worker** gets the 3 days and the 48 hours, with a reminder before each.
- **Local world:** a proposal waiting, an offer waiting, and a Player's tournament open for entries.

## Details filled in while writing

The interview didn't cover these. They follow the closest existing rule, and can be changed before the slice that builds them.

- The Entry Fee, prize and closing date are set when the Host confirms, because the Host needs the Price first.
- The offer can't change while the Host is deciding. To change it, the Pitch Owner withdraws it and sends another.
- The Host is reminded 12 hours before the offer expires, and the Pitch Owner 12 hours before the proposal does.
- The Price is owed even if the tournament starts short. If the tournament is cancelled, the Pitch Owner decides whether to waive it.
- The Host can remove a Team only before the draw. That frees the place and changes nothing else.

## Decisions for the owner

- [ ] The checks on paid entry, cash prizes and permits from Spec 26 matter more here, because a private person collects the money
- [ ] The Terms need a line saying that the Host, not FootConnect, owes the prize and any refund

## Documents to update

When it ships: `docs/design.md` (Roles and Authority, tournaments, deleting an account, both apps, notifications), `docs/architecture.md`, ADR 0008 (a note on hosted tournaments) and `apps/desktop/AGENTS.md`. The glossary comes with this spec.

## Slices

All of them need Spec 26 first.

### [27.1] API: proposal, offer and confirmation

- [x] A Captain without a Verified Result, or who already hosts one, is refused with the reason
- [x] The times are held from the offer, and freed when it's refused, withdrawn or expires
- [x] An offer and a Booking request for the same time, sent together, never both succeed
- [x] Confirming twice opens one tournament

### [27.2] API: who does what

- [x] Every action is tested for the Host, the Pitch Owner, another Captain and an Admin, in every state
- [x] A Host can't change a score, the schedule, or a Team after the draw
- [x] A Host who deletes their account leaves a tournament that can still be finished
- [x] The Price counts in the Pitch Owner's Insights, and Entry Fees don't

### [27.3] Dashboard: answer a proposal

- [x] An offer for 8 Teams can be made with the keyboard alone in under 5 minutes
- [x] The Pitch Owner sees whose tournament it is, and which buttons are the Host's

### [27.4] Mobile: propose and host

- [x] A Captain can propose in under 3 minutes
- [ ] The Host can answer Teams, mark fees and make the draw at the largest text size and with a screen reader. _Checked in a browser on a very narrow page, and by the name of each button. Still to check on a phone, with VoiceOver and TalkBack._
- [x] The page always says who collects the Entry Fee

Every slice also passes `pnpm typecheck && pnpm lint && pnpm test`, and the API integration tests or `pnpm gate:client` where it touches them. The dashboard is checked headless.

## Release

New columns on `Tournament`, no new table. The API goes out before the apps. An installed dashboard doesn't show proposals, so every venue needs the new version before the app offers **Host a tournament**.
