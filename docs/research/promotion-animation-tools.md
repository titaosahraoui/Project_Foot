# Animation tools for the Promotion: what runs in Expo Go (issue #251)

Checked on 25 December 2026 for Expo 58, React Native 0.88.0, Reanimated 4.7.1, worklets 0.13.0 and react-native-svg 15.16.0.

## Recommendation

- **Tool: Reanimated + `react-native-svg` + `expo-linear-gradient`.** All three are already installed, run in Expo Go on the iPhone and on Expo web, and add nothing to the app's size. The app's Reduce Motion rules already cover them.
- **Fallback: React Native Skia, `@shopify/react-native-skia` 2.14.0.** Use it only if the owner sees the first version on the iPhone and finds the metal or the particles too flat. Keep it to the badge layer; words and button stay ordinary views. It draws much more, but costs about 6 MB on iPhone and has an open report of freezes of several seconds on iPhones (see Pitfalls).

Why not Skia first: the moment to match, Duolingo's league promotion, looks like a flat badge with a pop, a white flash, a shine sweep and a few sparkles. The installed tools can draw all of that. *(My judgement. Nothing was built or run for this note.)*

**How to read this note.** A linked claim comes from that source. *Inspected* means I opened the file or recording myself. *Inference* and *Unverified* are marked.

## Comparison

| Tool | In Expo Go, SDK 58, iPhone? | Expo web? | Adds to the app | Best at | Weak at |
| --- | --- | --- | --- | --- | --- |
| **Reanimated + SVG + gradient** (installed) | **Yes** ([Reanimated][e-rea], [SVG][e-svg], [gradient][e-grad]) | Yes, same pages | Nothing new | Pop, 3D tilt ([`perspective` + `rotateY`][rn-anim]), gradient shine, soft glow from a radial gradient, dozens of particles, clips and masks | Real metal shading: SVG lighting and noise filters are [not supported on native][svg-usage]. Hundreds of particles |
| **Skia** 2.14.0 | **Yes** ([docs][e-skia]; *inspected* in the app) | Yes, after loading a [2.9 MB file][sk-web] | About [6 MB iOS, 4 MB Android][sk-size] | [Custom shaders][sk-shader] for metal, real [blur][sk-blur] and glow, [masks][sk-mask], [many particles at near-zero cost][sk-atlas] | Extra setup on web; iPhone freezes reported |
| **Lottie** 7.5.0 | **Yes, but undocumented** (see Corrections) | Yes, with [`@lottiefiles/dotlottie-react`][lo-readme] | iOS figure not published | Playing a finished After Effects file | [No blur, luma mattes or expressions on iOS][lo-feat]. Needs a design tool. Six colours and French text are harder |
| **Lottie file played by Skia** (Skottie) | **Yes** ([docs][sk-skottie]; *inspected* in the app) | Through Skia *(unverified)* | Same as Skia | Lottie files without a second library | Same authoring cost |
| **Rive** | **No**: ["not compatible with Expo Go"][rive-expo] | Its [web runtime][rive-size] exists | [1.67 MB download, 4.66 MB installed on iOS][rive-size] | Interactive animation | Can't be checked on the owner's phone |
| **Video** (`expo-video`) | **Yes** ([docs][e-video]) | Yes | The video files; library size not published | Any look, even full 3D | Fixed text and colours, so one file per Division. The docs don't mention transparent video |
| **Image sequence** (`expo-image`: animated WebP, APNG) | **Yes** ([docs][e-image]) | Yes | The image files | Short, small loops | Memory: one full-screen frame at 1179 × 2556 is about 12 MB decoded *(arithmetic)* |

**What only some tools can draw**

| Effect | Reanimated + SVG | Skia | Lottie | Video or images |
| --- | --- | --- | --- | --- |
| Shine sweep | Yes: a moving gradient clipped to the badge | Yes | Yes | Baked in |
| Metal that reacts to tilt | Faked with gradient facets | **Yes, with a shader** | No | No |
| Glow | Yes, as a radial gradient | Yes, real blur | Gradient only on iOS | Baked in |
| Particles | Dozens | Hundreds or more | Yes, pre-made | Baked in |
| 3D tilt of a flat badge | Yes | Yes | Whole view only | Baked in |

The effects table is *inference* from the linked feature lists.

### What I checked in Expo Go itself

