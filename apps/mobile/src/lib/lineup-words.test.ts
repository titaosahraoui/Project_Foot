import { describe, expect, it } from "vitest";
import { appearancesWords } from "./lineup-words";

describe("appearancesWords", () => {
  it("says a Player with no appearances has no matches yet", () => {
    expect(appearancesWords(0)).toBe("No matches yet");
    expect(appearancesWords(undefined)).toBe("No matches yet");
    expect(appearancesWords(1)).toBe("1 match");
    expect(appearancesWords(12)).toBe("12 matches");
  });
});
