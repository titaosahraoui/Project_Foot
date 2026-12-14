import { describe, expect, it } from "vitest";
import { buildGlobalCss } from "./theme-css";

const RNR_COLOURS = [
  "background", "foreground", "card", "card-foreground", "popover", "popover-foreground",
  "primary", "primary-foreground", "secondary", "secondary-foreground", "muted",
  "muted-foreground", "accent", "accent-foreground", "destructive", "border", "input", "ring",
];

describe("buildGlobalCss", () => {
  const css = buildGlobalCss();

  it("matches the committed global.css", async () => {
    await expect(css).toMatchFileSnapshot("../../global.css");
  });
  it("declares every colour RNR's components read, in both variants", () => {
    for (const role of RNR_COLOURS) {
      expect(css.split(`--color-${role}:`).length - 1, role).toBe(2);
    }
  });
  it("maps the brand and the surfaces onto shadcn's roles", () => {
    expect(css).toContain("--color-primary: #c3f400;");
    expect(css).toContain("--color-primary-foreground: #161e00;");
    expect(css).toContain("--color-background: #0A0F0A;");
    expect(css).toContain("--color-card: #191c1a;");
    expect(css).toContain("--color-status-unranked: #c9b38a;");
  });
  it("gives each Inter weight its own family", () => {
    expect(css).toContain('--font-sans: "Inter_400Regular";');
    expect(css).toContain('--font-sans-medium: "Inter_500Medium";');
    expect(css).toContain('--font-sans-semibold: "Inter_600SemiBold";');
    expect(css).toContain('--font-sans-bold: "Inter_700Bold";');
    expect(css).toContain('--font-heading: "BarlowCondensed_700Bold";');
  });
});
