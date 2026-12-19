# Research: tab bar options on Expo 58

Ticket: [#197][i197] (map [#196][i196]). Read against `origin/dev` at `b71259e` and the package versions its lockfile resolves, on 2026-12-19.

This note says what each tab bar the Player app could use does on a phone, and what moving to it costs. Every option is measured against one baseline: React Navigation's stock JavaScript tab bar, set up as the [#195][i195] fix sets it. The note doesn't pick an option: [#200][i200] decides.

Conventions:

- "Expo Go" means Expo Go for SDK 58 on an iPhone. Native checks happen there, and Expo web screenshots alone don't count ([#196][i196]).
- **Code reading** marks a fact taken from source code that nobody has checked on a phone yet. Part 14 lists these as phone checks.
- Code links point at the releases the app installs: `@react-navigation/bottom-tabs` 7.18.15, `react-native-screens` 4.30.0 and React Native 0.88.0. Expo code links point at Expo's `sdk-58` branch at `fa5a927` (2026-12-18).

---

## 1. Where the app is

| Package | In the lockfile | Newest on npm (2026-12-19) |
|---|---|---|
| `expo` | 58.0.19 | 58.1.4, and 59.0.5 on `next` |
| `react-native` | 0.88.0 | |
| `@react-navigation/bottom-tabs` | 7.18.15 | 7.23.0, and 8.0.0-alpha.58 on `next` |
| `@react-navigation/native-stack` | 7.18.7 | |
| `react-native-screens` | 4.30.0 | 4.31.0 |
| `react-native-safe-area-context` | 5.10.1 | |
| `lucide-react-native` | 1.29.0 | |

Sources: the [lockfile][lock] and npm ([`expo`][npm-expo], [`@react-navigation/bottom-tabs`][npm-bt], [`react-native-screens`][npm-rns]).

Today's tab bar ([`App.tsx`][app-tabs]):

- `createBottomTabNavigator` with five tabs: Home, Teams, Play, Notifications and Profile. Teams and Play each hold a native stack.
- Icons are lucide components: `House`, `Users`, `Trophy`, `Bell` and `CircleUser` ([`App.tsx`][app-icons]).
- Three tabs carry a count badge. Each count comes from a query that refetches every 15 seconds: Home (actions due, for Captains only), Teams (invitations) and Notifications (unread) ([`App.tsx`][app-tabs]).
- The badge is lime with dark Inter SemiBold 11 text ([`App.tsx`][app-badge]).
- Each badged tab puts the count in its accessible name, such as "Teams, 2 invitations" ([`tab-badge.ts`][tab-badge]).
- The navigation theme is dark and maps all four weights to Inter ([`App.tsx`][app-theme]). The app is dark only: `userInterfaceStyle: "dark"` in [`app.json`][app-json] and `Uniwind.setTheme("dark")` in [`App.tsx`][app-uniwind].
- On the owner's iPhone in Expo Go the labels vanish and the bar sits low. The cause is `height: "auto"` together with a custom label that uses `adjustsFontSizeToFit` ([#195][i195]).

### The baseline: the #195 fix

The fix (branch `fix/mobile-tab-bar-ios`, not merged when this was written) goes back to the stock JavaScript tab bar ([#195][i195]):

- no custom label and no `adjustsFontSizeToFit`
- 10 pt Inter Medium labels
- `tabBarAllowFontScaling: false`
- the navigator's own height: 49 pt plus the bottom safe area

What the stock bar then does, read from the 7.18.15 source:

- The bar is [49 pt][bt-49] plus [the bottom inset][bt-inset], and the inset becomes [bottom padding][bt-padding].
- The default label is [10 pt][bti-size] in the theme's [`fonts.medium`][bti-font], which is Inter Medium here.
- Every tab button turns on the large content viewer, with its label as the title ([`BottomTabItem.tsx`][bti-lcv]).
- On iOS 13 and later, labels don't scale by default. On Android they scale unless font scaling is turned off ([`BottomTabItem.tsx`][bti-scale]). With `tabBarAllowFontScaling: false` ([`types.tsx`][bt-types-scale]) they stay fixed on both.
- The icon is any React element, so lucide stays ([`types.tsx`][bt-types-icon]).
- `tabBarBadge` takes a string or a number, and `tabBarBadgeStyle` takes any text style, so the lime Inter badge stays ([`types.tsx`][bt-types-badge]).
- `tabBarAccessibilityLabel` keeps the counted names ([`types.tsx`][bt-types-a11y]), as #195 asks.
- A screen mounts the first time its tab is focused ([JavaScript tabs docs][rn-js]).

---

## 2. The options

**A. Baseline: stock JavaScript tabs.** `createBottomTabNavigator`, drawn with React Native views. This is the #195 fix above.

**B. React Navigation native tabs.** `createNativeBottomTabNavigator` from `@react-navigation/bottom-tabs/unstable`. The installed 7.18.15 already ships it ([`unstable/index.tsx`][bt-unstable-index], [`package.json`][bt-pkg-exports]). "On iOS, it uses `UITabBarController` and on Android, it uses `BottomNavigationView`." The docs warn: "This navigator's API may change in a minor release." ([native tabs docs][rn-native]). It draws with the `Tabs` component from `react-native-screens` ([import][nbtv-import], [use][nbtv-host]).

**C. Expo Router native tabs.** `NativeTabs` from `expo-router/native-tabs`, stable since SDK 58 ([SDK 58 notes][sdk58], [native tabs guide][expo-nt]). It uses the same `Tabs` component from `react-native-screens` ([`NativeTabsView.shared.tsx`][er-shared]). It needs the app on Expo Router.

**D. Hand-made bar.** A component passed as `tabBar` to today's JavaScript navigator ([`types.tsx`][bt-types-tabbar]). We draw everything.

Left out:

- Callstack's `react-native-bottom-tabs`: "This library is not supported in Expo Go." ([quick start][callstack]).
- React Navigation 8, an alpha on `next` ([npm][npm-bt]). It makes the native implementation the default on Android and iOS and keeps the custom one for web ([8.x docs][rn8]). That is where B is heading, not an option today.

---

## 3. Expo Go on the iPhone

What holds for every option:

- Expo Go "comes with a fixed set of native libraries built in". A library with native code outside that set errors, and "There is no way to get the native code into the Expo Go app unless it was already included" in the store build ([development builds FAQ][faq]).
- "Each build of Expo Go supports one SDK version." ([FAQ][faq]). "The new Expo Go will support only SDK 58" ([SDK 58 notes][sdk58]). SDK 59 is in beta: `expo` 59.0.0 came out on 2026-12-09 and `next` is 59.0.5 ([npm][npm-expo]). If SDK 59 follows the same pattern, the store's Expo Go will then support only SDK 59.
- Expo Go's SDK 58 source builds `react-native-screens` 4.31.0, `expo-router` 58.1.0, `expo-symbols` 58.0.5 and `expo-glass-effect` 58.0.6 ([`Podfile.lock`][expogo-podlock]). Its `react-native-screens` pin moved to 4.31.0 on 2026-12-08 ([history][expogo-history]). Which build the App Store serves today wasn't checked.
- `expo` 58.1 now expects `react-native-screens ~4.31.0` ([`bundledNativeModules.json`][expo-bundled]), while the app's lockfile has 4.30.0 ([lockfile][lock]). That gap already applies to today's native stacks.

Per option:

- **A** runs in Expo Go today: #195 was seen there ([#195][i195]).
- **B**: React Navigation's docs say: "If you're using Expo, make sure to use development builds instead of Expo Go to use the latest version of `react-native-screens`." The floor they give is `react-native-screens` 4.30.0 ([native tabs docs][rn-native]), which Expo Go's SDK 58 source meets ([`Podfile.lock`][expogo-podlock]). Option C, built on the same native component, is listed for Expo Go ([v58 reference][expo-nt-v58]). So B may run in Expo Go. **Code reading**: nobody has tried it on the iPhone.
- **C** is listed for Expo Go ([v58 reference][expo-nt-v58], [Expo Router v58][expo-router-v58]). Two icon sources won't work there. `xcasset` icons come from the app's own Xcode asset catalog ([guide][expo-nt]), which Expo Go can't change ([FAQ][faq]). And "getImageSourceSync requires a development build." ([guide][expo-nt]).
- **D** is JavaScript on top of A. `expo-glass-effect`, if we use it, is in Expo Go ([v58 reference][expo-glass], [`Podfile.lock`][expogo-podlock]).

If an option needs a development build: that is "your own version of Expo Go" ([introduction][devbuild-intro]). An internal iOS build uses ad hoc provisioning, so the iPhone's UDID has to be registered and put in the profile through the Apple Developer Portal ([internal distribution][internal-dist]). The app has an EAS `development` profile ([`eas.json`][eas-json]) but no `expo-dev-client` dependency ([`package.json`][mobile-pkg]).

---

## 4. Expo web preview

- **A** works on web. The native tabs docs say: "Use `createBottomTabNavigator` for web support." ([native tabs docs][rn-native]).
- **B** "currently only supports iOS and Android" ([native tabs docs][rn-native]). On web, creating it throws "Native Bottom Tabs are not supported on this platform." ([`createNativeBottomTabNavigator.tsx`][nbt-web-throw]). Keeping the preview takes a platform split: a `.native.tsx` file with B and a plain `.tsx` file with A, because Metro picks `.native` files for Android and iOS ([platform-specific code][rn-platform]). The web preview then shows a different bar from the phone.
- **C** falls back on web "to a basic implementation, loosely based on iPad design" ([guide][expo-nt]). The fallback shows each tab's title and badge but no icon ([`NativeTabsView.web.tsx`][er-web]), in a bar 24 px from the top ([`native-tabs.module.css`][er-web-css]). A custom web layout is possible with `expo-router/ui` ([guide][expo-nt]).
- **D** works on web, like A.

---

## 5. iOS look

**A**: a JavaScript bar at UIKit's classic 49 pt plus the home indicator inset ([`BottomTabBar.tsx`][bt-49]). For "platform styling such as Liquid Glass on iOS >= 26", the JavaScript tabs docs point to the native navigator ([JavaScript tabs docs][rn-js]). Colours, border and background are ours.

**B and C**: the system bar ([native tabs docs][rn-native], [guide][expo-nt]).

- Liquid Glass on iOS 26 and later needs an app built with Xcode 26 or later ([native tabs docs][rn-native]). Expo's SDK 54 notes announced an Expo Go built with Xcode 26 ([SDK 54 notes][sdk54]), and SDK 58 "is built for iOS 27" ([SDK 58 notes][sdk58]).
- On iOS 26 and later, the bar's background comes from the content behind it and can't be overridden ([native tabs docs][rn-native], [guide][expo-nt]). The bar "does not follow a color scheme that exists only in JavaScript". To keep it dark, the content behind it must be dark ([guide][expo-nt]).
- B passes the navigation theme's `dark` flag to the native host ([`NativeBottomTabView.native.tsx`][nbtv-scheme], [prop][rns-scheme-prop]), which sets the tab bar controller's interface style ([`RNSTabsHostComponentView.mm`][rns-scheme]). C's iOS view passes no colour scheme ([`NativeTabsView.ios.tsx`][er-ios]), so it follows the native style.
- On iOS 26 and later, the active colour applies only to the selected item. The others "adopt a dark or light appearance depending on the theme of the tab bar" ([`TabsScreen.ios.types.ts`][rns-tint]). In B, `tabBarInactiveTintColor` is Android only ([`unstable/types.tsx`][nbt-inactive]).
- What the system bar adds: it can shrink on scroll on iOS 26 and later ([`unstable/types.tsx`][nbt-minimize]). C also documents a bottom accessory, a search tab and, built with Xcode 27 and running on iOS 27, a prominent tab ([guide][expo-nt]). On iPad the bar can move to the top ([guide][expo-nt]), and the app allows iPad ([`app.json`][app-json]).
- Open bug: on iOS 26, if a tab item's icon, badge or title changes in the moment between mount and the bar's first layout, the unselected titles are cut off or disappear until each tab is tapped. The issue names an unread badge as one trigger ([react-native-screens#4749][rns-4749]). It's a UIKit bug (FB24250687). The fix, [react-native-screens#5242][rns-5242], is still open, covers iOS 26 only and says the bug doesn't happen on iOS 27. Related: [#5107][rns-5107] (iOS 26.0 cold launch with five tabs), [react-navigation#12908][rnav-12908] (image icons; closed by the stale bot) and [expo#42364][expo-42364] (icons and labels after returning from a stack, release builds).

**D**: ours. `GlassView` from `expo-glass-effect` gives the glass material on iOS 26 and later and "will fallback to regular `View`" elsewhere ([v58 reference][expo-glass]). It isn't the system bar, so there is no shrink on scroll and no search tab.

---

## 6. Bottom safe area

- **A**: the navigator sizes the bar at 49 pt plus the inset and pads it by the inset ([height][bt-inset], [padding][bt-padding]). #195 came from overriding that height ([#195][i195]).
- **B**: on iOS 26 and later the bar is translucent and content runs under it. By default, the first `ScrollView` down each screen's first-child chain gets automatic content insets ([`unstable/types.tsx`][nbt-insets]). For other layouts, the docs offer the experimental `SafeAreaView` from `react-native-screens/experimental` ([native tabs docs][rn-native]). Screens with their own bottom bar need checking. For example, the Slot step of the Booking flow pads its footer by the bottom inset ([`ChooseSlotScreen.tsx`][slot-footer]).
- **C**: on Android, screen content is wrapped in a `SafeAreaView` with the bottom inset. On iOS, the first `ScrollView` gets automatic insets ([guide][expo-nt], [`NativeTabsView.android.tsx`][er-android]). The bar's height can't be measured ([guide][expo-nt]).
- **D**: the `tabBar` component gets the insets as a prop ([`types.tsx`][bt-types-tabbarprops]).

---

## 7. Larger text

Apple's rule for system bars: they show the large content viewer instead of growing, and only at the accessibility text sizes ([WWDC19 session 261][wwdc19]).

- **A**: labels stay at 10 pt on both platforms. At accessibility sizes, a long press on a tab shows its label in the large content viewer ([`BottomTabItem.tsx`][bti-lcv]). React Native 0.88 adds a `UILargeContentViewerInteraction` for that prop ([`RCTViewComponentView.mm`][rn-lcv]). Android has no large content viewer.
- **B and C on iOS**: the system bar's own large content viewer ([WWDC19 session 261][wwdc19]). Custom title fonts are set with `scaleMultiplier:1.0`, so the labels keep their size ([`RNSTabBarAppearanceCoordinator.mm`][rns-font-ios]). That matches A.
- **B and C on Android**: title sizes are in sp, so they follow the system font size. 4.30.0 has no way to opt out; the source says that would need a prop like `allowFontScaling` ([`TabsAppearanceApplicator.kt`][rns-font-android]). An open pull request keeps it that way: "Titles keep scaling with the system font size" ([react-native-screens#5392][rns-5392]). In A, Android labels stay fixed.
- **D**: we set `accessibilityShowsLargeContentViewer` and `accessibilityLargeContentTitle` ourselves, as A does ([React Native accessibility][rn-a11y]).

---

## 8. Android look

The owner checks on the iPhone only, and an Android emulator for agents was ruled out ([#196][i196]). Nothing in this part can be checked in the current loop.

- **A**: the same JavaScript bar as on iOS.
- **B and C**: Material's `BottomNavigationView` ([native tabs docs][rn-native]).
  - Label visibility defaults to auto ([`TabsAppearanceApplicator.kt`][rns-auto]). Auto means "labeled" with 3 items or fewer and "selected" with 4 or more ([Material reference][material]). So with 4 or 5 tabs, unselected tabs show their icon only, unless B sets `tabBarLabelVisibilityMode` ([`unstable/types.tsx`][nbt-labelvis]) or C sets `labelVisibilityMode` ([`types.ts`][er-labelvis]).
  - At most 5 tabs ([native tabs docs][rn-native], [guide][expo-nt]).
  - An open report lists blank tab content and other Android problems ([react-navigation#12963][rnav-12963]).
- **D**: ours.

---

## 9. Icons

- **A and D**: any React element. Lucide stays.
- **B**: an SF Symbol name (iOS) or an image source ([`unstable/types.tsx`][nbt-icon]). A different icon for the focused tab works on iOS only ([`unstable/types.tsx`][nbt-focused-icon]). Lucide then means images:
  - PNG files at 1x, 2x and 3x ([native tabs docs][rn-native])
  - `@react-native-vector-icons/lucide` with `getImageSourceSync`, which the docs show ([native tabs docs][rn-native]) but which "requires a development build" ([guide][expo-nt])
  - **code reading**: `lucide-static` ships a `lucide.ttf` icon font ([Lucide static guide][lucide-static], [package files][lucide-font]). An icon set made from that font with `@expo/vector-icons` renders a glyph to an image with `getImageSource`, which calls `Font.renderToImageAsync` ([`createIconSet.tsx`][evi-getimage]), an expo-font call on Android and iOS ([v58 Font reference][expo-font]). The app doesn't have `@expo/vector-icons` today ([lockfile][lock]). These images resolve after mount, and the iOS 26 bug in part 5 names icons resolving in an effect as one trigger ([react-native-screens#4749][rns-4749]).
- **C**: `sf` (iOS), `md` (Android, Material Symbols), `xcasset` (iOS), `drawable` (Android), `src` (an image or a promise of one) and `VectorIcon` (an `@expo/vector-icons` set) ([`elements.tsx`][er-icons]). As a React element, an icon can only be `VectorIcon` or `PromiseIcon` ([`icon.ts`][er-icon-warn]). `@expo/vector-icons` has a Feather set but no Lucide set ([v15.1.1 sources][evi-src]).
- With SF Symbols on iOS and Material Symbols on Android ([v58 symbols reference][expo-symbols]), the app has two icon sets, and neither is lucide.

---

## 10. Inter labels

- **A**: Inter Medium through the theme ([`BottomTabItem.tsx`][bti-font], [`App.tsx`][app-theme]).
- **B**: the label font is `tabBarLabelStyle`, or else the theme's `fonts.medium` on iOS and `fonts.regular` on Android ([`NativeBottomTabView.native.tsx`][nbtv-font]). iOS looks the family up with `RCTFont` ([`RNSTabBarAppearanceCoordinator.mm`][rns-font-ios]) and Android with `ReactFontManager` ([`TabsAppearanceApplicator.kt`][rns-typeface]). expo-font registers loaded fonts with `ReactFontManager` on Android ([`FontLoaderModule.kt`][font-android]). On iOS it hooks `UIFont.fontNames(forFamilyName:)` so React Native finds them ([`FontFamilyAliasManager.swift`][font-ios]). So Inter should reach the native labels. **Code reading.**
- **C**: `labelStyle` takes `fontFamily`, `fontSize`, `fontStyle`, `fontWeight` and `color` ([`types.ts`][er-labelstyle]), through the same native code.
- **B and C**: the badge font can't be set: "it always uses the system font" ([react-native-screens#5522][rns-5522], an open pull request).
- **D**: ours.

---

## 11. Count badges

- **A**: as today: any text, any style, and the counted accessible names ([`types.tsx`][bt-types-badge], [`tab-badge.ts`][tab-badge]).
- **B**: the badge goes to the native bar as a string ([`NativeBottomTabView.native.tsx`][nbtv-badge]). Its style: "on iOS, you can only set the background color", while Android takes background and text colours ([`unstable/types.tsx`][nbt-badge]). The font is the system font ([#5522][rns-5522]).
  - B has no option for a tab's accessible name, in 7.18.15 or in 7.23.0 ([7.18.15 types][nbt-types], [7.23.0 types][nbt-types-723]). `react-native-screens` has one, `tabBarItemAccessibilityLabel` ([`TabsScreen.types.ts`][rns-a11y]), but B doesn't pass it. So "Teams, 2 invitations" can't be set.
  - On Android, a string that parses as a number shows as a number, and an empty string shows as a dot ([`TabsScreen.types.ts`][rns-badge]).
- **C**: `NativeTabs.Trigger.Badge` with text ([guide][expo-nt]). `badgeBackgroundColor` works on Android, iOS and web, and `badgeTextColor` on Android and web only ([`types.ts`][er-badge]). Each trigger takes an `accessibilityLabel`, which on Android needs API 26 ([`types.ts`][er-a11y]).
- **B and C on iOS**: a lime badge keeps the system's text colour and font ([`unstable/types.tsx`][nbt-badge], [`types.ts`][er-badge], [#5522][rns-5522]).
- **D**: ours.

---

## 12. Moving there from today's `App.tsx`

**A**: the #195 fix. Remove `height: "auto"`, the extra padding and the custom label, and set `tabBarAllowFontScaling: false` ([#195][i195]). The navigator stays.

**B**: a navigator swap inside `MainTabs`, with no new dependency ([`unstable/index.tsx`][bt-unstable-index]).

- Rewrite the tab options: icons as SF Symbol names or images, labels as strings ([`unstable/types.tsx`][nbt-label]) and badge colours. The counted accessible names go (part 11).
- Add the `.native.tsx` and `.tsx` split to keep the web preview (part 4).
- `ProfileScreen.tsx` types its navigation as `BottomTabNavigationProp` ([`ProfileScreen.tsx`][profile]). B exports `NativeBottomTabNavigationProp` instead ([`unstable/index.tsx`][bt-unstable-index]).
- Every tab screen mounts with the tabs, at launch or sign-in: `lazy` defaults to `false` ([`unstable/types.tsx`][nbt-lazy]), and turning it on "can cause a flicker" ([native tabs docs][rn-native]). Teams, Notifications and Profile then load their data at that point too.
- Check each screen's bottom edge on iOS 26 (part 6).
- The API "may change in a minor release" ([native tabs docs][rn-native]), so each `@react-navigation/bottom-tabs` update needs a look.

**C**: the whole app moves to Expo Router.

- Install `expo-router` with `expo-linking` and the rest of its list, set `"main": "expo-router/entry"`, and add a `scheme` and the plugin ([installation][expo-router-install]). The app has `expo-constants` but neither `expo-router` nor `expo-linking` ([`package.json`][mobile-pkg]), and no `scheme` ([`app.json`][app-json]).
- Turn the 26 screens in `src/screens` and the 25 stack screen entries in `App.tsx` into route files and layouts.
- "In SDK 56 and later, Expo Router no longer supports importing from external `@react-navigation/*` packages in application code." ([Expo Router v58][expo-router-v58]). Today 27 files import `@react-navigation/*`, 21 of them `native-stack`.
- Params can only be top-level strings, numbers and booleans ([migration guide][expo-router-migrate]). Four routes pass objects today, of three types: `TeamAvailability`, `OpponentRecommendation` and `MatchChallengeDetail` ([`navigation.ts`][nav-ts]).
- The signed-in switch, `user ? <MainTabs /> : <AuthStack.Navigator>` ([`App.tsx`][app-root]), becomes protected routes ([protected routes][expo-protected]).
- `App` returns `null` until the fonts load ([`App.tsx`][app-fonts]). The migration guide calls that "bad practice and generally unsupported in Expo Router" ([migration guide][expo-router-migrate]).
- Every tab screen mounts when the navigator does, and "This behavior cannot be changed". Tabs can't be added or removed at runtime ([guide][expo-nt]).
- "Native tabs are not designed to be a drop-in replacement for JavaScript tabs." ([guide][expo-nt]).

**D**: keep the navigator and the routes, and add one `tabBar` component. It must emit `tabPress` and `tabLongPress` and navigate itself ([JavaScript tabs docs][rn-js]). It must also set what A gets for free: the `tablist` role ([`BottomTabBar.tsx`][bt-tablist]), each tab's role, selected state and large content viewer ([`BottomTabItem.tsx`][bti-lcv]), and the insets (part 6).

---

## 13. Native tabs against the baseline

What B and C add over A:

- the system bar, with Liquid Glass on iOS 26 and later (part 5)
- shrink on scroll and, in C, a bottom accessory, a search tab and a prominent tab (part 5)

What B and C lose against A:

- lucide icons, unless we render them to images; SF Symbols and Material Symbols are other sets (part 9)
- the lime badge's dark Inter text on iOS, and the badge font everywhere (part 11)
- in B, the counted accessible names such as "Teams, 2 invitations" (part 11)
- the same bar on web: B needs a web file with A, and C falls back to a text bar at the top (part 4)
- fixed label sizes on Android (part 7)
- screens that mount on first visit (part 12)
- our colours on iOS 26: the background and the unselected items follow the system (part 5)
- a bar free of the open iOS 26 title bug, whose symptom is the one #195 fixes: titles cut off or missing (part 5)

D keeps everything A has and can add a glass background, but none of the system behaviour (part 5).

---

## 14. Phone checks still open

Each comes from code reading or docs. Only the iPhone in Expo Go can answer them.

1. Does B run in Expo Go at all (part 3)?
2. Do B and C show Inter labels (part 10)?
3. Do B and C stay dark? B forces it from the theme. C follows the native style, and whether Expo Go applies `userInterfaceStyle: "dark"` wasn't checked (part 5).
4. Which iOS version is the phone on, and does the iOS 26 title bug show with the app's badges (part 5)?
5. Do lucide glyphs rendered from the font look right in B or C (part 9)?
6. Does the large content viewer show at accessibility text sizes, both in A and in the system bar (part 7)?

---

## 15. Viable options

Each column is one option. A is the baseline.

| | A. Stock JavaScript tabs (#195 fix) | B. React Navigation native tabs | C. Expo Router native tabs | D. Hand-made bar |
|---|---|---|---|---|
| Expo Go on the iPhone | Works today | Docs say development build; may run (code reading) | Listed; `xcasset` icons and `getImageSourceSync` need a development build | Works |
| Expo web preview | Same bar | Throws; needs a web file with A | Text-and-badge bar at the top, no icons | Same bar |
| iOS look | Classic flat bar in our colours | System bar, Liquid Glass on iOS 26+, system colours | As B | Ours; glass possible with `GlassView` |
| Bottom safe area | Navigator pads the inset | Content under the bar; first `ScrollView` gets insets | As B; Android pads the inset | Insets come as a prop |
| Larger text | Fixed 10 pt; large content viewer | iOS as A; Android labels scale | As B | We add the viewer |
| Android | Same JavaScript bar | Material bar; unselected labels hidden unless set; at most 5 tabs | As B | Ours |
| Icons | Lucide | SF Symbols or images; lucide only as images | SF Symbols, Material Symbols or images | Lucide |
| Inter labels | Yes | Should work (code reading) | Should work (code reading) | Yes |
| Badges | Lime, Inter, counted names | iOS background only, system font, no counted names | iOS background only, system font, counted names | Ours |
| Known risks | Fix not yet checked on the phone | iOS 26 title bug; API may change in a minor release | iOS 26 title bug | Our own code to keep up |
| Moving there | The #195 fix | Navigator swap, options rewrite, web file, eager screens | Whole app to Expo Router: 27 files, object params, sign-in switch, font gate | One component |

None is chosen here. [#200][i200] decides.

<!-- Links -->

[i195]: https://github.com/titaosahraoui/Project_Foot/issues/195
[i196]: https://github.com/titaosahraoui/Project_Foot/issues/196
[i197]: https://github.com/titaosahraoui/Project_Foot/issues/197
[i200]: https://github.com/titaosahraoui/Project_Foot/issues/200
[lock]: ../../pnpm-lock.yaml#L312-L469
[app-tabs]: ../../apps/mobile/App.tsx#L235-L338
[app-icons]: ../../apps/mobile/App.tsx#L220-L226
[app-badge]: ../../apps/mobile/App.tsx#L228-L233
[app-theme]: ../../apps/mobile/App.tsx#L67-L83
[app-uniwind]: ../../apps/mobile/App.tsx#L57
[app-root]: ../../apps/mobile/App.tsx#L342-L372
[app-fonts]: ../../apps/mobile/App.tsx#L374-L384
[app-json]: ../../apps/mobile/app.json
[eas-json]: ../../apps/mobile/eas.json
[mobile-pkg]: ../../apps/mobile/package.json
[tab-badge]: ../../apps/mobile/src/lib/tab-badge.ts
[nav-ts]: ../../apps/mobile/src/navigation.ts#L24-L47
[profile]: ../../apps/mobile/src/screens/ProfileScreen.tsx#L12
[slot-footer]: ../../apps/mobile/src/screens/ChooseSlotScreen.tsx#L120-L123
[npm-expo]: https://www.npmjs.com/package/expo?activeTab=versions
[npm-bt]: https://www.npmjs.com/package/@react-navigation/bottom-tabs?activeTab=versions
[npm-rns]: https://www.npmjs.com/package/react-native-screens?activeTab=versions
[rn-js]: https://reactnavigation.org/docs/bottom-tab-navigator
[rn-native]: https://reactnavigation.org/docs/native-bottom-tab-navigator
[rn8]: https://reactnavigation.org/docs/8.x/bottom-tab-navigator/
[bt-49]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/views/BottomTabBar.tsx#L37
[bt-inset]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/views/BottomTabBar.tsx#L150
[bt-padding]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/views/BottomTabBar.tsx#L378
[bt-tablist]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/views/BottomTabBar.tsx#L392
[bti-scale]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/views/BottomTabItem.tsx#L157-L187
[bti-font]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/views/BottomTabItem.tsx#L277-L279
[bti-lcv]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/views/BottomTabItem.tsx#L343-L353
[bti-size]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/views/BottomTabItem.tsx#L431-L432
[bt-types-scale]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/types.tsx#L171
[bt-types-icon]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/types.tsx#L176
[bt-types-badge]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/types.tsx#L190-L196
[bt-types-a11y]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/types.tsx#L202
[bt-types-tabbar]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/types.tsx#L406
[bt-types-tabbarprops]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/types.tsx#L444
[bt-pkg-exports]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/package.json#L28-L32
[bt-unstable-index]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/unstable/index.tsx
[nbt-web-throw]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/unstable/createNativeBottomTabNavigator.tsx#L1-L4
[nbt-types]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/unstable/types.tsx
[nbt-types-723]: https://github.com/react-navigation/react-navigation/blob/fc7a3957cff0ff1af41cdfc14b12730232db6b80/packages/bottom-tabs/src/unstable/types.tsx
[nbt-icon]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/unstable/types.tsx#L74-L109
[nbt-label]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/unstable/types.tsx#L138
[nbt-labelvis]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/unstable/types.tsx#L154
[nbt-focused-icon]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/unstable/types.tsx#L167
[nbt-badge]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/unstable/types.tsx#L180-L189
[nbt-inactive]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/unstable/types.tsx#L196-L201
[nbt-minimize]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/unstable/types.tsx#L319
[nbt-insets]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/unstable/types.tsx#L339-L358
[nbt-lazy]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/unstable/types.tsx#L360-L368
[nbtv-import]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/unstable/NativeBottomTabView.native.tsx#L27-L33
[nbtv-host]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/unstable/NativeBottomTabView.native.tsx#L316
[nbtv-font]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/unstable/NativeBottomTabView.native.tsx#L240-L248
[nbtv-scheme]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/unstable/NativeBottomTabView.native.tsx#L326
[nbtv-badge]: https://github.com/react-navigation/react-navigation/blob/680d8891630ccf512a2b0c44758392ee50318bd0/packages/bottom-tabs/src/unstable/NativeBottomTabView.native.tsx#L424
[rns-scheme-prop]: https://github.com/software-mansion/react-native-screens/blob/b0bae388fa72759318b52a3cdabc928f34c625c1/src/components/tabs/host/TabsHost.types.ts#L228-L240
[rns-scheme]: https://github.com/software-mansion/react-native-screens/blob/b0bae388fa72759318b52a3cdabc928f34c625c1/ios/tabs/host/RNSTabsHostComponentView.mm#L343-L346
[rns-tint]: https://github.com/software-mansion/react-native-screens/blob/b0bae388fa72759318b52a3cdabc928f34c625c1/src/components/tabs/screen/TabsScreen.ios.types.ts#L190-L191
[rns-badge]: https://github.com/software-mansion/react-native-screens/blob/b0bae388fa72759318b52a3cdabc928f34c625c1/src/components/tabs/screen/TabsScreen.types.ts#L55-L63
[rns-a11y]: https://github.com/software-mansion/react-native-screens/blob/b0bae388fa72759318b52a3cdabc928f34c625c1/src/components/tabs/screen/TabsScreen.types.ts#L165-L170
[rns-font-ios]: https://github.com/software-mansion/react-native-screens/blob/b0bae388fa72759318b52a3cdabc928f34c625c1/ios/tabs/RNSTabBarAppearanceCoordinator.mm#L334-L340
[rns-auto]: https://github.com/software-mansion/react-native-screens/blob/b0bae388fa72759318b52a3cdabc928f34c625c1/android/src/main/java/com/swmansion/rnscreens/gamma/tabs/appearance/TabsAppearanceApplicator.kt#L180
[rns-typeface]: https://github.com/software-mansion/react-native-screens/blob/b0bae388fa72759318b52a3cdabc928f34c625c1/android/src/main/java/com/swmansion/rnscreens/gamma/tabs/appearance/TabsAppearanceApplicator.kt#L227-L233
[rns-font-android]: https://github.com/software-mansion/react-native-screens/blob/b0bae388fa72759318b52a3cdabc928f34c625c1/android/src/main/java/com/swmansion/rnscreens/gamma/tabs/appearance/TabsAppearanceApplicator.kt#L235-L249
[rns-4749]: https://github.com/software-mansion/react-native-screens/issues/4749
[rns-5242]: https://github.com/software-mansion/react-native-screens/pull/5242
[rns-5107]: https://github.com/software-mansion/react-native-screens/issues/5107
[rns-5392]: https://github.com/software-mansion/react-native-screens/pull/5392
[rns-5522]: https://github.com/software-mansion/react-native-screens/pull/5522
[rnav-12908]: https://github.com/react-navigation/react-navigation/issues/12908
[rnav-12963]: https://github.com/react-navigation/react-navigation/issues/12963
[expo-42364]: https://github.com/expo/expo/issues/42364
[rn-lcv]: https://github.com/facebook/react-native/blob/5c35c82cf7dd322bf94d47501508c3de975c077b/packages/react-native/React/Fabric/Mounting/ComponentViews/View/RCTViewComponentView.mm#L498-L504
[rn-a11y]: https://reactnative.dev/docs/accessibility
[rn-platform]: https://reactnative.dev/docs/platform-specific-code
[expo-nt]: https://docs.expo.dev/router/advanced/native-tabs/
[expo-nt-v58]: https://docs.expo.dev/versions/v58.0.0/sdk/router/native-tabs/
[expo-router-v58]: https://docs.expo.dev/versions/v58.0.0/sdk/router/
[expo-router-install]: https://docs.expo.dev/router/installation/
[expo-router-migrate]: https://docs.expo.dev/router/migrate/from-react-navigation/
[expo-protected]: https://docs.expo.dev/router/advanced/protected/
[expo-glass]: https://docs.expo.dev/versions/v58.0.0/sdk/glass-effect/
[expo-symbols]: https://docs.expo.dev/versions/v58.0.0/sdk/symbols/
[expo-font]: https://docs.expo.dev/versions/v58.0.0/sdk/font/
[faq]: https://docs.expo.dev/develop/development-builds/faq/
[devbuild-intro]: https://docs.expo.dev/develop/development-builds/introduction/
[internal-dist]: https://docs.expo.dev/build/internal-distribution/
[sdk58]: https://expo.dev/changelog/sdk-58
[sdk54]: https://expo.dev/changelog/sdk-54
[er-shared]: https://github.com/expo/expo/blob/fa5a927f03b6008d6a90696280d3e17161a9277d/packages/expo-router/src/native-tabs/NativeTabsView.shared.tsx#L3
[er-ios]: https://github.com/expo/expo/blob/fa5a927f03b6008d6a90696280d3e17161a9277d/packages/expo-router/src/native-tabs/NativeTabsView.ios.tsx
[er-android]: https://github.com/expo/expo/blob/fa5a927f03b6008d6a90696280d3e17161a9277d/packages/expo-router/src/native-tabs/NativeTabsView.android.tsx#L90
[er-web]: https://github.com/expo/expo/blob/fa5a927f03b6008d6a90696280d3e17161a9277d/packages/expo-router/src/native-tabs/NativeTabsView.web.tsx#L63-L75
[er-web-css]: https://github.com/expo/expo/blob/fa5a927f03b6008d6a90696280d3e17161a9277d/packages/expo-router/assets/native-tabs.module.css#L25
[er-icons]: https://github.com/expo/expo/blob/fa5a927f03b6008d6a90696280d3e17161a9277d/packages/expo-router/src/native-tabs/common/elements.tsx
[er-icon-warn]: https://github.com/expo/expo/blob/fa5a927f03b6008d6a90696280d3e17161a9277d/packages/expo-router/src/native-tabs/utils/icon.ts#L76-L86
[er-badge]: https://github.com/expo/expo/blob/fa5a927f03b6008d6a90696280d3e17161a9277d/packages/expo-router/src/native-tabs/types.ts#L105-L115
[er-labelstyle]: https://github.com/expo/expo/blob/fa5a927f03b6008d6a90696280d3e17161a9277d/packages/expo-router/src/native-tabs/types.ts#L288-L291
[er-labelvis]: https://github.com/expo/expo/blob/fa5a927f03b6008d6a90696280d3e17161a9277d/packages/expo-router/src/native-tabs/types.ts#L173
[er-a11y]: https://github.com/expo/expo/blob/fa5a927f03b6008d6a90696280d3e17161a9277d/packages/expo-router/src/native-tabs/types.ts#L701-L711
[expo-bundled]: https://github.com/expo/expo/blob/fa5a927f03b6008d6a90696280d3e17161a9277d/packages/expo/bundledNativeModules.json#L113
[expogo-podlock]: https://github.com/expo/expo/blob/fa5a927f03b6008d6a90696280d3e17161a9277d/apps/expo-go/ios/Podfile.lock#L3889
[expogo-history]: https://github.com/expo/expo/commits/sdk-58/apps/expo-go/package.json
[font-android]: https://github.com/expo/expo/blob/fa5a927f03b6008d6a90696280d3e17161a9277d/packages/expo-font/android/src/main/java/expo/modules/font/FontLoaderModule.kt#L37
[font-ios]: https://github.com/expo/expo/blob/fa5a927f03b6008d6a90696280d3e17161a9277d/packages/expo-font/ios/FontFamilyAliasManager.swift#L85
[evi-getimage]: https://github.com/expo/vector-icons/blob/v15.1.1/src/createIconSet.tsx#L126-L140
[evi-src]: https://github.com/expo/vector-icons/tree/v15.1.1/src
[lucide-static]: https://lucide.dev/guide/static
[lucide-font]: https://unpkg.com/browse/lucide-static@1.94.0/font/
[callstack]: https://oss.callstack.com/react-native-bottom-tabs/docs/getting-started/quick-start
[wwdc19]: https://developer.apple.com/videos/play/wwdc2019/261/
[material]: https://developer.android.com/reference/com/google/android/material/navigation/NavigationBarView
