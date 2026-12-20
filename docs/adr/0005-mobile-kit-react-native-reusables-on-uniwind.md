# The mobile kit is React Native Reusables on Uniwind

> **Status:** accepted for Spec 15 (#179), slice 15.1. Amended on 19 December 2026 in #209, for Spec 16: the kit keeps the form and system parts, and the app draws the Stadium surfaces itself (see [Amendment for Spec 16](#amendment-for-spec-16)). iOS: pass. Android and TalkBack: not yet checked.

shadcn/ui is web only, so the Player app (`apps/mobile`) can't use the components the dashboard uses. The mobile revamp needs one component kit with the same copy-the-source model: components that live in the repo, are themed from tokens, and carry accessible roles and names.

We chose React Native Reusables (RNR), the shadcn/ui port for React Native, styled with Uniwind and Tailwind 4. Components are added with `pnpm --filter @footconnect/mobile ui:add <names>` into `src/components/ui/`. The theme is `global.css`, which `src/lib/theme-css.ts` generates from `@footconnect/ui` through `themeColorRoles()`. The desktop reads the same mapping, so a token change reaches both clients. Features compose the generated components in `src/components/<feature>/`.

## The spike's results

A throwaway spike (Task 1, branch `spike/mobile-15-1-kit`) built six components with the theme.

1. **Clean install and Metro: pass.** A clean `pnpm install --frozen-lockfile` works. Metro builds the Android bundle (3,710 modules) and the iOS bundle, and no module resolves outside the worktree.
2. **Six components with the theme: pass on Expo web, pending on phones.** Button, Card, Input, Toggle group, Dialog and Select render themed on Expo web at 390 x 844, with no console errors. Android and iOS: pending the owner's phone check.
3. **Inter weights and font scale on Android: pending the owner's phone check.** On web, `font-sans`, `font-sans-medium`, `font-sans-semibold` and `font-sans-bold` compute to the four Inter families, and RNR's own text gets no family at all.
4. **Role and name of each component: pass on the web accessibility tree, TalkBack pending.** Each component exposes a role and a name. Three web gaps exist in the generated components (toggle items are not radios, the Select trigger is a button, the Dialog title is not a heading). They are handled at the call site.
5. **Verification: pass.** `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm gate:client` give the same results as `dev`.

## Decisions

- **Fonts in generated files (`ui:fonts`).** Android needs one font family per weight, and RNR's components use weight classes and set no family. After every `ui:add`, `pnpm --filter @footconnect/mobile ui:fonts` swaps each weight class for Inter's family class (`font-medium` becomes `font-sans-medium`), removes `font-thin`, `font-light` and `font-normal`, and adds `font-sans` to the text that would fall back to the system font: `text.tsx`, `input.tsx`, `textarea.tsx`, and the Select, dialog and alert dialog text that renders @rn-primitives' own `Text`. This is the only change made to generated files. It is idempotent, and a test fails if a generated file misses it.
- **The dark theme is forced.** Some RNR classes use `dark:` variants. `App.tsx` calls `Uniwind.setTheme("dark")` and `global.css` holds the same colours under the light and dark variants, because the app has one theme. `app.json` sets `userInterfaceStyle: "dark"` and `expo-system-ui` makes Android honour it.
- **`<PortalHost />` sits inside `AuthProvider`,** which sits inside `QueryClientProvider`. On a phone a portal renders its content at the host, with the host's context, so dialogs and selects can call `useQuery` and `useAuth`. Web can't catch a misplaced host, because Radix portals keep their context.

## Considered Options

- **Approach B, the fallback: our own small components in `src/components/ui/`, styled with the same tokens and Tailwind classes.** Rejected for now, and used if the owner's phone check fails: it keeps full control of weights and roles, at the cost of writing and maintaining each component, and of no upstream fixes.
- **NativeWind**: rejected because RNR's Uniwind registry is the maintained path for Tailwind 4 on Expo 58.
- **StyleSheet with theme tokens, as today**: rejected because the revamp needs about twenty components with variants and states, and the dashboard's shadcn habits would not carry over.

## Consequences

- RNR's CLI runs through `pnpm dlx ... @latest`. Its output can change between runs, so `ui:fonts` and the font test catch drift.
- Some generated components have web defects that Uniwind or @rn-primitives cause (the Input placeholder colour, the Select placeholder, toggle roles). Features fix them at the call site, not in the generated files.
- `src/kit-env.d.ts` declares the types the kit needs and no committed file declares, so `tsc` passes in a clean checkout.
- `components/legacy/` holds today's primitives until the screens move to the kit.

## Amendment for Spec 16

> Decided on 19 December 2026 in #209, after four prototypes ran in Expo Go on the owner's iPhone (#201, #204, #205, #207).

The owner chose the **Stadium** direction (#201): glass bars, scoreboards, cards with depth, crests and player cards, with springs, bounces and haptics. The prototypes took only `Icon`, `Input` and `Textarea` from the kit and drew everything else themselves, with `react-native-reanimated`, `react-native-svg`, `expo-glass-effect`, `expo-linear-gradient` and `expo-haptics`. The kit's variants carry no motion or haptics, and restyling every one of them at each call site would hide the design. So the kit stays for the parts it does well, and the app owns the rest.

### The split

- **The kit (`src/components/ui/`, RNR on Uniwind, unchanged rules):** form and system parts. These are `Text`, `Icon`, `Input`, `Textarea`, `Label`, `Select`, `Switch`, `Alert dialog` and `Skeleton`. They are still added with `ui:add`, still get `ui:fonts`, and are never edited by hand.
- **The Stadium (`src/components/stadium/`, with an `index.ts` barrel):** the surfaces the app draws itself. These are the tab bar (ADR 0006), the top bar, the backdrop, scoreboards, cards and tiles, crests, player cards, sheet layouts and motion helpers. They also include **every button**: lime, outline, the grey "what's missing" state and plain. They use the same tokens from `global.css` as the kit, never ad-hoc colours. Feature components in `src/components/<feature>/` compose both.
- **Leaving the screens:** the kit's `Button`, `Card`, `Badge`, `Toggle group` and `Tabs` drop out as each Spec 16 slice restyles its screens. There is one button family, not two.
- **Removed in 16.8 (#220):** `Card`, `Badge`, `Toggle group` (with the `Toggle` it is built on) and `Tabs` are deleted. `button.tsx` stays in `src/components/ui/`, because the kit's `Alert dialog` imports its classes and generated files are never edited. No screen or feature component imports it; buttons come from the Stadium.

### Sheets and portals

- A sheet is a native form sheet: a React Navigation screen with `presentation: "formSheet"`, or a page-sheet `Modal`. It is never the kit's Dialog.
- On a phone, a portal inside a form sheet renders behind it. Any kit part that portals inside a sheet, such as a `Select`, passes a named `portalHost` that has a `<PortalHost name=… />` inside the sheet. Otherwise the sheet uses tiles instead, as Profile's Position and Skill level do (#207).

### Call-site fixes

- `AvatarFallback` is grey (`bg-muted`). Where a fallback takes a crest or Player colour, the call site sets it with `className`. This is the same rule as the web defects above, and the generated file is not touched.

### Phone results

- **iOS (iPhone 15 Pro, Expo Go): pass.** Inter weights, Barlow Condensed, the forced dark theme, safe areas and the kit parts the prototypes used all render correctly (#199 and the four prototypes).
- **Android and TalkBack: not yet checked.** No Android phone or emulator is in reach (an emulator is ruled out for this effort). Spec 16 doesn't wait for it. The first time the app runs on an Android phone, check the items above again. If the kit's parts fail there, Approach B covers them as well.

### What changed in Considered Options

Approach B, the app's own components, is now partly the chosen path: it covers the Stadium surfaces, while the kit keeps the form and system parts.
