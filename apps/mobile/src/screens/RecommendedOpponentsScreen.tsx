import { ConfirmDialog, Pager, ScreenState } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { OpponentRow } from "../components/matchmaking";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { FORMAT_LABEL } from "../lib/booking-flow";
import { queryKeys } from "../lib/query-keys";
import { teamsCaptainedBy } from "../lib/team-summary";
import { formatWhenRange } from "../lib/time-words";
import type { PlayStackParamList } from "../navigation";

type Props = NativeStackScreenProps<PlayStackParamList, "RecommendedOpponents">;

const PAGE_SIZE = 10;

/** A window's opponents, each explained in words, with the window's Edit and Close above them. */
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
  const isCaptain = teamsCaptainedBy(teamsQuery.data ?? [], user?.id).some((t) => t.id === window?.teamId);

  const opponentsQuery = useQuery({
    queryKey: queryKeys.recommendations(availabilityId, { page, pageSize: PAGE_SIZE }),
    queryFn: () => api.getRecommendations(availabilityId, { page, pageSize: PAGE_SIZE }),
    enabled: isOpen,
  });

  const close = useMutation({
    mutationFn: () => api.cancelAvailability(availabilityId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.myAvailability });
      navigation.navigate("LookingForMatchList");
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
    if (opponentsQuery.isPending) return <ScreenState state="loading" />;
    if (opponentsQuery.isError) return <ScreenState state="error" onRetry={() => void opponentsQuery.refetch()} />;
    const items = opponentsQuery.data.items;
    if (items.length === 0) {
      return (
        <ScreenState
          state="empty"
          title="No opponents yet"
          message="No opponents for this window yet. New ones appear as Teams publish windows."
        />
      );
    }
    return (
      <View>
        {items.map((opponent) => (
          <View key={opponent.availabilityId}>
            <OpponentRow
              opponent={opponent}
              windowMinutes={windowMinutes}
              onPress={() =>
                // PROTOTYPE (#205): an opponent opens the Team card sheet, which sends the challenge.
                navigation.navigate("TeamCard", { recommendation: opponent, availability: window })
              }
            />
            <Separator />
          </View>
        ))}
        <Pager page={page} pages={pages} onChange={setPage} />
      </View>
    );
  })();

  return (
    <ScrollView
      className="bg-background flex-1"
      contentContainerClassName="gap-5 px-4 pb-10 pt-4"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />
      }
    >
      <View className="gap-3">
        <Text className="font-sans-semibold text-foreground text-lg tabular-nums">
          {[formatWhenRange(window.startAt, window.endAt, now), FORMAT_LABEL[window.format]].join(" · ")}
        </Text>
        {isCaptain && isOpen ? (
          <View className="flex-row gap-3">
            <Button
              variant="outline"
              className="h-auto min-h-11 flex-1"
              onPress={() =>
                navigation.navigate("LookingForMatchEditor", {
                  teamId: window.teamId,
                  editAvailabilityId: window.id,
                  existingAvailability: window,
                })
              }
            >
              <Text>Edit window</Text>
            </Button>
            <Button variant="outline" className="h-auto min-h-11 flex-1" onPress={() => setConfirmClose(true)}>
              <Text>Close window</Text>
            </Button>
          </View>
        ) : null}
        {close.isError ? (
          <Text accessibilityLiveRegion="polite" className="text-destructive text-sm">
            Couldn't close the window. Try again.
          </Text>
        ) : null}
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
