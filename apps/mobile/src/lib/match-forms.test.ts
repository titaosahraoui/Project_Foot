import { describe, expect, it } from "vitest";
import { checkDispute, checkScore, needsShootout, parseScoreText } from "./match-forms";

it("asks for a reason to dispute", () => {
  expect(checkDispute(" ")).toEqual({
    ok: false,
    problems: [{ field: "reason", message: "Say what happened." }],
  });
  expect(checkDispute("x".repeat(501))).toEqual({
    ok: false,
    problems: [{ field: "reason", message: "Use 500 characters or fewer." }],
  });
  expect(checkDispute("  They scored after the whistle. ")).toEqual({
    ok: true,
    input: { reason: "They scored after the whistle." },
  });
});

it("keeps scores between 0 and 99", () => {
  expect(checkScore({ home: 100, away: 0 })).toEqual({
    ok: false,
    problems: [{ field: "home", message: "Enter 0 to 99." }],
  });
  expect(checkScore({ home: 2, away: -1 })).toEqual({
    ok: false,
    problems: [{ field: "away", message: "Enter 0 to 99." }],
  });
  expect(checkScore({ home: 2, away: 1 })).toEqual({
    ok: true,
    input: { homeScore: 2, awayScore: 1 },
  });
});

describe("parseScoreText", () => {
  it("reads typed digits as goals", () => {
    expect(parseScoreText("3")).toBe(3);
    expect(parseScoreText("12")).toBe(12);
  });

  it("drops anything that isn't a digit, as a paste might bring", () => {
    expect(parseScoreText(" 4a")).toBe(4);
  });

  it("reads an empty field as no goals", () => {
    expect(parseScoreText("")).toBe(0);
  });

  it("keeps the score at 99 or under", () => {
    expect(parseScoreText("150")).toBe(99);
  });
});

describe("a knockout match of a tournament that ended level", () => {
  const semiFinal = { stage: "SEMI_FINAL" } as const;

  it("needs its shootout, unlike a group match or an ordinary one", () => {
    expect(needsShootout(semiFinal, { home: 2, away: 2 })).toBe(true);
    expect(needsShootout(semiFinal, { home: 2, away: 1 })).toBe(false);
    expect(needsShootout({ stage: "GROUP" }, { home: 2, away: 2 })).toBe(false);
    expect(needsShootout(undefined, { home: 2, away: 2 })).toBe(false);
  });

  it("sends the shootout with the score, once it has a winner", () => {
    expect(checkScore({ home: 2, away: 2, shootout: { home: 3, away: 4 } })).toEqual({
      ok: true,
      input: { homeScore: 2, awayScore: 2, shootout: { homeScore: 3, awayScore: 4 } },
    });
    expect(checkScore({ home: 2, away: 2, shootout: { home: 3, away: 3 } })).toEqual({
      ok: false,
      problems: [{ field: "shootout", message: "Somebody wins the penalties." }],
    });
  });
});
