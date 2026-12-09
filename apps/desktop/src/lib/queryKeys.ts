/**
 * Every TanStack Query key in the app comes from here: queries, invalidations and route loaders
 * alike. Never write a key inline, so one resource always has one key (the web dashboard split
 * the Pitch cache across two). Add a domain's keys with the slice that first queries it.
 */
export const queryKeys = {
  /** `GET /health`: the API status line on the sign-in screen. */
  health: () => ["health"] as const,
  /** The signed-in viewer's action queue: the Requests badge, and Today's Needs Action strip. */
  viewerActionQueue: () => ["viewer-action-queue"] as const,
} as const;
