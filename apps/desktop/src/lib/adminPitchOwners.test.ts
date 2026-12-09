import { ApiError } from "@footconnect/api-client";
import { describe, expect, it } from "vitest";
import {
  createPitchOwnerErrorMessage,
  parseCreatePitchOwnerInput,
} from "./adminPitchOwners";

describe("parseCreatePitchOwnerInput", () => {
  it("normalizes and returns valid email and display name", () => {
    expect(parseCreatePitchOwnerInput({ email: "  Nadia.Owner@Pitches.DZ ", displayName: "  Nadia Owner  " })).toEqual({
      ok: true,
      input: { email: "nadia.owner@pitches.dz", displayName: "Nadia Owner" },
    });
  });

  it("refuses invalid emails, blank display names, and display names over 50 characters", () => {
    const invalid = { ok: false, error: "Enter a valid email address and a display name." };
    expect(parseCreatePitchOwnerInput({ email: "not-an-email", displayName: "Nadia Owner" })).toEqual(invalid);
    expect(parseCreatePitchOwnerInput({ email: "nadia@pitches.dz", displayName: "   " })).toEqual(invalid);
    expect(parseCreatePitchOwnerInput({ email: "nadia@pitches.dz", displayName: "x".repeat(51) })).toEqual(invalid);
  });
});

describe("createPitchOwnerErrorMessage", () => {
  it("explains a 409 duplicate email without creating an account", () => {
    const conflict = new ApiError(409, "Conflict", { message: "Email in use" });
    expect(createPitchOwnerErrorMessage(conflict)).toBe(
      "An account already uses this email, so no Pitch Owner was created.",
    );
  });

  it("surfaces other Error messages and falls back on non-Error failures", () => {
    expect(createPitchOwnerErrorMessage(new Error("Network offline"))).toBe("Network offline");
    expect(createPitchOwnerErrorMessage("unexpected")).toBe(
      "Could not create the Pitch Owner. Please try again.",
    );
  });
});
