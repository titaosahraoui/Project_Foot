import { describe, expect, it } from "vitest";
import { bioCount, positionBand, profileElo, profileNumbers, skillPips } from "./profile-card";

const team = (captainId: string) => ({
  members: [
    { userId: "me", teamRole: captainId === "me" ? ("CAPTAIN" as const) : ("MEMBER" as const) },
    { userId: "other", teamRole: captainId === "other" ? ("CAPTAIN" as const) : ("MEMBER" as const) },
  ],
});

describe("profileNumbers", () => {
  it("counts your Teams and the ones you captain", () => {
    expect(profileNumbers([team("other"), team("me"), team("me")], "me")).toEqual({ teams: 3, captainOf: 2 });
  });

  it("is all zeros with no Team", () => {
    expect(profileNumbers([], "me")).toEqual({ teams: 0, captainOf: 0 });
  });
});

describe("profileElo", () => {
  const userId = "11111111-1111-4111-8111-111111111111";
  const rating = { userId, elo: 1040, division: 4 as const, ratedMatches: 9 };

  it("gives your standing once your rating has loaded", () => {
    expect(profileElo(rating, false)).toEqual({ standing: { who: "player", level: 4, elo: 1040 } });
  });

  it("tells loading from a failure, and keeps the last Elo when a refresh fails", () => {
    expect(profileElo(undefined, false)).toEqual({ standing: null, caption: "", spoken: "Player Elo loading" });
    expect(profileElo(undefined, true)).toEqual({ standing: null, caption: "Couldn't load", spoken: "Player Elo, couldn't load" });
    expect(profileElo(rating, true)).toMatchObject({ standing: { elo: 1040 } });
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
