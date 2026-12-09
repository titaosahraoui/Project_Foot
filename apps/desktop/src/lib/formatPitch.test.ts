import { describe, expect, it } from "vitest";
import { fromPriceLabel, gameOptionLabel, getFormatBadge, getSurfaceLabel } from "./formatPitch";

describe("formatPitch", () => {
  it("shortens formats", () => {
    expect(getFormatBadge("FIVE_A_SIDE")).toBe("5v5");
    expect(getFormatBadge("SEVEN_A_SIDE")).toBe("7v7");
    expect(getFormatBadge("ELEVEN_A_SIDE")).toBe("11v11");
    expect(getFormatBadge(null)).toBe("Match");
  });
  it("names surfaces", () => {
    expect(getSurfaceLabel("ARTIFICIAL_TURF")).toBe("Astroturf");
    expect(getSurfaceLabel("SAND_FIELD")).toBe("SAND FIELD");
    expect(getSurfaceLabel(undefined)).toBe("Pitch");
  });
  it("labels a Game Option with its format and duration", () => {
    expect(gameOptionLabel("FIVE_A_SIDE", 60)).toBe("5v5 · 60 min");
    expect(gameOptionLabel("FIVE_A_SIDE", null)).toBe("5v5");
  });
});

describe("fromPriceLabel", () => {
  it("prices a Pitch from its cheapest active Game Option", () => {
    expect(fromPriceLabel({ amountMinor: 300000, currency: "DZD" })).toBe("from 3,000 DZD");
  });
  it("says so when the Pitch has no active Game Option", () => {
    expect(fromPriceLabel(undefined)).toBe("No Game Options");
  });
});
