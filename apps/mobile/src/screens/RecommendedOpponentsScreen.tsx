import { ApiProblem } from "@/components/auth";
import { ConfirmDialog, Pager, ScreenState } from "@/components/screen";
import { Button, Eyebrow, Panel, raisedSurface } from "@/components/stadium";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { PencilLine, X } from "lucide-react-native";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { OpponentRow } from "../components/matchmaking";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { FORMAT_LABEL } from "../lib/booking-flow";
import { queryKeys } from "../lib/query-keys";
import { noOpponentsWords, yourLevelFrom } from "../lib/strength-words";
import { teamsCaptainedBy } from "../lib/team-summary";
import { formatClock, formatDay } from "../lib/time-words";
import { FONT } from "../theme/font-names";
import type { SharedPagesParamList } from "../navigation";

type Props = NativeStackScreenProps<SharedPagesParamList, "RecommendedOpponents">;

const PAGE_SIZE = 10;

/**
 * A window's opponents, each with its crest, Strength and the gap to yours, fit score and why it
 * fits, under the window as a scoreboard with Edit window and Close window. With no opponent, it
 * names the Strength range and offers to change the window. A tap opens the Team card.
 */
export function RecommendedOpponentsScreen({ route, navigation }: Props) {
  const { availabilityId, availability: passed } = route.params;
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = React.useState(1);
  const [confirmClose, setConfirmClose] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);
  const now = new Date();

  const windowsQuery = useQuery({ queryKey: queryKeys.myAvailability, queryFn: () => api.getMyAvailability() });
  const teamsQuery = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const window = windowsQuery.data?.find((w) => w.id === availabilityId) ?? passed;
  const isOpen = window?.status === "OPEN" && Date.parse(window.endAt) > now.getTime();
  const team = teamsCaptainedBy(teamsQuery.data ?? [], user?.id).find((t) => t.id === window?.teamId);
  const isCaptain = Boolean(team);

  const opponentsQuery = useQuery({
    queryKey: queryKeys.recommendations(availabilityId, { page, pageSize: PAGE_SIZE }),
    queryFn: () => api.getRecommendations(availabilityId, { page, pageSize: PAGE_SIZE }),
    // Recommendations are Captain-only: the API refuses a Player.
    enabled: isOpen && isCaptain,
  });

  const close = useMutation({
    mutationFn: () => api.cancelAvailability(availabilityId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.myAvailability });
      navigation.goBack();
    },
  });

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([windowsQuery.refetch(), isOpen ? opponentsQuery.refetch() : undefined]);
    } finally {
      setRefreshing(false);
    }
  };

  if (!window) {
    if (windowsQuery.isPending) return <ScreenState state="loading" />;
    return <ScreenState state="error" onRetry={() => void windowsQuery.refetch()} />;
  }

  const windowMinutes = Math.round((Date.parse(window.endAt) - Date.parse(window.startAt)) / 60_000);
  const total = opponentsQuery.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const yourLevel = yourLevelFrom(opponentsQuery.data?.yourStrength, team);
  const editWindow = () =>
    navigation.navigate("LookingForMatchEditor", {
      teamId: window.teamId,
      editAvailabilityId: window.id,
      existingAvailability: window,
    });

  const list = (() => {
    if (!isOpen) {
      return (
        <ScreenState
          state="empty"
          title="This window has ended"
          message="Publish a new window to get opponents."
          action={
            isCaptain
              ? { label: "New window", onPress: () => navigation.navigate("LookingForMatchEditor", { teamId: window.teamId }) }
              : undefined
          }
        />
      );
    }
    if (!isCaptain) {
      if (teamsQuery.isPending) return <ScreenState state="loading" />;
      return <ScreenState state="empty" title="Opponents are for the Captain" message="Your Captain sees this window's opponents and sends the challenges." />;
    }
    if (opponentsQuery.isPending) return <ScreenState state="loading" />;
    if (opponentsQuery.isError) return <ScreenState state="error" onRetry={() => void opponentsQuery.refetch()} />;
    const items = opponentsQuery.data.items;
    if (items.length === 0) {
      return (
        <ScreenState
          state="empty"
          title="No opponents yet"
          message={noOpponentsWords(window.eloTolerance, opponentsQuery.data.yourStrength)}
          action={{ label: "Change the window", onPress: editWindow }}
        />
      );
    }
    return (
      <View style={{ gap: 10 }}>
        <Panel style={{ padding: 0, gap: 0, overflow: "hidden" }}>
          {items.map((opponent, i) => (
            <OpponentRow
              key={opponent.availabilityId}
              opponent={opponent}
              yourLevel={yourLevel}
              windowMinutes={windowMinutes}
              first={i === 0}
              onPress={() => navigation.navigate("TeamCard", { recommendation: opponent, window, yourLevel })}
            />
          ))}
        </Panel>
        <Pager page={page} pages={pages} onChange={setPage} />
      </View>
    );
  })();

  const kickOff = formatClock(window.startAt);
  const day = formatDay(window.startAt, now);
  const detail = `Ends ${formatClock(window.endAt)} · ${FORMAT_LABEL[window.format]}`;

  return (
    <ScrollView
      className="bg-transparent flex-1"
      contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 18 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />}
    >
      <View style={[raisedSurface, { padding: 18, gap: 14 }]}>
        <View accessible accessibilityLabel={[`Your window: ${day}, ${kickOff}`, detail, isOpen ? `${total} ${total === 1 ? "opponent" : "opponents"}` : "Ended"].join(", ")} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Eyebrow>Your window</Eyebrow>
            <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 48, lineHeight: 50, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
              {kickOff}
            </Text>
            <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textPrimary }}>{day}</Text>
            <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textSecondary }}>{detail}</Text>
          </View>
          {isOpen && opponentsQuery.isSuccess ? (
            <View style={{ alignItems: "center", minWidth: 76, paddingLeft: 12, borderLeftWidth: 1, borderLeftColor: colors.borderSubtle }}>
              <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 40, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
                {total}
              </Text>
              <Eyebrow>{total === 1 ? "Opponent" : "Opponents"}</Eyebrow>
            </View>
          ) : null}
        </View>
        {isCaptain && isOpen ? (
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button
              variant="outline"
              label="Edit window"
              icon={PencilLine}
              style={{ flex: 1 }}
              onPress={editWindow}
            />
            <Button variant="outline" label="Close window" icon={X} busy={close.isPending} style={{ flex: 1 }} onPress={() => setConfirmClose(true)} />
          </View>
        ) : null}
        <ApiProblem title="Couldn't close the window" message={close.isError ? "Try again." : undefined} />
      </View>
      {list}
      <ConfirmDialog
        open={confirmClose}
        onOpenChange={setConfirmClose}
        title="Close this window?"
        description="Opponents stop seeing it."
        confirmLabel="Close window"
        onConfirm={() => close.mutate()}
      />
    </ScrollView>
  );
}
