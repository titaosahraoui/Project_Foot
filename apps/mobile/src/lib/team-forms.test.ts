import { describe, expect, it } from "vitest";
import { checkInvite, checkTeamName } from "./team-forms";

describe("checkTeamName", () => {
  it("checks a Team name", () => {
    expect(checkTeamName(" ")).toEqual({ ok: false, problems: [{ field: "name", message: "Enter a Team name." }] });
    expect(checkTeamName("A")).toEqual({ ok: false, problems: [{ field: "name", message: "Use at least 2 characters." }] });
    expect(checkTeamName("x".repeat(51))).toEqual({
      ok: false,
      problems: [{ field: "name", message: "Use 50 characters or fewer." }],
    });
  });

  it("sends the trimmed name", () => {
    expect(checkTeamName("  Casbah United ")).toEqual({ ok: true, input: { name: "Casbah United" } });
  });
});

describe("checkInvite", () => {
  it("checks an invitation's email", () => {
    expect(checkInvite("")).toEqual({
      ok: false,
      problems: [{ field: "email", message: "Enter the Player's email address." }],
    });
    expect(checkInvite("yacine@")).toEqual({
      ok: false,
      problems: [{ field: "email", message: "Enter an email address like name@example.com." }],
    });
  });

  it("sends the trimmed email", () => {
    expect(checkInvite(" yacine@example.com ")).toEqual({ ok: true, input: { email: "yacine@example.com" } });
  });
});
