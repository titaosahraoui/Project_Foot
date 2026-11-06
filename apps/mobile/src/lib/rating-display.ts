/**
 * Rating display rule: a Team's rating is shown only when it is real.
 * A Team with no verified matches is "Unranked", and a gain is shown only
 * when there is a real rating change to report.
 */

export interface RatingDisplay {
  isRated: boolean;
  value: number | null;
  label: string;
  gain: string | null;
}

export const UNRANKED_LABEL = "Unranked";

export function getRatingDisplay(
  competitive: { rating: number; matchesPlayed: number } | null | undefined,
  ratingChange?: number | null,
): RatingDisplay {
  if (!competitive || competitive.matchesPlayed <= 0) {
    return { isRated: false, value: null, label: UNRANKED_LABEL, gain: null };
  }

  const value = Math.round(competitive.rating);
  let gain: string | null = null;
  if (ratingChange !== null && ratingChange !== undefined) {
    const delta = Math.round(ratingChange);
    gain = delta > 0 ? `+${delta}` : `${delta}`;
  }

  return { isRated: true, value, label: String(value), gain };
}
