import { expect, it } from "vitest";
import { badgeText } from "./tab-badge";

it("writes the count a tab badge shows", () => {
  expect(badgeText(0)).toBeUndefined();
  expect(badgeText(7)).toBe("7");
  expect(badgeText(99)).toBe("99");
  expect(badgeText(120)).toBe("99+");
});
