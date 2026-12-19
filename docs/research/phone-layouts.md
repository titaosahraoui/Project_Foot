# Research: phone layouts in football and booking apps

Ticket: [#198](https://github.com/titaosahraoui/Project_Foot/issues/198) (map [#196](https://github.com/titaosahraoui/Project_Foot/issues/196)). Throwaway research branch, never merged.

This note catalogues how six apps lay out a phone for the screens FootConnect's loop runs through, and what Apple's and Google's guidelines say about those screens. For each pattern it says where it was seen and what it would mean under FootConnect's rules. It does not pick a direction: [#200](https://github.com/titaosahraoui/Project_Foot/issues/200) decides the tabs and [#201](https://github.com/titaosahraoui/Project_Foot/issues/201) the shell and Home.

## How this was gathered

- **Guidelines:** the Apple Human Interface Guidelines (HIG) and Material 3 pages linked in part 1, read on 18 and 19 December 2026.
- **Apps:** each app's US App Store listing, its Google Play listing where that adds something, and the app's own help centre and product posts. Screens are described in words: follow the store link to see them. Store screenshots are marketing images and change with each release, so a screen may look different later. Versions seen: Playtomic 6.102.1, FotMob 1249, Apple Sports 4.7.
- **The six apps:**
  - Playtomic books courts and fills open matches. It is the closest to FootConnect.
  - FotMob, Sofascore and OneFootball follow scores and stats.
  - Apple Sports is Apple's own scores app.
  - Strava records activities and runs a social feed.
- **Not used:**
  - Mobbin, which needs a paid plan.
  - FotMob's website beyond one help article. It put up a browser check, and its footer forbids automated use.
  - Sofascore's older post "A new way to navigate your Sofascore experience", which now redirects to the news index.
  - A Playtomic case study on Behance, which refused the request and is agency work, not the app.
- **Not found:**
  - OneFootball's tab bar: no store screenshot shows it.
  - The labels of FotMob's tabs: the screenshot shows icons only.
  - Where Playtomic keeps its in-app notifications.

**FootConnect's rules, as this note applies them** (from [Spec 15's brief](../design/mobile-revamp-2026-12.md) and map #196):

- Dark only. Surfaces come from tokens, with no gradients or glows.
- Lime marks the one primary action on a screen. It also marks the active tab, focus rings, a selected Slot (as a ring) and links. Nothing else.
- Inter for reading. Barlow Condensed only for a tab's large title (32) and the wordmark. Tabular figures for times, scores, Elo and prices.
- A status is a word plus an icon, never colour alone. The colours are taken: amber for waiting and score due, green for confirmed and verified, red for disputed.
- No ALL CAPS.
- Targets are at least 44 × 44 pt. List rows are at least 56 pt, with one tap target each.
- Layouts leave room for French strings about 30% longer.
- Settled on the map: numbers before sentences, titled panels, icons and Team marks on rows, details in bottom sheets.

Under each pattern, "Under FootConnect's rules" says what the pattern would need or break. It is not a recommendation.

---

## 1. What the guidelines say

### 1.1 Apple: tab bars

From [Tab bars][hig-tabs], updated for Liquid Glass on 28 July and 16 December 2025:

- "Use the appropriate number of tabs required". It is "generally easier to navigate among fewer tabs."
- "Avoid overflow tabs." On iOS the trailing tab becomes a More tab, which "makes it harder for people to reach and notice content".
- "Include tab labels." "Use single words whenever possible."
- "Prefer filled symbols or icons."
- A badge is "a red oval containing white text and either a number or an exclamation point". "Reserve badges for critical information".
- "Use a tab bar to support navigation, not to provide actions." Actions belong in a toolbar.
- "Make sure the tab bar is visible". The exception is a modal view that covers it.
- "Don't disable or hide tab bar buttons". If a section is empty, explain why.
- On iOS the tab bar "floats above content at the bottom of the screen" on a Liquid Glass background. It can shrink while people scroll. It "can include a dedicated search tab at the trailing end".
- Tab labels should not share a colour with the content behind the bar. A monochrome bar is preferred.
- The page says nothing about where a profile or an account goes.

### 1.2 Apple: toolbars and navigation bars

From [Toolbars][hig-toolbars], which took in the navigation bar guidance on 9 June 2025:

- "Use a large title to help people stay oriented". It turns into a standard title as people scroll.
- Keep a title "under 15 characters long". Don't use the app's name as a title.
- "Prefer simple, recognizable symbols" over text, drawn without borders.
- One primary action can use the prominent style, on the trailing side.
- "Minimize the number of groups", and "aim for a maximum of three". On iOS, show only the most important items and put the rest in a More menu.
- A tab bar is "specifically for navigating between areas". A toolbar holds the current view's actions.

### 1.3 Apple: lists and tables

From [Lists and tables][hig-lists]:

- "Keep item text succinct". Show "list item titles only, letting people choose an item to reveal its content in a detail view".
- "A disclosure indicator reveals the next level in a hierarchy; it doesn't show details about the item." An info button shows details and doesn't navigate.
- The grouped style separates sections with headers, footers and space. A row can carry a small leading image beside its label.

### 1.4 Apple: sheets and modality

From [Sheets][hig-sheets] (button placement updated 24 March 2026) and [Modality][hig-modality]:

- A sheet is "useful for requesting specific information" or presenting "a simple task". "For complex or prolonged user flows, consider alternatives", such as a full-screen view.
- A sheet can stop at a large or a medium (about half-height) detent. "In an iPhone app, consider supporting the medium detent to allow progressive disclosure".
- "Include a grabber in a resizable sheet". "Support swiping to dismiss." "Display only one sheet at a time."
- Cancel goes on the leading edge and Done on the trailing edge. Don't show Cancel, Done and Back together.
- "Present content modally only when there's a clear benefit." "Aim to keep modal tasks simple, short, and streamlined." Avoid a modal "that feels like an app within your app".
- "Let people dismiss a modal view before presenting another one."

### 1.5 Apple: text size, accessibility and the large content viewer

- [Typography][hig-type]:
  - The iOS default text size is 17 pt and the minimum 11 pt.
  - "Make sure your app's layout adapts to all font sizes." "Keep text truncation to a minimum."
  - At large sizes, consider a "stacked layout where text appears above secondary items", and "Reduce the number of columns".
  - "Increase the size of meaningful interface icons as font size increases."
  - Keep the information hierarchy the same at every size, with primary elements toward the top.
  - An example image of Mail's list shows "the sender's contact photo or initials". This is Apple's own case of initials standing in for a picture.
- [Accessibility][hig-a11y]:
  - Text should be able to grow by at least 200%.
  - "Offer visual indicators, like distinct shapes or icons, in addition to color."
  - iOS controls default to 44 × 44 pt, with a 28 × 28 pt minimum.
- **The large content viewer has no HIG page.**
  - UIKit's [`UILargeContentViewerInteraction`][uikit-lcv] says not to use it "as a replacement for proper Dynamic Type support". Use it only where items "must remain small due to unavoidable design constraints", for example "buttons in a tab bar".
  - [WWDC19 session 261][wwdc19-261]: standard UIKit bars already show the viewer on a long press, at the accessibility text sizes only. "Scaling with dynamic type is always preferred."
  - React Native exposes it on iOS 13 and later through `accessibilityShowsLargeContentViewer` and `accessibilityLargeContentTitle` ([React Native accessibility][rn-a11y]).
  - Inferred from these sources and not tested: a native tab bar gets the viewer from UIKit, while a tab bar drawn in JavaScript needs these props. [#197](https://github.com/titaosahraoui/Project_Foot/issues/197) covers which tab bars Expo 58 offers.

### 1.6 Material 3: navigation bar

From [Navigation bar][m3-navbar]:

- It gives "access to three to five destinations". It "shouldn't be used for accessing single tasks". "Don't use a navigation bar for fewer than three destinations."
- With more than five, "there likely won't be enough space for translated text".
- "All navigation items require a label text. It should be 1-2 words." "Don't remove the labels." "Don't wrap or truncate text." "Don't shrink longer text to fit on a single line."
- The active destination has a filled icon. The inactive ones are outlined.
- A small badge marks an update. A large badge carries a count.
- "Re-selecting the currently active destination should reset the scroll position to the top."
- A bottom sheet may cover the bar for a while. "Don't hide the navigation bar on scroll when a screen reader is active."

### 1.7 Material 3: top app bar and badges

- [App bars][m3-appbars]:
  - "App bars should only have one action, two if necessary."
  - They "can also include global product controls, such as search or notifications".
  - "In addition to a trailing avatar, search app bars can have up to two trailing icons on mobile."
  - In medium and large app bars, "Don't truncate the headline text". Wrap it to two lines at most.
- [Badges][m3-badges]:
  - Badges go on the "navigation bar, navigation rail, app bars, and tabs".
  - "In navigation bars, hide the badge once the destination has been selected."
  - "Use a small badge when spaces are tightly constrained, such as app bars."
  - A badge holds four characters at most, counting a "+".

### 1.8 Material 3: lists and bottom sheets

- [Lists][m3-lists]:
  - An item can have a leading avatar (a picture or text), a leading icon or media, a label, supporting text, trailing text and a trailing icon.
  - "Place supporting visuals and primary text in the same position in each list item." "Limit supporting text to one to three lines."
  - "A leading icon should provide a quick visual cue." "A trailing icon shows an item's status, like locked or pinned. It isn't interactive." Trailing text holds details "such as a price, count, or other details".
  - "Use an expressive, circular avatar to represent a person or entity."
  - "Use gaps for contained lists". "Limit dividers to uncontained or complex lists."
  - Expressive segmented lists round a group's outer corners (16 dp) more than its inner ones (4 dp) ([specs][m3-lists-specs]).
  - "Lists should extend edge-to-edge in compact windows. Selecting a list item should open a page with the details."
- [Bottom sheets][m3-sheets]:
  - They "display supplementary content and actions on a mobile screen".
  - A standard sheet sits beside the main view, like location details over a map. A modal sheet blocks the view, "as an alternative to inline menus or simple dialogs".
  - A modal sheet's starting height "is capped at 50% of the screen height".
  - People close it with an action, the scrim, a swipe down or a close control. A drag handle moves it between preset heights.

---

## 2. The six apps at a glance

| App | Bottom tabs | Notifications | Profile | Sources |
| --- | --- | --- | --- | --- |
| Playtomic | 3: Home, Community, Profile | Inbox not found. Notification settings sit in the profile menu | A tab | [App Store][pt-as], [help][pt-help-community] |
| FotMob | 4 icons in a floating bar, plus a separate round button. A help article names Matches (bottom left) and Leagues | A bell beside Follow on a league page | Not found | [App Store][fm-as], [Google Play][fm-gp], [help][fm-help] |
| Sofascore | 4: Soccer, Favorites, Never Miss, Fantasy. Sofascore's post names them Sport, Favourites, Feed and Fantasy | An inbox icon with a red dot in the header, and a Notifications quick link | An icon at the right of the header (inferred, not confirmed) | [App Store][ss-as], [post][ss-home] |
| OneFootball | Not visible in any store screenshot | A bell on a league page | An avatar at the top left of Matches | [App Store][of-as], [Google Play][of-gp] |
| Apple Sports | None. A button at the top right opens My Teams, each league, search and the account | Live Activities on the Lock Screen, per team | The account, inside the top-right menu | [App Store][as-as], [how-to][as-howto] |
| Strava | 5: Home, Maps, Record, Groups, You | A bell at the top right of Home | The You tab | [App Store][st-as], [support][st-notif] |

Selected tabs: Playtomic, Sofascore and Strava use a filled icon with a coloured label, and Sofascore adds a light pill behind it. Playtomic's unselected tabs are outlined and grey ([Playtomic][pt-as], [Sofascore][ss-as], [Strava][st-as]).

---

## 3. Pattern catalogue

### 3.1 Home: what leads

#### H1. Action shortcuts first

- **Seen:**
  - Playtomic's Home opens with four round shortcuts: "Book a court", "Learn", "Compete" and "Find a match". "Find a match" carries a count badge (32). Sections follow, each with "See all", such as "Improve your level" with a class card marked "Booked" and a green dot ([App Store][pt-as]).
  - Its help centres send players to "the Compete tab you will find on the home screen" ([help][pt-help-compete]) and say "From the home screen, tap Book a court" ([help][pt-help-club]).
- **Under FootConnect's rules:**
  - A shortcut is an icon plus a label, which fits the icon rule.
  - Lime could go to one shortcut at most, the screen's primary action, so the rest need a neutral surface.
  - Four shortcuts across a 393 pt screen leave about 90 pt each, after 16 pt margins. A label 30% longer in French would need two lines.
  - A count on a shortcut is a badge. The HIG keeps badges for critical information.

#### H2. A personal snapshot first

- **Seen:**
  - Strava: "At the top of your home feed, you'll see a weekly snapshot of your training". Tapping "See More" opens the You tab ([Strava Stories][st-goals]).
  - Its feed cards lead with a row of numbers under small labels ("Distance", "Time", "Elevation", "Achievements"), then the photo ([App Store][st-as]).
- **Under FootConnect's rules:**
  - This is "numbers before sentences". Elo (or Unranked), the Algiers rank and reliability could be a row of labelled numbers, like the desktop's Today tiles ([desktop brief](../design/desktop-revamp-2026-12.md)).
  - Reliability shows `NEW` under three Bookings and always shows its counts ([design.md](../design.md)). Its tile carries a word and small counts, not one big number.

#### H3. What you follow first

- **Seen:**
  - Apple Sports' Home starts with a "My Teams" section, then a section per league, each header with a chevron ([App Store][as-as]). Apple says it "puts users' favorite leagues and teams front and center" ([Newsroom][as-news]).
  - Sofascore lets people "pin the leagues that matter most" on Home "and even reorder them" ([post][ss-home]).
  - FotMob's league order is "the order used for your main Matches view" ([help][fm-help]).
- **Under FootConnect's rules:**
  - A Player has one active Team, so "what you follow" shrinks to that Team's next match and what it has due.
  - The section header with a chevron maps to a titled panel with "See all".

#### H4. A day switcher on top

- **Seen:** FotMob (Yesterday, Today, Tomorrow), OneFootball (Yesterday, Today, Tomorrow, then dates) and Apple Sports (Yesterday, Today, Upcoming) put a day strip above the list ([FotMob][fm-as], [OneFootball][of-as], [Apple Sports][as-as]).
- **Under FootConnect's rules:** these apps list hundreds of matches a day, while a Team plays a few a week. A day strip matches picking a Slot (D4) more than it matches Home.

#### H5. Actions due first

- **Seen:**
  - None of the six apps' store screenshots shows a Home led by a list of things to do. The nearest are Playtomic's count on "Find a match" ([App Store][pt-as]) and Sofascore's quick link to Notifications ([post][ss-home]).
  - FootConnect's desktop leads Today with the day's numbers, including actions due, and a Needs your action panel ([design.md](../design.md)). Spec 15's Player Home puts its Needs your action card first ([Spec 15 brief](../design/mobile-revamp-2026-12.md)).
- **Under FootConnect's rules:** the viewer action queue already sends these items. The first item can hold the screen's lime button, as Spec 15 does.

#### H6. A discovery feed

- **Seen:** Playtomic's "For your level" open-match cards with a "NEW MATCH" tag ([App Store][pt-as]), Sofascore's new Trending tab ([post][ss-home]) and Strava's feed ([App Store][st-as]).
- **Under FootConnect's rules:** this maps to recommended opponents, which [design.md](../design.md) lists for Home. Each opponent card could carry a Team mark, Elo, distance and reliability. The API sends `distanceKm` with each recommendation (`packages/shared/src/matchmaking.ts`).

### 3.2 Team standing

#### S1. The rating as a number beside the name

- **Seen:**
  - Playtomic puts each player's level in a small lime-green pill beside the photo on match cards.
  - The profile shows the current level in a lime circle on a chart ([Google Play][pt-gp], [App Store][pt-as]).
- **Under FootConnect's rules:**
  - Elo is a number in tabular figures.
  - A lime pill around it would give lime a second job, so a neutral chip or a plain number fits the rules.
  - Unranked is a word, not a number.

#### S2. A confidence measure beside the rating

- **Seen:** Playtomic shows "Current level reliability 56%" with a "MEDIUM" pill. Its help centre: "The percentage of the reliability represents how reliable your level is", and "the lower the percentage, the more it varies" ([help][pt-help-profile], [Google Play][pt-gp]).
- **Under FootConnect's rules:** this is the same word with a different meaning. FootConnect's reliability says whether a Team honours its Bookings ([design.md](../design.md)). Copying Playtomic's layout would invite Playtomic's reading, so the label has to say what is measured.

#### S3. The record under the name

- **Seen:**
  - Apple Sports prints each team's record under its name on the game card ("1-3", "2-2").
  - Before kick-off, it shows records where the scores will go ([App Store][as-as]).
  - Sofascore's feed cards do the same ("Warriors 8-3") ([App Store][ss-as]).
- **Under FootConnect's rules:**
  - TeamRating and the leaderboard send wins, draws and losses (`packages/shared/src/rating.ts`).
  - A football record has three numbers, so it is longer than a win-loss record and needs a legend or letters ("5W 2D 1L").
  - Before kick-off, a match card could show both Teams' Elo in the score slot instead.

#### S4. Recent form as result chips

- **Seen:**
  - OneFootball's pre-match tab shows "Recent form" as letter chips beside the crest: a green W, a red L ([App Store][of-as]).
  - Sofascore's player page shows "Recent form" as green score pills ("3-0") above the opponents' faces ([App Store][ss-as]).
  - FotMob's league table has a "Form" view ([Google Play][fm-gp]).
- **Under FootConnect's rules:**
  - Letters carry the meaning, so the chips pass the "not colour alone" rule.
  - Green and red already mean confirmed and disputed. Form chips would give them a second meaning, or stay neutral.
  - The API has no form field. Each rating history row has an actual score of 1, 0.5 or 0, though ([design.md](../design.md), `packages/shared/src/rating.ts`). So one page of `getTeamRatingHistory` holds the last five results.

#### S5. Rank with movement

- **Seen:**
  - Sofascore's player page: "Current Ranking", a down arrow, "2nd (9450 PTS)" ([App Store][ss-as]).
  - OneFootball's league table tints the position by zone and shows movement arrows ([App Store][of-as]).
- **Under FootConnect's rules:**
  - The leaderboard sends a rank but not the previous one, so arrows need new data.
  - A zone tint is colour alone unless it is labelled.

#### S6. A progression chart

- **Seen:** Playtomic's "Level progression" chart, filtered by "5 results", "10 results" or "All results", with "Last matches · See all" below ([Google Play][pt-gp]).
- **Under FootConnect's rules:** rating history holds the rating after each verified match, so an Elo line needs no API change. A chart needs a text version for screen readers.

#### S7. Totals as labelled tiles

- **Seen:**
  - Playtomic's profile statistics: total matches, wins, and "effectiveness, which is the percentage of your last 10 matches that you won" ([help][pt-help-profile]). An App Store screenshot shows "Matches Played 38" and "Win Rate 72%" ([App Store][pt-as]).
  - Strava's activity page is a grid of labelled numbers ([App Store][st-as]).
- **Under FootConnect's rules:** this fits "numbers before sentences" and the desktop's stat tiles. Matches played and the record come from TeamRating.

#### S8. Only the two rows that matter

- **Seen:** OneFootball's pre-match tab shows a "Live table" with only the two teams' rows ([App Store][of-as]).
- **Under FootConnect's rules:**
  - A match page could show both Teams' leaderboard rows: rank, Elo, record and reliability.
  - Home finds its own rank today by reading the first 50 leaderboard rows (`apps/mobile/src/screens/HomeScreen.tsx`). The same works for two Teams only while both are in the top 50.

### 3.3 Match card in lists

#### M1. A centred fixture row

- **Seen:**
  - FotMob: home name and crest, the kick-off time or score in the middle, then the away crest and name, in one card per competition ([App Store][fm-as]).
  - Apple Sports: the crest above the name on each side, big scores, and a centre column with the league, the clock and the state. A star marks a followed team ([App Store][as-as]).
- **Under FootConnect's rules:**
  - This is the natural Team v Team shape, with Team marks.
  - A Team name can run to 50 characters (`packages/shared/src/team.ts`) and gets a third of 393 pt here.
  - At the largest text sizes the HIG suggests stacking and fewer columns, so this row needs a stacked fallback.

#### M2. A stacked two-line row

- **Seen:** OneFootball puts the home crest and name over the away crest and name, with the time or score in a column on the right and a faint follow star ([App Store][of-as]).
- **Under FootConnect's rules:**
  - Long names and large text fit better than in M1.
  - The right-hand column can hold the time and a status word plus icon.

#### M3. A card that carries the whole Booking

- **Seen:**
  - Playtomic's open-match card shows "Friday 30 May | 10:00h", "Booked court" with a green check, and the distance and area ("0,3km · Madrid").
  - The players follow, two against two, with photos, names and levels. An empty place reads "Available" with a plus.
  - Then the type and level range ("Competitive · Level 1.5 – 2.5"), and the price and duration ("5 € 90 min") ([App Store][pt-as], [Google Play][pt-gp]).
- **Under FootConnect's rules:**
  - This is the closest to FootConnect's next-match card. Its parts map one to one:
    - the day and time
    - the Booking status as a word plus an icon
    - the Pitch and its distance
    - the two Teams in place of players
    - the Game Option: Format, Duration and Price
  - Playtomic shows the price in its brand colour. Here it would be plain text in tabular figures.

#### M4. Grouped by competition

- **Seen:** FotMob groups rows in a collapsible card per competition, headed by a flag, the name and a chevron, with "Hide all" ([App Store][fm-as], [help][fm-help]). Apple Sports uses league sections with chevron headers ([App Store][as-as]).
- **Under FootConnect's rules:** FootConnect has no competitions. The same grouping could follow the day ("Today", "Tomorrow", "Sat 12 Dec") or the state (to play, score due, verified).

### 3.4 Match page

#### P1. A scoreboard header

- **Seen:**
  - FotMob, Sofascore and OneFootball open a match as its own page. The header shows the crest above the name on each side, a big score between them, and the state under it ("Full time", "Finished", "Full-Time") ([FotMob][fm-as], [Sofascore][ss-as], [OneFootball][of-as]).
  - Apple Sports does the same in a sheet, on a gradient of both teams' colours ([App Store][as-as]).
- **Under FootConnect's rules:**
  - The score goes in tabular figures.
  - Barlow Condensed is kept for tab titles, so a big score would be Inter unless the rule changes.
  - The state under the score is a status word plus an icon: Verified with a green shield, Disputed with a red alert, Score due with an amber pen.
  - FootConnect's data has no Team colours.

#### P2. The time in the score slot before kick-off

- **Seen:** OneFootball's pre-match header shows "Sat, 2 Jan / 16:00" where the score will go ([App Store][of-as]). Apple Sports shows records in that place ([App Store][as-as]).
- **Under FootConnect's rules:** "Tomorrow, 19:00" in the score slot follows the time rule. Each Team's Elo could sit under its name.

#### P3. Scorers under each side

- **Seen:** FotMob, Sofascore and OneFootball list scorers and minutes under each team ([FotMob][fm-as], [Sofascore][ss-as], [OneFootball][of-as]).
- **Under FootConnect's rules:** FootConnect records only the final score, from three parties. There are no scorers to show.

#### P4. A header that shrinks on scroll

- **Seen:** FotMob's header shrinks to crest, score, crest as the page scrolls ([App Store][fm-as]). The HIG's large title turns into a standard title the same way ([Toolbars][hig-toolbars]).
- **Under FootConnect's rules:** this keeps the score in view on a long page. A compact scoreboard is custom work. The native large title only shrinks text.

#### P5. Tabs under the header

- **Seen:**
  - FotMob: Facts, Commentary, Lineup, Table, Stats, H2H.
  - Sofascore: Details, Commentary, AI Insights, Lineups, Statistics.
  - OneFootball: Overview, Live Ticker, Line-up, Chat, Stats, Table, H2H. Before kick-off: Overview, Preview, Line-up, Predictions.
  - Apple Sports: Stats, Play-By-Play, Standings.
  - Sources: [FotMob][fm-as], [Sofascore][ss-as], [OneFootball][of-as], [Apple Sports][as-as].
- **Under FootConnect's rules:** a FootConnect match has three parts today: lineup, Booking and timeline, shown as accordions in Spec 15. These apps use tabs for three to seven parts.

#### P6. The lineup on a pitch

- **Seen:**
  - FotMob draws a green pitch. Each player has a photo, number, name and a coloured rating, and the formation sits below ("4-3-3") ([App Store][fm-as]).
  - Sofascore's lineup has chips that switch what each marker shows: rating, club, age, height and more ([post][ss-lineups]).
- **Under FootConnect's rules:**
  - FootConnect has formations and lineups per Format, which Captains set.
  - A green field breaks the dark palette, so the pitch would be drawn in surface tones.
  - Players have photos or initials.

#### P7. Paired stat rows

- **Seen:**
  - FotMob: a possession bar in each team's colour, and xG with the higher value in a team-colour pill ([App Store][fm-as]).
  - OneFootball: "46% Possession 54%", with the higher value in a green pill ([App Store][of-as]).
  - Apple Sports: paired rows with team-colour bars ([App Store][as-as]).
- **Under FootConnect's rules:**
  - FootConnect has no match stats.
  - The same shape could compare the two Teams before a match: Elo, record, reliability and distance.
  - Marking the higher value needs weight or a neutral tint, since lime and the status colours are taken.

#### P8. A timeline down the middle

- **Seen:** Sofascore's Details tab lists home events on the left and away events on the right, each with its minute ([App Store][ss-as]).
- **Under FootConnect's rules:** FootConnect's timeline holds lifecycle events: challenge, Booking, scores submitted, verified. They belong to the match, not to one side.

#### P9. Venue and directions

- **Seen:**
  - Playtomic's club page carries the address. The club profile lists phone, website, "Address (to get directions)" and opening hours ([help][pt-help-club]).
  - Apple Sports 4.7 added weather for each event: temperature, wind, precipitation and humidity ([App Store][as-as]).
  - The score apps' screenshots show no directions.
- **Under FootConnect's rules:** Spec 15 already names the Pitch with its address and opens the maps app from "Directions". Weather would be new data.

#### P10. A result the other side confirms

- **Seen:**
  - In Playtomic, after one player uploads a score, the others must "accept the result, in order for the level to fluctuate" ([help][pt-help-results]).
  - Its result card shows set scores in columns, "Win" with an up arrow, and the level change ("Up +0.07") ([Google Play][pt-gp]).
- **Under FootConnect's rules:**
  - This parallels three-party consensus.
  - The result card maps to Spec 15's verified line, "Win · 2–0 · +16 Elo, now 1012".
  - FootConnect shows no Elo change before verification: Home "never shows a rating gain that didn't happen" ([design.md](../design.md)).

### 3.5 Team identity without uploaded logos

#### I1. Official crests

- **Seen:** the score apps all rely on official crests and player photos ([FotMob][fm-as], [Sofascore][ss-as], [OneFootball][of-as], [Apple Sports][as-as]).
- **Under FootConnect's rules:** amateur Teams have none. Team has a `logoUrl`, but it stays empty until uploads arrive (Vault scope I).

#### I2. Three-letter codes

- **Seen:** Apple Sports' line score and Live Activities use three-letter codes, such as "BAL", "KC", "ARS" and "NEW" ([App Store][as-as]).
- **Under FootConnect's rules:** this needs a short code per Team. The API sends only the name (2 to 50 characters), so a code would be derived, and could clash, or entered by the Captain.

#### I3. Team colours

- **Seen:**
  - Apple Sports tints the game card and Live Activities with both teams' colours ([App Store][as-as]).
  - FotMob and Apple Sports colour stat bars by team ([FotMob][fm-as], [Apple Sports][as-as]).
- **Under FootConnect's rules:**
  - Team has no colour.
  - A colour derived from the Team would add a palette beside lime and the status colours, and must never read as a status.
  - Colour alone can't tell Teams apart ([Accessibility][hig-a11y]).

#### I4. Initials in a shape

- **Seen:**
  - Apple's Mail example shows "the sender's contact photo or initials" ([Typography][hig-type]).
  - Material's list item has a "leading avatar text" slot: "Use an expressive, circular avatar to represent a person or entity" ([Lists][m3-lists]).
- **Under FootConnect's rules:**
  - The initials come from the name, so no upload and no new data.
  - The app already draws a picture or initials in a circle, for Players and Teams alike (`apps/mobile/src/components/team/PlayerAvatar.tsx`).
  - A neutral raised surface with primary text keeps lime and the status colours free.
  - A shape other than a circle, such as a shield or a rounded square, could tell Teams apart from Players, who share the circle today.

#### I5. Facts beside the mark

- **Seen:** Apple Sports puts the record under the name ([App Store][as-as]). Playtomic puts the level beside the face ([App Store][pt-as]).
- **Under FootConnect's rules:** Elo or the record under the name tells apart two Teams with the same initials.

### 3.6 Lists: challenges, Bookings and notifications

#### L1. The four-part row

- **Seen:** Material's list item has a leading avatar, icon or media, a label, one to three lines of supporting text, and trailing text or an icon ([Lists][m3-lists]). Apple's rows have a small leading image beside a label, and short titles ([Lists and tables][hig-lists]).
- **Under FootConnect's rules:** a challenge or Booking row could have:
  - a leading Team mark
  - the other Team as the label
  - "Tomorrow, 19:00 · 5v5" as supporting text
  - the status word and icon at the end

  A 56 pt row has room for two lines.

#### L2. A chevron only when the row goes deeper

- **Seen:**
  - The HIG: "A disclosure indicator reveals the next level in a hierarchy; it doesn't show details about the item" ([Lists and tables][hig-lists]).
  - Apple Sports and FotMob put chevrons on section headers that open a fuller list ([Apple Sports][as-as], [FotMob][fm-as]).
- **Under FootConnect's rules:** under the HIG's split, a row that pushes the match page takes a chevron. A row that opens a details sheet is closer to the info button's job.

#### L3. The status in the row, as a word and an icon

- **Seen:**
  - Playtomic: "Booked court" with a green check, and "Booked" with a green dot ([App Store][pt-as]).
  - Material: "A trailing icon shows an item's status, like locked or pinned. It isn't interactive." ([Lists][m3-lists])
- **Under FootConnect's rules:**
  - This already matches the status rule.
  - A status at the end of the row takes width from the label. Longer French status words may need to move to the supporting line.

#### L4. Numbers at the end of the row

- **Seen:**
  - Material puts details "such as a price, count, or other details" in trailing text ([Lists][m3-lists]).
  - OneFootball's team page ends each player row with the shirt number in large type ([App Store][of-as]).
- **Under FootConnect's rules:** Elo on opponent rows, the Price on Game Option rows and a deadline ("Due in 5 h") on action rows, all in tabular figures.

#### L5. Yours versus open

- **Seen:**
  - Playtomic's Matches screen splits "Available" and "Your matches" with a segmented control, with chips for sport, club and date ([App Store][pt-as]).
  - Sofascore's Favorites splits Ticket Tracker, Teams, Competitions and Athletes ([App Store][ss-as]).
- **Under FootConnect's rules:** Play already splits Received and Sent challenges this way (Spec 15). Bookings could split upcoming and past.

#### L6. Section headers with "See all"

- **Seen:** Playtomic ("Improve your level · See all", "Last matches · See all") and Apple Sports ("My Teams" with a chevron) ([Playtomic][pt-as], [Google Play][pt-gp], [Apple Sports][as-as]).
- **Under FootConnect's rules:** this maps to titled panels. "See all" is a link, and links are one of lime's jobs.

#### L7. Space, not lines

- **Seen:** Material: "Use gaps for contained lists" and limit dividers to uncontained or complex lists ([Lists][m3-lists]). FotMob groups rows in cards ([App Store][fm-as]).
- **Under FootConnect's rules:** cards on the page, separated by space, match the desktop's panels.

#### L8. Uppercase section labels

- **Seen:** OneFootball's team page uses the section labels "COACH", "GOALKEEPER" and "DEFENCE" ([App Store][of-as]).
- **Under FootConnect's rules:** this breaks the no-ALL-CAPS rule. Sentence-case panel titles do the same job.

#### L9. Notifications as a feed

- **Seen:** Sofascore's Never Miss feed has "For you", "Popular" and "Country" chips over "Game recap" cards with records and a date pill ([App Store][ss-as]).
- **Under FootConnect's rules:** FootConnect's notifications are events from its own loop, each linking to the action it needs ([design.md](../design.md)), not news. A row per event with a leading icon for its kind fits L1.

### 3.7 Navigation and header actions

#### N1. How many tabs

- **Seen:**
  - Playtomic has 3 tabs, Sofascore 4, FotMob 4 plus a separate round button, Strava 5 and Apple Sports none (part 2).
  - The HIG says fewer is easier and to avoid a More tab ([Tab bars][hig-tabs]). Material says three to five ([Navigation bar][m3-navbar]).
- **Under FootConnect's rules:**
  - Today there are five: Home, Teams, Play, Notifications and Profile.
  - Four or five both fit the guidelines. Three would move Teams or Play somewhere else.
  - An action in the bar, such as "Find an opponent", goes against both guidelines.

#### N2. Labels

- **Seen:**
  - Playtomic's and Strava's labels are single words. Sofascore's "Never Miss" is two.
  - The HIG asks for "single words whenever possible". Material asks for "1-2 words" and says never to shrink, wrap or cut them ([Tab bars][hig-tabs], [Navigation bar][m3-navbar]).
- **Under FootConnect's rules:**
  - "Notifications" is the longest label today and needed shrink-to-fit on a 393 pt screen ([#200](https://github.com/titaosahraoui/Project_Foot/issues/200)).
  - Every label also needs room for French strings about 30% longer.

#### N3. A floating bar

- **Seen:**
  - FotMob and Sofascore show the tab bar as a floating capsule on iOS. Sofascore puts a light pill behind the selected tab ([FotMob][fm-as], [Sofascore][ss-as]).
  - The HIG's iOS tab bar floats on Liquid Glass ([Tab bars][hig-tabs]).
- **Under FootConnect's rules:**
  - Whether Expo 58 gives the system bar is #197's question.
  - The HIG warns against tab labels that share the content's colour. A lime active tab is fine unless lime content scrolls under the bar.
  - Lucide icons are drawn as strokes, while both guidelines prefer a filled icon for the selected tab.

#### N4. Notifications behind a bell on Home

- **Seen:**
  - Strava: "In the mobile app, there is a bell icon in the upper-right corner of the Home tab." ([support][st-notif])
  - Material app bars "can also include global product controls, such as search or notifications" ([App bars][m3-appbars]).
  - Sofascore has an inbox icon with a red dot in the header and a Notifications quick link ([App Store][ss-as], [post][ss-home]).
- **Under FootConnect's rules:**
  - This frees a tab and drops the longest label.
  - The unread count moves from a tab badge to the bell. Material calls for a small badge in app bars.
  - The bell is reachable from Home only, unless other headers carry it too.

#### N5. Notifications as a tab

- **Seen:**
  - Of the five apps whose tabs could be seen, none has a tab named Notifications.
  - The closest is Sofascore's "Never Miss", probably the tab its post calls Feed ([post][ss-home]). It is a feed of stories, not an inbox ([App Store][ss-as]).
- **Under FootConnect's rules:**
  - This is today's design.
  - The unread badge stays in view on every screen, but it costs a tab and the longest label.
  - Material would hide the badge once the tab is opened ([Badges][m3-badges]).

#### N6. Profile as a tab

- **Seen:**
  - Playtomic has a Profile tab. Matches, "Upload a score" and Settings hang off a menu at its top right ([help][pt-help-results], [help][pt-help-community]).
  - Strava has a You tab, with settings behind an icon at its top right ([support][st-notif]).
- **Under FootConnect's rules:** Profile holds identity, the player card and the prompt for missing fields ([design.md](../design.md)). A profile tab could also hold settings and sign-out.

#### N7. Profile as a header avatar

- **Seen:**
  - OneFootball's Matches screen has an avatar at the top left, beside the title ([App Store][of-as]).
  - Strava's Home has an avatar on the left of its header ([App Store][st-as]).
  - Material's search app bar allows a trailing avatar ([App bars][m3-appbars]).
- **Under FootConnect's rules:** this frees a tab. The avatar is a 44 pt target in the large-title row, beside any other header actions.

#### N8. Header actions in groups

- **Seen:**
  - FotMob groups "Live" and a calendar in one capsule, with the menu in its own circle. On the match page, share and follow sit together on the right ([App Store][fm-as]).
  - The HIG allows three groups at most ([Toolbars][hig-toolbars]). Material allows one action, two if needed ([App bars][m3-appbars]).
- **Under FootConnect's rules:** Spec 15 puts a tab's actions on the right of its large title. A bell plus one action stays within both guidelines.

#### N9. Search as a trailing tab

- **Seen:**
  - The HIG allows a search tab at the trailing end ([Tab bars][hig-tabs]).
  - FotMob's separate round button sits in that place, but this note could not confirm that it is search.
- **Under FootConnect's rules:** FootConnect has no text search. Finding an opponent is matchmaking.

#### N10. Badges

- **Seen:**
  - The HIG's badge is a red oval kept for critical information ([Tab bars][hig-tabs]).
  - Material hides a badge once its destination is open, uses small badges in app bars, and caps a badge at four characters ([Badges][m3-badges]).
  - Playtomic puts a badge on a Home shortcut ([App Store][pt-as]).
- **Under FootConnect's rules:**
  - Spec 15 badges Home (actions due), Teams (invitations) and Notifications (unread).
  - Actions due with deadlines meet the HIG's "critical" bar.
  - Red is also FootConnect's disputed colour.

#### N11. No tab bar

- **Seen:** Apple Sports has no tab bar. "To navigate to views specific for each supported league, tap the button in the upper-right corner, then tap any league name." The same button opens editing, search, the account and Live Activities ([how-to][as-howto]).
- **Under FootConnect's rules:** this suits an app that is mostly read. FootConnect's Player moves between at least three areas each week, which is the case Material gives for a navigation bar.

#### N12. Tapping the current tab again

- **Seen:** Material: "Re-selecting the currently active destination should reset the scroll position to the top." ([Navigation bar][m3-navbar])
- **Under FootConnect's rules:** this is a behaviour to check in each of #197's tab bar options.

### 3.8 Details: sheets or pushed screens

#### D1. A pushed page for the main thing

- **Seen:**
  - FotMob and OneFootball open a match as a full page with a back button ([FotMob][fm-as], [OneFootball][of-as]).
  - Playtomic pushes a club page: a photo, a back arrow, the name and address, and a heart, then tabs for Home, booking, open matches and competitions ([App Store][pt-as]).
  - Material: "Selecting a list item should open a page with the details." ([Lists][m3-lists])
- **Under FootConnect's rules:** this fits the match, the challenge, the Pitch with its Game Options, and the Team. Each has its own actions and is linked from notifications.

#### D2. A sheet for a quick look

- **Seen:**
  - FotMob shows a player as a sheet with a grabber over the dimmed match page ([App Store][fm-as]).
  - Apple Sports opens a game as a card: "Tap a game for more details", and "swipe down from the game card screen to return to scores". People swipe sideways between live games ([support][as-scores], [support][as-live], [App Store][as-as]).
  - Strava's "Choose a Sport" is a sheet with a grabber over the map ([App Store][st-as]).
- **Under FootConnect's rules:**
  - This fits a Booking's details, like the desktop's Booking panel, and also an opponent's summary or a player in a lineup.
  - The HIG allows one sheet at a time, so a sheet can't open another sheet.

#### D3. A sheet for a short task

- **Seen:**
  - The HIG keeps sheets for "a simple task" and suggests the medium detent for progressive disclosure ([Sheets][hig-sheets]).
  - Material's modal sheet is "an alternative to inline menus or simple dialogs" and starts at half the screen or less ([Bottom sheets][m3-sheets]).
- **Under FootConnect's rules:**
  - Spec 15 already uses form sheets for the Booking confirmation and for score entry.
  - Answering a challenge, choosing a Game Option and setting availability are short tasks of the same size.
  - While a sheet is open, its main button is the one lime action.

#### D4. A full screen for longer flows

- **Seen:**
  - The HIG: "For complex or prolonged user flows, consider alternatives" to a sheet, and avoid a modal "that feels like an app within your app" ([Sheets][hig-sheets], [Modality][hig-modality]).
  - Playtomic books on the club page, top to bottom:
    - a day strip
    - length chips ("60 min", "90 min", "120 min")
    - a five-column time grid, with taken times struck through
    - a "Show available slots only" switch
    - a full-width "Book" button ([App Store][pt-as])
- **Under FootConnect's rules:**
  - The Booking flow (Pitch, Game Option, Slot, review) has several steps. Spec 15 runs them as pushed steps with a review sheet at the end.
  - Playtomic's length chips map to Game Options in the agreed Format.
  - Struck-through times need data the API doesn't send: it returns only open Slots, each with a start, an end and a price (`availableSlotSchema` in `packages/shared/src/pitch.ts`).

#### D5. Sheet heights

- **Seen:** the HIG's large and medium detents, with a grabber ([Sheets][hig-sheets]). Material starts a modal sheet at half the screen or less ([Bottom sheets][m3-sheets]).
- **Under FootConnect's rules:**
  - A half-height details sheet leaves the list in view above it. That is the phone's version of the desktop's side panel.
  - Large text pushes content past half height, so the sheet must scroll or grow.

---

## 4. What the API sends for these patterns

| Pattern | Needs | Sent today? | Where |
| --- | --- | --- | --- |
| Initials (I4) | Team name | Yes | `packages/shared/src/team.ts` |
| Logo (I1) | `logoUrl` | The field exists. It stays empty until uploads (Vault scope I) | `team.ts` |
| Three-letter code (I2) | Short code | No | `team.ts` |
| Team colour (I3, P1, P7) | Colour | No | `team.ts` |
| Record and totals (S3, S7) | Matches played, wins, draws, losses | Yes | `rating.ts`, `team.ts` |
| Recent form (S4) | Last results | Can be derived: rating history rows carry an actual score of 1, 0.5 or 0 | `rating.ts`, [design.md](../design.md) |
| Elo line (S6) | Rating after each match | Yes, in rating history | `rating.ts` |
| Rank (S5, S8) | Rank | Yes, in the leaderboard, by page | `rating.ts` |
| Rank movement (S5) | Previous rank | No | `rating.ts` |
| Distance (H6, M3) | Distance in km | Yes, on recommendations | `matchmaking.ts` |
| Taken times (D4) | Times that are booked | No, only open Slots | `pitch.ts` |
| Scorers and match stats (P3, P7) | Goals and events | No: final score only | [design.md](../design.md) |
| Weather (P9) | Forecast | No | none |

---

## 5. Viable options (no choice made)

[#200](https://github.com/titaosahraoui/Project_Foot/issues/200) and [#201](https://github.com/titaosahraoui/Project_Foot/issues/201) decide.

**Tabs (#200):**

1. **Five tabs, as today.** Notifications stays a tab with an unread badge (N5). Its label is the one that needed shrink-to-fit.
2. **Four tabs, Notifications behind a bell on Home.** This is Strava's pattern and #200's starting lean (N4). The unread count moves to a small header badge.
3. **Four tabs, Profile as a header avatar.** This is OneFootball's and Material's pattern (N7). Notifications keeps its tab.
4. **Three tabs, like Playtomic.** Home, one tab for the loop (Play with Teams), and Profile (N1). This is Material's minimum.

**Home (#201):**

1. **Numbers first.** Elo, rank and reliability as tiles, like Strava's snapshot and the desktop's Today (H2, S7).
2. **Actions first.** Needs your action with the lime button, as Spec 15 and the desktop do (H5).
3. **Shortcuts first.** Round actions with an icon and label, like Playtomic (H1).
4. **Next match first.** A Playtomic-style card that carries the whole Booking (M3).

**Team marks (map: not yet specified):**

1. **Initials in a neutral shape.** No new data (I4).
2. **Initials plus a derived colour or code.** These need new rules or fields (I2, I3).
3. **Wait for uploads.** Vault scope I (I1).

**Details:**

1. **Sheets for quick looks and short tasks, pushed pages for the match, challenge, Pitch and Team** (D1, D2, D3).
2. **Pushed pages everywhere, sheets only for confirmations,** as Spec 15 does today (D3, D4).

---

## Sources

Guidelines:

- Apple HIG: [Tab bars][hig-tabs], [Toolbars][hig-toolbars], [Lists and tables][hig-lists], [Sheets][hig-sheets], [Modality][hig-modality], [Typography][hig-type], [Accessibility][hig-a11y]
- Apple developer: [`UILargeContentViewerInteraction`][uikit-lcv], [WWDC19 session 261][wwdc19-261]
- React Native: [Accessibility][rn-a11y]
- Material 3: [Navigation bar][m3-navbar], [App bars][m3-appbars], [Badges][m3-badges], [Lists][m3-lists] and [specs][m3-lists-specs], [Bottom sheets][m3-sheets]

Apps:

- Playtomic: [App Store][pt-as], [Google Play][pt-gp], help: [profile sections][pt-help-profile], [uploading results][pt-help-results], [Community][pt-help-community], [matches and matchdays][pt-help-compete], [how players contact a club][pt-help-club]
- FotMob: [App Store][fm-as], [Google Play][fm-gp], [adding and hiding leagues][fm-help]
- Sofascore: [App Store][ss-as], [new Home screen, 16 October 2025][ss-home], [redesigned lineups, 3 December 2024][ss-lineups]
- OneFootball: [App Store][of-as], [Google Play][of-gp]
- Apple Sports: [App Store][as-as], [Newsroom, 21 February 2024][as-news], [View schedules and scores][as-scores], [Follow games in real time][as-live], [How to use Apple Sports][as-howto]
- Strava: [App Store][st-as], [notifications][st-notif], [setting goals][st-goals]

[hig-tabs]: https://developer.apple.com/design/human-interface-guidelines/tab-bars
[hig-toolbars]: https://developer.apple.com/design/human-interface-guidelines/toolbars
[hig-lists]: https://developer.apple.com/design/human-interface-guidelines/lists-and-tables
[hig-sheets]: https://developer.apple.com/design/human-interface-guidelines/sheets
[hig-modality]: https://developer.apple.com/design/human-interface-guidelines/modality
[hig-type]: https://developer.apple.com/design/human-interface-guidelines/typography
[hig-a11y]: https://developer.apple.com/design/human-interface-guidelines/accessibility
[uikit-lcv]: https://developer.apple.com/documentation/uikit/uilargecontentviewerinteraction
[wwdc19-261]: https://developer.apple.com/videos/play/wwdc2019/261/
[rn-a11y]: https://reactnative.dev/docs/accessibility
[m3-navbar]: https://m3.material.io/components/navigation-bar/guidelines
[m3-appbars]: https://m3.material.io/components/app-bars/guidelines
[m3-badges]: https://m3.material.io/components/badges/guidelines
[m3-lists]: https://m3.material.io/components/lists/guidelines
[m3-lists-specs]: https://m3.material.io/components/lists/specs
[m3-sheets]: https://m3.material.io/components/bottom-sheets/guidelines
[pt-as]: https://apps.apple.com/us/app/playtomic-padel-pickleball/id1242321076
[pt-gp]: https://play.google.com/store/apps/details?id=com.playtomic&hl=en_US
[pt-help-profile]: https://playerhelp.playtomic.com/hc/en-gb/articles/19831576375313-What-does-each-section-of-the-Playtomic-player-profile-represent
[pt-help-results]: https://playerhelp.playtomic.com/hc/en-gb/articles/19831532392081-How-to-upload-results-from-matches-played-outside-Playtomic
[pt-help-community]: https://playerhelp.playtomic.com/hc/en-gb/articles/19831992618769-Playtomic-Community
[pt-help-compete]: https://playerhelp.playtomic.com/hc/en-gb/articles/19831982282897-How-to-Find-Matches-and-Matchdays-for-Your-League
[pt-help-club]: https://helpmanager.playtomic.com/hc/en-gb/articles/48993331219985-How-players-contact-your-club
[fm-as]: https://apps.apple.com/us/app/fotmob-soccer-live-scores/id488575683
[fm-gp]: https://play.google.com/store/apps/details?id=com.mobilefootie.wc2010&hl=en_US
[fm-help]: https://www.fotmob.com/topnews/20167-how-add-hide-leagues-fotmob
[ss-as]: https://apps.apple.com/us/app/sofascore-live-sports-scores/id1176147574
[ss-home]: https://www.sofascore.com/news/sofascores-new-home-screen-a-smarter-faster-way-to-follow-sports
[ss-lineups]: https://www.sofascore.com/news/sofascores-redesigned-lineup-feature-take-match-analysis-to-the-next-level
[of-as]: https://apps.apple.com/us/app/onefootball-live-soccer-scores/id382002079
[of-gp]: https://play.google.com/store/apps/details?id=de.motain.iliga&hl=en_US
[as-as]: https://apps.apple.com/us/app/apple-sports/id6446788829
[as-news]: https://www.apple.com/newsroom/2024/02/introducing-apple-sports-a-new-app-for-sports-fans/
[as-scores]: https://support.apple.com/guide/apple-sports-app/view-scores-apd5a38547d1/web
[as-live]: https://support.apple.com/guide/apple-sports-app/follow-games-in-real-time-apdc0cb7ad64/web
[as-howto]: https://support.apple.com/en-us/116979
[st-as]: https://apps.apple.com/us/app/strava-run-bike-walk/id426826309
[st-notif]: https://support.strava.com/en-us/articles/15402139-strava-notifications
[st-goals]: https://stories.strava.com/articles/strava-guide-set-goals-to-power-your-next-pr
