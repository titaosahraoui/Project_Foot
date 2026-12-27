import { CITIES, citySchema, isInCity, type City, type Coordinates, type UpdateProfileInput } from "@footconnect/shared";
import type { FormCheck } from "./form-problems";

/**
 * Where a Player plays (Spec 19): the cities they choose, whether to ask for them, and the words
 * for them. An API from before cities sends no `cities` at all, so they may be undefined here.
 */

/**
 * Whether "Where do you play?" may come up by itself: until the Player has a city. Without a list
 * of open cities there is nothing to choose, so the question stays away rather than trapping them.
 */
export function mayAskWhereYouPlay({
  cities,
  openCities,
}: {
  cities: readonly City[] | undefined;
  openCities: readonly City[] | undefined;
}): boolean {
  return cities?.length === 0 && Boolean(openCities?.length);
}

/**
 * Whether the question may close. Every Player needs a city, so not before one is saved, except
 * when saving fails: then they go on to the app, and the question comes back on a later page.
 */
export function mayLeaveWhereYouPlay({
  cities,
  saveFailed,
}: {
  cities: readonly City[] | undefined;
  saveFailed: boolean;
}): boolean {
  return cities?.length !== 0 || saveFailed;
}

export interface CityTile {
  city: City;
  name: string;
  chosen: boolean;
  comingSoon: boolean;
  /** A city that isn't open can't be chosen. One chosen before it closed can still be taken back. */
  disabled: boolean;
}

/** Every city FootConnect knows, as tiles. */
export function cityTiles(openCities: readonly City[], chosen: readonly City[]): CityTile[] {
  return citySchema.options.map((city) => {
    const isChosen = chosen.includes(city);
    const comingSoon = !openCities.includes(city);
    return { city, name: CITIES[city].name, chosen: isChosen, comingSoon, disabled: comingSoon && !isChosen };
  });
}

/**
 * A new Team's home city until the Captain chooses: their first city that is open, else the first
 * open one. Undefined when nothing is known, and then the API decides.
 */
export function defaultHomeCity(cities: readonly City[] = [], openCities?: readonly City[]): City | undefined {
  if (!openCities) return cities[0];
  return cities.find((city) => openCities.includes(city)) ?? openCities[0];
}

/** Adds a city at the end, so the first one chosen stays first, or takes it back. */
export function toggleCity(chosen: readonly City[], city: City): City[] {
  return chosen.includes(city) ? chosen.filter((c) => c !== city) : [...chosen, city];
}

/** The cities to send, or undefined for no change. `chosen` is undefined while the tiles are untouched. */
export function citiesChange(saved: readonly City[], chosen: readonly City[] | undefined): City[] | undefined {
  if (!chosen || chosen.join() === saved.join()) return undefined;
  return [...chosen];
}

export const NO_CITY_PROBLEM = { field: "cities", message: "Choose at least one city." };

/** The location to send: found since the form opened, null for removed, undefined for no change. */
export function locationInput(location: Coordinates | null | undefined): Pick<UpdateProfileInput, "lat" | "lng"> {
  return location === undefined ? {} : { lat: location?.lat ?? null, lng: location?.lng ?? null };
}

/** The answer to "Where do you play?". Only the cities are needed. */
export function checkWhereYouPlay({
  cities,
  location,
}: {
  cities: readonly City[];
  location: Coordinates | null | undefined;
}): FormCheck<UpdateProfileInput> {
  if (cities.length === 0) return { ok: false, problems: [NO_CITY_PROBLEM] };
  return { ok: true, input: { cities: [...cities], ...locationInput(location) } };
}

/** Whether the Player is outside every city they chose, so searches start from the city's centre. */
export function isAwayFromCities(position: Coordinates | null, cities: readonly City[]): boolean {
  return position !== null && cities.length > 0 && !cities.some((city) => isInCity(position, city));
}

export interface WhereYouPlayWords {
  /** The cities in the order chosen, or null with an API from before cities. */
  cities: string | null;
  location: "Location on" | "Location off";
  /** The Player hasn't said where they play yet. */
  unanswered: boolean;
  spoken: string;
}

/** Where a Player plays, for their Player card. Never a coordinate. */
export function describeWhereYouPlay(profile: {
  cities: readonly City[] | undefined;
  lat: number | null;
  lng: number | null;
}): WhereYouPlayWords {
  const location = profile.lat !== null && profile.lng !== null ? "Location on" : "Location off";
  if (!profile.cities) return { cities: null, location, unanswered: false, spoken: location };
  const unanswered = profile.cities.length === 0;
  const cities = unanswered ? "No cities yet" : profile.cities.map((city) => CITIES[city].name).join(", ");
  return { cities, location, unanswered, spoken: `${unanswered ? cities : `Plays in ${cities}`}. ${location}` };
}
