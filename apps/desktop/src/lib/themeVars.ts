import { colors, marketing, radii, themeColorRoles } from "@footconnect/ui";

/**
 * The shadcn theme, built from `@footconnect/ui` so the dashboard never hard-codes a colour.
 * `main.tsx` writes these onto `:root` before the first render; `index.css` exposes them to
 * Tailwind through `@theme inline`. The app is dark-only, so there is no light set.
 *
 * To change a colour, change the token in `packages/ui/src/tokens.ts`, or the mapping in `packages/ui/src/themeRoles.ts`.
 */
export function buildThemeVars(): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [role, value] of Object.entries(themeColorRoles())) {
    vars[`--${role}`] = value;
  }
  return {
    ...vars,
    // Only the dashboard marks tournament matches with a colour of their own.
    "--tournament": colors.tournament,
    "--radius": `${radii.md}px`,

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
