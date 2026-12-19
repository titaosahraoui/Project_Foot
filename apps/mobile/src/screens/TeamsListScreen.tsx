import { ListRow, ScreenState } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import * as React from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SectionTitle } from "../components/home";
import { PlayerAvatar, TeamListSkeleton } from "../components/team";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { queryKeys } from "../lib/query-keys";
import { countPendingInvitations, summarizeTeamForList } from "../lib/team-summary";
import type { TeamsStackParamList } from "../navigation";

type Props = NativeStackScreenProps<TeamsStackParamList, "TeamsList">;

/** The viewer's Teams, their invitations, and the leaderboard one tap away. */
export function TeamsListScreen({ navigation }: Props) {
  const { user } = useAuth();
  const [refreshing, setRefreshing] = React.useState(false);
  const teams = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const invitations = useQuery({ queryKey: queryKeys.invitations, queryFn: () => api.getInvitations() });
  const pending = countPendingInvitations(invitations.data);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([teams.refetch(), invitations.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  const list = (() => {
    if (teams.isPending) return <TeamListSkeleton />;
    if (teams.isError) return <ScreenState state="error" onRetry={() => void teams.refetch()} />;
    if (teams.data.length === 0) {
      return (
        <ScreenState
          state="empty"
          title="You're not in a Team yet"
          message="Create a Team to play other Teams, or ask a Captain to invite you by email."
        />
      );
    }
    return (
      <View>
        {teams.data.map((t, i) => {
          const s = summarizeTeamForList(t, user?.id);
          return (
            <View key={t.id}>
              {i > 0 ? <Separator /> : null}
              <ListRow
                title={t.name}
                leading={<PlayerAvatar name={t.name} uri={t.logoUrl} />}
                meta={[s.positionLabel, s.playersLabel, s.rating.isRated ? `${s.rating.label} Elo` : "Unranked"]}
                onPress={() => navigation.navigate("TeamDetail", { teamId: t.id })}
              />
            </View>
          );
        })}
      </View>
    );
  })();

  return (
    <ScrollView
      className="bg-transparent flex-1"
      contentContainerClassName="gap-6 px-4 pb-10 pt-4"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />
      }
    >
      <View className="gap-2">
        <SectionTitle>Your Teams</SectionTitle>
        {list}
      </View>

      <Button className="h-auto min-h-12 w-full" onPress={() => navigation.navigate("CreateTeam")}>
        <Text>New Team</Text>
      </Button>

      <View>
        <ListRow
          title="Invitations"
          meta={[pending > 0 ? `${pending} waiting for your answer` : "None waiting"]}
          onPress={() => navigation.navigate("Invitations")}
        />
        <Separator />
        <ListRow
          title="Leaderboard"
          meta={["Teams in Algiers, by Elo"]}
          onPress={() => navigation.navigate("Leaderboard")}
        />
      </View>
    </ScrollView>
  );
}
