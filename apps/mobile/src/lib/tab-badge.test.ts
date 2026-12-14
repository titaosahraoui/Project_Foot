import { expect, it } from "vitest";
import { badgeText, tabAccessibilityLabel } from "./tab-badge";

it("writes the count a tab badge shows", () => {
  expect(badgeText(0)).toBeUndefined();
  expect(badgeText(7)).toBe("7");
  expect(badgeText(99)).toBe("99");
  expect(badgeText(120)).toBe("99+");
});

it("names a tab in full, with its badge in words", () => {
  expect(tabAccessibilityLabel("Notifications", 0, "unread")).toBe("Notifications");
  expect(tabAccessibilityLabel("Notifications", 3, "unread")).toBe("Notifications, 3 unread");
  expect(tabAccessibilityLabel("Teams", 150, "invitations")).toBe("Teams, 99+ invitations");
});
