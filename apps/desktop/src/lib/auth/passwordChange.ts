import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, changePasswordSchema, type ChangePasswordDto } from "@footconnect/shared";
import type { FieldProblem, FormCheck } from "../formProblems";

/** Which password the owner replaces: the temporary one an Admin gave them, or their own. */
export type CurrentPasswordKind = "temporary" | "current";

/** The two rules shown under "New password", ticked as the owner types. */
export function passwordRules(newPassword: string, oldPassword: string): { longEnough: boolean; differs: boolean } {
  return { longEnough: newPassword.length >= PASSWORD_MIN_LENGTH, differs: newPassword !== oldPassword };
}

/** The change-password form, checked before it goes to the API. */
export function checkPasswordChange(v: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
  current: CurrentPasswordKind;
}): FormCheck<ChangePasswordDto> {
  const problems: FieldProblem[] = [];
  if (!v.currentPassword) {
    problems.push({ field: "current-password", message: `Enter your ${v.current === "temporary" ? "temporary" : "current"} password.` });
  }
  if (v.newPassword.length < PASSWORD_MIN_LENGTH) {
    problems.push({ field: "new-password", message: `Use at least ${PASSWORD_MIN_LENGTH} characters.` });
  } else if (v.newPassword.length > PASSWORD_MAX_LENGTH) {
    problems.push({ field: "new-password", message: `Use at most ${PASSWORD_MAX_LENGTH} characters.` });
  } else if (v.newPassword === v.currentPassword) {
    problems.push({
      field: "new-password",
      message:
        v.current === "temporary"
          ? "Choose a password that is different from your temporary password."
          : "Choose a password that is different from your current one.",
    });
  }
  if (v.confirmPassword !== v.newPassword) {
    problems.push({ field: "confirm-password", message: "The two passwords don't match." });
  }
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, input: changePasswordSchema.parse({ currentPassword: v.currentPassword, newPassword: v.newPassword }) };
}
