import { colors } from "./tokens";

/**
 * Every colour the shadcn-style component kits read, keyed by role name without the leading
 * dashes ("background", "primary-foreground"). The desktop writes them as `--<role>` and the
 * mobile app writes them as `--color-<role>`, so neither client hard-codes a colour.
 *
 * To change a colour, change the token in `tokens.ts`, or the mapping here.
 */
export function themeColorRoles(): Record<string, string> {
  return {
    // shadcn semantic roles
    background: colors.bgBase,
    foreground: colors.textPrimary,
    card: colors.surfaceContainerLow,
    "card-foreground": colors.textPrimary,
    popover: colors.surfaceContainer,
    "popover-foreground": colors.textPrimary,
    primary: colors.brand,
    "primary-foreground": colors.textOnLime,
    secondary: colors.surfaceContainerHigh,
    "secondary-foreground": colors.textPrimary,
    muted: colors.surfaceContainer,
    "muted-foreground": colors.textMuted,
    accent: colors.surfaceHover,
    "accent-foreground": colors.textPrimary,
    destructive: colors.alert,
    border: colors.borderSubtle,
    input: colors.borderDefault,
    ring: colors.brand,
    "chart-1": colors.brand,
    "chart-2": colors.accent,
    "chart-3": colors.warning,
    "chart-4": colors.info,
    "chart-5": colors.waived,
    sidebar: colors.surfacePanel,
    "sidebar-foreground": colors.textSecondary,
    "sidebar-primary": colors.brand,
    "sidebar-primary-foreground": colors.textOnLime,
    "sidebar-accent": colors.surfaceHover,
    "sidebar-accent-foreground": colors.textPrimary,
    "sidebar-border": colors.borderSubtle,
    "sidebar-ring": colors.brand,

    // FootConnect roles shadcn has no name for
    "brand-hover": colors.brandHover,
    "brand-press": colors.brandPress,
    success: colors.success,
    warning: colors.warning,
    "on-warning": colors.onWarning,
    waived: colors.waived,
    info: colors.info,
    "text-secondary": colors.textSecondary,
    "surface-sunken": colors.bgSunken,
    "surface-raised": colors.surfaceContainerHigh,
    "border-strong": colors.borderStrong,
    "status-unranked": colors.statusUnranked,
  };
}
