import { expect, it } from "vitest";
import { checkDispute, checkScore } from "./match-forms";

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
