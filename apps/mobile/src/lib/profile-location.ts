import { calculateDistanceKm } from "./geo";

const ALGIERS_CENTER = { lat: 36.7538, lng: 3.0588 };
// shortcut: single pilot city, radius check; replace with a real area lookup when more cities launch.
const PILOT_RADIUS_KM = 40;

/** Human label for a Player's saved coordinates, or null when no location is set. */
export function describeLocation(lat: number | null | undefined, lng: number | null | undefined): string | null {
  if (lat == null || lng == null) return null;
  return calculateDistanceKm(lat, lng, ALGIERS_CENTER.lat, ALGIERS_CENTER.lng) <= PILOT_RADIUS_KM
    ? "Algiers area"
    : "Outside the Algiers pilot area";
}
