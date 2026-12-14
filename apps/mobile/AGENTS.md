# Expo HAS CHANGED

This app is on Expo SDK 58. Read the exact versioned docs at https://docs.expo.dev/versions/v58.0.0/ before writing any code.

The kit is React Native Reusables on Uniwind (ADR 0005). `components/ui/` holds React Native Reusables components, added with `pnpm --filter @footconnect/mobile ui:add` and `ui:fonts`, never edited by hand. Styles are Tailwind classes from the theme in `global.css`, which `src/lib/theme-css.ts` generates from `@footconnect/ui`.

## Kit rules learned in 15.1

- iOS names an input with `accessibilityLabel`, Android with `aria-labelledby`. React Native 0.88 honours `aria-labelledby` only on Android. Give an input both.
- A live region stays mounted and only its content changes, with `collapsable={false}` so Fabric does not flatten it. `role="alert"` is silent on native Android. On iOS, announce with `AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true })`.
- `aria-invalid` styles are web-only. Show an invalid state on native with a class, such as `border-destructive`.
- The generated `sm:` and `md:` sizes override call-site heights at 640 dp and wider. Use `min-h-*` at the call site.
- `SafeAreaView` from `react-native-safe-area-context` ignores `className` on native. Use `style`, or wrap it with Uniwind's `withUniwind`.
- A dialog or select inside a native-stack modal or form sheet needs a named `PortalHost` inside that sheet, passed as `portalHost`, because the root host renders behind the modal.
