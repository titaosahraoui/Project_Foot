import { ApiError } from "@footconnect/api-client";
import { createPitchOwnerSchema, emailSchema, type CreatePitchOwnerDto } from "@footconnect/shared";
import type { FieldProblem, FormCheck } from "./formProblems";

/** The Create Pitch Owner form, checked before it goes to the API. */
export function checkCreatePitchOwner(v: { email: string; displayName: string }): FormCheck<CreatePitchOwnerDto> {
  const problems: FieldProblem[] = [];
  if (!v.email.trim()) problems.push({ field: "owner-email", message: "Enter the Pitch Owner's email address." });
  else if (!emailSchema.safeParse(v.email).success) {
    problems.push({ field: "owner-email", message: "Enter an email address like name@example.com." });
  }
  const name = v.displayName.trim();
  if (!name) problems.push({ field: "owner-display-name", message: "Enter the Pitch Owner's display name." });
  else if (name.length > 50) problems.push({ field: "owner-display-name", message: "Keep the display name to 50 characters or fewer." });
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, input: createPitchOwnerSchema.parse(v) };
}

/** Formats creation errors so a 409 conflict clearly tells the Admin no account was created. */
export function createPitchOwnerErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 409) {
    return "An account already uses this email, so no Pitch Owner was created.";
  }
  return error instanceof Error
    ? error.message
    : "Could not create the Pitch Owner. Please try again.";
}
