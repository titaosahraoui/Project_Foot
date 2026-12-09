import { describe, expect, it } from "vitest";
import { parsePitchSearch } from "./pitchSearch";

describe("parsePitchSearch", () => {
  it("keeps each of the four Pitch tabs", () => {
    for (const tab of ["details", "game-options", "operating-hours-closures", "booking-settings"]) {
      expect(parsePitchSearch({ tab })).toEqual({ tab });
    }
  });

  it("drops a missing, unknown or non-string tab, so the page opens on Details", () => {
    expect(parsePitchSearch({})).toEqual({});
    expect(parsePitchSearch({ tab: "availability" })).toEqual({});
    expect(parsePitchSearch({ tab: "" })).toEqual({});
    expect(parsePitchSearch({ tab: 3 })).toEqual({});
  });
});
