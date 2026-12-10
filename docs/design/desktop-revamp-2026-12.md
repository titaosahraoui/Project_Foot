# Desktop revamp: audit and design brief (Spec 14 proposal)

Status: **approved on 10 December 2026.** Spec issue #165, slices #166 to #171.

- Mockups: the "FootConnect desktop revamp" canvas (<https://claude.ai/artifact/8t5cyJAHgdgeRJ5T8B8L1W>, private until shared). It has four boards: Today, the logo, New Pitch, and sign in with the first password.
- Implementation plan: [`desktop-revamp-2026-12-plan.md`](desktop-revamp-2026-12-plan.md).

## What and why

The repository owner asked for a revamp of the desktop app's UI and UX in three areas: the logo, the main dashboard (Today) and the forms. The work should use shadcn components rather than hand-made ones.

The desktop app is a one-to-one port of the old web dashboard. ADR 0004 says the cutover was "not a redesign". The port works, but it shows the owner's day through loud chrome, developer wording and a single list. This brief lists the problems, sets a visual direction, designs the three areas and splits the work into six slices.

## Method

- **Code and docs read:**
  - every view and component in the three areas
  - `docs/design.md`, ADR 0004 and `GLOSSARY.md`
  - the seed world (`docs/seed-accounts.md`) and the shared schemas
  - the Booking outcome rules in the API
  - the end-to-end suite
- **Design references:** the shadcn registry for the installed style (`base-vega` on Base UI), and the UI/UX Pro Max rules for desktop dashboards, forms and accessibility.
- **Contrast:** measured for every text and surface pair the mockups use.
- **Mockups:** built on the canvas with seed names and real rules, for Thursday 10 December 2026 with Karim Haddad's three Pitches.
- **Not done:** screenshots of the current app, which need the API, Docker and the Rust toolchain. Each slice PR adds before and after screenshots, as spec #14 did.

## Numbered problems

1. **Hand-made parts where shadcn has a component.**
   - The sidebar, bottom bar, amenity toggles, error banners and status chips are built by hand.
   - Eight files style a native `<select>` by hand, and four of them define their own `SELECT_CLASS`.
   - Ten shadcn primitives are installed. The app restyles them with long class strings.
2. **Emoji as icons.** The navigation uses ⚡ 📋 📅 🏟️ 👥 ⚖️ 🛡️ and Today uses 🏟️ ⏱️ 📅 ⏳. They render differently across Windows versions and have no accessible name.
3. **A dead bottom bar.** The window's minimum width is 1024 px, above the `md` breakpoint (768 px), so the bottom bar and `getAdminBarItem` never show.
4. **Three logos for one product.**
   - Desktop and the website use a green-to-teal "FC" tile (#00E676 to #1DE9B6) that isn't the brand lime.
   - The mobile sign-in uses a football.
   - The installer icons are made from the mobile icon.
   - At 16 px the italic F and C merge.
5. **Today shows no numbers.** The owner can't see the day's Booking count, the next kick-off or the money due without reading every row.
6. **Today is one list across all Pitches.** Overlaps, gaps and closed hours don't show. With three Pitches the owner reads times instead of seeing the day.
7. **Motion that never stops.** The Needs Action strip has a pinging dot and pulsing deadlines.
8. **Colour carries the actions.** Lime, green and amber filled buttons sit side by side ("Review Request →", "Report Outcome →", "Submit Score →"), and the same colours mark statuses.
9. **Developer wording.**
   - Raw enum names: "STATUS: [PENDING OWNER CONFIRMATION]", "NO_SHOW (Did not attend without notice)".
   - "LIVE SYSTEM: OK · DB ✓ · REDIS ✓" on the sign-in screen.
   - ALL-CAPS mono labels, and arrows in button text.
10. **The Booking modal covers Today** and stacks up to ten sections. The owner loses the board while deciding.
11. **The outcome form offers four outcomes for every Booking.** The API accepts only Played or No-show for a played match, and a fixed pair for each kind of cancellation (`reportBookingOutcome` in `apps/api/src/modules/bookings/bookings.service.ts`). Any other choice fails with a 422 after submitting.
12. **Forms show one error at a time,** in a banner above the form rather than next to the field (`FormResult.error`). Every label ends in `*`.
13. **Typed coordinates with a fake default.** New Pitch prefills latitude 36.7538 and longitude 3.0588, the centre of Algiers. A Pitch created without editing them is in the wrong place for matchmaking.
14. **Defaults the owner didn't choose.** New Pitch starts with three amenities ticked and a 7v7 Game Option at 4,000 DZD.
15. **No path from a new Pitch to its Operating Hours.** A new Pitch has none, and without them Slot inventory is empty (`apps/api/src/modules/pitches/inventory.ts:88-91`), so Players can't book it. Nothing tells the owner.
16. **No unsaved-changes guard** on New Pitch.
17. **The forced password step asks for the temporary password again**, though the owner typed it a moment earlier.
18. **The header repeats three things the owner never acts on:** the "Africa/Algiers (UTC+1)" chip, "Signed in as …" and Sign Out.

## Direction

Keep Stadium at Night, with restraint.

- **Surfaces come from tokens.** The frame is `surfacePanel` (#151916, already `--sidebar`), the page is `bgBase` and cards are `surfaceContainerLow`. No new colour token is needed.
- **Lime has one main job per screen: the primary action.** It also marks the current time, the active navigation icon, focus rings and links.
- **Type:**
  - Inter for everything the owner reads or types.
  - Barlow Condensed only for the page title and the wordmark.
  - `tabular-nums` for times and money.
  - JetBrains Mono only for values the owner copies, such as a temporary password.
- **Copy:** sentence case, glossary terms and plain verbs ("Answer the request", "Report the outcome"). No ALL CAPS, arrows, emoji or raw enum names.
- **Status is a word plus a shape or an icon, never colour alone:**
  - Waiting for your answer: amber.
  - Confirmed: green.
  - Playing now: lime border.
  - Played: muted.
  - Cancelled: muted.
- **Motion:** transitions of 120 to 200 ms from the `motion` tokens. Nothing loops, and `prefers-reduced-motion` turns transitions off.

| Text              | On             | Contrast |
| ----------------- | -------------- | -------- |
| Muted #8E9379     | card #191C1A   | 5.5:1    |
| Muted #8E9379     | raised #272B29 | 4.6:1    |
| Muted #8E9379     | page #0A0F0A   | 6.2:1    |
| Secondary #C4C9AC | raised #272B29 | 8.4:1    |
| Alert #FF5449     | card #191C1A   | 5.4:1    |
| Lime #C3F400      | raised #272B29 | 11:1     |

Every pair passes WCAG AA for body text.

## Logo: the kick-off mark

The mark shows the halfway line and centre circle of a pitch, with the ball on the centre spot, where every match starts. It is one flat lime tile, drawn on a 64-unit grid:

```svg
<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
  <rect width="64" height="64" rx="16" fill="#C3F400"/>
  <path d="M32 0v13.5M32 50.5V64" stroke="#0A0F0A" stroke-width="7"/>
  <circle cx="32" cy="32" r="15" fill="none" stroke="#0A0F0A" stroke-width="7"/>
  <circle cx="32" cy="32" r="5.5" fill="#0A0F0A"/>
</svg>
```

- **Why this mark:**
  - It reads at 16 px and in one colour.
  - It has no letters, so it works in French and Arabic.
  - It uses the brand lime instead of a gradient.
- **Variants:**
  - Lime tile: the default.
  - Ink tile with lime lines: for light backgrounds.
  - Lines only: for one-colour use, such as the Android monochrome icon.
- **Lockup:** the mark plus "FootConnect" in Barlow Condensed 700, all in one colour. The lime "Foot" goes.
- **Rules:**
  - No gradients or glows.
  - No lime tile on white.
  - No stretching.
  - Clear space is half the tile, or 8 px in app chrome.
- **Rollout:** every place the product shows a mark.
  - Desktop: the sidebar and the installer icons.
  - Website: the favicon, navigation, footer, preloader and share images.
  - Mobile: the sign-in screen, app icon, adaptive icon and splash.
- **Alternative (B):** keep the "FC" monogram, redrawn flat in lime without italics. It keeps recognition, but it stays an initialism and a weak 16 px icon. The canvas shows A.

## App shell

- **Sidebar:** shadcn `Sidebar` with `variant="inset"` and `collapsible="icon"`.
  - Header: the lockup.
  - Main group: Today, Requests (with a count badge), Schedule and Pitches, with lucide icons.
  - Admin group, for Admins only: Pitch Owners and Disputes.
  - Footer: the update card when an update is ready, then the account menu (`DropdownMenu`) with name, email and Role, Change password, and Sign out.
- **Page header,** inside the inset panel:
  - The h1.
  - A context line: today's date, or a breadcrumb on a detail page.
  - A Search button showing `Ctrl K`.
  - The Algiers clock, for example "18:40 in Algiers". It replaces the time zone chip and gives the same information in a form the owner can use.
- **Command palette (`Ctrl K`):** go to any page, open a Pitch by name, or create a Pitch.
- **Toasts** (Sonner, bottom right) confirm finished commands, with Undo where the command can be undone.
- **Removed:**
  - The bottom bar.
  - "Signed in as" and Sign Out on every page.
  - The Admin Center bar and its section tabs. The sidebar's Admin group replaces them.

## Today

At the default window of 1280 × 800, top to bottom:

1. **Four numbers:**
   - Bookings today: confirmed and waiting.
   - Next kick-off: the time and the Pitch.
   - Paid at the venue: paid against expected, with a meter.
   - Needs your action: the count and the first deadline.
2. **Pitch board:**
   - One lane per Pitch, with a time gutter.
   - Shading outside today's Operating Hours.
   - One block per Blocking Booking: a button showing the time, both Teams and a status line.
   - A lime line at the current time.
   - A Board / List toggle. The list is a table of the same Bookings (time, match, Pitch, payment, status), for keyboard and screen reader users and for owners with many Pitches.
3. **Needs your action panel,** to the right of the board:
   - Requests to answer, outcomes to report and scores to submit, by deadline, each with one verb.
   - A request or an outcome opens the Booking panel on that Booking.
   - A score opens the match page, as it does today.

**Definitions:**

- **Bookings today:** Bookings that start today in Algiers and are `PENDING_OWNER_CONFIRMATION` or `CONFIRMED`.
- **Next kick-off:** the earliest `CONFIRMED` Booking that starts after now. Otherwise the tile reads "No more kick-offs today".
- **Paid at the venue:** the sum of `PAID_AT_VENUE` prices over today's `CONFIRMED` Bookings, out of the sum of every `CONFIRMED` price that isn't `WAIVED`.
- **Needs your action:** the action queue's owner items (`OWNER_CONFIRMATION`, `OWNER_REPORT`, `OWNER_SCORE`).
- **Deadlines** always come from the API (`ownerResponseDeadline`, and the queue's `deadline`), never from a rule in the app. The owner response deadline is still an open decision (Vault, Open Decisions 7), and this keeps Today independent of it.

**States:**

- Loading: skeletons shaped like the numbers and the board.
- Error: an inline error with Retry for each area.
- No Pitches yet: an empty state with "Create your first Pitch".
- No Bookings today: the lanes with their hours, and one line, "No Bookings today".

## Booking panel

The Booking detail moves from a centred dialog to a shadcn `Sheet` on the right, 440 px wide, so the board stays in view. It is still the one shared detail view of `docs/design.md`: Today, Requests and Schedule all open it.

The panel shows these sections, top to bottom, when they apply:

1. **Header:** the status badge, both Teams as the title ("Kouba Stars v Cheraga United"), the day and time, the Pitch, the Game Option and the price.
2. **Deadline, for a request:** "Answer by 19:00, in 20 minutes. If you don't answer, the request expires and the Organizer can book again."
3. **Teams:** both Teams with their reliability or New, and the counts behind it. The Organizer's Team is marked.
4. **Challenge check:** one line when everything matches, or the mismatches (Format, time window, area).
5. **Payment, once confirmed:** a three-way toggle (Not paid yet, Paid, Waived), with a toast and Undo.
6. **Outcome, once due.** The panel offers only what the API accepts:
   - after a played match: Played or No-show for each Team
   - after an owner cancellation: one confirmation that excludes both Teams
   - after a late Team cancellation: one confirmation, with the responsible Team cancelled late and the other Team played
7. **Score, once due:** the existing `ScoreStepper` for each Team.
8. **Decline or cancel:** a confirmation inside the panel. A reason is required, as `docs/design.md` asks for both ("decline-with-reason", cancel "with a reason"). It takes up to 280 characters and shows a counter.

The footer actions depend on the state. A request has Decline and Confirm Booking, and a future confirmed Booking has Cancel Booking. The header's close button and Esc close the panel, except while a command runs.

## Forms

Every form follows one pattern built from shadcn `Field` components:

- **Structure:** `FieldSet` and `FieldLegend` split a form into short sections. Each field has a `FieldLabel`, an optional `FieldDescription` that says what the value does, and a `FieldError` under it.
- **Labels:** sentence case. Optional fields say "Optional" and required fields have no mark.
- **Errors:**
  - They appear after the first submit, then update as the owner types.
  - With two or more, an error summary at the top lists them as links to the fields and takes focus. With one, focus moves to the field.
  - Fields get `aria-invalid` and `aria-describedby`.
- **Validation:** one pure function per form returns every field problem in field order: `{ ok: true, input } | { ok: false, problems: { field, message }[] }`. The word is "problems" so it doesn't clash with shadcn's `FieldError` component. It extends the current `build*Input` helpers instead of adding a form library, because:
  - the forms are small
  - the helpers already hold the rules and their tests
  - the codebase keeps one pattern
- **Selects stay native** (`NativeSelect`). They keep native keyboard and type-ahead, need no portal, and keep Playwright's `selectOption` working.

**Sign in:**

- Email, and Password with Show / Hide.
- Inline errors.
- The wrong-app error as an alert titled "This is a Player account", with the API's message.
- A note that the Admin issues new temporary passwords.
- The server status in words: "Server online" or "Server unreachable".

**Choose a new password:**

- The temporary password typed at sign-in stays in memory for this one step, so the owner types only the new password, twice.
- If the app restarted in between, a "Temporary password" field appears.
- Two rules tick as the owner types: at least 8 characters, and not the temporary password.
- The same screen serves a voluntary change from the account menu, with a "Current password" field.

**New Pitch** has four sections:

1. **About the Pitch:** name, ground, description (optional, with a counter), and what's on site (checkboxes, none ticked).
2. **Where it is:**
   - Street address, and city (default Algiers).
   - Map position: one field that takes the two numbers Google Maps copies ("36.7538, 3.0588"), with help on how to copy them. The latitude and longitude it read show under it.
   - No default position.
3. **Game Options:**
   - Rows of Format, length and price in whole DZD, which the owner can add and remove.
   - A line naming the Formats the Pitch will host.
   - A repeated Format and length is an error before submitting, because the API refuses it with a 409.
4. **Booking rules:** Buffer and Lead Time in words ("None", "2 hours before").

Around the sections:

- On the right, a preview shows how Players see the Pitch.
- The footer says Operating Hours come next.
- Cancel asks before discarding a changed form.
- Create Pitch opens the new Pitch's Operating Hours tab, with a toast saying Players can book once its hours are set.

The Pitch page's Details and Booking settings tabs use the same fields. The remaining forms take the same pattern in their own slice: the Game Options editor, Operating Hours and Closures, Create Pitch Owner, and dispute reasons.

## shadcn components to add

Run the CLI from `apps/desktop`. Never edit the generated files.

| Component                                                 | Used for                           | Slice |
| --------------------------------------------------------- | ---------------------------------- | ----- |
| sidebar (also adds sheet, tooltip, skeleton, separator)   | App shell                          | 14.2  |
| dropdown-menu, avatar                                     | Account menu                       | 14.2  |
| breadcrumb                                                | Page header on detail pages        | 14.2  |
| command, kbd                                              | Command palette                    | 14.2  |
| sonner                                                    | Toasts                             | 14.2  |
| toggle-group                                              | Payment, outcome, Board / List     | 14.3  |
| table, empty                                              | Today's list, empty states         | 14.4  |
| field, input-group, native-select, checkbox, alert-dialog | Forms and the discard confirmation | 14.5  |

## Accessibility

- **Contrast:** AA for all text (table above), and a lime focus ring on every control.
- **Keyboard:**
  - Every block, row and action is a button or a link.
  - Esc closes the panel and `Ctrl K` opens the palette.
  - The board has a list equivalent.
- **Status and numbers:** status never relies on colour alone, and times and money use tabular figures.
- **Form errors:** announced and linked. Inputs keep their labels, and no field relies on a placeholder.
- **Motion:** nothing loops, and `prefers-reduced-motion` turns transitions off.
- **Targets:** buttons are at least 32 px high in dense areas and 36 px elsewhere.

## Copy and the end-to-end suite

The e2e suite selects by role and visible text, so each slice updates `apps/desktop/e2e/*.e2e.ts` in the same PR. Role names match case-insensitively, so moving to sentence case alone breaks little.

These changes break tests:

- The time zone chip and "Signed in as" (shell, session and admin tests).
- Sign Out moving into the account menu.
- The Admin Center bar.
- The Needs Action strip and the timeline (Today test).
- Field labels (pitches, admin and session tests).
- The "LIVE SYSTEM" line (shell test).

The plan names each change.

## Contradictions with current documents

- **ADR 0004** says the cutover was "not a redesign". That statement limited the port. This is a new spec built on it, and the ADR's decision (a Tauri desktop app) doesn't change.
- **`docs/design.md`, Pitch Owner dashboard, item 1:** "one timeline of today's Bookings across all the owner's Pitches. A 'needs action' strip at the top". This brief replaces it with:
  - a board with one lane per Pitch, plus a list view
  - a side panel for actions, with its count at the top

  Slice 14.4 updates `design.md`.

- **`apps/desktop/AGENTS.md`** says:
  - "the bottom bar below `md` is kept"
  - owner pages "start with `<PageHeader title=…>` (time zone chip, who is signed in, Sign Out)"
  - the Tauri icons come "from `apps/mobile/assets/icon.png`"

  Slices 14.1 and 14.2 update these lines.

- **Localization** stays out of scope: it is a non-goal in `design.md` and still open in the Vault (Open Decisions 3). The logo has no letters and the copy is short, so either answer stays cheap.

## Slices

| Slice | What                                                                           | Depends on                     |
| ----- | ------------------------------------------------------------------------------ | ------------------------------ |
| 14.1  | Kick-off mark in every app, plus installer and store icons                     | none                           |
| 14.2  | Shell: sidebar, page header, account menu, palette and toasts                  | none (after 14.1 for the mark) |
| 14.3  | Booking panel in Today, Requests and Schedule                                  | 14.2                           |
| 14.4  | Today: numbers, pitch board, list and action panel                             | 14.3                           |
| 14.5  | Form pattern; sign in, password, New Pitch, Pitch details and booking settings | 14.2                           |
| 14.6  | The same pattern for the remaining forms                                       | 14.5                           |

## Decisions (approved 10 December 2026)

1. Logo A, the kick-off mark. B, the flat FC monogram, is not used.
2. Brand source files live in `packages/ui/brand/`: the SVG masters, plus a README saying which app file comes from which. Until now, the structure in `CLAUDE.md` described `packages/ui` as design tokens only.
3. The temporary password is kept in memory for the forced password step. It is never stored on disk.
4. Today's board and action panel replace the single timeline of `docs/design.md`.

## Out of scope

- Restyling the bodies of Requests, Schedule, the Pitches list, the Pitch page's other tabs, the match page and the Admin pages, beyond what the shell and the forms give them. A later spec can bring this language there.
- Light mode, localization and new API endpoints. Today uses existing endpoints only.
- Closures on the Today board. The Schedule shows them.
