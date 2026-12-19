import { describe, expect, it } from "vitest";
import { bellAccessibilityLabel, floatingBarBottom, floatingBarInset, HOME_INDICATOR_OFFSET, tabFor, TABS } from "./tab-bar";

describe("TABS", () => {
  it("has four tabs, in order, with Notifications behind a bell instead of a tab", () => {
    expect(TABS.map((t) => t.route)).toEqual(["Home", "Play", "Team", "Profile"]);
    expect(TABS.map((t) => t.label)).toEqual(["Home", "Play", "Team", "Profile"]);
    expect(TABS.map((t) => t.icon)).toEqual(["house", "trophy", "users", "circle-user"]);
  });
});

describe("floatingBarInset", () => {
  it("leaves room for the bar, its gap and the home indicator", () => {
    expect(floatingBarInset(34)).toBeGreaterThan(floatingBarInset(0));
    expect(floatingBarInset(0)).toBeGreaterThanOrEqual(64);
  });
});

describe("bellAccessibilityLabel", () => {
  it("reads the unread count with the bell", () => {
    expect(bellAccessibilityLabel(0)).toBe("Notifications");
    expect(bellAccessibilityLabel(1)).toBe("Notifications, 1 unread");
    expect(bellAccessibilityLabel(7)).toBe("Notifications, 7 unread");
    expect(bellAccessibilityLabel(120)).toBe("Notifications, 99+ unread");
  });
});

describe("tabFor", () => {
  it("finds a tab by its route name, whatever the order", () => {
    expect(tabFor("Team")?.label).toBe("Team");
    expect(tabFor("Profile")?.icon).toBe("circle-user");
    expect(tabFor("Notifications")).toBeUndefined();
  });
});

describe("floatingBarBottom", () => {
  it("sits the capsule HOME_INDICATOR_OFFSET below the safe area, with a gap on a phone without one", () => {
    expect(floatingBarBottom(34)).toBe(34 - HOME_INDICATOR_OFFSET + 12);
    expect(floatingBarBottom(0)).toBe(12);
  });
  it("is what the inset adds to the bar's height", () => {
    expect(floatingBarInset(34)).toBe(64 + floatingBarBottom(34));
  });
});
