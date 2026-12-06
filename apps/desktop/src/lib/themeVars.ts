import { colors, marketing, radii } from "@footconnect/ui";

/**
 * The shadcn theme, built from `@footconnect/ui` so the dashboard never hard-codes a colour.
 * `main.tsx` writes these onto `:root` before the first render; `index.css` exposes them to
 * Tailwind through `@theme inline`. The app is dark-only, so there is no light set.
 *
 * To change a colour, change the token in `packages/ui/src/tokens.ts`, or the mapping here.
 */
export function buildThemeVars(): Record<string, string> {
  return {
    // shadcn semantic roles
    "--background": colors.bgBase,
    "--foreground": colors.textPrimary,
    "--card": colors.surfaceContainerLow,
    "--card-foreground": colors.textPrimary,
    "--popover": colors.surfaceContainer,
    "--popover-foreground": colors.textPrimary,
    "--primary": colors.brand,
    "--primary-foreground": colors.textOnLime,
    "--secondary": colors.surfaceContainerHigh,
    "--secondary-foreground": colors.textPrimary,
    "--muted": colors.surfaceContainer,
    "--muted-foreground": colors.textMuted,
    "--accent": colors.surfaceHover,
    "--accent-foreground": colors.textPrimary,
    "--destructive": colors.alert,
    "--border": colors.borderSubtle,
    "--input": colors.borderDefault,
    "--ring": colors.brand,
    "--radius": `${radii.md}px`,
    "--chart-1": colors.brand,
    "--chart-2": colors.accent,
    "--chart-3": colors.warning,
    "--chart-4": colors.info,
    "--chart-5": colors.waived,
    "--sidebar": colors.surfacePanel,
    "--sidebar-foreground": colors.textSecondary,
    "--sidebar-primary": colors.brand,
    "--sidebar-primary-foreground": colors.textOnLime,
    "--sidebar-accent": colors.surfaceHover,
    "--sidebar-accent-foreground": colors.textPrimary,
    "--sidebar-border": colors.borderSubtle,
    "--sidebar-ring": colors.brand,

    // FootConnect roles shadcn has no name for
    "--brand-hover": colors.brandHover,
    "--brand-press": colors.brandPress,
    "--success": colors.success,
    "--warning": colors.warning,
    "--on-warning": colors.onWarning,
    "--waived": colors.waived,
    "--info": colors.info,
    "--text-secondary": colors.textSecondary,
    "--surface-sunken": colors.bgSunken,
    "--surface-raised": colors.surfaceContainerHigh,
    "--border-strong": colors.borderStrong,

    // Fonts (bundled with @fontsource in main.tsx, so the app needs no network for them)
    "--font-display": marketing.fontFamily.display,
    "--font-body": marketing.fontFamily.body,
    "--font-stats": marketing.fontFamily.stats,
  };
}

/** Write the theme onto an element, normally `document.documentElement`. */
export function applyThemeVars(element: {
  style: { setProperty(name: string, value: string): void };
}): void {
  for (const [name, value] of Object.entries(buildThemeVars())) {
    element.style.setProperty(name, value);
  }
}
