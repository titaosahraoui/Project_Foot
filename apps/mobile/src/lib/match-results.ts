import { eloChangeWords, scoreWords } from "./match-page";

const RESULT_LABEL = { W: "Win", D: "Draw", L: "Loss" } as const;

/**
 * A past match from the viewer's side, from a rating history entry as the API returns it:
 * an away loss 1–3 reads "1–3", "L", "Loss", "−9 Elo to 1002". The score is left out
 * when the entry carries no match.
 */
export function pastMatchWords(
  entry: {
    actualScore: number | string;
    ratingChange: number;
    ratingAfter: number;
    match?: { homeScore?: number | null; awayScore?: number | null };
  },
  viewerSide: "home" | "away",
): { score?: string; result: "W" | "D" | "L"; resultLabel: string; elo: string } {
  const actual = Number(entry.actualScore);
  const result = actual >= 1 ? "W" : actual <= 0 ? "L" : "D";
  const home = entry.match?.homeScore;
  const away = entry.match?.awayScore;
  const hasScore = home != null && away != null;
  return {
    ...(hasScore
      ? { score: viewerSide === "home" ? scoreWords(home, away) : scoreWords(away, home) }
      : {}),
    result,
    resultLabel: RESULT_LABEL[result],
    elo: `${eloChangeWords(entry.ratingChange)} to ${entry.ratingAfter}`,
  };
}
