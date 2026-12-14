import { expect, it } from "vitest";
import { formatDzd } from "./money";

it("writes DZD as the desktop does", () => {
  expect(formatDzd(400000)).toBe("4,000 DZD");
  expect(formatDzd(650050)).toBe("6,500.50 DZD");
  expect(formatDzd(0)).toBe("0 DZD");
});
