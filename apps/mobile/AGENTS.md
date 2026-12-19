# Expo HAS CHANGED

This app is on Expo SDK 58. Read the exact versioned docs at https://docs.expo.dev/versions/v58.0.0/ before writing any code.

The kit is React Native Reusables on Uniwind (ADR 0005). `components/ui/` holds React Native Reusables components, added with `pnpm --filter @footconnect/mobile ui:add` and `ui:fonts`, never edited by hand. Styles are Tailwind classes from the theme in `global.css`, which `src/lib/theme-css.ts` generates from `@footconnect/ui`.

## The kit split (Spec 16)

- **Kit, `src/components/ui/`:** `Text`, `Icon`, `Input`, `Textarea`, `Label`, `Select`, `Switch`, `Alert dialog` and `Skeleton`. The kit's `Button`, `Card`, `Badge`, `Toggle group` and `Tabs` are on their way out: slice 16.8 removes them once no screen imports them.
- **Stadium, `src/components/stadium/` (barrel `index.ts`):** the surfaces the app draws itself. It holds the backdrop, glass top bar and floating tab bar, **every button** (`Button`: `lime`, `outline`, `missing`, `plain`), `Crest`, `StatusChip`, `Scoreboard`, `MatchdayCard`, `CountdownBar`, `Panel`, and the motion and haptics helpers. A part goes here when two or more slices use it. Feature components in `components/<feature>/` compose both.

Stadium rules:

- Use the tokens from `@footconnect/ui` and `global.css`; no ad-hoc colours.
- One lime `Button` per screen. A Team's crest colour comes from `lib/crest.ts` and is never lime.
- Every spring, bounce, count-up, pulse and entrance goes through `motion.tsx`, which asks `lib/motion-rules.ts`. Never call `withSpring` or `entering=` directly in a screen: Reduce Motion must switch it off. Haptics come from `haptics` only, at the moments the brief names; Reduce Motion doesn't silence them.
- A status is a `StatusChip` (word plus icon). A Stadium part that holds several texts is one accessible item with its own label; icons and crests are `aria-hidden`.
- The tab bar floats. `ScreenLayout` in `App.tsx` pads every page's bottom by `floatingBarInset`, so pages need no bottom padding for it. Sheets sit above the bar and don't get it.
- Pages open in the tab you're in. A page that two tabs can reach goes in `SHARED_PAGES` (`lib/shared-pages.ts`) and in `sharedPages()` in `App.tsx`, which registers it in every tab's stack. A link names a screen, never a tab; navigate with `navigation.navigate("MatchDetail", …)` from the current stack.
- Top bars come from `stadiumHeader` (set once per stack); a screen sets `title` and, at most, `headerRight`. Screens don't draw their own top safe area or a second title.
- Screens leave their root transparent (`bg-transparent`): `ScreenLayout` draws the stadium backdrop. Sheets and modals keep `bg-background`.

## Kit rules learned in 15.1

- iOS names an input with `accessibilityLabel`, Android with `aria-labelledby`. React Native 0.88 honours `aria-labelledby` only on Android. Give an input both.
- A live region stays mounted and only its content changes, with `collapsable={false}` so Fabric does not flatten it. `role="alert"` is silent on native Android. On iOS, announce with `AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true })`.
- `aria-invalid` styles are web-only. Show an invalid state on native with a class, such as `border-destructive`.
- The generated `sm:` and `md:` sizes override call-site heights at 640 dp and wider. Use `min-h-*` at the call site.
- `SafeAreaView` from `react-native-safe-area-context` ignores `className` on native. Use `style`, or wrap it with Uniwind's `withUniwind`.
- A dialog or select inside a native-stack modal or form sheet needs a named `PortalHost` inside that sheet, passed as `portalHost`, because the root host renders behind the modal.