- The App Store has **Expo Go 58.0.9**, released on 14 December 2026 ([App Store lookup][appstore]).
- I opened Expo's published [58.0.9 iOS build][go-release]. It is the simulator build, so I infer that the App Store app holds the same libraries. It contains code for Skia, Skottie, Lottie, SVG, masked view, video, and haptics. It contains no Rive code.
- This matches Expo Go's own [dependency list for SDK 58][go-pkg].

## Corrections to #203

1. **Lottie does not need a dev build on SDK 58.** #203 relied on Expo's documentation list. Lottie has no SDK 58 page there, but Expo Go's [dependency list][go-pkg] and [iOS lock file][go-lock] include it, and the 58.0.9 build contains it. Because it isn't documented, Expo could drop it without notice *(inference)*.
2. **Skia and Reanimated in Expo Go: confirmed.** Skia is fixed at [2.14.0][bnm].
3. **Skottie: confirmed.** #203 left it open.
4. **Haptics are in Expo Go.** The [docs page][e-hapt] still lacks the Expo Go label, but the [dependency list][go-pkg] and the build include the module.
5. **120 fps is allowed in Expo Go.** #203 guessed that the needed setting couldn't be made there. Expo Go 58.0.9 already sets it (`CADisableMinimumFrameDurationOnPhone` is true, *inspected*). Real frame rate is unmeasured.
6. **Apple's guidance is readable**, through the data behind the [Motion][hig-motion] and [Accessibility][hig-a11y] pages. It is used below.

## Pitfalls

### Reanimated and SVG on iOS

- **Move the badge, don't redraw it.** On iOS, `react-native-svg` paints the whole `<Svg>` again [on the main thread's drawing pass][svg-draw] when something in it changes. An [open issue][svg-3130] measured 35 to 55 ms per update with 40 full-screen groups; a 60 fps frame has about 16 ms. So draw the badge once, animate its wrapper with `transform` and `opacity`, and keep any moving SVG part (the shine) in a small `<Svg>` the size of the badge.
- **Don't animate SVG blur.** It can [stop repainting after the first frame on iOS][svg-3114]. Use a radial gradient for glow. React Native's own [`filter`][rn-filter] also has no blur on iOS.
- **Some speed settings are out of reach.** Reanimated's fast path for iOS is [off by default and can't be changed in Expo Go][rea-flags]. Reanimated also warns that [debug builds run slower than release builds][rea-perf]; how far that applies to Expo Go is unverified.
- **Particle budget.** Reanimated advises [no more than 500 animated components on iOS and 100 on low-end Android][rea-perf]. About 20 to 30 particles is plenty here *(judgement)*.
- **Web differs a little.** Reanimated's CSS animations don't animate SVG [`clipPath`, `mask` or `filter` on web][rea-svg]. Move the content inside a fixed clip instead.
- **Worklets version.** The app has 0.13.0 and Expo now recommends [0.13.3][exp-worklets]. Expo Go won't refuse the app over this: the [version check][wk-check] compares only the first two numbers. The update fixes an iOS crash when a released app reloads itself, so it is worth taking separately.

### Skia, if the fallback is used

- **Freezes on iPhone.** One team reports [3.7 to 6.5 second freezes][sk-3968] in production on 2.14.0, including on an iPhone 15, while iOS prepares Skia's drawing code. The maintainer says version 3 moves this off the main thread, but Expo Go 58 has 2.14.0. Test the *first* play after a cold start.
- **Blank after a reload.** On 2.14.0, a canvas can [stay empty after a JavaScript reload][sk-4313]. The fix is in 2.15.2. Fully restart the app before judging it on the phone.
- **Web.** Skia 2.14.0 imports a file that [React Native 0.87 removed][sk-4098]. The installed Expo CLI (58.1.15) redirects that import (*inspected*), so web should build *(unverified)*.
- **New name later.** SDK 59 moves to [`react-native-skia`][exp-skia]; the old name stays at 2.14.0.

### Reduce Motion

