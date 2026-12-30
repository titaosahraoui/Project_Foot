import type { AuthUser } from "@footconnect/shared";
import type { CitiesQuestion } from "./team-link-opening";
import { useOpenCities } from "./use-open-cities";
import { mayAskWhereYouPlay } from "./where-you-play";

/** Whether "Where do you play?" is due for this Player, or null while nobody is signed in. */
export function useCitiesQuestion(user: AuthUser | null): CitiesQuestion | null {
  // Undefined with an API from before cities, whatever the type says.
  const cities = user?.cities as AuthUser["cities"] | undefined;
  const isUnanswered = cities?.length === 0;
  const openCities = useOpenCities(isUnanswered);
  if (!user) return null;
  if (isUnanswered && openCities.isPending) return "checking";
  return mayAskWhereYouPlay({ cities, openCities: openCities.data?.openCities }) ? "due" : "none";
}

/** `open` once "Where do you play?" may come up for this Player, null until then. */
export function useWhereYouPlayQuestion(user: AuthUser, open: () => void): (() => void) | null {
  return useCitiesQuestion(user) === "due" ? open : null;
}
