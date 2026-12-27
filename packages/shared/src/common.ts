import { z } from "zod";

/** A UUID identifier used across all entities. */
export const idSchema = z.string().uuid();
export type Id = z.infer<typeof idSchema>;

/** Standard pagination query params. */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

/** A paginated response envelope. */
export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

/** Geographic coordinates, shared by users, teams, and pitches. */
export const coordinatesSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type Coordinates = z.infer<typeof coordinatesSchema>;

const EARTH_RADIUS_KM = 6371;

/**
 * Calculates the great-circle distance between two geographic coordinates
 * using the Haversine formula, returning distance in kilometres.
 */
export function haversineKm(a: Coordinates, b: Coordinates): number {
  if (a.lat === b.lat && a.lng === b.lng) {
    return 0;
  }

  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinDLat2 = Math.sin(dLat / 2);
  const sinDLng2 = Math.sin(dLng / 2);

  const h =
    sinDLat2 * sinDLat2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      sinDLng2 *
      sinDLng2;

  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return EARTH_RADIUS_KM * c;
}

/** Stable machine-readable codes returned by the API error boundary. */
export const apiErrorCodeSchema = z.enum([
  "VALIDATION_ERROR",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "STATE_CONFLICT",
  "INVENTORY_CONFLICT",
  "CONDITIONS_VIOLATION",
  "RATE_LIMITED",
  "INTERNAL_ERROR",
  "WRONG_APP_SURFACE",
  "PASSWORD_CHANGE_REQUIRED",
  "SIGN_IN_METHOD_OFF",
  "SIGN_IN_EXPIRED",
  "DISPLAY_NAME_REQUIRED",
  "ADDRESS_HAS_ACCOUNT",
]);
export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;

/** Canonical response envelope for expected and unexpected API errors. */
export const apiErrorResponseSchema = z.object({
  code: apiErrorCodeSchema,
  message: z.string(),
  issues: z.array(z.unknown()).optional(),
  details: z.unknown().optional(),
  requestId: z.string().optional(),
});
export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>;
