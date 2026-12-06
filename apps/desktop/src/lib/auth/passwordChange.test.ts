import { describe, expect, it } from "vitest";
import { passwordChangeProblem } from "./passwordChange";

describe("passwordChangeProblem", () => {
  const ok = { currentPassword: "temporary1", newPassword: "my-new-pass", confirmPassword: "my-new-pass" };

  it("accepts a valid change", () => {
    expect(passwordChangeProblem(ok)).toBeNull();
  });

  it("names the first problem, in the order the form reads", () => {
    expect(passwordChangeProblem({ ...ok, currentPassword: "" })).toBe("Enter your current password.");
    expect(passwordChangeProblem({ ...ok, newPassword: "short", confirmPassword: "short" })).toBe(
      "Use at least 8 characters for the new password.",
    );
    expect(
      passwordChangeProblem({ ...ok, newPassword: "temporary1", confirmPassword: "temporary1" }),
    ).toBe("Choose a password that is different from the current one.");
    expect(passwordChangeProblem({ ...ok, confirmPassword: "something-else" })).toBe(
      "The new passwords do not match.",
    );
  });

  it("refuses a password longer than the account rules allow", () => {
    const long = "x".repeat(101);
    expect(passwordChangeProblem({ ...ok, newPassword: long, confirmPassword: long })).toBe(
      "Check the passwords and try again.",
    );
  });
});
