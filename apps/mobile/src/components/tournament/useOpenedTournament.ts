import type { TournamentProposal } from "@footconnect/shared";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import * as React from "react";
import { tournamentOpenedRoutes } from "../../lib/tournament-hosting";
import type { SharedPagesParamList } from "../../navigation";

/**
 * Once a proposal is confirmed, here or on another phone, its pages give way to the tournament's.
 * Only when one of them is in front: a slow answer never takes the Player off another page.
 */
export function useOpenedTournament(proposal: TournamentProposal | undefined): boolean {
  const navigation = useNavigation<NativeStackNavigationProp<SharedPagesParamList>>();
  const isFocused = useIsFocused();
  const openedId = proposal?.status === "CONFIRMED" ? proposal.id : null;
  React.useEffect(() => {
    if (!openedId || !isFocused) return;
    const routes = tournamentOpenedRoutes(navigation.getState().routes, openedId);
    navigation.reset({ index: routes.length - 1, routes: routes as never });
  }, [openedId, isFocused, navigation]);
  return openedId !== null;
}
