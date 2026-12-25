import { PLACEMENT_MATCHES, type PlayerPromotion } from "@footconnect/shared";
import type { PlayerMatchRating, PlayerRecord } from "./player-elo";

/** Promotion rules (Spec 18). Pure: the service reads the rows and sends the notifications. */

/** What one match did, for the Player's notification. Null for a drop or an ordinary result. */
export function matchPromotion({
  matchNumber,
  divisionBefore,
  divisionAfter,
}: Pick<PlayerMatchRating, "matchNumber" | "divisionBefore" | "divisionAfter">):
  | PlayerPromotion["kind"]
  | null {
  if (divisionAfter === null) return null;
  if (matchNumber === PLACEMENT_MATCHES) return "FIRST_DIVISION";
  return divisionBefore !== null && divisionAfter > divisionBefore ? "PROMOTION" : null;
}

export interface RatedMatchRow {
  matchId: string;
  matchNumber: number;
  ratingAfter: number;
  divisionBefore: number | null;
  divisionAfter: number | null;
}

/**
 * What the Player hasn't seen yet: the Division they hold now against the one they last saw.
 * What happened in between doesn't count, so going up and back down is nothing.
 *
 * @param histories From the match last seen to the latest, in order. When a row this needs is
 *   missing or has no Division, nothing is waiting.
 */
export function waitingPromotion(
  { division, elo, seenMatches }: PlayerRecord & { seenMatches: number },
  histories: RatedMatchRow[],
): (Omit<PlayerPromotion, "match"> & { matchId: string }) | null {
  if (division === null) return null;
  const unseen = histories.filter((row) => row.matchNumber > seenMatches);
  // The latest match that lifted the Player to the Division they hold.
  const rise = [...unseen].reverse().find(
    ({ divisionBefore: before, divisionAfter: after }) =>
      before !== null && after !== null && before < division && after >= division,
  );

  if (seenMatches < PLACEMENT_MATCHES) {
    const placed = unseen.find(
      (row) => row.matchNumber === PLACEMENT_MATCHES && row.divisionAfter !== null,
    );
    const shown = rise ?? placed;
    if (!shown) return null;
    return {
      kind: "FIRST_DIVISION",
      divisionFrom: null,
      divisionTo: division,
      eloFrom: null,
      eloTo: elo,
      matchId: shown.matchId,
    };
  }

  const lastSeen = histories.find((row) => row.matchNumber === seenMatches);
  if (!lastSeen || lastSeen.divisionAfter === null || !rise) return null;
  if (division <= lastSeen.divisionAfter) return null;
  return {
    kind: "PROMOTION",
    divisionFrom: lastSeen.divisionAfter as PlayerPromotion["divisionFrom"],
    divisionTo: division,
    eloFrom: lastSeen.ratingAfter,
    eloTo: elo,
    matchId: rise.matchId,
  };
}
