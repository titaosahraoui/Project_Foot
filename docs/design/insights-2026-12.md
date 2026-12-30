# Spec 25: Insights for Pitch Owners

> **Status:** approved by the owner on 28 December 2026. Tracked in #315. Needs Spec 23. Vocabulary: `GLOSSARY.md`.
>
> **Built** in slices #334 to #336. This is the spec as it was approved; `docs/design.md` has the current rules.

## Why

Today shows one day. A Pitch Owner can't see what a month brought in, who still hasn't paid, or which hours stay empty. For that they go back to paper, and FootConnect can't show that it brings them customers.

## Goals

- In under a minute, an owner knows what they earned, what they're owed and when their Pitches are empty.
- Every number can be explained, and opens the Bookings behind it where that helps.
- An owner sees how much business came through FootConnect.

## Non-goals

- Changing prices by the hour. Dynamic pricing is a non-goal in `docs/design.md`.
- Invoices, taxes, expenses or profit.
- Forecasts, advice written by the system, or comparison with other venues.
- Ranking Teams or customers.
- Scheduled reports by email.
- Numbers for Admins about the whole pilot.

## What would make this a failure

- A total differs from what the owner counts by hand on Schedule.
- An owner changes their hours and last month's figures change without a word.
- The current month looks bad because its remaining days are counted as empty.
- The page works only for someone who can read charts or tell colours apart.

## Why it waits for Spec 23

Without Direct Bookings, a venue that is full by phone would look empty here. The page would be wrong for exactly the owners we want to convince.

## Approaches considered

| Approach                                            | Trade-off                                                                                         |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **Worked out from the Bookings each time (chosen)** | Always agrees with Schedule and has nothing to repair. Fast enough for one owner and three months |
| Daily totals saved by a job                         | Faster for years of data, but a late payment or correction would have to fix the past             |
| Only an export to Excel                             | Least work, but owners would have to build their own page                                         |

## The numbers

Everything uses Algiers days, and a Booking belongs to the day it starts.

**What counts:** a confirmed Booking, and a Direct Booking that wasn't cancelled. Pending, declined, expired and cancelled ones don't count for money or occupancy.

| Number             | Meaning                                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------------- |
| **Taken**          | Prices marked Paid at venue                                                                                   |
| **Unpaid**         | Prices still Unpaid, once the time has ended. A customer who didn't come stays here until the owner waives it |
| **Waived**         | Prices waived. Shown under Taken, not as a loss                                                               |
| **Still to come**  | Prices of Bookings in the period that haven't ended and aren't waived or already paid                         |
| **Bookings**       | How many, split into **FootConnect** and **Direct**                                                           |
| **Occupancy**      | Booked time ÷ open time                                                                                       |
| **Requests**       | Received, confirmed, declined, expired without an answer, and cancelled by the Team before an answer          |
| **Time to answer** | The median from request to confirm or decline                                                                 |

**Occupancy**

- Open time is Operating Hours minus Closures. Booked time is the part inside it. Time booked twice, after a customer didn't come, counts once.
- Only time that has passed counts, so the current month isn't dragged down by days to come.
- The Buffer isn't booked time. A Pitch with a Buffer can't reach 100%, and the page says so when one is set.
- Changing Operating Hours replaces the old ones, so past figures use today's hours. The page says "Based on your current Operating Hours".
- With no open time, it shows a dash, not 0%.

**Requests that expired** show the value of the Bookings asked for: "3 requests expired, worth 13 000 DZD". It's the most useful number here, because the owner can act on it.

**Compared with before:** Taken, Bookings and Occupancy show the change from the previous period, over the same number of days. On 12 January, "This month" is compared with 1 to 12 December. With nothing to compare, nothing is shown.

## What the Pitch Owner sees

**Insights,** a fifth item in the sidebar, after Pitches

