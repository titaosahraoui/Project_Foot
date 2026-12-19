# The Player app draws its own tab bar

> **Status:** accepted on 19 December 2026 in #200, for Spec 16. The bar's look is chosen on the owner's iPhone in #201.

The Player app keeps React Navigation's JavaScript bottom-tab navigator and draws its own tab bar on it, with a glass material from `expo-glass-effect` where iOS supports it. It doesn't use a native tab bar, though iOS 26 offers one with Liquid Glass. The owner wants the bar to feel like a game menu, as in EA FC, and on iOS 26 a native bar takes its colours from the system. A native bar also replaces lucide with SF Symbols or images and fixes the badge's font. An open iOS 26 bug cuts its labels off, the defect #195 fixed. The app's own bar runs in Expo Go, where the owner checks native screens, and on the Expo web preview, and it's the same bar on iOS and Android. Findings: #197.

## Considered Options

- **React Navigation's native tabs** (`@react-navigation/bottom-tabs/unstable`): the system bar, with Liquid Glass and shrink on scroll. Rejected:
  - It can't give a tab a counted accessible name, such as "Team, 2 invitations".
  - On iOS, the badge's text colour and font can't be set.
  - Lucide icons only work as images.
  - Its API "may change in a minor release", and the web preview needs a separate file.
  - It hasn't been tried in Expo Go, and it has the iOS 26 label bug (react-native-screens#4749).
- **Expo Router's native tabs**: the same system bar. Rejected because the whole app would move to Expo Router, which means changing:
  - 27 files that import React Navigation
  - four routes that pass objects
  - the sign-in switch
  - the font gate
- **The stock JavaScript bar**, as #195 left it. It stays in the shell prototype's switcher for comparison, but it can't carry the glass or the game feel.

## Consequences

- The app now has to provide what the stock bar gave for free:
  - the `tablist` role, and each tab's role and selected state
  - the large content viewer on a long press
  - counted accessible names
  - the `tabPress` and `tabLongPress` events
  - the bottom inset
- A floating bar covers content, so every tab screen pads its bottom by the bar's height. That includes footers, such as the Slot step's.
- Glass shows only on iOS 26 and later. Most pilot Players are likely on Android, so the fallback has to look finished on its own.
- React Navigation 8 makes native tabs its default on iOS and Android. Look at this decision again when the app moves to it.
