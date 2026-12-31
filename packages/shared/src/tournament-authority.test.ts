import { describe, expect, it } from "vitest";
import { isEverUpTo, tournamentActions, type TournamentState } from "./tournament-authority";

const [HOST, OWNER, CAPTAIN] = ["host", "owner", "captain"];
const actionsIn = (status: TournamentState, userId: string, hostId: string = HOST) =>
  [...tournamentActions({ status, hostId, pitchOwnerId: OWNER }, userId)].sort();

describe("What each person can do with a tournament (Spec 27)", () => {
  it.each<[TournamentState, string[], string[]]>([
    ["PROPOSED", ["refuse"], ["declineProposal", "offer"]],
    ["OFFERED", ["confirm", "refuse"], ["withdrawOffer"]],
    ["DECLINED", [], []],
    ["REFUSED", [], []],
    ["EXPIRED", [], []],
    [
      "OPEN",
      ["answerTeams", "cancel", "draw", "edit", "markEntryFees", "removeTeams"],
      ["cancel", "markPrice", "moveMatches"],
    ],
    ["DRAWN", ["edit", "markEntryFees"], ["cancel", "enterScores", "markPrice", "moveMatches", "removeTeams"]],
    ["CANCELLED", ["markEntryFees"], ["enterScores", "markPrice"]],
  ])("%s: the Host can %j, the Pitch Owner %j, and nobody else anything", (status, host, owner) => {
    expect(actionsIn(status, HOST)).toEqual(host);
    expect(actionsIn(status, OWNER)).toEqual(owner);
    expect(actionsIn(status, CAPTAIN)).toEqual([]);
  });

  it("a Pitch Owner who is the Host has what is up to either", () => {
    expect(actionsIn("OPEN", OWNER, OWNER)).toEqual([
      "answerTeams",
      "cancel",
      "draw",
      "edit",
      "markEntryFees",
      "markPrice",
      "moveMatches",
      "removeTeams",
    ]);
    expect(actionsIn("DRAWN", OWNER, OWNER)).toContain("removeTeams");
  });

  it("an action can be up to someone, only not now", () => {
    const people = { hostId: HOST, pitchOwnerId: OWNER };
    expect(isEverUpTo(people, HOST, "removeTeams")).toBe(true);
    expect(isEverUpTo(people, OWNER, "removeTeams")).toBe(true);
    expect(isEverUpTo(people, HOST, "enterScores")).toBe(false);
    expect(isEverUpTo(people, OWNER, "draw")).toBe(false);
    expect(isEverUpTo(people, CAPTAIN, "cancel")).toBe(false);
  });
});
