import { describe, expect, it } from "vitest";
import { changePasswordSchema } from "./change-password.dto";

describe("change password request", () => {
  it("accepts the current password and a different new password that meets the password rules", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "TempPass2026",
      newPassword: "my-own-secret",
    });

    expect(result.success).toBe(true);
  });

  it("refuses a new password that is the same as the current one", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "same-password",
      newPassword: "same-password",
    });

    expect(result.success).toBe(false);
  });

  it("refuses a new password shorter than 8 characters", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "TempPass2026",
      newPassword: "short",
    });

    expect(result.success).toBe(false);
  });

  it("refuses a missing current password", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "",
      newPassword: "my-own-secret",
    });

    expect(result.success).toBe(false);
  });
});
