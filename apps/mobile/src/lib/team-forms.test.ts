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
  const problem = (message: string) => ({ ok: false, problems: [{ field: "invitee", message }] });

  it("checks what the Captain typed", () => {
    expect(checkInvite(" ")).toEqual(problem("Enter the Player's email address or Player code."));
    expect(checkInvite("yacine@")).toEqual(problem("Enter an email address like name@example.com."));
    expect(checkInvite("K7M-4Q")).toEqual(problem("Enter an email address, or a Player code like K7M-4QX."));
  });

  it("sends the trimmed email", () => {
    expect(checkInvite(" yacine@example.com ")).toEqual({ ok: true, input: { email: "yacine@example.com" } });
  });

  it("sends a code typed in any case, with or without the dash", () => {
    for (const typed of ["K7M-4QX", " k7m4qx "]) {
      expect(checkInvite(typed)).toEqual({ ok: true, input: { playerCode: "K7M4QX" } });
    }
  });
});
