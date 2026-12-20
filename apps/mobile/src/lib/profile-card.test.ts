import { describe, expect, it } from "vitest";
import { bioCount, positionBand, profileNumbers, skillPips } from "./profile-card";

const team = (name: string, rating: number, matchesPlayed: number, captainId?: string) => ({
  name,
  competitive: { rating, matchesPlayed },
  members: [
    { userId: "me", teamRole: captainId === "me" ? ("CAPTAIN" as const) : ("MEMBER" as const) },
    { userId: "other", teamRole: captainId === "other" ? ("CAPTAIN" as const) : ("MEMBER" as const) },
  ],
});

describe("profileNumbers", () => {
  it("counts your Teams, the ones you captain, and the best Elo with its Team", () => {
    const n = profileNumbers(
      [team("Atlas Hydra FC", 1236, 9, "other"), team("Kouba Stars", 1262, 4, "me"), team("New FC", 1000, 0, "me")],
      "me",
    );
    expect(n).toEqual({ teams: 3, captainOf: 2, bestElo: { elo: 1262, teamName: "Kouba Stars" } });
  });

  it("leaves out a Team with no verified match from Best Elo", () => {
    expect(profileNumbers([team("New FC", 1500, 0, "me")], "me").bestElo).toBeNull();
  });

  it("is all zeros with no Team", () => {
    expect(profileNumbers([], "me")).toEqual({ teams: 0, captainOf: 0, bestElo: null });
  });
});

describe("positionBand", () => {
  it("gives the position code and its word", () => {
    expect(positionBand("GK")).toEqual({ code: "GK", word: "Goalkeeper" });
    expect(positionBand("FLEX")).toEqual({ code: "FLEX", word: "Any position" });
  });

  it("says there is no position yet", () => {
    expect(positionBand(null)).toEqual({ code: "—", word: "No position yet" });
  });
});

describe("skillPips", () => {
  it("fills one pip per level, out of four", () => {
    expect(skillPips("BEGINNER")).toEqual({ filled: 1, word: "Beginner", label: "Skill level, Beginner, 1 of 4" });
    expect(skillPips("PRO")).toMatchObject({ filled: 4, word: "Pro" });
  });

  it("fills none while unset", () => {
    expect(skillPips(null)).toEqual({ filled: 0, word: "Not set", label: "Skill level, not set" });
  });
});

describe("bioCount", () => {
  it("counts the trimmed characters out of 500", () => {
    expect(bioCount("  Box to box  ")).toEqual({ text: "10 / 500", over: false });
  });

  it("flags a bio over the limit", () => {
    expect(bioCount("x".repeat(501))).toEqual({ text: "501 / 500", over: true });
  });
});
