import { ApiError } from "@footconnect/api-client";
import { describe, expect, it } from "vitest";
import { checkCreatePitchOwner, createPitchOwnerErrorMessage } from "./adminPitchOwners";

describe("checkCreatePitchOwner", () => {
  it("asks for an email address and a display name", () => {
    expect(checkCreatePitchOwner({ email: "", displayName: " " })).toEqual({
      ok: false,
      problems: [
        { field: "owner-email", message: "Enter the Pitch Owner's email address." },
        { field: "owner-display-name", message: "Enter the Pitch Owner's display name." },
      ],
    });
  });

  it("explains an email address it can't read and a name that is too long", () => {
    expect(checkCreatePitchOwner({ email: "lina@", displayName: "x".repeat(51) })).toEqual({
      ok: false,
      problems: [
        { field: "owner-email", message: "Enter an email address like name@example.com." },
        { field: "owner-display-name", message: "Keep the display name to 50 characters or fewer." },
      ],
    });
  });

  it("builds the create body with trimmed values", () => {
    expect(checkCreatePitchOwner({ email: " Lina@FootConnect.local ", displayName: " Lina Hamidi " })).toEqual({
      ok: true,
      input: { email: "lina@footconnect.local", displayName: "Lina Hamidi" },
    });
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
