import { describe, expect, it } from "vitest";
import {
  DIVISIONS,
  divisionFor,
  divisionLevelSchema,
  divisionName,
  nextDivision,
  type DivisionLevel,
} from "./division";

describe("divisionFor", () => {
  it.each<[number, DivisionLevel]>([
    [0, 1],
    [799, 1],
    [800, 2],
    [899, 2],
    [900, 3],
    [999, 3],
    [1000, 4],
    [1099, 4],
    [1100, 5],
    [1199, 5],
    [1200, 6],
    [1500, 6],
  ])("puts %i Elo in Division %i", (elo, level) => {
    expect(divisionFor(elo)).toBe(level);
  });
});

describe("nextDivision", () => {
  it.each<[DivisionLevel | null, number, DivisionLevel]>([
    // The first Division has no cushion: there is nothing to keep yet.
    [null, 1040, 4],
    [null, 999, 3],
    // Up as soon as the next limit is reached, and more than one if it's far enough.
    [3, 999, 3],
    [3, 1000, 4],
    [4, 1200, 6],
    // Down only when more than 25 points below the current Division's limit.
    [4, 999, 4],
    [4, 975, 4],
    [4, 974, 3],
    [2, 775, 2],
    [2, 774, 1],
    [3, 875, 3],
    [3, 874, 2],
    [5, 1075, 5],
    [5, 1074, 4],
    [6, 1175, 6],
    [6, 1174, 5],
    [4, 790, 1],
    // The lowest and the highest have nowhere further to go.
    [1, 0, 1],
    [6, 2000, 6],
  ])("moves from Division %s at %i Elo to %i", (current, elo, next) => {
    expect(nextDivision(current, elo)).toBe(next);
  });
});

describe("Division names and levels", () => {
  it("names the six Divisions in order", () => {
    expect(DIVISIONS.map((division) => division.name)).toEqual([
      "Iron",
      "Bronze",
      "Silver",
      "Gold",
      "Platinum",
      "Diamond",
    ]);
  });

  it("gives the name of a level", () => {
    expect(divisionName(1)).toBe("Iron");
    expect(divisionName(4)).toBe("Gold");
    expect(divisionName(5)).toBe("Platinum");
    expect(divisionName(6)).toBe("Diamond");
  });

  it("accepts the six levels and nothing else", () => {
    for (const level of [1, 2, 3, 4, 5, 6]) {
      expect(divisionLevelSchema.parse(level)).toBe(level);
    }
    for (const value of [0, 7, 2.5, "4", null]) {
      expect(divisionLevelSchema.safeParse(value).success).toBe(false);
    }
  });
});
