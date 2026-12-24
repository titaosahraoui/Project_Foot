import type { RecommendedTeamSummary } from "@footconnect/shared";

/**
 * The words for Strength, the number that picks opponents (Spec 17): a Team's Strength, how far it
 * is from yours, and the range a window accepts. An API older than Spec 17 sends no Strength, so
 * Team Elo stands in for it. No React and no API calls.
 */

export interface Level {
  value: number;
  unit: "Strength" | "Elo";
}

type LevelSource = Pick<RecommendedTeamSummary, "elo" | "strength">;

/** Strength when the API sends it, otherwise Team Elo, with the word to show beside it. */
export function level(team: LevelSource): Level {
  if (team.strength === undefined) return { value: Math.round(team.elo), unit: "Elo" };
  return { value: team.strength, unit: "Strength" };
}

/**
 * Your Team's side of the gap to an opponent: `yourStrength` as the recommendations send it (null
 * for a closed window), or your Team Elo when they don't send one.
 */
export function yourLevelFrom(
  yourStrength: number | null | undefined,
  team: { competitive?: { rating: number } | null } | undefined,
): number | null {
  if (yourStrength !== undefined) return yourStrength;
  return team?.competitive?.rating ?? null;
}

/** How far another Team is from yours, and which way: "40 above you". Null with nothing to compare. */
export function levelGap(mine: number | null, theirs: number): string | null {
  if (mine === null) return null;
  const diff = Math.round(theirs - mine);
  if (diff === 0) return "Level with you";
  return `${Math.abs(diff)} ${diff > 0 ? "above" : "below"} you`;
}

/** A Team's level and the gap as a screen reader says them: "Strength 1180, 40 above you". */
export function levelLabel(team: LevelSource, mine: number | null): string {
  const { value, unit } = level(team);
  return [`${unit} ${value}`, levelGap(mine, value)].filter(Boolean).join(", ");
}

/** A Strength range as a choice: "Within 150". */
export function strengthRangeLabel(range: number): string {
  return `Within ${range}`;
}

/**
 * Why a window has no opponents, and what its Captain can change. Without `yourStrength`, the API
 * is older than Spec 17 and looked by Team Elo.
 */
export function noOpponentsWords(range: number, yourStrength: number | null | undefined): string {
  const unit: Level["unit"] = yourStrength === undefined ? "Elo" : "Strength";
  return `No Team within ${range} ${unit} yet. Change the range, the radius or the time, or wait for more Teams to publish windows.`;
}
