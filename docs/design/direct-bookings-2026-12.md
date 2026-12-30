# Spec 23: Phone and weekly bookings

> **Status:** approved by the owner on 28 December 2026. Tracked in #313. Vocabulary: `GLOSSARY.md`.
>
> **Built** in slices #326 to #329. This is the spec as it was approved; `docs/design.md` has the current rules.

## Why

A Pitch Owner still takes customers by phone and at the gate, and may keep regular groups every week. FootConnect can't record them, because every Booking comes from a challenge between two Teams.

So the owner keeps a second calendar. If they forget to add a Closure, Players see a Slot that is already taken, request it and get declined. A Closure can hide the time, but it has no customer, price or payment.

## Goals

- The dashboard is the only calendar a Pitch Owner needs.
- Adding a phone customer takes under 20 seconds.
- A group that plays every week is entered once.
- Players never see a Slot that a phone customer has.

## Non-goals

- Players booking a Pitch without a challenge. That's a separate decision.
- A customer list, customer accounts, invoices or messages to customers.
- Deposits or online payment.
- Matches, scores, Elo or reliability for these customers.
- Discounts for regulars. The owner types the price.

## What would make this a failure

- Two groups arrive for the same Pitch at the same time.
- A weekly group silently loses a date because something else was there.
- A phone customer counts in a Team's reliability or shows up in the Player app.
- Entering a customer is slower than writing it on paper.

## The words

For `GLOSSARY.md`:

**Direct Booking**: Time on a Pitch that a Pitch Owner gives to a customer outside FootConnect, by phone or at the venue. It has no Teams, no match and no result.
_Avoid_: Manual booking, walk-in, private booking, Closure (which takes a Pitch out of service)

**Weekly Booking**: A set of Direct Bookings for one customer, on the same Pitch, weekday and time, until an end date.
_Avoid_: Subscription, recurring slot, series

**Customer**: The name, and phone number if given, on a Direct Booking. Not an account.

"Blocking Booking" and "Slot" are extended: a Direct Booking also occupies its time, including the Buffer.

## Approaches considered

| Approach                                                 | Trade-off                                                                                                                |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **A separate record that blocks the same time (chosen)** | Everything about Bookings keeps its Teams and its challenge. Two tables must not overlap, which needs one shared lock    |
| A Booking without a challenge or Teams                   | One table and one database rule, but matches, outcomes, reliability, the action queue and both apps all assume two Teams |
| A Closure with a name and a price                        | Quick, but a Closure means "out of service", and it would make every report wrong                                        |

## Rules

### A Direct Booking

1. It has a Pitch, a start, a Duration, a Price and a Customer's name. A phone number, a Format and a note are optional.
2. Choosing a Game Option fills in the Format, Duration and Price. The owner can change the Price, or type everything.
3. It starts on the half-hour and lasts 30 to 180 minutes in steps of 30, like a Game Option.
4. It can start any time from today on. Lead Time doesn't apply, because the owner is the one confirming. Today includes earlier hours, to record a group that has already played.
5. It can't overlap a Blocking Booking, another Direct Booking or a Closure. The message says which, and offers to open it. A request still waiting must be declined first.
6. It can sit outside Operating Hours or inside the Buffer. The owner is warned and decides.
7. Payment uses the same three states: Unpaid, Paid at venue, Waived.
8. It's **booked**, **cancelled** or **didn't come**. The last two free the time at once, so it can be given to someone else.

### A Weekly Booking

1. It needs an end date, at most 26 weeks ahead, and creates all its Direct Bookings at once. A rule with no end would let a Player take a date that hasn't been created yet.
2. Before saving, the owner sees every date. Dates that clash are listed with the reason and left out only when the owner agrees.
3. Changing the customer, price or note applies to this date, or to this and the following ones. Paid dates keep their price.
4. Moving to another time applies to one date. To move the whole group, stop it and create a new one.
5. **Stop** cancels the coming dates that aren't paid. Past ones stay.
6. When three dates or fewer are left, Today says "Tuesday 20:00, Karim: 2 dates left" with **Extend**, which goes through the same check.

### Customer details

- Only the Pitch Owner sees them. They're never in logs, notifications or the Player app.
- The name and phone number are erased 12 months after the Direct Booking ends. The time, price and payment stay, for Insights.

## What the Pitch Owner sees

**New booking,** from a button on Today and Schedule, a click on a free part of the board, or Ctrl+K

