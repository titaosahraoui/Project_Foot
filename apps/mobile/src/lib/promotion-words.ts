import {
  divisionFor,
  divisionName,
  PLACEMENT_MATCHES,
  type DivisionLevel,
  type MatchDetail,
  type PlayerPromotion,
} from "@footconnect/shared";
import { divisionProgress } from "./division-standing";
import { scoreWords } from "./match-page";
import { signedChange } from "./rating-display";

/**
 * The words of a Promotion or a first Division (Spec 18): on its full screen, for a screen reader,
 * and on the match that brought it. No React and no API calls.
 */

export interface PromotionWords {
  /** "Verified result", or "Placement done". */
  eyebrow: string;
  match: string;
  title: string;
  /** `from` is where the Elo counts up from, null when it appears without counting. */
  elo: { from: number | null; to: number; change: string | null };
  /** "93 Elo to Platinum", or "The top Division". */
  next: string;
  /** The whole screen as one item for a screen reader. */
  spoken: string;
}

export function promotionWords({ divisionFrom, divisionTo, eloFrom, eloTo, match }: PlayerPromotion): PromotionWords {
  const division = divisionName(divisionTo);
  const next = divisionProgress(divisionTo, eloTo).words;
  // Below the new Division's limit, inside the cushion, a count would stop short of the line.
  const from = divisionFor(eloTo) >= divisionTo ? eloFrom : null;
  const change = from === null ? null : eloTo - from;
  const first = divisionFrom === null;
  const title = first ? `You start in ${division}` : `Promoted to ${division}`;
  const { homeTeam, awayTeam, homeScore, awayScore } = match;
  return {
    eyebrow: first ? "Placement done" : "Verified result",
    match: `${homeTeam.name} ${scoreWords(homeScore, awayScore)} ${awayTeam.name}`,
    title,
    elo: { from, to: eloTo, change: change === null ? null : signedChange(change) },
    next,
    spoken: [
      first ? `Placement done. ${title}` : `${title}, up from ${divisionName(divisionFrom)}`,
      change === null ? `Elo ${eloTo}` : `Elo ${eloTo}, up ${change}`,
      next,
      `${homeTeam.name} ${homeScore}, ${awayTeam.name} ${awayScore}.`,
    ].join(". "),
  };
}

export interface MatchDivisionLine {
  /** "Promoted to Gold", "You start in Gold" or "Down to Silver". */
  words: string;
  /** The Division after the match. */
  division: DivisionLevel;
  /** What a tap plays, with this match's own numbers. Null for a drop. */
  replay: PlayerPromotion | null;
}

/**
 * What a verified match did to the viewer's own Division, or null when it changed nothing. A match
 * from before Promotions shipped can have a Division after and none before, which only match 4
 * really has, so any other one says nothing.
 */
export function matchDivisionLine(
  match: MatchDetail,
  score: { homeScore: number; awayScore: number } | null,
): MatchDivisionLine | null {
  const rating = match.viewerPlayerRating;
  if (match.status !== "VERIFIED" || !score || !rating) return null;
  const { matchNumber, change, after: elo, divisionBefore: before = null, divisionAfter: division = null } = rating;
  if (elo === null || division === null || division === before) return null;
  if (before === null && matchNumber !== PLACEMENT_MATCHES) return null;
  if (before !== null && division < before) {
    return { words: `Down to ${divisionName(division)}`, division, replay: null };
  }

  const team = ({ id, name, logoUrl }: MatchDetail["homeTeam"]) => ({ id, name, logoUrl: logoUrl ?? null });
  const replay: PlayerPromotion = {
    kind: before === null ? "FIRST_DIVISION" : "PROMOTION",
    divisionFrom: before,
    divisionTo: division,
    eloFrom: before === null || change === null ? null : elo - change,
    eloTo: elo,
    match: {
      id: match.id,
      homeTeam: team(match.homeTeam),
      awayTeam: team(match.awayTeam),
      homeScore: score.homeScore,
      awayScore: score.awayScore,
    },
  };
  return { words: promotionWords(replay).title, division, replay };
}
