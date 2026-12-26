import { hasStatus } from "@footconnect/shared";

/** Why a save failed, in words for the Player: the API's own reason for a refusal, or to try again. */
export function saveProblem(error: unknown): string {
  if (hasStatus(error) && error.status === 422 && error instanceof Error && error.message) return error.message;
  return "Your changes are still here. Try again.";
}
