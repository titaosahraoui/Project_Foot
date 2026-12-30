import type { NavigationProp } from "@react-navigation/native";
import type { SharedPagesParamList } from "../navigation";

/**
 * Shows the Team the Player has just created or joined, in place of the page they did it on: on the
 * Team tab itself when they are in it, elsewhere as its Team page.
 */
export function showTeam(navigation: Pick<NavigationProp<SharedPagesParamList>, "getState">, teamId: string): void {
  const stack = navigation as unknown as Record<"popTo" | "replace", (name: string, params: object) => void>;
  const routeNames: readonly string[] = navigation.getState().routeNames;
  if (routeNames.includes("TeamsList")) stack.popTo("TeamsList", { teamId });
  else stack.replace("TeamDetail", { teamId });
}
