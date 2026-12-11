import { describe, expect, it } from "vitest";
import { checkPasswordChange, passwordRules } from "./passwordChange";

describe("choosing a new password", () => {
  it("ticks the two rules as the owner types", () => {
    expect(passwordRules("abc", "Temp-1234")).toEqual({ longEnough: false, differs: true });
    expect(passwordRules("Temp-1234", "Temp-1234")).toEqual({ longEnough: true, differs: false });
  });

  it("names every problem next to its field", () => {
    expect(checkPasswordChange({ currentPassword: "", newPassword: "short", confirmPassword: "other", current: "temporary" })).toEqual({
      ok: false,
      problems: [
        { field: "current-password", message: "Enter your temporary password." },
        { field: "new-password", message: "Use at least 8 characters." },
        { field: "confirm-password", message: "The two passwords don't match." },
      ],
    });
    expect(
      checkPasswordChange({ currentPassword: "Temp-1234", newPassword: "Temp-1234", confirmPassword: "Temp-1234", current: "temporary" }),
    ).toEqual({
      ok: false,
      problems: [{ field: "new-password", message: "Choose a password that is different from your temporary password." }],
    });
    expect(
      checkPasswordChange({ currentPassword: "", newPassword: "a-new-password-1", confirmPassword: "a-new-password-1", current: "current" }),
    ).toEqual({ ok: false, problems: [{ field: "current-password", message: "Enter your current password." }] });
  });

  it("says when a password is too long, and when it repeats the current one", () => {
    const long = "x".repeat(101);
    expect(checkPasswordChange({ currentPassword: "old-password", newPassword: long, confirmPassword: long, current: "current" })).toEqual({
      ok: false,
      problems: [{ field: "new-password", message: "Use at most 100 characters." }],
    });
    expect(
      checkPasswordChange({ currentPassword: "old-password", newPassword: "old-password", confirmPassword: "old-password", current: "current" }),
    ).toEqual({ ok: false, problems: [{ field: "new-password", message: "Choose a password that is different from your current one." }] });
  });

  it("builds the change-password body", () => {
    expect(
      checkPasswordChange({ currentPassword: "Temp-1234", newPassword: "a-new-password-1", confirmPassword: "a-new-password-1", current: "temporary" }),
    ).toEqual({ ok: true, input: { currentPassword: "Temp-1234", newPassword: "a-new-password-1" } });
  });
});
