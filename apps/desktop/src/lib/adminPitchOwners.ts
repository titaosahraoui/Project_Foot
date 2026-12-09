import { ApiError } from "@footconnect/api-client";
import { createPitchOwnerSchema, type CreatePitchOwnerDto } from "@footconnect/shared";

export type ParseCreatePitchOwnerResult =
  | { ok: true; input: CreatePitchOwnerDto }
  | { ok: false; error: string };

/** Validates and normalizes the Create Pitch Owner form against the shared contract. */
export function parseCreatePitchOwnerInput(form: {
  email: string;
  displayName: string;
}): ParseCreatePitchOwnerResult {
  const parsed = createPitchOwnerSchema.safeParse(form);
  if (!parsed.success) {
    return { ok: false, error: "Enter a valid email address and a display name." };
  }
  return { ok: true, input: parsed.data };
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
