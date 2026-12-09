import { describe, expect, it } from "vitest";
import { getPitchVisibility } from "./pitchVisibility";

describe("getPitchVisibility", () => {
  it("is visible to Players when active with at least one active Game Option", () => {
    expect(getPitchVisibility({ isActive: true, supportedFormats: ["FIVE_A_SIDE"] })).toEqual({
      state: "visible",
      label: "Visible to Players",
      explanation: "✓ Players can see & book this Pitch",
    });
  });

  it("is hidden when the Pitch is inactive, whatever its Game Options", () => {
    expect(getPitchVisibility({ isActive: false, supportedFormats: ["FIVE_A_SIDE"] })).toEqual({
      state: "inactive",
      label: "Hidden (Pitch Inactive)",
      explanation: "✕ Hidden: Pitch is deactivated",
    });
    expect(getPitchVisibility({ isActive: false, supportedFormats: [] }).state).toBe("inactive");
  });

  it("is hidden when an active Pitch has no active Game Option", () => {
    expect(getPitchVisibility({ isActive: true, supportedFormats: [] })).toEqual({
      state: "no-game-options",
      label: "Hidden (No active Game Options)",
      explanation: "✕ Hidden: Needs at least 1 active Game Option",
    });
    expect(getPitchVisibility({ isActive: true }).state).toBe("no-game-options");
  });
});
