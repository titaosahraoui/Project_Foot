import { z } from "zod";

/** A Division's place, from 1 (the lowest) to 6. The API sends levels, never names. */
export const divisionLevelSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal(6),
]);
export type DivisionLevel = z.infer<typeof divisionLevelSchema>;

/**
 * Divisions: named bands of Elo, the same six for Players and Teams.
 * This list is the only place that holds a limit or a name. The names are placeholders.
 * `from` is the lowest Elo in the Division; the first has no lower limit.
 */
export const DIVISIONS: readonly {
  level: DivisionLevel;
  name: string;
  from: number | null;
}[] = [
  { level: 1, name: "Iron", from: null },
  { level: 2, name: "Bronze", from: 800 },
  { level: 3, name: "Silver", from: 900 },
  { level: 4, name: "Platinum", from: 1000 },
  { level: 5, name: "Emerald", from: 1100 },
  { level: 6, name: "Diamond", from: 1200 },
];

/** How far below its lower limit an Elo can fall before the Division is lost. */
export const DIVISION_CUSHION = 25;

/** The Division an Elo falls in, whatever Division was held before. */
export function divisionFor(elo: number): DivisionLevel {
  let level: DivisionLevel = 1;
  for (const division of DIVISIONS) {
    if (division.from === null || elo >= division.from) level = division.level;
  }
  return level;
}

/**
 * The Division after a match. Going up is immediate. Going down takes an Elo more than
 * `DIVISION_CUSHION` points below the current Division's limit, so a badge doesn't flip
 * every week. `current` is null for a first Division.
 */
export function nextDivision(
  current: DivisionLevel | null,
  elo: number,
): DivisionLevel {
  const reached = divisionFor(elo);
  if (current === null || reached >= current) return reached;
  return divisionFor(elo + DIVISION_CUSHION) >= current ? current : reached;
}

export function divisionName(level: DivisionLevel): string {
  return DIVISIONS.find((division) => division.level === level)!.name;
}
