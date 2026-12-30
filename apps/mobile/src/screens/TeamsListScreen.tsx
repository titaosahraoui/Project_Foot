import { ListRow, ScreenState } from "@/components/screen";
import { Badge, BarButton, Button } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/stadium/motion";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import { Users } from "lucide-react-native";
import * as React from "react";
import { ScrollView, Text, View } from "react-native";
import { TeamPage } from "../components/team";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { queryKeys } from "../lib/query-keys";
import { badgeText } from "../lib/tab-badge";
import { activeTeam, countPendingInvitations } from "../lib/team-summary";
import { FONT } from "../theme/font-names";
import type { TeamsStackParamList } from "../navigation";

type Props = NativeStackScreenProps<TeamsStackParamList, "TeamsList">;

/**
 * The Team tab: the same Team Home shows (or the one chosen in Your Teams), with its standing,
 * its Lineup as player cards, the bench, the next match, the Captain's actions and the roster.
 * Its one top-bar action, Your Teams, opens a sheet with your Teams, Invitations and New Team.
 */
export function TeamsListScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const teams = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const invitations = useQuery({ queryKey: queryKeys.invitations, queryFn: () => api.getInvitations() });
  const pending = countPendingInvitations(invitations.data);
  const team = activeTeam(teams.data ?? [], user?.id, route.params?.teamId);

  const headerAction = React.useCallback(
    () => (
      <BarButton
        label={pending > 0 ? `Your Teams, ${pending} ${pending === 1 ? "invitation" : "invitations"}` : "Your Teams"}
        hint="Lists your Teams, Invitations and New Team"
        onPress={() => navigation.navigate("YourTeams", { sourceKey: route.key, shownTeamId: team?.id })}
      >
        <Icon as={Users} aria-hidden color={colors.textPrimary} size={20} />
        <Badge text={badgeText(pending)} top={-3} right={-3} />
      </BarButton>
    ),
    [navigation, route.key, team?.id, pending],
  );

  // With no Team, the top bar is the plain title with Your Teams.
  React.useLayoutEffect(() => {
    if (!team) navigation.setOptions({ title: "Team", headerTitle: undefined, headerRight: headerAction });
  }, [navigation, team, headerAction]);

  if (teams.isPending) {
    return (
      <View style={{ flex: 1, padding: 16 }}>
        <ScreenState state="loading" skeleton={<Skeleton className="h-40 w-full rounded-xl" />} />
      </View>
    );
  }
  if (teams.isError) {
    return (
      <View style={{ flex: 1, padding: 16 }}>
        <ScreenState state="error" onRetry={() => void teams.refetch()} />
      </View>
    );
  }
  if (!team) {
    return (
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 14 }}>
        <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 40, textTransform: "uppercase", color: colors.textPrimary }}>
          No Team yet
        </Text>
        <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
          Create a Team to set its Lineup and play ranked matches, or join one with an invitation or a Team code.
        </Text>
        <Button variant="lime" label="Create a Team" onPress={() => navigation.navigate("CreateTeam")} />
        <ListRow
          title="Invitations"
          meta={[pending > 0 ? `${pending} waiting` : "None waiting"]}
          onPress={() => navigation.navigate("Invitations")}
        />
        <ListRow title="Have a Team code?" meta={["Join the Team it belongs to"]} onPress={() => navigation.navigate("JoinTeam")} />
      </ScrollView>
    );
  }

  return (
    <TeamPage
      key={team.id}
      teamId={team.id}
      routeKey={route.key}
      pick={route.params?.pick}
      headerAction={headerAction}
      onLeft={() => navigation.setParams({ teamId: undefined })}
    />
  );
}
