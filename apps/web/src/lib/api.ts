import { ApiError, createApiClient } from "@footconnect/api-client";

/** The API refused a command because the Booking or match moved on (expired, cancelled, already decided). */
export function isStateConflict(err: unknown): boolean {
  return err instanceof ApiError && (err.body as { code?: string } | undefined)?.code === "STATE_CONFLICT";
}

// Access token lives in memory; the auth context updates it. The refresh token
// is an httpOnly cookie, so the client is created with withCredentials.
let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export const apiBaseUrl =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export const api = createApiClient({
  baseUrl: apiBaseUrl,
  withCredentials: true,
  // The dashboard is the Pitch Owner / Admin app; the API refuses Player accounts here.
  surface: "web",
  getToken: () => accessToken,
});
