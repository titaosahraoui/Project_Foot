import { divisionName, type DivisionLevel } from "@footconnect/shared";
import { divisionPalette } from "@footconnect/ui";

/**
 * The placeholder shape of a Division's badge, until the final artwork. It goes by level, not by
 * name: one to three chevrons, then one to three on a solid plate. No two Divisions share a shape,
 * so the colour only follows.
 */
export interface DivisionMark {
  chevrons: 1 | 2 | 3;
  /** A solid hexagon behind the chevrons, from the fourth Division up. */
  plate: boolean;
  /** From the design tokens. Never lime. */
  color: string;
}

const SHAPES: Record<DivisionLevel, Omit<DivisionMark, "color">> = {
  1: { chevrons: 1, plate: false },
  2: { chevrons: 2, plate: false },
  3: { chevrons: 3, plate: false },
  4: { chevrons: 1, plate: true },
  5: { chevrons: 2, plate: true },
  6: { chevrons: 3, plate: true },
};

/** A Division for a screen reader: "Platinum Division". */
export function divisionLabel(level: DivisionLevel): string {
  return `${divisionName(level)} Division`;
}

/** A Team's Elo for a screen reader: "1011 Elo, Platinum Division", or the Elo alone while it has no Division. */
export function teamEloLabel(elo: number, division: DivisionLevel | null | undefined): string {
  return division ? `${elo} Elo, ${divisionLabel(division)}` : `${elo} Elo`;
}

export function divisionMark(level: DivisionLevel): DivisionMark {
  return { ...SHAPES[level], color: divisionPalette[level] };
}
