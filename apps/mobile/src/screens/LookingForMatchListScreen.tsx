import { ScreenState } from "@/components/screen";
import { Button, Panel } from "@/components/stadium";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import { CalendarPlus } from "lucide-react-native";
import * as React from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { SectionHeading } from "../components/home";
import { CaptainOnlyAlert, useOpponentCounts, WindowRow } from "../components/matchmaking";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { queryKeys } from "../lib/query-keys";
import { teamsCaptainedBy } from "../lib/team-summary";
import { orderWindows } from "../lib/window-list";
import { FONT } from "../theme/font-names";
import type { PlayStackParamList } from "../navigation";

type Props = NativeStackScreenProps<PlayStackParamList, "LookingForMatchList">;

const ROWS = { padding: 0, gap: 0, overflow: "hidden" } as const;

/**
 * Availability: open windows, next first, with their opponent counts (Captains only), then New
 * window, then past windows with their status.
 */
export function LookingForMatchListScreen({ navigation }: Props) {
  const { user } = useAuth();
  const teamsQuery = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const windowsQuery = useQuery({ queryKey: queryKeys.myAvailability, queryFn: () => api.getMyAvailability() });
  const [refreshing, setRefreshing] = React.useState(false);
  const now = new Date();

  const captainTeams = teamsCaptainedBy(teamsQuery.data ?? [], user?.id);
  const isCaptain = captainTeams.length > 0;
  const { open, past } = orderWindows(windowsQuery.data ?? [], now);
  const counts = useOpponentCounts(open, isCaptain);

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
    if (teamsQuery.isError || windowsQuery.isError) return <ScreenState state="error" onRetry={() => void refresh()} />;
    return (
      <>
        <View style={{ gap: 10 }}>
          <SectionHeading count={open.length}>Open windows</SectionHeading>
          <Panel style={ROWS}>
            {open.length === 0 ? (
              <Text style={{ padding: 16, fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
                {isCaptain ? "No open window. Publish one to get opponents." : "No open window. Your Captain publishes the Team's windows."}
              </Text>
            ) : (
              open.map((w, i) => (
                <WindowRow
                  key={w.id}
                  window={w}
                  now={now}
                  first={i === 0}
                  opponentCount={counts.get(w.id)}
                  // Recommendations are Captain-only: a Player's rows don't open.
                  onPress={
                    captainTeams.some((t) => t.id === w.teamId)
                      ? () => navigation.navigate("RecommendedOpponents", { availabilityId: w.id, teamId: w.teamId, availability: w })
                      : undefined
                  }
                />
              ))
            )}
          </Panel>
          {isCaptain ? (
            <Button variant="outline" label="New window" icon={CalendarPlus} onPress={() => navigation.navigate("LookingForMatchEditor", undefined)} />
          ) : null}
        </View>
        {past.length > 0 ? (
          <View style={{ gap: 10 }}>
            <SectionHeading count={past.length}>Past windows</SectionHeading>
            <Panel style={ROWS}>
              {past.map((w, i) => (
                <WindowRow key={w.id} window={w} now={now} first={i === 0} past />
              ))}
            </Panel>
          </View>
        ) : null}
      </>
    );
  })();

  return (
    <ScrollView
      className="bg-transparent flex-1"
      contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 24 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />}
    >
      {teamsQuery.isSuccess && !isCaptain && (teamsQuery.data?.length ?? 0) > 0 ? <CaptainOnlyAlert /> : null}
      {body}
    </ScrollView>
  );
}
