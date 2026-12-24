import { divisionName, PLACEMENT_MATCHES, type MatchDetail, type PlayerRatingSummary } from "@footconnect/shared";
import { signedChange } from "./rating-display";

/**
 * The words for a Player's own rating (Spec 17): their Elo and Division, or how far through
 * Placement they are. No React and no API calls.
 */

export interface PlayerEloWords {
  /** The Elo for the big-number slot, or null during Placement. */
  value: string | null;
  /** The line under it: the Division's name, or "Placement 2 of 4". Empty without a rating. */
  caption: string;
  /** The same for a screen reader. Empty without a rating. */
  label: string;
}

/** A Player's Elo in words. An API older than Spec 17 sends no rating, so there is nothing to say. */
export function playerEloWords(r: PlayerRatingSummary | undefined): PlayerEloWords {
  if (!r) return { value: null, caption: "", label: "" };
  if (r.elo === null) {
    const progress = `${r.ratedMatches} of ${PLACEMENT_MATCHES}`;
    return { value: null, caption: `Placement ${progress}`, label: `Placement, ${progress} matches` };
  }
  const division = r.division === null ? "" : divisionName(r.division);
  return { value: String(r.elo), caption: division, label: [`Elo ${r.elo}`, division].filter(Boolean).join(", ") };
}

/**
 * What a verified match did to the viewer's own Elo: "You +14", or how far through Placement it
 * took them. The last Placement match gives the Elo it revealed, never the change, which would give
 * away the number hidden before it. Null when the viewer wasn't rated for the match.
 */
export function matchChangeWords(v: MatchDetail["viewerPlayerRating"]): string | null {
  if (!v) return null;
  if (v.change !== null) return `You ${signedChange(v.change)}`;
  if (v.after !== null) return `Placement done, Elo ${v.after}`;
  return `Placement ${v.matchNumber} of ${PLACEMENT_MATCHES}`;
}
