/**
 * Every TanStack Query key in the app comes from here: queries, invalidations and route loaders
 * alike. Never write a key inline, so one resource always has one key (the web dashboard split
 * the Pitch cache across two). Add a domain's keys with the slice that first queries it, e.g.
 *
 *   pitches: {
 *     all: () => ["pitches"] as const,
 *     detail: (id: string) => ["pitches", id] as const,
 *   },
 */
export const queryKeys = {} as const;
