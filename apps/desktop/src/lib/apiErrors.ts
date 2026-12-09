import { ApiError } from "@footconnect/api-client";

/** The API refused a command because the Booking, match, or dispute moved on (`STATE_CONFLICT`). */
export function isStateConflict(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    (err.body as { code?: string } | undefined)?.code === "STATE_CONFLICT"
  );
}
