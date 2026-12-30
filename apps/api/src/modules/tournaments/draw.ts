import { createHash } from "node:crypto";
import type { TournamentPlaces } from "@footconnect/shared";
import { groupNames } from "./tournament-matches";

export interface DrawTeam {
  id: string;
  /** For the tournament's Format. */
  strength: number;
}

export interface DrawnTeam {
  teamId: string;
  /** A to D. */
  group: string;
  /** 1 to 4. With the group, it says which matches are the Team's: "A1". */
  place: number;
}

/** In an order that only the seed decides. */
export function shuffle<T>(items: T[], seed: string, keyOf: (item: T) => string): T[] {
  const order = (item: T) => createHash("sha256").update(`${seed}:${keyOf(item)}`).digest("hex");
  return items
    .map((item) => ({ item, order: order(item) }))
    .sort((a, b) => (a.order < b.order ? -1 : 1))
    .map(({ item }) => item);
}

/**
 * Deals the Teams out from the strongest: one to each group at random, then the next strongest, and
 * so on. When the tournament is short, the last step has fewer Teams than groups, so some groups
 * have 3. The same Teams, Strengths and seed always give the same groups.
 */
export function drawGroups(places: TournamentPlaces, teams: DrawTeam[], seed: string): DrawnTeam[] {
  const groups = groupNames(places);
  // Between equal Strengths, the seed decides who comes first.
  const byStrength = shuffle(teams, seed, (team) => team.id).sort((a, b) => b.strength - a.strength);
  const drawn: DrawnTeam[] = [];
  for (let place = 1; drawn.length < teams.length; place++) {
    const step = byStrength.slice(drawn.length, drawn.length + groups.length);
    const dealtTo = shuffle(groups, `${seed}:${place}`, (group) => group);
    drawn.push(...step.map((team, i) => ({ teamId: team.id, group: dealtTo[i]!, place })));
  }
  return drawn.sort((a, b) => a.group.localeCompare(b.group) || a.place - b.place);
}
