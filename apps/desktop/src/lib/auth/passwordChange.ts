import { PASSWORD_MIN_LENGTH, changePasswordSchema } from "@footconnect/shared";

/** The first problem with the change-password form, in words a Pitch Owner can act on, or null. */
export function passwordChangeProblem({
  currentPassword,
  newPassword,
  confirmPassword,
}: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): string | null {
  if (currentPassword.length === 0) return "Enter your current password.";
  if (newPassword.length < PASSWORD_MIN_LENGTH) {
    return `Use at least ${PASSWORD_MIN_LENGTH} characters for the new password.`;
  }
  if (newPassword === currentPassword) return "Choose a password that is different from the current one.";
  if (!changePasswordSchema.safeParse({ currentPassword, newPassword }).success) {
    return "Check the passwords and try again.";
  }
  if (newPassword !== confirmPassword) return "The new passwords do not match.";
  return null;
}
