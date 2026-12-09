import { describe, expect, it } from "vitest";
import { formatDzd, formatMoney } from "./formatMoney";

describe("formatMoney", () => {
  it("shows whole dinars without decimals", () => {
    expect(formatMoney({ amountMinor: 400000, currency: "DZD" })).toBe("4,000 DZD");
  });
  it("keeps two decimals for fractions", () => {
    expect(formatDzd(150050)).toBe("1,500.50 DZD");
  });
  it("formats zero", () => {
    expect(formatDzd(0)).toBe("0 DZD");
  });
});
