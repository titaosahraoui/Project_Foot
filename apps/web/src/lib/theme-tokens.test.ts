import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { colors } from "@footconnect/ui";

// Tailwind v4 reads its theme from CSS, so globals.css restates the colours.
// This keeps every --color-* in step with @footconnect/ui, the single source (spec #12).
const UI_TOKEN_FOR_CSS_VAR: Record<string, keyof typeof colors> = {
  "layer-0": "layer0",
  "layer-1": "layer1",
  surface: "surface",
  "surface-dim": "surfaceDim",
  "surface-bright": "surfaceBright",
  "surface-container-lowest": "surfaceContainerLowest",
  "surface-container-low": "surfaceContainerLow",
  "surface-container": "surfaceContainer",
  "surface-container-high": "surfaceContainerHigh",
  "surface-container-highest": "surfaceContainerHighest",
  "surface-variant": "surfaceVariant",
  "surface-tint": "surfaceTint",
  "on-surface": "onSurface",
  "on-surface-variant": "onSurfaceVariant",
  "on-background": "onBackground",
  outline: "outline",
  "outline-variant": "outlineVariant",
  primary: "primary",
  "primary-container": "primaryContainer",
  "primary-fixed": "primaryFixed",
  "primary-fixed-dim": "primaryFixedDim",
  "on-primary": "onPrimary",
  "on-primary-container": "onPrimaryContainer",
  secondary: "secondary",
  "secondary-container": "secondaryContainer",
  "secondary-fixed": "secondaryFixed",
  "secondary-fixed-dim": "secondaryFixedDim",
  "on-secondary": "onSecondary",
  "on-secondary-container": "onSecondaryContainer",
  error: "error",
  "error-container": "errorContainer",
  "on-error": "onError",
  brand: "brand",
  "brand-press": "brandPress",
  "on-brand": "textOnLime",
  success: "success",
  "success-press": "successPress",
  warning: "warning",
  "warning-press": "warningPress",
  "on-warning": "onWarning",
  alert: "alert",
  "alert-press": "alertPress",
  waived: "waived",
  "surface-panel": "surfacePanel",
  "surface-tile": "surfaceTile",
  "surface-hover": "surfaceHover",
};

function themeColors(): Map<string, string> {
  const css = readFileSync(join(__dirname, "../app/globals.css"), "utf8");
  const theme = css.match(/@theme\s*\{([\s\S]*?)\}/)?.[1] ?? "";
  return new Map(
    [...theme.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})/g)].map(
      (m) => [m[1], m[2].toLowerCase()],
    ),
  );
}

describe("globals.css theme colours", () => {
  it("every --color-* matches its @footconnect/ui token", () => {
    const vars = themeColors();
    expect(vars.size).toBeGreaterThan(0);
    for (const [name, value] of vars) {
      const token = UI_TOKEN_FOR_CSS_VAR[name];
      expect(
        token,
        `--color-${name} has no @footconnect/ui token`,
      ).toBeDefined();
      expect(value, `--color-${name}`).toBe(colors[token].toLowerCase());
    }
  });
});
