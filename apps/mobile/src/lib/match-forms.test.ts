import { describe, expect, it } from "vitest";
import { checkDispute, checkScore, parseScoreText } from "./match-forms";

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
