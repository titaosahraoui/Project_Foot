import { CITIES, type City } from "@footconnect/shared";

/** A search radius as words: "Within 15 km". */
export function radiusWords(radiusKm: number): string {
  return `Within ${radiusKm} km`;
}

/**
 * Where a challenge's Pitches are: "Algiers, within 25 km of the centre". An API from before cities
 * sends no city.
 */
export function agreedAreaWords({ city, radiusKm }: { city?: City; radiusKm: number }): string {
  return city ? `${CITIES[city].name}, within ${radiusKm} km of the centre` : radiusWords(radiusKm);
}

export interface MapsPlace {
  label: string;
  lat?: number | null;
  lng?: number | null;
  address?: string | null;
}

/**
 * The link that opens a place in the phone's maps app: at its position when it has one,
 * otherwise a search for its name and address.
 */
export function mapsUrl(place: MapsPlace, platform: "ios" | "android" | "web"): string {
  const hasPosition = typeof place.lat === "number" && typeof place.lng === "number";
  if (hasPosition) {
    const ll = `${place.lat},${place.lng}`;
    const label = encodeURIComponent(place.label);
    if (platform === "ios") return `https://maps.apple.com/?ll=${ll}&q=${label}`;
    if (platform === "android") return `geo:${ll}?q=${ll}(${label})`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ll)}`;
  }
  const query = encodeURIComponent(place.address ? `${place.label}, ${place.address}` : place.label);
  if (platform === "ios") return `https://maps.apple.com/?q=${query}`;
  if (platform === "android") return `geo:0,0?q=${query}`;
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

/** "3 km away", or "under 1 km away". */
export function distanceWords(km: number): string {
  return km < 1 ? "under 1 km away" : `${Math.round(km)} km away`;
}