```
New booking                              ✕

Pitch      [ Hydra Arena A        ▾ ]
When       [ Tue 29 Dec ] [ 20:00 ▾ ]
Game       ( 5v5 · 60 min · 4 000 DZD )
           ( 7v7 · 90 min · 7 000 DZD )
           ( Other )
Customer   [ Karim                  ]
Phone      [ 05 …            optional ]
Price      [ 4 000 ] DZD

[ ] Repeat every Tuesday until [ 22 Jun ]
    26 dates · 1 clash: 23 Mar, Closure

              [ Cancel ] [ Add booking ]
```

- A click on the board fills in the Pitch and the time.
- On **Today** and **Schedule**, a Direct Booking has its own look, the customer's name and the word "Direct", never colour alone. Weekly ones carry a repeat icon.
- Opening one shows the same kind of side panel as a Booking, with payment, **Didn't come**, change and cancel. It has no Teams, outcome or score.
- Today's numbers count Direct Bookings in Bookings today, the next kick-off and Paid at the venue.
- Adding a Closure over a Direct Booking lists it, as it does for Bookings today.

Players see nothing new: the Slot isn't offered.

## How it fits the code

### Data

| Change              | Detail                                                                                                                                       |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| New `DirectBooking` | Pitch, start, end, price, currency, Format, Game Option, customer name and phone (both can be emptied), note, state, payment, Weekly Booking |
| New `WeeklyBooking` | Pitch, weekday, time, Duration, end date, when it was stopped                                                                                |

Prices are whole minor units with a currency, and the Game Option's values are copied, as on a Booking.

### No double bookings

- `direct_bookings` gets the same kind of exclusion constraint as `bookings`, for booked rows only. PostgreSQL can't apply one constraint across two tables.
- So requesting a Booking and adding a Direct Booking both lock the Pitch's row first (`FOR NO KEY UPDATE`), inside their transaction, then check the other table. This holds because `withTransaction` uses PostgreSQL's default isolation, where a statement after the lock sees what the other transaction saved.
- A Closure takes the same lock, so a Direct Booking can't be added in the moment a Closure is.
- This is a new ADR: the database alone no longer guarantees it across both tables.

### Modules

- A nested folder, `modules/bookings/direct-bookings/`, re-exported by `bookings.service.ts`.
- `getBlockingBookingRangesForPitch` and `getBlockingBookingRangesForPitches` include Direct Bookings. Slots and the Booking check read from there, so both follow without their own change.
- New endpoints for the owner only. `GET /bookings/owner` stays as it is, so nothing receives a Booking without Teams.
- Creating, extending and stopping take an idempotency key.
- The worker erases old customer details once a day. It's safe to repeat.

## Decisions for the owner

- [x] **12 months** before a customer's name and phone are erased
- [ ] The privacy policy needs a line about customers' details. Whether Algerian law asks for more hasn't been checked, and needs someone qualified before the first real customer is entered

## Documents to update

`GLOSSARY.md`, `docs/design.md` (Pitch inventory, Booking, the dashboard, and the note that Direct Bookings aren't a CRM), `docs/architecture.md`, `CLAUDE.md` and `AGENTS.md` if the module list changes, and a new ADR.

## Slices

### [23.1] API: Direct Bookings

- [ ] A Booking request and a Direct Booking for the same time, sent together, never both succeed. The test runs them many times in parallel
- [ ] The Slot disappears when a Direct Booking is added, with its Buffer, and returns when it's cancelled or the customer didn't come
- [ ] Another Pitch Owner, a Player or an Admin can't read or change one
- [ ] Team reliability, matches and Elo don't change
- [ ] Details older than 12 months are erased, and the money stays

### [23.2] API: Weekly Bookings

- [ ] The check before saving lists the same clashes that saving finds. If a new one appeared in between, nothing is saved and the list comes back
- [ ] Changing "this and the following" leaves earlier and paid dates alone
- [ ] A repeated request creates one Weekly Booking

### [23.3] Dashboard: add and manage a Direct Booking

- [ ] From a click on the board, a phone customer can be added with the keyboard alone
- [ ] Each kind of clash says what is there and offers the way out
- [ ] Today, its list view, Schedule and the day's numbers include Direct Bookings

### [23.4] Dashboard: Weekly Bookings

- [ ] Every date and clash is visible before saving
- [ ] Today warns at three dates left, and Extend works from there

Every slice also passes `pnpm typecheck && pnpm lint && pnpm test`, and the API integration tests or `pnpm gate:client` where it touches them. The dashboard is checked headless.

## Release

Two new tables. Installed apps keep working. An older dashboard doesn't show Direct Bookings but can't book over them, so every venue should be updated before its owner starts using them.
