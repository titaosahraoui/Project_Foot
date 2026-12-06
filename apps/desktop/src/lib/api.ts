import { ApiError, createApiClient } from "@footconnect/api-client";
import { createCredentialStore } from "./credentials";

/** The API refused a command because the Booking or match moved on (expired, cancelled, already decided). */
export function isStateConflict(err: unknown): boolean {
  return err instanceof ApiError && (err.body as { code?: string } | undefined)?.code === "STATE_CONFLICT";
}

/** Resolved by vite.config.ts from VITE_API_URL (see lib/apiUrl.ts) and baked into the bundle. */
export const apiBaseUrl: string = import.meta.env.VITE_API_URL;

// The access token lives in memory only; the session (lib/auth/session.ts) updates it.
let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

/**
 * The only API client in the app. The desktop surface keeps its refresh token in the response
 * body (stored in Credential Manager), so no cookies are sent. The API refuses Player accounts here.
 */
export const api = createApiClient({
  baseUrl: apiBaseUrl,
  surface: "desktop",
  getToken: () => accessToken,
});

/** This API host's refresh token in Windows Credential Manager. */
export const credentials = createCredentialStore(apiBaseUrl);
