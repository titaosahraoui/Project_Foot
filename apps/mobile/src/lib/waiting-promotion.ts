import type { PlayerPromotion, WaitingPromotion } from "@footconnect/shared";

/** What the app does with a waiting Promotion (Spec 18). No React and no API calls. */

/** Tells one Promotion from the next: the match that lifted the Player. */
export const promotionKey = (promotion: PlayerPromotion): string => promotion.match.id;

/** Play it at the next quiet moment, and mark `matchNumber` seen when its finished screen appears. */
export interface PlayStep {
  do: "play";
  promotion: PlayerPromotion;
  matchNumber: number;
}

export type PromotionStep =
  | PlayStep
  | { do: "markSeen"; matchNumber: number }
  | { do: "nothing" };

/**
 * What to do with the API's answer. `matchNumber` is always the one the app was given, so a
 * newer result is never marked by mistake.
 *
 * @param shown The keys of the Promotions this session has already shown. One that is still
 *   waiting is one that failed to be marked: it is marked again, and not played again.
 */
export function nextStep(
  { promotion, matchNumber, seenMatches }: WaitingPromotion,
  shown: ReadonlySet<string>,
): PromotionStep {
  if (promotion && !shown.has(promotionKey(promotion))) return { do: "play", promotion, matchNumber };
  return seenMatches < matchNumber ? { do: "markSeen", matchNumber } : { do: "nothing" };
}
