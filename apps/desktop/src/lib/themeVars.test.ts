import { describe, expect, it } from "vitest";
import { applyThemeVars, buildThemeVars } from "./themeVars";

/** The semantic variables shadcn's new-york components read. */
const SHADCN_VARIABLES = [
  "--background",
  "--foreground",
  "--card",
  "--card-foreground",
  "--popover",
  "--popover-foreground",
  "--primary",
  "--primary-foreground",
  "--secondary",
  "--secondary-foreground",
  "--muted",
  "--muted-foreground",
  "--accent",
  "--accent-foreground",
  "--destructive",
  "--border",
  "--input",
  "--ring",
  "--radius",
  "--chart-1",
  "--chart-2",
  "--chart-3",
  "--chart-4",
  "--chart-5",
  "--sidebar",
  "--sidebar-foreground",
  "--sidebar-primary",
  "--sidebar-primary-foreground",
  "--sidebar-accent",
  "--sidebar-accent-foreground",
  "--sidebar-border",
  "--sidebar-ring",
];

describe("buildThemeVars", () => {
  const vars = buildThemeVars();

  it("defines every variable shadcn components read", () => {
    for (const name of SHADCN_VARIABLES) {
      expect(vars[name], name).toBeTruthy();
    }
  });

  it("maps the FootConnect tokens onto shadcn's roles", () => {
    expect(vars).toMatchObject({
      "--background": "#0A0F0A",
      "--foreground": "#e1e3e0",
      "--primary": "#c3f400",
      "--primary-foreground": "#161e00",
      "--card": "#191c1a",
      "--border": "rgba(255, 255, 255, 0.07)",
      "--muted-foreground": "#8e9379",
      "--destructive": "#ff5449",
      "--ring": "#c3f400",
      "--radius": "10px",
    });
  });

  it("carries the dashboard's status colours and fonts", () => {
    expect(vars).toMatchObject({
      "--success": "#00fd93",
      "--warning": "#ffb200",
      "--waived": "#d0bcff",
      "--tournament": "#ff9bd2",
      "--font-body": '"Inter Variable", "Inter", system-ui, -apple-system, sans-serif',
    });
  });

  it("writes only CSS custom properties", () => {
    for (const name of Object.keys(vars)) expect(name).toMatch(/^--[a-z0-9-]+$/);
  });
});

describe("applyThemeVars", () => {
  it("sets every variable on the element's style", () => {
    const set = new Map<string, string>();
    const element = { style: { setProperty: (name: string, value: string) => set.set(name, value) } };

    applyThemeVars(element);

    expect(Object.fromEntries(set)).toEqual(buildThemeVars());
  });
});
