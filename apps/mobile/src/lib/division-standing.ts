import {
  DIVISION_CUSHION,
  divisionFor,
  divisionName,
  DIVISIONS,
  PLACEMENT_MATCHES,
  type DivisionLevel,
  type PlayerRatingSummary,
} from "@footconnect/shared";
import { divisionLabel } from "./division-words";

/**
 * Where a Player or a Team stands on the ladder of six Divisions, in words and numbers: the way to
 * the next Division, how low they can fall and keep theirs, and the ladder's rows. No React and no
 * API calls, and plain data, so a standing can be a page's param.
 */
export type DivisionStanding =
  | { who: "player" | "team"; level: DivisionLevel; elo: number }
  /** Placement: the hidden Elo is never known here. */
  | { who: "player"; level: null; elo: null; ratedMatches: number }
  /** Unranked. */
  | { who: "team"; level: null; elo: null };

/** Iron has no lower limit, so its bar covers its last 100 Elo, as wide as every other Division. */
const IRON_BAR = 100;

function lowerLimit(level: DivisionLevel): number | null {
  return DIVISIONS.find((d) => d.level === level)!.from;
}

function divisionAbove(level: DivisionLevel): { name: string; from: number } | null {
  const above = DIVISIONS.find((d) => d.level === level + 1);
  return above && above.from !== null ? { name: above.name, from: above.from } : null;
}

/** A Player past Placement always has a Division; the Elo gives one if the API ever leaves it out. */
export function playerStanding(rating: PlayerRatingSummary): DivisionStanding {
  if (rating.elo === null) return { who: "player", level: null, elo: null, ratedMatches: rating.ratedMatches };
  return { who: "player", level: rating.division ?? divisionFor(rating.elo), elo: rating.elo };
}

/** `division` is missing only from an API older than Divisions; a rated Team is still never Unranked. */
export function teamStanding(
  team: { rating: number; matchesPlayed: number; division?: DivisionLevel | null } | null | undefined,
): DivisionStanding {
  if (!team || team.matchesPlayed <= 0) return { who: "team", level: null, elo: null };
  const elo = Math.round(team.rating);
  return { who: "team", level: team.division ?? divisionFor(elo), elo };
}

/**
 * The way to the next Division: "57 Elo to Platinum", and 0 to 1 through this one for the bar.
 * Inside the cushion the bar is empty and the distance counts from the real Elo. Diamond has no bar.
 */
export function divisionProgress(level: DivisionLevel, elo: number): { words: string; ratio: number | null } {
  const above = divisionAbove(level);
  if (!above) return { words: "The top Division", ratio: null };
  const from = lowerLimit(level) ?? above.from - IRON_BAR;
  return {
    words: `${above.from - elo} Elo to ${above.name}`,
    ratio: Math.min(1, Math.max(0, (elo - from) / (above.from - from))),
  };
}

/** The ladder's last line: "You keep Gold down to 975 Elo". Iron can't be lost, so it has none. */
export function cushionWords(standing: DivisionStanding): string | null {
  if (standing.level === null) return null;
  const from = lowerLimit(standing.level);
  if (from === null) return null;
  const keeps = standing.who === "team" ? "The Team keeps" : "You keep";
  return `${keeps} ${divisionName(standing.level)} down to ${from - DIVISION_CUSHION} Elo`;
}

export interface LadderRung {
  level: DivisionLevel;
  /** "1000 to 1099 Elo". */
  range: string;
  yours: boolean;
  /** The Elo still to gain, for a Division above yours. */
  gap: number | null;
}

function rangeWords(level: DivisionLevel): string {
  const from = lowerLimit(level);
  const above = divisionAbove(level);
  if (from === null) return `Below ${above!.from} Elo`;
  return above ? `${from} to ${above.from - 1} Elo` : `${from} Elo and up`;
}

/** The ladder's six rows, Diamond first. In Placement or Unranked, none is yours and none has a distance. */
export function ladderRungs(standing: DivisionStanding): LadderRung[] {
  return [...DIVISIONS].reverse().map(({ level, from }) => ({
    level,
    range: rangeWords(level),
    yours: level === standing.level,
    gap: standing.level !== null && from !== null && level > standing.level ? from - standing.elo : null,
  }));
}

/** A row of the ladder for a screen reader. */
export function rungLabel(rung: LadderRung, standing: DivisionStanding): string {
  const words = [divisionLabel(rung.level), rung.range];
  if (rung.yours && standing.level !== null) {
    words.push(
      standing.who === "team" ? "your Team's" : "yours",
      `${standing.elo} Elo`,
      divisionProgress(standing.level, standing.elo).words,
    );
  }
  if (rung.gap !== null) words.push(`${rung.gap} Elo away`);
  return words.join(", ");
}

/** The words beside the empty ball. `pips` is the Placement matches played, null for a Team. */
export function emptyStandingWords(
  standing: DivisionStanding,
): { title: string; line: string; pips: number | null } | null {
  if (standing.level !== null) return null;
  if (standing.who === "team") {
    return { title: "Unranked", line: "First Division after one verified match", pips: null };
  }
  const left = PLACEMENT_MATCHES - standing.ratedMatches;
  return {
    title: `Placement ${standing.ratedMatches}/${PLACEMENT_MATCHES}`,
    line: `${left} more ${left === 1 ? "match" : "matches"} to your first Division`,
    pips: standing.ratedMatches,
  };
}

/** The full badge and the words beside it, for a screen reader. */
export function standingLabel(standing: DivisionStanding): string {
  const subject = standing.who === "team" ? "Team Elo" : "Player Elo";
  if (standing.level !== null) {
    const { words } = divisionProgress(standing.level, standing.elo);
    return `${subject} ${standing.elo}, ${divisionLabel(standing.level)}. ${words}`;
  }
  const { line } = emptyStandingWords(standing)!;
  const state =
    standing.who === "team" ? "Unranked" : `Placement, ${standing.ratedMatches} of ${PLACEMENT_MATCHES} matches`;
  return `${subject}. ${state}. ${line}`;
}
