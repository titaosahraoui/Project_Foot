import type { TournamentPlaces, TournamentStage } from "@footconnect/shared";

/** A match of a tournament before it has a time and a Pitch. `home` and `away` say where each Team comes from. */
export interface MatchPlan {
  number: number;
  stage: TournamentStage;
  group: string | null;
  home: string;
  away: string;
}

/** Everyone in a group of 4 plays everyone once. */
const GROUP_ROUNDS = [
  [[1, 2], [3, 4]],
  [[1, 3], [2, 4]],
  [[1, 4], [2, 3]],
];

/** Two Teams of one group are in different halves, so they can only meet again in the final. */
const FIRST_KNOCKOUT_ROUND: Record<TournamentPlaces, [string, string][]> = {
  8: [["A1", "B2"], ["B1", "A2"]],
  16: [["A1", "B2"], ["C1", "D2"], ["B1", "A2"], ["D1", "C2"]],
};
const KNOCKOUT_STAGES: Record<number, TournamentStage> = { 4: "QUARTER_FINAL", 2: "SEMI_FINAL", 1: "FINAL" };

/** The groups of 4: A and B, or A to D. */
export const groupNames = (places: TournamentPlaces) => ["A", "B", "C", "D"].slice(0, places / 4);

/** Every match, numbered round by round. */
export function matchesFor(places: TournamentPlaces): MatchPlan[] {
  const matches: MatchPlan[] = [];
  const add = (stage: TournamentStage, group: string | null, home: string, away: string) =>
    matches.push({ number: matches.length + 1, stage, group, home, away });

  for (const pairs of GROUP_ROUNDS) {
    for (const group of groupNames(places)) {
      for (const [home, away] of pairs) add("GROUP", group, `${group}${home}`, `${group}${away}`);
    }
  }
  let round = FIRST_KNOCKOUT_ROUND[places];
  while (round.length > 0) {
    const winners = round.map(([home, away]) => `W${add(KNOCKOUT_STAGES[round.length]!, null, home, away)}`);
    round = Array.from({ length: Math.floor(winners.length / 2) }, (_, i) => [winners[2 * i]!, winners[2 * i + 1]!]);
  }
  return matches;
}
