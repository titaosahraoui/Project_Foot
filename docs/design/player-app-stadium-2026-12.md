# Player app redesign: the Stadium direction (Spec 16 brief)

Status: **every slice built; 16.8 waits for its iPhone check.** Spec issue #213. Slices: 16.1 #214 (API), 16.2 #215 (this foundation), 16.3 #221 Home, 16.4 #216 Team tab, 16.5 #217 Play and Challenge, 16.6 #218 Match, 16.7 #219 Booking flow, 16.8 #220 Inbox, Player card and Podium.

Decisions: ADR 0005 (amended for Spec 16) and [ADR 0006](../adr/0006-player-app-draws-its-own-tab-bar.md). Map: #196. Navigation: #200. Vocabulary: `GLOSSARY.md`.

## The direction

The owner tried four prototypes in Expo Go on an iPhone 15 Pro and chose **Stadium** (#201): glass on the bars, the stadium at night under them, big Barlow Condensed numbers, cards with depth, content that slides in, numbers that count up, and a small bounce on anything tappable. The prototype branches are throwaway; slices rebuild the parts with tests and never promote their code.

## Standing rules

- Dark only. Inter and Barlow Condensed.
- Lime for the one primary action on a screen, plus the active tab. Team crests are never lime.
- A status is a word plus an icon, never colour alone.
- No sound. Haptics only on tab switches, the lime button, Accept, Send challenge, Send Booking request, Submit the score, Save Lineup, choosing a Player for a Lineup position (a tick), changing a goal on the score sheet (a tick), Sign in, and the Promotion (Spec 18: success when its last panel lands, a tick for each earlier one, none after a skip). With Reduce Motion on, haptics do nothing, and every spring, bounce, count-up, pulse and entrance animation is off.
- Layouts leave room for French strings about 30% longer, and nothing clips one step above the default text size.
- Colours come from `@footconnect/ui` (`colors`, `stadium`, `crestPalette`) and `global.css`, never literals in a component.
- Sheets are native form sheets, never the kit's Dialog. A kit part that portals inside a sheet needs a named `PortalHost` inside it. One sheet at a time.

## The kit split

- **Kit** (`src/components/ui/`, React Native Reusables on Uniwind): `Text`, `Icon`, `Input`, `Textarea`, `Label`, `Select`, `Switch`, `Alert dialog`, `Skeleton`. Added with `ui:add` and `ui:fonts`, never hand-edited.
- **Stadium** (`src/components/stadium/`): surfaces, the one button family, crest, chips, scoreboard, matchday card, countdown bar, motion and haptics. Rules in `apps/mobile/AGENTS.md`.
- The kit's `Button`, `Card`, `Badge`, `Toggle group` and `Tabs` left as slices restyled their screens; 16.8 removed them. `components/ui/button.tsx` stays only because the kit's own `Alert dialog` imports its classes; no screen or feature component imports it.

## What 16.2 built

- The Stadium parts and their pure rules in `src/lib/` (`crest`, `motion-rules`, `countdown`, `tab-bar`, `shared-pages`), each with tests.
- Four tabs on the app's own floating glass bar, with Notifications behind Home's bell and every shared page in every tab's stack.
- Every existing screen moved onto the shell: a stadium backdrop behind it and the glass top bar over it; the rest of each screen is unchanged for its slice to restyle.
- Floodlit Sign in and Register.

Pull request: [#224](https://github.com/titaosahraoui/Project_Foot/pull/224).

## What 16.3 built

- **Home** as decided in #201: the glass top bar with the Team's crest, Elo and Rank next to the bell; the standing as a scoreboard (Elo counting up with its last change, Rank, W/D/L form, record, reliability) that opens the Leaderboard; Needs your action as a swipeable deck whose first card holds the one lime button; the next match as a matchday card; and the open window's opponents with crests, Elo and the gap to yours (Captains only). Home scrolls under both bars.
- **The Team card sheet**, which opens from every opponent on Home and Play and replaces the Send challenge screen: the other Team at a glance, why it fits, the challenge's time and Format, an optional message, and the lime Send challenge.
- **Home's links stay in Home's stack:** the Team card, a window's opponents, the window editor, Create Team and Invitations joined the shared pages.
- **Rules in `src/lib/`, with tests:** `standing.ts` (Rank words, the Elo gap and its direction, form and the last change) and `actionDeck` in `home-actions.ts` (which card holds the lime button).

Issue: #221. Pull request: [#225](https://github.com/titaosahraoui/Project_Foot/pull/225).

## What 16.4 built

- **The Team tab** as decided in #204: the Team Home shows, with its crest, name, Players and "You're the Captain" in the top bar and **Your Teams** as its one action (a sheet with your Teams, Invitations and New Team); the standing as Home's scoreboard; the **Lineup** as player cards on a pitch at night, with the formation code and the Format chips; the bench as cards; the next match; the Captain's actions in a titled panel; and the roster.
- **Player cards:** portrait, the position code in the big-number slot until individual Elo ships, the picture or initials, the surname as on a shirt, a C for the Captain, "N MP" from 16.1's Appearances, and a band coloured by line (new `stadium.line*` tokens, never lime). Empty positions are dashed outlines, with a "+" for the Captain.
- **The pick sheet** (a shared page, so the Team page opens it too): every Player's card with where they are now, and Clear position. The new card springs in (`SpringIn`) with a haptic tick. **Save Lineup** floats above the tab bar and says what's missing until the Lineup is complete; a haptic confirms the save.
- **The Team page** is the Team tab's page for any other Team; Create Team and Invitations restyled. The form-style lineup editor is gone; the Match page keeps its own until 16.6.
- **Rules in `src/lib/`, with tests:** `lineup.ts` (each Format's formation and pitch layout, Lineup completeness and its words, the Format the tab opens on, the words on a card and in the pick sheet, the bench) and `activeTeam` in `team-summary.ts` (the Team Home and the Team tab show).

Issue: #216. Pull request: [#226](https://github.com/titaosahraoui/Project_Foot/pull/226).

## What 16.5 built

- **Play, the Matchday hub,** as decided in #205: the Team's crest, "Play" and the Team's name with "Captain" in the top bar; the open window as a scoreboard, with the opponents counting up and the one lime **Find an opponent** (Captains only); opponents as a strip of crest tiles with the fit score; Challenges behind a Received/Sent switch, in order; the next three matches; and Availability.
- **The other Play screens** restyled to match: Availability, the window editor, Opponents and Challenges.
- **The Challenge page, Versus:** the status as a large chip, both crests face to face with their tags and Elo, the kick-off between them and the Elo gap in words; the answer deadline draining, amber in its last fifth; the Facts; and the Booking once accepted, with its own countdown. Accept, Book a Pitch or Book again is docked as the lime button, with Decline and Cancel challenge as outline buttons. Accept gives the success haptic and a "Challenge accepted" card that says who books.
- **New parts in `components/matchmaking/`:** `KindChip` (a status kind as a chip), `Segmented` (a switch with counts, never lime) and `Dock` (buttons docked above the tab bar). 16.6 moved them to `components/stadium/` when the Match page became their second user. `StatusChip` gained a large size for heroes.
- **One clock:** `useNow` in `src/lib/use-now.ts` ticks every half minute for Home, Play, Challenges and the Challenge page, so countdowns drain while a screen is open.
- **Players stay out of Opponents:** a Player's window board and Availability rows don't open them, and Home no longer asks for a Player's opponents.
- **Rules in `src/lib/`, with tests:** `challenge-board.ts` (the challenge order, the docked action for each state, the Versus tags and gap) and `deadlineCountdown` in `countdown.ts` (the time left in words and the amber point).

Issue: #217. Pull request: [#227](https://github.com/titaosahraoui/Project_Foot/pull/227).

## What 16.6 built

- **The Match page, Scoreboard,** as decided in #205: the status chip; both crests tagged You, Home or Away with the kick-off clock and "in 1d 2h", LIVE with a pulsing dot, dashes or the agreed score with "Full time" between them; "Lineup locks in" draining before kick-off, with the Captain's line about Appearances; and, once verified, a WIN, DRAW or LOSS card whose Elo counts up from `ratingBefore` to `ratingAfter` (16.1) before the change appears with its sign.
- **Panels:** Lineups side by side with Change for the Captain, Booking with Directions and Cancel the Booking, and the Timeline. The state's one action is docked: Set lineup or Submit the score in lime, Dispute as an outline button, Directions before kick-off with nothing else to do.
- **The score sheet:** `SubmitScoreScreen` is now a form sheet with both crests, a big typed score (number pad) with − and +, a spring and a haptic tick on each change, and a read-back ("Atlas Hydra FC win 3–1") before the lime Submit the score, which gives the success haptic. **The dispute sheet:** `DisputeScoreScreen` restyled, with the agreed score between the crests; Dispute the score is an outline button.
- **Matches:** rows with the kick-off big, both crests, the Pitch and the status, behind an Upcoming/Past switch; a past row adds its result and Elo change.
- **Parts moved to `components/stadium/`:** `Dock`, `KindChip` and `Segmented`, now that a second slice uses them. `MatchRow` moved to `components/match/`. New Stadium motion: `Pulse` (the LIVE dot), off with Reduce Motion. `MatchHeader`, `LineupRows` and `ScoreStepper` are gone.
- **Rules in `src/lib/`, with tests:** `match-scoreboard.ts` (the hero's tags, centre, lineup lock and result card, the docked action for each state, and the read-back sentence), `parseScoreText` in `match-forms.ts`, and `pulseOpacity` in `motion-rules.ts`.

Issue: #218. Pull request: [#228](https://github.com/titaosahraoui/Project_Foot/pull/228).

## What 16.7 built

- **The Booking flow, Step by step,** as decided in #207: Choose a Pitch, the Game Option and the Slot as three pushed pages in the tab you're in, each with "Book a Pitch" and "Step n of 3 · …" in the glass top bar, the match strip (both crests, the kick-off big with its day, the Format and the end time, and "Book by" draining on step 1) and the step meter.
- **Choices:** Pitches as cards with Distance and the "From" price big, greyed with a lock and the reason when no Game Option fits; Game Options as tiles with the duration big, greyed with "Longer than your N-min window"; Slots as big time tiles by Algiers day. A choice is a white ring or fill, a check and "Chosen", never lime. The docked button is grey and says what's missing until there's a choice, then the lime Continue or "Review Booking · 19:00".
- **The Booking review sheet:** `BookingReviewScreen` is a form sheet with both crests and the Slot's kick-off, the Price big with "Pay at the Pitch", the Pitch and Game Option rows, the lime Send Booking request and an outline Not now. Sending gives the success haptic and a "Request sent" moment before the Challenge page; a failure shows the red panel, and the lime button becomes the way out.
- **The Booking outcome sheet:** `OutcomeReviewScreen` is a form sheet in the Stadium parts, with the lime Accept (success haptic) and an outline Dispute.
- **New parts in `components/booking/`:** `BookingTitle`, `MatchStrip`, `StepMeter`, `PitchCard`, `GameOptionTile`, `SlotTile` and `ChosenMark`. `StepHeader`, `PitchChoiceCard`, `GameOptionRow` and `SlotChip` are gone, and the flow no longer imports the kit's `Button`, `Alert`, `RadioGroup`, `Progress` or `Separator`.
- **Rules in `src/lib/booking-flow.ts`, with tests:** `bookingStepMeter` (the meter's states, words and the top bar's second line), `bookingDock` (the docked button on steps 2 and 3), `pitchDistance` (the big number from the area centre), `slotTile` (a tile's kick-off and spoken words), `stepAfterPitch` (step 2, or straight to the Slot), `bookingWayOut` (each failure's way out) and `recoveryInStack` (back to the Pitches when step 2 was skipped). The review sheet can't be swiped away while "Request sent" shows. Slots by Algiers day are tested on phones set to Los Angeles and Kiritimati.

Issue: #219. Pull request: [#229](https://github.com/titaosahraoui/Project_Foot/pull/229).

## What 16.8 built

- **Notifications, the Inbox,** as decided in #207: "Unread 2 of 3" as a scoreboard with an outline Mark all as read (or "You're all caught up"), then cards by Algiers day, each with an icon tile in its kind's colour (new `stadium.kind*` tokens, never lime). An unread card is raised with a white dot and NEW. Opening one marks it read and opens its page in the stack you're in; a 404 says "This is no longer available.", any other failure "Couldn't open this. Try again."
- **Profile, the Player card:** the portrait card with the position band, skill pips, area, bio and Teams, Captain of and Best Elo counting up; **Edit profile** opens `ProfileEditScreen`, a full-height form sheet in Profile's stack, with Position and Skill level as tiles (`ChoiceTiles`, no Select in the sheet) and a character count; Save gives the success haptic and a "Profile saved" chip. With no area, the callout takes the lime "Add your area" and opens the sheet on the area. Your Teams as crest rows, then Sign out.
- **The Leaderboard, Podium and table:** your standing with Rank, Elo counting up and the gaps; the top three on plinths; the table with matches played, W-D-L and Elo big; your row in your crest's colour with a white YOU tag, pinned above the tab bar when off screen, with 16.1's Rank below the rows loaded and words while Unranked.
- **New parts:** `components/notifications/` (`InboxScore`, `NotificationCard`), `components/profile/` (`PlayerCard`, `ChoiceTiles`, `AreaCallout`, `TeamCrestRow`) and `components/leaderboard/` (`YourStanding`, `Podium`, `LeaderboardRow`, `YouTag`). `NotificationRow` and `ProfileChoiceField` are gone.
- **The kit parts removed:** `card.tsx`, `badge.tsx`, `toggle-group.tsx`, `toggle.tsx` and `tabs.tsx`, with their `@rn-primitives` packages. `ChoiceToggle`, `PasswordField`, `ScreenState`, `Pager`, `ConfirmDialog`, `LineupPlayerList` and `MatchLineupEditor` moved off the kit's `Button`.
- **Rules in `src/lib/`, with tests:** `notification-center.ts` (each kind's colour and word with a fallback, `inboxScore`, `isGone`, and day groups by Algiers day on phones in other time zones), `leaderboard-view.ts` (`standingLines`, `pinnedRow`, `podium`) and `profile-card.ts` (`profileNumbers`, `positionBand`, `skillPips`, `bioCount`).

Issue: #220. Pull request: [#230](https://github.com/titaosahraoui/Project_Foot/pull/230).

## The shared iPhone checklist

Run in Expo Go on the owner's iPhone 15 Pro, after a fresh seed (`pnpm local-world --fresh`, see [the local world](../seed-accounts.md#the-local-world)), with Expo Go's tools button hidden. The agent runs an Expo web preview first; it only narrows problems. The owner ticks each item and drags one screenshot per changed screen and state into the PR (not into `docs/design/`). A failure is fixed in the same PR and only the failed items are re-checked; a failure from the kit or Expo Go gets its own issue and doesn't block the merge.

1. **Data:** each changed screen with the seeded in-flight data, as `captain.a` and as `player.a2`, and empty wherever it has an empty state.
2. **Bars:** nothing under the floating tab bar or the home indicator, including docked buttons on pages pushed in Home's and Play's stacks.
3. **Keyboard:** it never covers the field being typed in, and the screen still scrolls with it open.
4. **Sheets:** they open as native form sheets and close by swiping down.
5. **Haptics:** they fire where the design calls for them and nowhere else.
6. **Reduce Motion:** springs, bounces, count-ups, pulses, entrance animations and haptics are off.
7. **VoiceOver:** each new Stadium part (crests, chips, cards, countdowns) reads as one item that makes sense.
8. **Larger Text, one step above the default:** nothing is clipped.

Android and TalkBack are not checked and don't block Spec 16.
