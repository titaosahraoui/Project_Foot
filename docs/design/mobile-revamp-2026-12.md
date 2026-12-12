# Mobile revamp: audit and design brief (Spec 15 proposal)

Status: **approved on 12 December 2026.** Spec issue #179, slices #180 to #186. The challenge expiry bug is #178.

- Mockups: the "FootConnect mobile revamp" canvas (<https://claude.ai/artifact/StWkrLL1qVtSZW43XJZCVv>, private until shared). It has seven boards: Home, Play, the Booking flow, the match page, and Sign in and Register, all five clickable; the kit; and today's app with the problems below numbered on its screens.
- Screenshots of today's app: [`mobile-revamp-2026-12/audit/`](mobile-revamp-2026-12/audit/), 390 px wide on Expo web, most of them full-page captures.
- Implementation plan: [`mobile-revamp-2026-12-plan.md`](mobile-revamp-2026-12-plan.md).

## What and why

The repository owner asked for the Spec 14 process to be repeated for the mobile app. The goal is a better UI and UX for Players, using the new style, the kick-off mark and lucide icons. The owner also asked whether the app can use a shadcn-style component kit, as the desktop does.

Spec 14 gave the dashboard a calm language. The mobile app still speaks the older one: lime gradients, glows, ALL CAPS and up to eight lime buttons on one screen. It also doesn't tell a Captain what to do next. On the seed day, Yacine Belkacem has a score to submit and a Pitch to book, and Home shows neither.

This brief answers the component question, lists the problems with screenshots, sets the direction, designs the main screens and splits the work into seven slices.

## Method

- **Code and docs read:**
  - every screen and component in `apps/mobile`
  - `docs/design.md`, `GLOSSARY.md` and ADRs 0002 to 0004
  - the earlier mobile audit (`docs/design/mobile-audit-2026-11.md`) and the Vault walkthrough findings
  - the shared schemas the screens use, and the API rules behind four of the problems
- **Screenshots:**
  - every main screen at 390 × 844 on Expo web, signed in as captain.a (Yacine Belkacem) and captain.b (Mehdi Boudiaf)
  - taken against a throwaway local database built with `prisma:seed` and dropped afterwards
  - nothing touched Supabase or the pilot API, and the Booking request was reviewed but not sent
- **Component research:** shadcn/ui, React Native Reusables, `@rn-primitives`, Uniwind, NativeWind, React Native Paper and Expo UI. The research covered their repositories, release notes, open issues and peer dependencies.
- **Contrast:** computed with the WCAG 2 formula for every text and surface pair the mockups use.
- **Not done:** a build on a physical phone. Slice 15.1 starts with a spike that does it before any screen depends on the new kit.

## Can mobile use shadcn?

**Not shadcn/ui itself, but its React Native port, yes, once a short spike proves it on Expo 58.**

- **shadcn/ui is web only.** It renders HTML through React DOM, with Radix or Base UI and Tailwind CSS. React Native has no DOM and no CSS cascade, so the desktop's components can't run in the app.
- **[React Native Reusables](https://github.com/founded-labs/react-native-reusables)** (RNR, MIT, 8.7k stars, last push 17 November 2026) is shadcn/ui for React Native:
  - **Same model:** a CLI copies each component's source into the app (`rnr add button`), and the code becomes ours.
  - **Same names and variants as the desktop:**
    - `Button` has the variants default, secondary, outline, ghost, destructive and link.
    - Also `Card`, `Badge`, `Input`, `Label`, `Textarea`, `Tabs`, `ToggleGroup`, `Select`, `Dialog`, `AlertDialog`, `Switch`, `Checkbox`, `RadioGroup`, `Separator`, `Skeleton`, `Avatar`, `Progress` and `Text`, 30 components in all.
  - **Built on `@rn-primitives`,** a React Native port of Radix. It handles roles, focus, portals and keyboard on Android and iOS. On web it uses Radix itself, so the Expo web preview keeps working.
  - **Styled with Tailwind classes** through Uniwind or NativeWind. The CLI detects Uniwind from `withUniwindConfig` in `metro.config.js`, or takes `--styling-library uniwind`.
- **[Uniwind](https://github.com/uni-stack/uniwind)** is the styling engine to use:
  - It runs Tailwind 4, the same major version as the desktop. The latest release is 1.14.1, from 7 December 2026, under MIT.
  - It needs React Native 0.81 or later and React 19.
  - Its React Native 0.88 and Expo 58 asset bugs are closed (#732, #737, #782).
- **NativeWind** is the other engine, and it is not the one to use:
  - Its stable line (4.2.7, 14 September 2026) is still on Tailwind 3.
  - It has open React Native 0.88 bugs: a memory leak ([#1895](https://github.com/nativewind/nativewind/issues/1895)) and animations that keep running after unmount ([#1875](https://github.com/nativewind/nativewind/issues/1875)).
  - Its Tailwind 4 version (v5) is a release candidate.
- **The risk:**
  - RNR's showcase app is on Expo 56 (React Native 0.85).
  - Nobody has published RNR running on Expo 58, React Native 0.88 and React 19.3 in a pnpm monorepo.
  - The spike proves it on Android, iOS and web first. If it fails, the fallback (Approaches, B) keeps every screen design.
- **Icons:** both apps already use lucide (`lucide-react-native` here, `lucide-react` on desktop), and so does RNR. One icon name means the same thing in both apps.
- **If "Material" meant Google's Material Design:**
  - Our tokens already use Material 3 colour roles (`primaryContainer`, `surfaceContainerLow` and so on). The desktop maps them to shadcn's names in `apps/desktop/src/lib/themeVars.ts`, and mobile would use the same mapping.
  - A Material component kit is a different choice, and the next section rejects it.

## Approaches

**A. React Native Reusables on Uniwind (recommended).**

- **How it works:**
  - Add Uniwind and Tailwind 4, and a theme built from `@footconnect/ui` with the desktop's mapping.
  - Add RNR components to `src/components/ui/` with the CLI.
  - Move the screens to the new components slice by slice, and delete the old kit in the last slice.
- **Gains:**
  - The desktop's component names, variants and tokens.
  - Tested, accessible primitives (dialog, select, toggle group, tabs, portal) on all three platforms.
  - Less hand-written UI code.
- **Costs:**
  - A new styling engine: `className` replaces `StyleSheet`.
  - Reanimated 4 becomes a dependency.
  - Expo 58 is unproven, which is what the spike checks.

**B. `@rn-primitives` styled with our `StyleSheet` tokens.**

- **How it works:** the same headless primitives RNR is built on, styled with the current `StyleSheet` and tokens. No Tailwind.
- **Gains:** the smallest dependency change, and the same accessibility behaviour as A.
- **Costs:** we write and own every component's styles and variants, and the code drifts from the desktop's vocabulary.
- **The fallback if the spike fails.** The primitives are the same, so the screen designs don't change.

**C. Restyle the current kit in place.**

- **How it works:** keep `Button`, `Card`, `Text` and the rest, change their styles, and fix the screens.
- **Gains:** no new dependency, and the lowest risk.
- **Costs:**
  - There is no sheet, select, toggle group or tabs primitive. We would build them by hand again, with accessibility on us.
  - It keeps the kit whose variants (gradient, glow, holographic, ALL CAPS) caused the drift.

**Rejected: a Material kit** (React Native Paper, or Expo UI's Jetpack Compose components).

- It brings Google's look (ripples, elevation, Material shapes), unlike the desktop and the brand.
- Paper looks like Android on an iPhone.
- Expo UI renders SwiftUI on iOS and Compose on Android, so the app looks different on each phone. Its components also don't render in the Expo web preview that the screenshots and reviews use.

**Pick: A, with B as the fallback.**

**The spike passes when all of these hold:**

1. A clean `pnpm install` and Metro start work in the monorepo, with `withUniwindConfig` wrapping the current `metro.config.js`.
2. `Button`, `Card`, `Input`, `ToggleGroup`, `Dialog` and `Select`, added by the CLI, render with our theme on Android, on iOS and on Expo web. Android means a phone or an emulator. iOS means Expo Go on an iPhone, or the first EAS build.
3. Inter's weights render on Android (one font family name per weight), and the app scales with the system font size.
4. TalkBack and the web accessibility tree read each component's role and name.
5. `pnpm typecheck && pnpm lint && pnpm test` and `pnpm gate:client` pass.

If check 1, 2 or 4 fails, the plan switches to B and the spike branch is dropped.

## Numbered problems

Screenshots are in [`mobile-revamp-2026-12/audit/`](mobile-revamp-2026-12/audit/).

1. **Home doesn't say what to do next.**
   - Yacine (captain.a) has a score to submit for the played match against Ben Aknoun Tigers. He must also book a Pitch for the challenge El Biar Sporting accepted, by Monday 14 December. Home shows neither, and only Notifications mention them ([home](mobile-revamp-2026-12/audit/home-captain-a-390.png)).
   - Mehdi (captain.b) has a challenge from Kouba Stars to answer, and Home doesn't show it either ([home](mobile-revamp-2026-12/audit/home-captain-b-390.png)).
   - The app can't build this list on its own. A challenge doesn't say whether it has a Booking (`matchChallengeSummarySchema` in `packages/shared/src/matchmaking.ts`). Checking whether a Team has submitted a score takes one request per match.
2. **The next match has no day.** It reads "19:00" for tomorrow's match against Casbah United, though the API sends `algiersDateLabel`.
3. **Home can show a cancelled match as the next one.** It asks for one "upcoming" match (`apps/mobile/src/screens/HomeScreen.tsx:61`). The API's upcoming filter is `endAt >= now`, whatever the status (`apps/api/src/modules/matches/matches.service.ts:468`). This was also reported in the Vault walkthrough.
4. **Lime everywhere.** Play has eight lime gradient buttons and the match page has three. Gradients, glows and a holographic border go against the direction the desktop now follows ([play](mobile-revamp-2026-12/audit/play-390.png)).
5. **ALL CAPS, arrows and mixed languages.** For example "ALL FIXTURES →", "CHALLENGE TEAM →", "L'ÉLITE D'ALGER," and "PLAY / TROUVER UN MATCH". The pilot is English only (`docs/design.md`, Non-goals).
6. **The tab labels are clipped** on every screen. They are Barlow Condensed at 10 px in a 64 px bar (`apps/mobile/App.tsx:195-207`).
7. **Taps without names.**
   - On Home, only two of about seven tappable things are buttons. The match card and the opponent cards are not.
   - Each notification row is a button with a "Mark notification as read" button inside it (`apps/mobile/src/components/notifications/NotificationRow.tsx:116`). React Native Web reports this as invalid HTML.
8. **The match page stacks about ten cards in internal words** ([match](mobile-revamp-2026-12/audit/match-before-kickoff-390.png)):
   - section titles such as "THREE-PARTY RESULT CONSENSUS" and "FOOTCONNECT CARDS"
   - card labels such as "FC BASE", "V1" and "0 APPS"
   - raw enum names such as "Surface: INDOOR_PARQUET" and "Format: FIVE A SIDE"
9. **Score entry before kick-off.**
   - The page offers score steppers and "Submit match score" for tomorrow's match. `apps/mobile/src/components/match/MatchResultSection.tsx:104` checks the role and the status, but not the time.
   - The API refuses a result before the scheduled end (`apps/api/src/modules/matches/matches.service.ts:1005`).
   - The API's own `viewerActions.canSubmitResult` turns true at kick-off (`matches.service.ts:180`), an hour too early.
10. **Past matches show no score and no result** ([past](mobile-revamp-2026-12/audit/matches-past-390.png)):
    - a row shows "VERIFIED" and the current Elo, not the Elo at the time
    - status chips are cut off ("CONFIRMED FI…")
    - "FIVE A SIDE" sits next to "5v5"
    - the title stays "Upcoming Matches" on the Past tab
11. **Coordinates instead of places.** "~36.74, 3.04" appears on challenge cards, the challenge page, the challenge confirmation and Choose a Pitch (`formatApproximateArea`, five call sites).
12. **The availability list:**
    - It runs oldest first, so 18 October is at the top and the one open window is at the bottom.
    - "Match found" repeats on every row.
    - It says "Cancel window" ([availability](mobile-revamp-2026-12/audit/availability-390.png)).
13. **Recommended opponents explain the score in jargon** ([opponents](mobile-revamp-2026-12/audit/opponents-390.png)):
    - "Why this match? (Explainable Score)"
    - an unexplained "100% (7W / 0L / 0NS)"
    - a stat row cut off at the right edge
    - a score ring too small to read
14. **Challenges that became matches show Expired.**
    - On captain.a's Sent list, tomorrow's confirmed match against Casbah United reads EXPIRED ([sent](mobile-revamp-2026-12/audit/challenges-sent-390.png)).
    - The cause is in the API. `expireDueChallenges` expires every accepted challenge once its booking deadline or start time passes, whether or not it has a Booking (`apps/api/src/modules/matchmaking/matchmaking.repository.ts:379`). Each expiry also sends a "challenge expired" notification (`matchmaking.service.ts:1400`).
    - `docs/design.md` (lifecycle, step 12) expires a challenge only when the booking deadline passes before a Booking.
15. **Challenge wording** ([received](mobile-revamp-2026-12/audit/challenge-received-390.png), [accepted](mobile-revamp-2026-12/audit/challenge-accepted-390.png)):
    - "Snapshotted conditions", "(INBOX)" and "(OUTBOX)", "Challenged by You", "Match confirmed by captains!"
    - rule text instead of a time: "within 24h (or 4h before match start)"
16. **Choose a Pitch hides its three steps and offers a dead end:**
    - There is no step indicator, and it says "Available venues" and "venue(s)" where the glossary says Pitch.
    - It shows no photos, though Pitches have them (`pitch.photos`).
    - It offers a 90-minute Game Option for a 60-minute agreed window. Only after the tap does it say "No Slots open in the agreed window" in red italics (`apps/mobile/src/screens/ChoosePitchScreen.tsx:678`).
    - It has a second Back button inside the card ([step 1](mobile-revamp-2026-12/audit/book-pitch-step1-390.png), [90-minute option](mobile-revamp-2026-12/audit/book-pitch-90min-option-390.png)).
17. **The Booking confirmation wording:** "OFFLINE VENUE SETTLEMENT" and "TOTAL DZD PRICE" ([confirm](mobile-revamp-2026-12/audit/book-pitch-confirm-390.png)).
18. **Notifications ("Action center")** tell kinds apart only by a coloured left border ([notifications](mobile-revamp-2026-12/audit/notifications-390.png)).
19. **The leaderboard:**
    - It cuts Team names short ("Bab El O…", "Atlas Hy…").
    - It doesn't mark the viewer's Team.
    - It shows an unexplained "ALGIERS CENTRAL" chip ([leaderboard](mobile-revamp-2026-12/audit/leaderboard-390.png)).
20. **Sign in and Register:**
    - One error covers the whole form ("Enter a valid email and password.").
    - The titles are ALL CAPS ("WELCOME BACK", "JOIN THE LADDER"), and the field labels are small caps.
    - The buttons are gradients ([errors](mobile-revamp-2026-12/audit/sign-in-errors-390.png), [register](mobile-revamp-2026-12/audit/register-390.png)).
21. **Team and Profile,** restyled in Spec 5, still use the glow card and internal labels such as "0 apps" and "Tactical Formation Editor… Tap any pitch position node" ([team](mobile-revamp-2026-12/audit/team-390.png), [lineup](mobile-revamp-2026-12/audit/team-lineup-390.png)).
22. **Leftovers:**
    - Archivo, a fourth font, in `Input` and `Avatar`.
    - `app.json` sets `userInterfaceStyle: "light"` for a dark-only app.

## Direction

Same as the desktop: Stadium at Night, with restraint. A phone changes these points:

- **Surfaces come from tokens.**
  - The page is `bgBase` (#0A0F0A), cards are `surfaceContainerLow` (#191C1A) and raised parts are `surfaceContainerHigh` (#272B29).
  - No gradients, glows or holographic borders. Tier badges keep their tier colour, flat.
- **Lime has one main job per screen: the primary action.** It is full width, either at the end of the content or in a footer that stays in view. Lime also marks:
  - the active tab
  - focus rings
  - a selected Slot or option, as a ring rather than a fill
  - links
- **Type:**
  - Inter for everything a Player reads or types: 16 for body text, 14 for supporting text, 12 at the smallest.
  - Barlow Condensed only for the large title on a tab's first screen (32) and for the wordmark.
  - Screen titles in the native header use Inter Semibold 17.
  - Tabular figures for times, scores, Elo and prices.
  - Archivo goes.
- **Copy:**
  - Sentence case, glossary terms and plain verbs ("Submit the score", "Book a Pitch", "Answer the challenge").
  - No ALL CAPS, arrows, emoji or raw enum names.
  - English only during the pilot.
- **Time:**
  - Always with the day: "Today, 19:00", "Tomorrow, 19:00", "Sat 12 Dec, 19:00", in Algiers time on a 24-hour clock.
  - Deadlines read "Due in 5 h" with the exact time beside them.
  - Durations read "60 min".
  - The app uses the API's Algiers labels where they exist.
- **Places:**
  - A Pitch is named with its address.
  - A challenge shows its radius ("Within 15 km") and an "Open in Maps" link, never raw coordinates.
  - Naming areas is Vault scope F.
- **Status is a word plus an icon, never colour alone:**
  - Waiting for an answer: an amber clock.
  - Confirmed: a green check.
  - Score due: an amber pen.
  - Verified: a green shield.
  - Disputed: a red alert.
  - Cancelled or Expired: a muted cross.
- **Touch:**
  - Every target is at least 44 × 44 pt.
  - Primary buttons are 48 pt high, and list rows at least 56 pt.
  - Each row has one tap target.
- **Motion:** 120 to 200 ms, from the `motion` tokens. Nothing loops, and Reduce Motion turns movement off.

| Text              | On             | Contrast |
| ----------------- | -------------- | -------- |
| Primary #E1E3E0   | card #191C1A   | 13.3:1   |
| Secondary #C4C9AC | card #191C1A   | 10.1:1   |
| Muted #8E9379     | card #191C1A   | 5.4:1    |
| Muted #8E9379     | raised #272B29 | 4.5:1    |
| Amber #FFB200     | card #191C1A   | 9.5:1    |
| Green #00FD93     | card #191C1A   | 12.7:1   |
| Alert #FF5449     | card #191C1A   | 5.4:1    |
| On lime #161E00   | lime #C3F400   | 13.3:1   |

- **Every pair passes WCAG AA for body text.**
- **Muted on raised passes only just (4.51:1).** Raised surfaces use secondary text instead.
- **These values are rounded down.** The desktop brief rounds the same pairs up by 0.1.

## Logo and icons

- **The kick-off mark** is already on the sign-in screen, the app icon, the adaptive icon and the splash (slice 14.1). This spec adds three things:
  - the lockup at the top of Sign in and Register
  - the accessible name "FootConnect" on `Logo`, which has none today
  - nothing else: the tab bar carries icons, not the mark
- **Icons:**
  - lucide only, at 20 to 24 pt with stroke 2
  - one icon per meaning in both apps
  - the tabs are Home `house` (today `zap`), Teams `users`, Play `trophy`, Notifications `bell` and Profile `circle-user`
  - the leaderboard uses `medal`, so Play keeps the trophy to itself

## App shell

- **Tab bar:**
  - The five tabs that `docs/design.md` lists.
  - Labels in Inter Medium 12, never clipped. The bar's height comes from its content plus the safe area.
  - The active tab has a lime icon and label.
  - Count badges:
    - Home gets a new badge for actions due.
    - Teams keeps its invitations badge.
    - Notifications keeps its unread badge.
- **Headers:**
  - A tab's first screen has a large title inside the content, with its actions on the right.
  - Pushed screens use the native stack header, with a sentence-case title and the system back button.
  - No second Back button inside the content.
- **Titles, in glossary terms:**

  | Today                            | New                                  |
  | -------------------------------- | ------------------------------------ |
  | Team Tactical                    | the Team's name                      |
  | Algiers Leaderboard              | Leaderboard                          |
  | Upcoming Matches                 | Matches, with Upcoming and Past tabs |
  | Match Fixture                    | Match                                |
  | Match Availability               | Availability                         |
  | Set Availability                 | New window                           |
  | Matching Opponents               | Opponents                            |
  | Confirm Challenge                | Send challenge                       |
  | Challenge Inbox, Sent Challenges | Challenges, with Received and Sent   |
  | Match Challenge                  | Challenge                            |
  | Choose a Pitch                   | Book a Pitch                         |
  | Match Outcome Review             | Booking outcome                      |

- **Sheets:**
  - A step that needs its context, such as the Booking confirmation or score entry, opens as a native stack form sheet.
  - A destructive confirmation, such as declining a challenge or signing out, uses `AlertDialog`.
- **Feedback:** there are no toasts. After a command the screen shows the new state, and its status line says what happened.
- **States:**
  - Every screen has a loading state (skeletons shaped like the content), an inline error with Retry, and an empty state with the next step.
  - Lists refresh when pulled down.

## Home

Top to bottom, for Yacine on Friday 11 December at about 21:00. Names, times and deadlines come from the seeded dev world.

1. **Header:** the active Team's name as the large title, with a Captain badge.
2. **Needs your action,** shown only when something is due:
   - One item per action, most urgent first. Each has a verb, the subject and the deadline:
     - Submit the score: Atlas Hydra FC v Ben Aknoun Tigers. Due in 46 h, Sun 13 Dec, 19:00.
     - Book a Pitch: El Biar Sporting accepted your challenge. By Mon 14 Dec, 20:27.
     - For a Captain in Mehdi's position, also: Answer a challenge from Kouba Stars, Review a Booking outcome, or Book again after a decline.
   - The first item is a card with the screen's lime button. The others are rows.
   - With nothing due, the section is absent, and the lime button is "Find an opponent".
3. **Next match:**
   - "Tomorrow, 19:00–20:00", both Teams, Casbah Indoor Five, 5v5 and "Confirmed".
   - "Set lineup" and "Directions" as outline buttons.
   - With no match booked: one line and "Find an opponent".
4. **Your Team:**
   - Elo or Unranked, the Algiers rank, reliability with its counts, and the W-D-L record.
   - The last change in words: "−1 Elo after the draw with Casbah United". This replaces "1012 → -1 → 1011".
5. **Opponents for your window:**
   - The open window ("Thu 17 Dec, 19:00–21:00, 5v5") and up to three of its opponents as rows, then "See all". The seed has two: Bir Mourad Rais FC (Unranked) and Cheraga United.
   - With no open window: "Publish a window to get opponents".

**Other Players** (my calls):

- **No Team yet:** "Create a Team" is the lime button, with a row for invitations.
- **A Player who isn't a Captain** sees the same Home without Needs your action and without "Find an opponent". Challenges, Bookings and scores are the Captain's.
- **A Captain of two Teams** gets one list of actions for both. Each item names its Team.

**Where the data comes from:**

- **Needs your action** comes from the viewer action queue, extended with the Captain's items (see API changes).
- **Next match** is the first upcoming match whose status is `SCHEDULED` (a pure helper). This fixes problem 3 without changing the API's upcoming filter, which the Matches list still uses to show a cancelled match as cancelled.
- **Deadlines** always come from API fields, never from a rule in the app, as on the desktop.

## Play

The hub for the loop. Top to bottom:

1. **"Find an opponent"** is the only lime button. It opens the open window's opponents, or New window when there is none.
2. **Availability:**
   - Open windows, next first: "Thu 17 Dec, 19:00–21:00 · 5v5 · 2 opponents".
   - A "New window" row.
   - Past windows behind "Past windows".
3. **Challenges:**
   - Received and Sent tabs, with counts.
   - Each row shows the other Team, the time and the status. A pending received challenge says "Answer by Mon 14 Dec".
4. **Matches:** the next two, then "All matches".

**Opponents:**

- A row shows the name, Elo, distance and reliability.
- The fit score is explained in words: "Close in level (Elo within 40), 3 km away, same Format and time". The tiny ring goes.
- "Challenge" opens Send challenge.

**Challenge page:**

- The title is "Challenge from Kouba Stars".
- The status line reads "Waiting for your answer · Answer by Mon 14 Dec, 20:27".
- It shows both Teams with their Elo and reliability, the time, the Format, the radius with "Open in Maps", and the message.
- "Accept challenge" is the lime button. "Decline" opens an `AlertDialog`.
- After acceptance, one line says who books and by when.

## Booking flow

Three steps, with "Step 2 of 3" under the title and a three-part progress bar. One back button, in the header.

1. **Pitch:**
   - Each card shows a photo, the name and address, the distance, the Supported Formats, the ground in words ("Indoor parquet") and "From 4,000 DZD".
   - A Pitch with no Game Option that fits the agreed window comes last. It is disabled with the reason: "No Game Option fits your 60-min window".
2. **Game Option:**
   - Rows read "5v5 · 60 min · 4,000 DZD".
   - An option longer than the agreed window is disabled with the reason, instead of failing after the tap.
   - The step is skipped when only one option fits.
3. **Slot:**
   - Slots are grouped by day, as 44 pt time chips in three columns.
   - The selected Slot has a lime ring.
   - "Review Booking" sits in the footer.
4. **Confirmation sheet:**
   - Pitch, Format, Duration, Slot and Price, all from the server.
   - "You pay at the Pitch. The Pitch Owner confirms or declines, and you get a notification."
   - "Send Booking request" is the lime button.
5. **After sending:**
   - The Booking page says "Waiting for the Pitch Owner" with the API's deadline.
   - "Book again" appears after a decline, an expiry or an owner cancellation, until the booking deadline.

The rules live in pure helpers with tests: whether an option fits the window, the skip rule (which counts only options that fit), and grouping Slots by Algiers day.

## Match

One page, ordered by what the viewer needs now.

**Header:**

- The status, as a word and an icon.
- "Atlas Hydra FC v Casbah United", and "Tomorrow, 19:00–20:00".
- The Pitch with its address and "Directions".
- "5v5 · 60 min · 4,000 DZD, paid at the Pitch".

**The primary action follows the state.** It comes from `viewerActions` and the result status, which the API sends:

| State                                 | What the Captain sees                                                      | Primary action         |
| ------------------------------------- | -------------------------------------------------------------------------- | ---------------------- |
| Confirmed, before kick-off            | The lineup's state and the Booking                                         | Set lineup             |
| Playing                               | "Playing now", until the scheduled end                                     | none                   |
| Score due                             | "Submit the score by Mon 14 Dec, 20:00"                                    | Submit the score       |
| Submitted, waiting                    | "You submitted 2–1. Waiting for 2 more scores." Others' scores stay hidden | none                   |
| Majority, the viewer's Team dissented | "The others agreed on 2–1. You can dispute until …"                        | Dispute (outline)      |
| Verified                              | The final score, Win, Draw or Loss, and "+12 Elo, now 1023"                | none                   |
| Disputed                              | "An Admin is reviewing this result"                                        | none                   |
| Cancelled                             | Who cancelled and when                                                     | Book again, if allowed |

**Below the header:**

- The lineup, as rows. "No matches yet" replaces "0 apps".
- The Booking.
- A short timeline: requested, confirmed, kick-off, scores and verified.
- "FootConnect cards", "FC BASE" and "V1" go.

**Score entry** is a sheet with one stepper per Team (0 to 99, tabular figures) and "Submit the score". It is offered only when `canSubmitResult` is true and the viewer hasn't submitted.

**The Matches list** shows each past match's score and result (W, D or L) from the viewer's side, and the Elo change.

**Directions** opens the phone's maps app at the Pitch's position.

## Teams, leaderboard, Notifications and Profile

These screens keep their structure and move to the new kit in slice 15.7.

- **Teams:**
  - The Team page leads with the name, Elo or Unranked, reliability and the next match. The roster lists the Captain first, and the Captain's actions are grouped (as Spec 5 set out).
  - The glow card goes.
  - The lineup editor says "Tap a position to choose a Player".
- **Leaderboard:**
  - Team names wrap instead of being cut short.
  - The viewer's Team is marked. When it is off screen, a copy is pinned at the bottom.
  - Unranked Teams are explained: "No verified match yet".
  - "Algiers" is plain text, not a chip.
- **Notifications:**
  - They are grouped by day (Today, Yesterday, Earlier).
  - Each kind has its own icon. An unread notification has a dot, a semibold title and "Unread" in its accessible name.
  - Tapping a row opens the screen it links to and marks it read. "Mark all as read" sits in the header, and the nested button goes.
  - The coloured left borders go.
- **Profile:**
  - The identity block and the player card, without the holographic border.
  - The prompt for missing fields says why location matters: "Opponents are matched by distance".

## Forms

The desktop's form pattern, built from RNR's `Label`, `Input`, `Textarea`, `Select`, `ToggleGroup`, `Switch` and `Checkbox`. RNR has no `Field` component, so a small `FormField` puts together the label, the control, the description and the error.

- **Labels** sit above the fields, in sentence case. Optional fields say "Optional".
- **Errors:**
  - They appear after the first submit, under each field, and update as the Player types.
  - On a failed submit, focus moves to the first field with a problem, and screen readers announce how many problems there are.
- **Validation:** one pure function per form, using the shared Zod schemas. It returns `{ ok: true, input } | { ok: false, problems: { field, message }[] }`.
- **Keyboard:**
  - Return moves to the next field and submits on the last.
  - The form scrolls so that the focused field and its error stay above the keyboard.
- **Sign in:**
  - Email, and Password with Show and Hide.
  - An error under each field.
  - A Pitch Owner or Admin who signs in sees an alert with the API's wrong-app message.
  - "No account? Create one".
- **Register:** name, email and password. The password rule ticks as the Player types.
- **The remaining forms take the pattern in their own slices:** New Team, Team settings, New window, Send challenge, score entry, outcome dispute and Profile.

## Components to add

Run the CLI from `apps/mobile` with Uniwind. Never edit the generated files.

| Component                                      | Used for                                    | Slice |
| ---------------------------------------------- | ------------------------------------------- | ----- |
| text, button, card, badge, separator, skeleton | The theme proof, then every screen          | 15.1  |
| input, label, textarea, alert                  | Sign in, Register and the form pattern      | 15.1  |
| avatar, tabs, alert-dialog                     | Shell, Received and Sent, Upcoming and Past | 15.2  |
| toggle-group, select, switch                   | New window, Team settings                   | 15.4  |
| progress, radio-group                          | Booking steps, Game Option choice           | 15.5  |
| collapsible                                    | Match page sections                         | 15.6  |
| checkbox                                       | Profile and Team settings                   | 15.7  |

Feature components (ours, in `components/<feature>/`): `ListRow`, `StatusBadge`, `ScreenState` (loading, error and empty), `StepHeader`, `SlotChip`, `ScoreStepper` and `TeamPair`.

## API changes

The desktop revamp used existing endpoints only. Mobile needs three small API changes, each with integration tests:

1. **The Captain's items in the viewer action queue** (`getViewerActionQueue`, `apps/api/src/modules/bookings/bookings.service.ts:2049`):
   - It adds challenges to answer, Pitches to book (including Book again), scores to submit, and the majority window when the viewer's Team dissented. These join the existing Booking outcome reviews.
   - Each item has its deadline.
   - The bookings module reads challenges and matches through `matchmakingService` and `matchesService`, so the module boundary holds.
   - Slice 15.3 (decision 2).
2. **`canSubmitResult` opens at the scheduled end,** matching the submit rule (`matches.service.ts:180` against `:1005`). Slice 15.6.
3. **A challenge with a Booking doesn't expire** (`expireDueChallenges`, problem 14). It goes in its own bug issue, fixed before slice 15.4 (decision 3).

## Accessibility

- **Names and roles:**
  - Every tappable thing is a button or a link with a name.
  - One pressable per row, and none inside another.
- **Targets:** at least 44 × 44 pt, and 48 pt for primary buttons.
- **Text size:**
  - Layouts work at 200% text (Android font scale 2.0, and the largest iOS accessibility size).
  - Text wraps, and Team names wrap to two lines rather than being cut.
  - Tab labels stop growing at 1.3 times and shrink to fit their tab; their accessible names stay complete.
- **Reading order:**
  - Screen readers read the title, the status, the primary action, then the details.
  - Icons next to text are hidden from screen readers.
  - Icon-only buttons have a label.
- **Colour:** AA contrast (table above), and status never relies on colour alone.
- **Forms:** labels are tied to their inputs, and errors are announced (`accessibilityLiveRegion` on Android, `announceForAccessibility` on iOS).
- **Motion:** nothing loops, and Reduce Motion turns transitions off.

## Testing

- **Pure helpers get Vitest tests next to them in `src/lib/`,** like today's `algiers-time`, `booking-flow`, `challenge-flows` and `match-helpers`. The new helpers are:
  - time and deadline wording
  - the next match
  - the match page's primary action
  - the Game Option fit
  - challenge status words
  - the theme build
  - each form's validation
- **API changes:** integration tests in `apps/api`.
- **Screens:**
  - Before and after screenshots at 390 × 844 on Expo web for every slice, in `docs/design/mobile-revamp-2026-12/<slice>/before|after/`, as Spec 14 did.
  - The owner checks slices 15.1 and 15.7 on a phone.
- **No mobile end-to-end suite exists, and this spec doesn't add one.**

## Notes for the builder

- **Moving the old kit:**
  - RNR writes lowercase files (`button.tsx`), and Windows can't hold `button.tsx` and `Button.tsx` in one folder.
  - Slice 15.1 first moves today's primitives from `components/ui/` to `components/legacy/` in one mechanical commit.
  - Slice 15.7 deletes `components/legacy/`, `src/ui.ts` and `expo-linear-gradient`.
- **One theme mapping for both apps** (my call):
  - The token-to-shadcn mapping moves from `apps/desktop/src/lib/themeVars.ts` to `packages/ui`.
  - The desktop imports it from there.
  - Mobile generates its Uniwind theme file from it, and a test fails if the generated file is stale.
- **`app.json`** changes to `userInterfaceStyle: "dark"`. The app has one theme.
- **Older app builds:**
  - An older build can meet the newer API.
  - Today's Home reads only `captainReviewsPending` from the queue (`HomeScreen.tsx:194`), and the API client doesn't validate responses, so the new item kinds can't break it.
  - The new Home shows any kind it doesn't know as a plain row with its title, which opens Notifications.

## Contradictions with current documents

- **`CLAUDE.md` and `AGENTS.md`, mobile section,** say "`components/ui/`: shared primitives (Button, Card, Text, …). Use `theme/` tokens for styling, not ad-hoc values." With approach A, `components/ui/` holds RNR components added by the CLI and styled with Tailwind classes from the theme. Slice 15.1 updates both files and `apps/mobile/AGENTS.md`.
- **A new ADR 0005** records the kit (RNR on Uniwind), the spike's result and the fallback. ADR 0004 covers the desktop's choice only.
- **`docs/design.md`, Player mobile app:**
  - It lists "pending actions" on Home. This brief defines them and where they come from.
  - It says the leaderboard ranks Teams "by Format". The API has no such list: the leaderboard query takes only `area`, and Elo belongs to a Team, not to a Format. This spec keeps one list (decision 4), and slice 15.7 updates the line.
- **Spec 5 (#14)** restyled Team and Profile and designed the leaderboard. This spec moves them to the new kit, and the 2026-11 audit stays as history.
- **Localization** stays a non-goal. This spec removes the French strings rather than adding French.

## Slices

| Slice | What                                                                                                   | Depends on                   |
| ----- | ------------------------------------------------------------------------------------------------------ | ---------------------------- |
| 15.1  | Spike, then the kit: Uniwind, theme, first components, fonts; Sign in and Register; ADR 0005 and docs  | none                         |
| 15.2  | Shell: tab bar, headers and titles, screen states, time and place wording                              | 15.1                         |
| 15.3  | Home: Needs your action (API: the Captain's queue items), next match, Team, opponents                  | 15.2                         |
| 15.4  | Play and challenges: hub, availability, opponents, send, Received and Sent, challenge page             | 15.2, and the expiry bug fix |
| 15.5  | Booking flow: steps, Pitch cards, Game Option fit, Slots, confirmation sheet, Booking page, Book again | 15.4                         |
| 15.6  | Match: the state-driven page, score sheet (API: `canSubmitResult`), Matches with results               | 15.2                         |
| 15.7  | Teams, leaderboard, Notifications and Profile on the kit; delete the old kit, gradients and Archivo    | 15.3 to 15.6                 |

## Decisions (approved 12 December 2026)

1. **The kit:** A, React Native Reusables on Uniwind, after the spike, with B if the spike fails. Not a Material kit.
2. **Where Needs your action comes from:** the viewer action queue, extended with the Captain's items. Assembling it on the phone from five endpoints would give a wrong list, because a challenge doesn't say whether it has a Booking.
3. **The challenge expiry bug** has its own issue, #178, fixed before slice 15.4 rather than inside the Play slice.
4. **A leaderboard by Format** stays out, because it needs a rating per Format. Slice 15.7 marks the viewer's Team and explains Unranked.
5. **Spec 15 with seven slices:** #179, with slices #180 to #186.

## Out of scope

- Light mode, French and Arabic (Vault scope D), and naming places (Vault scope F).
- New features, push notification changes and a mobile end-to-end suite.
- The player card's design beyond removing internal labels and the holographic border.
- The desktop and the marketing site, except where the theme mapping moves into `packages/ui`.
