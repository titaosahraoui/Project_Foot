# Brand: the kick-off mark

The halfway line and centre circle of a pitch, with the ball on the centre spot, where every match starts. These SVG files are the masters: every logo and icon in the apps is made from one of them. Change a master, then remake the files listed next to it.

## The mark

- **Grid:** 64 units. Ink `#0A0F0A`, lime `#C3F400`.
- **Halfway line:** `M32 0v13.5M32 50.5V64`, stroke 7.
- **Centre circle:** radius 15, stroke 7, no fill.
- **Ball:** radius 5.5.
- **Rules:**
  - No gradients, glows or filters.
  - No lime tile on white: use the ink tile there.
  - No stretching.
  - Clear space is half the tile, or 8 px in app chrome.
- **Lockup:** the mark, then "FootConnect" in Barlow Condensed 700, all in one colour.

## Masters and the files made from them

| Master                   | Made into                                                                                             | Size                      | How                                                           |
| ------------------------ | ----------------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------- |
| `kickoff-mark.svg`       | `apps/desktop/public/logo-mark.svg`, `apps/landing/public/logo-mark.svg`                              | vector                    | Copy, adding `role="img" aria-label="FootConnect"` to `<svg>` |
|                          | `apps/mobile/src/components/ui/Logo.tsx` (`KICKOFF_MARK`)                                             | vector                    | The same markup, inline                                       |
|                          | `apps/desktop/src-tauri/icons/`: `32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.ico`, `icon.png` | 32, 128, 256, 512 and ICO | Desktop command                                               |
|                          | `apps/mobile/assets/splash-icon.png`                                                                  | 1024                      | PNG command, `--png 1024`                                     |
|                          | `apps/mobile/assets/favicon.png`                                                                      | 48                        | PNG command, `--png 48`                                       |
| `kickoff-mark-ink.svg`   | none yet: the mark for light backgrounds                                                              | vector                    |                                                               |
| `kickoff-mark-lines.svg` | `apps/mobile/src/components/ui/Logo.tsx` (`KICKOFF_MARK_MONO`)                                        | vector                    | The same markup, inline, with lime in place of ink            |
| `app-icon.svg`           | `apps/mobile/assets/icon.png`                                                                         | 1024                      | PNG command, `--png 1024`                                     |
| `android-foreground.svg` | `apps/mobile/assets/android-icon-foreground.png`, `apps/mobile/assets/android-icon-monochrome.png`    | 1024                      | PNG command, `--png 1024`                                     |

`app-icon.svg` has square corners because iOS and Android round them. `android-foreground.svg` keeps the mark inside the adaptive icon's safe zone (its viewBox is 96 units around the 64-unit mark), and `apps/mobile/app.json` sets the adaptive icon's background colour to lime.

## Commands

**PNG command.** Writes `<scratch dir>/<n>x<n>.png`. Copy that file over the target.

```bash
pnpm --filter @footconnect/desktop exec tauri icon <absolute path to the master> --output <scratch dir> --png <n>
```

**Desktop command.** Copy only `32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.ico` and `icon.png` into `apps/desktop/src-tauri/icons/`. The first four are the files `tauri.conf.json` lists. Leave the other outputs (Windows Store tiles, Android, iOS) behind.

```bash
pnpm --filter @footconnect/desktop exec tauri icon <absolute path>/packages/ui/brand/kickoff-mark.svg --output <scratch dir>/tauri
```

**Share images.** `apps/landing/public/share/*.jpg` are screenshots of each page's first screen, which shows the mark. Retake them as `apps/landing/AGENTS.md` describes whenever the mark changes.
