export type PitchVisibilityState = "visible" | "inactive" | "no-game-options";

export interface PitchVisibility {
  state: PitchVisibilityState;
  /** The badge text. */
  label: string;
  /** One line saying why, for the Pitch cards. */
  explanation: string;
}

/**
 * Whether Players can find and book a Pitch: it must be active and have at least one active Game
 * Option (`supportedFormats` lists the formats of its active Game Options). Inactive wins.
 */
export function getPitchVisibility(pitch: { isActive: boolean; supportedFormats?: readonly string[] }): PitchVisibility {
  if (!pitch.isActive) {
    return { state: "inactive", label: "Hidden (Pitch Inactive)", explanation: "✕ Hidden: Pitch is deactivated" };
  }
  if (!pitch.supportedFormats || pitch.supportedFormats.length === 0) {
    return {
      state: "no-game-options",
      label: "Hidden (No active Game Options)",
      explanation: "✕ Hidden: Needs at least 1 active Game Option",
    };
  }
  return { state: "visible", label: "Visible to Players", explanation: "✓ Players can see & book this Pitch" };
}
