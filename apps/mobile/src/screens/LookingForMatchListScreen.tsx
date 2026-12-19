import { ListRow, ScreenState } from "@/components/screen";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import * as React from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { CaptainOnlyAlert, useOpponentCounts, WindowRow } from "../components/matchmaking";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { queryKeys } from "../lib/query-keys";
import { teamsCaptainedBy } from "../lib/team-summary";
import { orderWindows } from "../lib/window-list";
import type { PlayStackParamList } from "../navigation";

type Props = NativeStackScreenProps<PlayStackParamList, "LookingForMatchList">;

/** Availability: open windows next first, then New window, then past windows with their status. */
export function LookingForMatchListScreen({ navigation }: Props) {
  const { user } = useAuth();
  const teamsQuery = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const windowsQuery = useQuery({ queryKey: queryKeys.myAvailability, queryFn: () => api.getMyAvailability() });
  const [refreshing, setRefreshing] = React.useState(false);
  const now = new Date();

  const captainTeams = teamsCaptainedBy(teamsQuery.data ?? [], user?.id);
  const isCaptain = captainTeams.length > 0;
  const { open, past } = orderWindows(windowsQuery.data ?? [], now);
  const counts = useOpponentCounts(open);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([teamsQuery.refetch(), windowsQuery.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  const body = (() => {
    if (teamsQuery.isPending || windowsQuery.isPending) return <ScreenState state="loading" />;
    if (teamsQuery.isError || windowsQuery.isError) {
      return <ScreenState state="error" onRetry={() => void refresh()} />;
    }
    return (
      <>
        <View>
          {open.length === 0 ? (
            <ScreenState
              state="empty"
              title="No open window"
              message={isCaptain ? "Publish a window to get opponents." : "Your Captain publishes the Team's windows."}
            />
          ) : (
            open.map((w) => (
              <View key={w.id}>
                <WindowRow
                  window={w}
                  now={now}
                  opponentCount={counts.get(w.id)}
                  onPress={() =>
                    navigation.navigate("RecommendedOpponents", {
                      availabilityId: w.id,
                      teamId: w.teamId,
                      availability: w,
                    })
                  }
                />
                <Separator />
              </View>
            ))
          )}
          {isCaptain ? (
            <ListRow title="New window" onPress={() => navigation.navigate("LookingForMatchEditor", undefined)} />
          ) : null}
        </View>
        {past.length > 0 ? (
          <View className="gap-1">
            <Text accessibilityRole="header" className="font-sans-semibold text-foreground text-lg">
              Past windows
            </Text>
            {past.map((w) => (
              <View key={w.id}>
                <WindowRow window={w} now={now} past />
                <Separator />
              </View>
            ))}
          </View>
        ) : null}
      </>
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
      {teamsQuery.isSuccess && !isCaptain && (teamsQuery.data?.length ?? 0) > 0 ? <CaptainOnlyAlert /> : null}
      {body}
    </ScrollView>
  );
}
