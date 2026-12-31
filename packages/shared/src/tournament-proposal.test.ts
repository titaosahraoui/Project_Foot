import { describe, expect, it } from "vitest";
import { proposedTournamentDays, proposeTournamentSchema } from "./tournament-proposal";

const id = "00000000-0000-4000-8000-000000000000";
const proposal = {
  teamId: id,
  pitchId: id,
  name: "Bab El Oued Cup",
  format: "FIVE_A_SIDE",
  places: 8,
  // A Friday to the Sunday of the week after.
  firstDay: "2027-02-05",
  lastDay: "2027-02-14",
  weekdays: [5, 6, 0],
};
const refusalOf = (change: object) =>
  proposeTournamentSchema.safeParse({ ...proposal, ...change }).error?.issues[0]?.message;

describe("proposing a tournament", () => {
  it("counts the evenings that suit the Host, the first and the last included", () => {
    expect(proposedTournamentDays(proposal)).toEqual([
      "2027-02-05",
      "2027-02-06",
      "2027-02-07",
      "2027-02-12",
      "2027-02-13",
      "2027-02-14",
    ]);
    expect(proposedTournamentDays({ ...proposal, lastDay: "2027-02-04" })).toEqual([]);
  });

  it("needs an evening for each day the schedule takes at least", () => {
    expect(refusalOf({})).toBeUndefined();
    expect(refusalOf({ lastDay: "2027-02-13" })).toBeUndefined();
    expect(refusalOf({ lastDay: "2027-02-12" })).toBe("8 Teams need at least 5 evenings, and there are 4");
    expect(refusalOf({ places: 16 })).toBeUndefined();
    expect(refusalOf({ places: 16, lastDay: "2027-02-13" })).toBe("16 Teams need at least 6 evenings, and there are 5");
  });

  it("covers at most 62 days, and names each evening once", () => {
    expect(refusalOf({ lastDay: "2027-04-07" })).toBeUndefined();
    expect(refusalOf({ lastDay: "2027-04-08" })).toBe("Choose at most 62 days");
    expect(refusalOf({ weekdays: [5, 5] })).toBe("Name each evening once");
    expect(refusalOf({ weekdays: [] })).toBeDefined();
  });
});
