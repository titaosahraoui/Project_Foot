import { useFocusEffect, type NavigationProp } from "@react-navigation/native";
import * as React from "react";
import type { SharedPagesParamList } from "../navigation";

/**
 * Shows the Team the Player has just created or joined, in place of the page they did it on: on the
 * Team tab itself when they are in it, elsewhere as its Team page.
 */
function showTeam(navigation: Pick<NavigationProp<SharedPagesParamList>, "getState">, teamId: string): void {
  const stack = navigation as unknown as Record<"popTo" | "replace", (name: string, params: object) => void>;
  if ((navigation.getState().routeNames as readonly string[]).includes("TeamsList")) stack.popTo("TeamsList", { teamId });
  else stack.replace("TeamDetail", { teamId });
}

/**
 * `showTeam` for the page it is called on. It waits until that page is in front: a Team link may have
 * opened on top of it. Once the Player has left the page, nothing happens.
 */
export function useShowTeam(navigation: Pick<NavigationProp<SharedPagesParamList>, "getState">): (teamId: string) => void {
  const [teamId, setTeamId] = React.useState<string | null>(null);
  useFocusEffect(
    React.useCallback(() => {
      if (teamId) showTeam(navigation, teamId);
    }, [navigation, teamId]),
  );
  return setTeamId;
}