- Reanimated follows the setting by default: [`withTiming` and `withSpring` jump to the end, and exit animations are skipped][rea-a11y].
- **The app reads the setting only at start.** `useReducedMotion` [doesn't change while the app runs][rea-urm]. To test, change the setting on the iPhone, then fully close and reopen the app. React Native's [`AccessibilityInfo`][rn-a11y] does report changes live.
- **Don't let the button wait for an animation to finish.** Under Reduce Motion, [sequences, delays and repeats behave differently][rea-a11y]. Render the finished screen directly instead.
- Skia has no Reduce Motion rule of its own that I found. Lottie on iOS plays a ["reduced motion" marker][lo-rm] if the file has one. Video needs its own check. *(Skia and video: inference.)*
- Apple advises [replacing movement with fades, avoiding animated blur and depth, and calming springs][hig-a11y]. That suits a still version: new badge, words and button, with at most a short fade.
- **Flashes:** never more than [three in one second][wcag]. One white flash on the badge shape is safe.

## How others stage it

I measured public screen recordings, so times are accurate to about 0.2 seconds. They start when the recording starts, not at a known tap.

| App | Steps | Length | Exit |
| --- | --- | --- | --- |
| [Duolingo, moved up to Gold][duo-gold] | Results list fades → old badge slides aside → locked grey shape takes the centre → turns white → gold badge pops with confetti; words and button arrive with it → shine and sparkles repeat | **About 2 s** from leaving the list (0.4 s) to badge, words and button (2.4 s) | "Continue"; it doesn't close itself in the clip |
| [Duolingo, Ruby][duo-ruby] | The same steps and timing | About 2 s | "Continue" |
| [Duolingo, Emerald][duo-emerald] | The same, then a separate reward screen | Reward comes after a tap or wait *(can't tell)* | "Continue" |
| [Airlearn league badge][airlearn] | Badge turns on its vertical axis, then light rays appear behind it | Turn takes about 1.2 s | Not a separate screen |
| [Apple Fitness award][fitness] | Tapped badge grows and turns, background goes black, words fade in | Whole clip is 1.9 s | Opened from the awards list by tapping |

- **Skipping.** No clip shows a skip button. I can't tell whether a tap skips Duolingo's two seconds. Apple says to [let people cancel motion and not make them wait][hig-motion], above all when they will see it more than once.
- **Replay.** I found no replay button. In Apple Fitness the movement plays when the user taps an award, so it can presumably be seen again *(inference)*. Duolingo offers a [share image for streak milestones][duo-blog].
- **Same frame, new colours.** Duolingo reuses one sequence for every league and changes only the badge.
- **Games.** I found no official description of the rank-up animation in Valorant, Overwatch 2, Rocket League, Brawl Stars or EA FC. Blizzard only says a [rank overview appears after every match][blizzard]. Search summaries say Rocket League added a setting to skip its *drop-opening* animation and Brawl Stars a skip for *Power Point* rewards; I couldn't open either page.

**What I would take into the prototype** *(inference)*:

1. About 2 to 2.5 seconds: old badge → white shape → new badge with a pop, one shine and a small burst.
2. "Promoted to Gold" and the button arrive with the badge, not after it.
3. A tap anywhere jumps to the finished screen, and the screen never closes itself.
4. A first Division has no old badge, so it starts from an empty outline.
5. One sequence for all six Divisions, driven by the colour tokens. Text stays real text, so French fits.

## What remains unverified

- Nothing was built or run. Smoothness on the iPhone 15 Pro is unknown for every tool.
- Whether the Skia freeze affects an iPhone 15 Pro, or a drawing this simple.
- Skia on this app's Expo web build.
- Skia's 6 MB comes from its own docs, which don't say which version was measured.
- iOS size for Lottie and `expo-video`: no published figure found.
- How long Expo Go stays on SDK 58. Each store version [supports one SDK][exp-58], so an SDK 59 release would stop this app opening in the store version until it is upgraded.
- Whether the measured recordings match today's versions of those apps.
- Rank-up length, skipping and replay in the big games.

[e-rea]: https://docs.expo.dev/versions/v58.0.0/sdk/reanimated/
[e-svg]: https://docs.expo.dev/versions/v58.0.0/sdk/svg/
[e-grad]: https://docs.expo.dev/versions/v58.0.0/sdk/linear-gradient/
[e-skia]: https://docs.expo.dev/versions/v58.0.0/sdk/skia/
[e-video]: https://docs.expo.dev/versions/v58.0.0/sdk/video/
[e-image]: https://docs.expo.dev/versions/v58.0.0/sdk/image/
[e-hapt]: https://docs.expo.dev/versions/v58.0.0/sdk/haptics/
[bnm]: https://github.com/expo/expo/blob/ac4840f96e0c512c8de9bb47190d5ace702dba1a/packages/expo/bundledNativeModules.json
[go-pkg]: https://github.com/expo/expo/blob/ac4840f96e0c512c8de9bb47190d5ace702dba1a/apps/expo-go/package.json
[go-lock]: https://github.com/expo/expo/blob/ac4840f96e0c512c8de9bb47190d5ace702dba1a/apps/expo-go/ios/Podfile.lock
[go-release]: https://github.com/expo/expo-go-releases/releases/tag/Expo-Go-58.0.9
[appstore]: https://itunes.apple.com/lookup?id=982107779
[exp-58]: https://expo.dev/changelog/sdk-58
[exp-worklets]: https://github.com/expo/expo/pull/55605
[exp-skia]: https://github.com/expo/expo/pull/55901
[rn-anim]: https://reactnative.dev/docs/animations#bear-in-mind
[rn-filter]: https://reactnative.dev/docs/view-style-props#filter
[rn-a11y]: https://reactnative.dev/docs/accessibilityinfo
[rea-svg]: https://docs.swmansion.com/react-native-reanimated/docs/guides/animating-svg
[rea-perf]: https://docs.swmansion.com/react-native-reanimated/docs/guides/performance/
[rea-flags]: https://docs.swmansion.com/react-native-reanimated/docs/guides/feature-flags
[rea-a11y]: https://docs.swmansion.com/react-native-reanimated/docs/guides/accessibility/
[rea-urm]: https://docs.swmansion.com/react-native-reanimated/docs/device/useReducedMotion/
[wk-check]: https://github.com/software-mansion/react-native-reanimated/blob/worklets-0.13-stable/packages/react-native-worklets/src/debug/checkCppVersion.ts
[svg-usage]: https://github.com/software-mansion/react-native-svg/blob/v15.16.0/USAGE.md#filters
[svg-draw]: https://github.com/software-mansion/react-native-svg/blob/v15.16.0/apple/Elements/RNSVGSvgView.mm
[svg-3130]: https://github.com/software-mansion/react-native-svg/issues/3130
[svg-3114]: https://github.com/software-mansion/react-native-svg/issues/3114
[sk-web]: https://github.com/wcandillon/react-native-skia/blob/v2.14.0/apps/docs/docs/getting-started/web.mdx
[sk-size]: https://github.com/wcandillon/react-native-skia/blob/v2.14.0/apps/docs/docs/getting-started/bundle-size.md
[sk-shader]: https://github.com/wcandillon/react-native-skia/blob/v2.14.0/apps/docs/docs/shaders/language.md
[sk-blur]: https://github.com/wcandillon/react-native-skia/blob/v2.14.0/apps/docs/docs/image-filters/blur.md
[sk-mask]: https://github.com/wcandillon/react-native-skia/blob/v2.14.0/apps/docs/docs/mask.md
[sk-atlas]: https://github.com/wcandillon/react-native-skia/blob/v2.14.0/apps/docs/docs/shapes/atlas.md
[sk-skottie]: https://github.com/wcandillon/react-native-skia/blob/v2.14.0/apps/docs/docs/skottie.md
[sk-3968]: https://github.com/wcandillon/react-native-skia/issues/3968
[sk-4313]: https://github.com/wcandillon/react-native-skia/issues/4313
[sk-4098]: https://github.com/wcandillon/react-native-skia/issues/4098
[lo-readme]: https://github.com/lottie-react-native/lottie-react-native#web
[lo-feat]: https://github.com/airbnb/lottie/blob/master/supported-features.md
[lo-rm]: https://github.com/airbnb/lottie-ios/blob/4.6.0/Sources/Public/Configuration/ReducedMotionOption.swift
[rive-expo]: https://rive.app/docs/runtimes/react-native/adding-rive-to-expo
[rive-size]: https://rive.app/docs/runtimes/runtime-sizes
[hig-motion]: https://developer.apple.com/design/human-interface-guidelines/motion
[hig-a11y]: https://developer.apple.com/design/human-interface-guidelines/accessibility
[wcag]: https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html
[duo-gold]: https://60fps.design/shots/duolingo-gold-league-reveal-animation
[duo-ruby]: https://60fps.design/shots/duolingo-ruby-league-reveal-animation
[duo-emerald]: https://60fps.design/shots/duolingo-emerald-league-reveal-animation
[duo-blog]: https://blog.duolingo.com/streak-milestone-design-animation/
[airlearn]: https://60fps.design/shots/airlearn-league-badge-reveal-animation
[fitness]: https://60fps.design/shots/apple-fitness-metal-badge-showcase
[blizzard]: https://news.blizzard.com/en-us/article/24064844/29
