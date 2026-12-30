import { z } from "zod";
import { haversineKm, type Coordinates } from "./common";

/** Mirrors the Prisma `City` enum so clients don't depend on Prisma. */
export const citySchema = z.enum(["ALGIERS", "BLIDA", "ORAN"]);
export type City = z.infer<typeof citySchema>;

export interface CityInfo {
  name: string;
  centre: Coordinates;
  /** The radius a search in the city starts with, and how far from the centre still counts as in it. */
  startingRadiusKm: number;
}

/** Every city FootConnect knows. The API says which of them are open. */
export const CITIES: Readonly<Record<City, CityInfo>> = {
  ALGIERS: { name: "Algiers", centre: { lat: 36.7538, lng: 3.0588 }, startingRadiusKm: 25 },
  BLIDA: { name: "Blida", centre: { lat: 36.47, lng: 2.83 }, startingRadiusKm: 15 },
  ORAN: { name: "Oran", centre: { lat: 35.6971, lng: -0.6308 }, startingRadiusKm: 20 },
};

/** A Team created without a city plays here, as every Team did before cities. */
export const DEFAULT_CITY: City = "ALGIERS";

export const PLAYER_MAX_CITIES = 3;

/** Where a Player plays, in the order they chose. */
export const playerCitiesSchema = z
  .array(citySchema)
  .min(1)
  .max(PLAYER_MAX_CITIES)
  .refine((cities) => new Set(cities).size === cities.length, {
    message: "Choose each city once",
  });

export const openCitiesResponseSchema = z.object({
  openCities: z.array(citySchema),
});
export type OpenCitiesResponse = z.infer<typeof openCitiesResponseSchema>;

export function isInCity(position: Coordinates, city: City): boolean {
  const { centre, startingRadiusKm } = CITIES[city];
  return haversineKm(position, centre) <= startingRadiusKm;
}

/** The city a place is in: the nearest, where two of them meet. */
export function cityAt(position: Coordinates): City | null {
  const distance = (city: City) => haversineKm(position, CITIES[city].centre);
  const [nearest] = citySchema.options
    .filter((city) => isInCity(position, city))
    .sort((a, b) => distance(a) - distance(b));
  return nearest ?? null;
}

/** The centre for a search in this city: the saved position if it is in the city, otherwise the city's centre. */
export function searchCentre(city: City, savedPosition: Coordinates | null): Coordinates {
  return savedPosition && isInCity(savedPosition, city) ? savedPosition : CITIES[city].centre;
}
