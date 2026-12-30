import type { AuthUser } from "@footconnect/shared";
import {
  StackActions,
  type NavigationContainerRefWithCurrent,
  type ParamListBase,
} from "@react-navigation/native";
import * as React from "react";
import { Linking } from "react-native";
import { phoneStorage } from "./phone-storage";
import { watchTeamLinks, type CitiesQuestion } from "./team-link-opening";
import { useOpenCities } from "./use-open-cities";
import { mayAskWhereYouPlay } from "./where-you-play";

const phoneLinks = {
  first: async () => (await Linking.getInitialURL()) ?? null,
  onNext: (listener: (url: string) => void) => {
    const subscription = Linking.addEventListener("url", ({ url }) => listener(url));
    return () => subscription.remove();
  },
};

/** Whether "Where do you play?" is due for this Player, or null while nobody is signed in. */
function useCitiesQuestion(user: AuthUser | null): CitiesQuestion | null {
  // Undefined with an API from before cities, whatever the type says.
  const cities = user?.cities as AuthUser["cities"] | undefined;
  const isUnanswered = cities?.length === 0;
  const openCities = useOpenCities(isUnanswered);
  if (!user) return null;
  if (isUnanswered && openCities.isPending) return "checking";
  return mayAskWhereYouPlay({ cities, openCities: openCities.data?.openCities }) ? "due" : "none";
}

/** Shows the Team of every Team link that opens the app. For as long as the app runs. */
export function useTeamLinks(user: AuthUser | null, navigationRef: NavigationContainerRefWithCurrent<ParamListBase>) {
  const question = useCitiesQuestion(user);
  const watcher = React.useRef<ReturnType<typeof watchTeamLinks> | null>(null);

  React.useEffect(() => {
    const opened = watchTeamLinks(phoneLinks, phoneStorage("fc_team_code"), {
      front: () => (navigationRef.isReady() ? navigationRef.getCurrentRoute() : undefined),
      open: (code) => navigationRef.dispatch(StackActions.push("JoinTeam", { code })),
      closeSheet: () => navigationRef.goBack(),
      askWhereYouPlay: () => navigationRef.navigate("WhereYouPlay"),
    });
    watcher.current = opened;
    const stopPages = navigationRef.addListener("state", opened.changePage);
    return () => {
      watcher.current = null;
      stopPages();
      opened.stop();
    };
  }, [navigationRef]);

  React.useEffect(() => watcher.current?.changeQuestion(question), [question]);

  /** For the navigation container's `onReady`: its first page emits no change. */
  return React.useCallback(() => watcher.current?.changePage(), []);
}
