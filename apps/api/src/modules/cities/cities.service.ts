import { CITIES, type City, type OpenCitiesResponse } from "@footconnect/shared";
import { env } from "../../config/env";
import { HttpError } from "../../middleware/error-handler";

// Public surface of the cities module. It has no repository: the cities are in packages/shared, and
// which of them are open is configuration (OPEN_CITIES).

export function getOpenCities(): OpenCitiesResponse {
  return { openCities: env.OPEN_CITIES };
}

export function assertCitiesOpen(cities: readonly City[]): void {
  const closed = cities.find((city) => !env.OPEN_CITIES.includes(city));
  if (closed) throw new HttpError(422, `${CITIES[closed].name} isn't open yet.`);
}
