import { divisionName, type DivisionLevel } from "@footconnect/shared";

/** A Division for a screen reader: "Gold Division". */
export function divisionLabel(level: DivisionLevel): string {
  return `${divisionName(level)} Division`;
}

/** A Team's Elo for a screen reader: "1011 Elo, Gold Division", or the Elo alone while it has no Division. */
export function teamEloLabel(elo: number, division: DivisionLevel | null | undefined): string {
  return division ? `${elo} Elo, ${divisionLabel(division)}` : `${elo} Elo`;
}
