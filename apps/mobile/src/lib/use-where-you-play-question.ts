import type { AuthUser } from "@footconnect/shared";
import { useOpenCities } from "./use-open-cities";
import { mayAskWhereYouPlay } from "./where-you-play";

/** `open` once "Where do you play?" may come up for this Player, null until then. */
export function useWhereYouPlayQuestion(user: AuthUser, open: () => void): (() => void) | null {
  // Undefined with an API from before cities, whatever the type says.
  const cities = user.cities as AuthUser["cities"] | undefined;
  const openCities = useOpenCities(cities?.length === 0);
  return mayAskWhereYouPlay({ cities, openCities: openCities.data?.openCities }) ? open : null;
}
