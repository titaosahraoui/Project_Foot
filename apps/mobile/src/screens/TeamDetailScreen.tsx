import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { TeamPage } from "../components/team";
import type { SharedPagesParamList } from "../navigation";

type Props = NativeStackScreenProps<SharedPagesParamList, "TeamDetail">;

/**
 * The Team page, for a Team opened from anywhere (another Team from the Leaderboard or a Team
 * card, or a new Team). It is the Team tab's page: the standing, the Lineup (read-only unless you
 * captain it), the bench, the next match and the roster. Leaving the Team goes back.
 */
export function TeamDetailScreen({ navigation, route }: Props) {
  return (
    <TeamPage
      teamId={route.params.teamId}
      routeKey={route.key}
      pick={route.params.pick}
      onLeft={() => navigation.goBack()}
    />
  );
}
