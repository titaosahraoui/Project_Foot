/**
 * A Team's standing in words and numbers, for Home's scoreboard, its top bar, opponents and the
 * Team card: Rank, the Elo gap to another Team, form and the last Elo change.
 */

export type EloDirection = "above" | "below" | "level";

/**
 * How far another Team's Elo is from yours, and which way: "40 above you". Null while your Team
 * has no Elo to compare with.
 */
export function eloGap(
  mine: number | null,
  theirs: number,
): { gap: number; direction: EloDirection; words: string } | null {
  if (mine === null) return null;
  const diff = Math.round(theirs - mine);
  if (diff === 0) return { gap: 0, direction: "level", words: "Level with you" };
  const direction = diff > 0 ? "above" : "below";
  const gap = Math.abs(diff);
  return { gap, direction, words: `${gap} ${direction} you` };
}

export type FormLetter = "W" | "D" | "L";

const FORM_LENGTH = 5;
const RESULT_WORD: Record<FormLetter, string> = { W: "win", D: "draw", L: "loss" };

/** A rating history entry's result, from its actual score (1, 0.5 or 0, a number or a string). */
function resultLetter(actualScore: number | string): FormLetter {
  const score = Number(actualScore);
  return score >= 1 ? "W" : score <= 0 ? "L" : "D";
}

export interface RecentForm {
  letters: FormLetter[];
  label: string;
}

/**
 * The last five results as W/D/L letters, oldest first, so the newest sits at the right end.
 * `history` is the rating history's first page, newest first, as the API sends it.
 */
export function recentForm(history: readonly { actualScore: number | string }[]): RecentForm {
  const letters = history.slice(0, FORM_LENGTH).map((h) => resultLetter(h.actualScore)).reverse();
  if (letters.length === 0) return { letters, label: "No form yet" };
  return { letters, label: `Form, oldest first: ${letters.map((l) => RESULT_WORD[l]).join(", ")}` };
}

/** The Elo the Team's last verified match moved, or null before its first. */
export function lastChange(history: readonly { ratingChange: number }[]): number | null {
  return history[0]?.ratingChange ?? null;
}

export interface RankWords {
  value: string;
  caption: string;
  label: string;
}

/** A Team's Rank: "3 of 7" on the scoreboard, with a caption under it and one spoken label. */
export function rankWords(r: { rank?: number | null; rankedTeamsCount?: number }): RankWords {
  if (r.rank === null || r.rank === undefined) {
    return {
      value: "—",
      caption: "Ranked after its first verified match",
      label: "Unranked, ranked after its first verified match",
    };
  }
  const value = r.rankedTeamsCount ? `${r.rank} of ${r.rankedTeamsCount}` : `No. ${r.rank}`;
  if (r.rank === 1) return { value, caption: "Top of Algiers", label: `Rank ${value}, top of Algiers` };
  return { value, caption: "in Algiers", label: `Rank ${value} in Algiers` };
}