```
Insights    [ This month ▾ ] [ All Pitches ▾ ]   [ Export ]

Taken           Unpaid         Occupancy     Bookings
184 000 DZD     12 000 DZD     46%           52
+8%             3 Bookings     +5 points     31 FootConnect
Waived 4 000    See them                     21 Direct

Still to come this month: 61 000 DZD

When your Pitches are full
        Sun  Mon  Tue  Wed  Thu  Fri  Sat
16:00    10    5   10   15   30   60   55   %
18:00    40   35   45   50   70   80   75
20:00    85   80   90   85   95   90   90
22:00    50   45   55   60   80   70   65

Requests                Unpaid
38 received             Sat 20:00  Karim        4 000
33 confirmed            Thu 18:00  Atlas v Kouba 4 000
 2 declined             Mon 21:00  Walid        4 000
 3 expired, 13 000 DZD
Answered in 41 min
```

- **Periods:** This week (Sunday to Saturday, like Schedule), This month, Last month, Last 3 months. The choice and the Pitch stay in the address, so going back keeps them.
- **When your Pitches are full:** one cell for each weekday and hour. It always shows its percentage, so the shade is extra help. Hours that are never open are blank. A cell says "Tuesdays 20:00, 90%, 9 of 10 hours".
- **Unpaid** opens the same side panel as Today, so the owner marks the payment there. The totals follow at once.
- **Empty:** a new owner sees what will appear, with a link to add a Pitch or a booking.
- Numbers show for Pitches that are switched off if they had Bookings in the period.

**Export** saves one CSV with a line for each Booking in the period: date, time, Pitch, Format, source, Teams or customer, price, payment and state. It uses semicolons and is marked as UTF-8, so Excel with French settings opens it with accents and columns right. Its totals match the page. A customer whose details were erased has an empty name.

A name that starts with `=`, `+`, `-` or `@` is written so that Excel shows it as text and doesn't run it. Players choose their Team's name, so this matters.

## How it fits the code

- **API:** `GET /bookings/owner/insights`, with a start day, an end day and an optional Pitch. At most 100 days, only the owner's Pitches, and nothing is stored.
- **Where:** a nested folder, `modules/bookings/insights/`. The rules are pure functions with unit tests. Operating Hours and Closures come from `pitches.service`.
- **Export** reads the same rows through a second endpoint, `GET /bookings/owner/insights/bookings`, page by page, and the dashboard writes the file. Both use one rule for what counts.
- **Contracts:** a new `packages/shared/src/insights.ts`. Money is in whole minor units with its currency.
- **Dashboard:** `InsightsView`, `components/insights/`, and a table for the weekday grid, so it needs no chart library. Saving the file uses Tauri's official dialog and file plugins, limited to the place the owner chooses.
- **Local world:** three months of history for one owner, with quiet and busy hours, unpaid and waived Bookings, expired requests and a Buffer.

## Decision for the owner

- [ ] The export contains customers' names but not their phone numbers. The file leaves FootConnect, and nothing erases it later

## Documents to update

`docs/design.md` (the dashboard and its goals), `docs/architecture.md`, `apps/desktop/AGENTS.md` (navigation), and the marketing site's Pitch Owner page once it has shipped.

## Slices

### [25.1] API: the numbers

- [ ] Unit tests cover each number above, with: a Booking across midnight, a Closure over part of an hour, two windows in one day, a Pitch without hours, a time booked twice and a Booking outside Operating Hours
- [ ] An owner can't read another owner's numbers, also by asking for their Pitch
- [ ] With 3 months of local data, the answer takes under 500 ms

### [25.2] Dashboard: the Insights page

- [ ] The totals equal what Schedule shows for the same days
- [ ] The grid can be read by keyboard and screen reader, and without colour
- [ ] Each area fails and retries by itself, as on Today

### [25.3] Dashboard: unpaid Bookings and export

- [ ] Marking one as paid updates the list and the totals
- [ ] The file opens in Excel with French settings, with accents and columns right, and its totals match the page
- [ ] A Team named `=1+1` shows as text

Every slice also passes `pnpm typecheck && pnpm lint && pnpm test`, and the API integration tests or `pnpm gate:client` where it touches them. The dashboard is checked headless.

## Release

No migration. Nothing changes for Players or for installed dashboards.
