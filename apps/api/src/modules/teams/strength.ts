import { STARTING_ELO } from "@footconnect/shared";

/**
 * A Team's Strength for a Format: the average Player Elo of its best Players, one per
 * place. A missing place counts as a new Player. Derived, never recorded.
 *
 * @param elos The Player Elo of every active member, in any order.
 * @param places Players per side in the Format: 5, 7 or 11.
 */
export function strength(elos: readonly number[], places: number): number {
  const best = [...elos].sort((a, b) => b - a).slice(0, places);
  const missing = places - best.length;
  const total = best.reduce((sum, elo) => sum + elo, missing * STARTING_ELO);
  return Math.round(total / places);
}
