import type { NavigationProp } from "@react-navigation/native";
import type { SharedPagesParamList } from "../navigation";

/**
 * Shows the Team the Player has just created or joined, in place of the page they did it on: on the
 * Team tab itself when they are in it, elsewhere as its Team page. Does nothing once they have left
 * that page (`pageKey`) or opened a Team link on top of it: it would replace the page in front.
 */
export function showTeam(navigation: Pick<NavigationProp<SharedPagesParamList>, "getState">, pageKey: string, teamId: string): void {
  const { routes, index, routeNames } = navigation.getState();
  if (routes[index]?.key !== pageKey) return;
  const stack = navigation as unknown as Record<"popTo" | "replace", (name: string, params: object) => void>;
  if ((routeNames as readonly string[]).includes("TeamsList")) stack.popTo("TeamsList", { teamId });
  else stack.replace("TeamDetail", { teamId });
}
