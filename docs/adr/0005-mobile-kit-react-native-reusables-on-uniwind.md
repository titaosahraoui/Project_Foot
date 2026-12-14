# The mobile kit is React Native Reusables on Uniwind

> **Status:** accepted for Spec 15 (#179), slice 15.1. The phone results below are pending the owner's check.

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
