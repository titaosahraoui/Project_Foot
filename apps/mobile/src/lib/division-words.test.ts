import { describe, expect, it } from "vitest";
import { divisionLabel, teamEloLabel } from "./division-words";

describe("divisionLabel", () => {
  it("names a badge as one item for a screen reader", () => {
    expect(divisionLabel(4)).toBe("Gold Division");
    expect(divisionLabel(5)).toBe("Platinum Division");
  });
});

describe("teamEloLabel", () => {
  it("says a Team's Elo with its Division, or alone while the Team has none", () => {
    expect(teamEloLabel(1011, 4)).toBe("1011 Elo, Gold Division");
    expect(teamEloLabel(1000, null)).toBe("1000 Elo");
  });
});
