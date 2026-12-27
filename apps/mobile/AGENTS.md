# Expo HAS CHANGED

This app is on Expo SDK 58. Read the exact versioned docs at https://docs.expo.dev/versions/v58.0.0/ before writing any code.

The kit is React Native Reusables on Uniwind (ADR 0005). `components/ui/` holds React Native Reusables components, added with `pnpm --filter @footconnect/mobile ui:add` and `ui:fonts`, never edited by hand. Styles are Tailwind classes from the theme in `global.css`, which `src/lib/theme-css.ts` generates from `@footconnect/ui`.

## The kit split (Spec 16)

- **Kit, `src/components/ui/`:** `Text`, `Icon`, `Input`, `Textarea`, `Label`, `Select`, `Switch`, `Alert dialog` and `Skeleton`. 16.8 removed the kit's `Card`, `Badge`, `Toggle group` and `Tabs`. `button.tsx` stays only because `Alert dialog` imports its classes: never import it from a screen or feature component.
- **Stadium, `src/components/stadium/` (barrel `index.ts`):** the surfaces the app draws itself. It holds the backdrop, glass top bar and floating tab bar, **every button** (`Button`: `lime`, `outline`, `missing`, `plain`), `Crest`, `DivisionBadge`, `DivisionBall` (and `BallPiece`, one piece of it), the full badge beside its number (`DivisionStanding.tsx`: `StandingBlock`, `FullBadge` and their parts), `StatusChip`, `Scoreboard`, `MatchdayCard`, `CountdownBar`, `Panel`, and the motion and haptics helpers. A part goes here when two or more slices use it. Feature components in `components/<feature>/` compose both.

Stadium rules:

- Use the tokens from `@footconnect/ui` (`colors`, `stadium`, `crestPalette`, `divisionPalette`) and `global.css`. No hex or rgba literal in a component or screen: a new colour becomes a token first. Inline `style` is for values Tailwind can't express (animated values, SVG props, shadows), and even then the colour comes from a token.
- One lime `Button` per screen. A Team's crest colour comes from `lib/crest.ts` and is never lime.
- Every spring, bounce, count-up, pulse and entrance goes through `motion.tsx`, which asks `lib/motion-rules.ts`. Never call `withSpring` or `entering=` directly in a screen: Reduce Motion must switch it off. Haptics come from `haptics` only, at the moments the brief names, and do nothing with Reduce Motion on (`runHaptic`). A lime `Button` that fires its own success haptic passes `haptic="none"` (Sign in, Register, Send challenge).
- A Division is a `DivisionBadge` (word plus small badge), for a Player or a Team. The artwork alone is `DivisionBall`, flat under 28 points and full from there; it is hidden from screen readers, so its parent says the Division with `divisionLabel` (`lib/division-words.ts`). Its shapes come from `lib/division-ball.ts`, its metals from `divisionPalette`, its name from `@footconnect/shared`.
- Where a Player or a Team stands on the ladder is a `DivisionStanding` (`lib/division-standing.ts`), which also holds the distance, bar and cushion rules and the words for Placement and Unranked. A big place shows it with `StandingBlock`, which opens the `DivisionLadder` sheet; Home's scoreboard composes the parts itself, because it opens the Leaderboard.
- The Promotion is `PromotionStage` (`components/promotion/`): mount it with a `PlayerPromotion` to play it. One clock (`useClock` in `motion.tsx`) drives every style, with its lengths in `lib/promotion-timeline.ts` and its words in `lib/promotion-words.ts`. On iOS a change inside an SVG repaints the whole drawing, so draw each piece once (`BallPiece`) and move its wrapper; never animate SVG blur.
- `WaitingPromotion` plays it by itself, and only at a quiet moment (`lib/quiet-moment.ts`), the one place that decides. "Where do you play?" shares its watcher (`onNothingWaits`) and opens only when no Promotion waits. A new page gets its kind in `PAGE_KINDS` there; the compiler asks for it. On a normal page, a dialog, a `Modal` or a form with unsaved changes calls `useOccupied(open)` (`lib/player-activity.ts`), so nothing appears over it by itself.
- Location: only `useMyLocation().find` may show the phone's prompt, and only from a tap. States and words live in `lib/my-location.ts`, expo-location only in `lib/phone-location.ts`. Never show a coordinate, and never say that only the Player can see their location.
- Google and Apple sign-in: the flow and its words live in `lib/external-sign-in.ts`, the phone's sheets only in `lib/google-sheet.ts` and `lib/apple-sheet.ts`. Never import `react-native-nitro-google-signin` at the top of a file: it throws in Expo Go. `react-native.config.js` keeps it out of builds with no Google client IDs.
- A status is a `StatusChip` (word plus icon). A Stadium part that holds several texts is one accessible item with its own label; icons and crests are `aria-hidden`.
- The tab bar floats. `ScreenLayout` in `App.tsx` pads every page's bottom by `floatingBarInset`, so pages need no bottom padding for it. Sheets sit above the bar and don't get it.
- Pages open in the tab you're in. A page that two tabs can reach goes in `SHARED_PAGES` (`lib/shared-pages.ts`) and in the typed `SHARED_SCREENS` map in `App.tsx`; `sharedPages()` builds every tab's screens from the list, and the compiler fails if the map misses a name. A link names a screen, never a tab; navigate with `navigation.navigate("MatchDetail", …)` from the current stack.
- The tab bar looks a tab up by route name (`tabFor`), never by position. Tab labels scale with Larger Text up to 1.3 times; a long press on a tab shows the system's large content viewer. A count on an icon is the `Badge` part, and its text is part of the parent's accessible name.
- Top bars come from `stadiumHeader` (set once per stack); a screen sets `title` and, at most, `headerRight`. Screens don't draw their own top safe area or a second title. A function `headerTitle` replaces the plain title (Home's crest, Elo and Rank); it is the page's header and reads as one item.
- A page with `headerTransparent` (only Home) scrolls under both bars: `ScreenLayout` leaves its bottom alone, and the page pads its content by `insets.top + TOP_BAR_HEIGHT` at the top and `floatingBarInset` at the bottom.
- Screens leave their root transparent (`bg-transparent`): `ScreenLayout` draws the stadium backdrop. Sheets and modals keep `bg-background`.

## Kit rules learned in 15.1

- iOS names an input with `accessibilityLabel`, Android with `aria-labelledby`. React Native 0.88 honours `aria-labelledby` only on Android. Give an input both.
- A live region stays mounted and only its content changes, with `collapsable={false}` so Fabric does not flatten it. `role="alert"` is silent on native Android. On iOS, announce with `AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true })`.
- `aria-invalid` styles are web-only. Show an invalid state on native with a class, such as `border-destructive`.
- The generated `sm:` and `md:` sizes override call-site heights at 640 dp and wider. Use `min-h-*` at the call site.
- `SafeAreaView` from `react-native-safe-area-context` ignores `className` on native. Use `style`, or wrap it with Uniwind's `withUniwind`.
- A dialog or select inside a native-stack modal or form sheet needs a named `PortalHost` inside that sheet, passed as `portalHost`, because the root host renders behind the modal.
