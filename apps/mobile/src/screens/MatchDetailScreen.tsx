import { ConfirmDialog, ScreenState } from "@/components/screen";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Icon } from "@/components/ui/icon";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, CircleAlert } from "lucide-react-native";
import * as React from "react";
import {
  AccessibilityInfo,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import {
  LineupRows,
  MatchHeader,
  MatchLineupEditor,
  MatchTimeline,
  useMatch,
  useMatchResult,
} from "../components/match";
import { api } from "../lib/api";
import { FORMAT_LABEL, PAYMENT_LABEL } from "../lib/booking-flow";
import {
  matchMinutes,
  matchPlaceWords,
  matchTimeline,
  presentMatchPage,
  viewerSideOf,
} from "../lib/match-page";
import { useIdempotencyKey } from "../lib/idempotency";
import { formatDzd } from "../lib/money";
import { mapsUrl } from "../lib/place-words";
import { queryKeys } from "../lib/query-keys";
import { formatDuration, formatWhenRange } from "../lib/time-words";
import type { PlayStackParamList } from "../navigation";

type Props = NativeStackScreenProps<PlayStackParamList, "MatchDetail">;

function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}

/** A titled section that opens and closes on tap. */
function Section({
  title,
  defaultOpen = false,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(defaultOpen);
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <Button
          variant="ghost"
          className="h-auto min-h-12 w-full flex-row justify-between px-0"
          accessibilityState={{ expanded: open }}
          aria-expanded={open}
        >
          <Text className="font-sans-semibold text-foreground text-base">{title}</Text>
          <Icon
            as={open ? ChevronUp : ChevronDown}
            aria-hidden
            className="text-muted-foreground size-5"
          />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="gap-4 pb-4">{children}</CollapsibleContent>
    </Collapsible>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View
      className="gap-0.5"
      accessible
      accessibilityLabel={`${label}, ${value.split(" · ").join(", ")}`}
    >
      <Text className="text-text-secondary text-sm">{label}</Text>
      <Text className="text-foreground text-base tabular-nums">{value}</Text>
    </View>
  );
}

/**
 * The match page follows the match's state: the header, the state's line and its one action,
 * then the lineup, the Booking and the timeline as sections that open on tap.
 */
export function MatchDetailScreen({ route, navigation }: Props) {
  const { matchId } = route.params;
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = React.useState(false);
  const [lineupOpen, setLineupOpen] = React.useState(false);
  const [confirmCancel, setConfirmCancel] = React.useState(false);
  // A retry of the same cancel keeps its key, so it can't apply twice.
  const { idempotencyKey: cancelKey } = useIdempotencyKey();
  const now = new Date();

  const matchQuery = useMatch(matchId);
  const match = matchQuery.data;
  const resultQuery = useMatchResult(matchId, Boolean(match));
  const lineupsQuery = useQuery({
    queryKey: queryKeys.matchLineups(matchId),
    queryFn: () => api.getMatchLineups(matchId),
  });
  // A Team's Players may not see the Booking; the page then goes without its steps.
  const bookingQuery = useQuery({
    queryKey: queryKeys.booking(match?.bookingId ?? ""),
    queryFn: () => api.getBooking(match!.bookingId),
    enabled: Boolean(match),
    retry: false,
  });
  const side = match ? viewerSideOf(match.viewerActions.role) : null;
  const viewerTeamId =
    side === "home" ? match?.homeTeamId : side === "away" ? match?.awayTeamId : undefined;
  const historyQuery = useQuery({
    queryKey: queryKeys.teamRatingHistory(viewerTeamId ?? "", { pageSize: 50 }),
    queryFn: () => api.getTeamRatingHistory(viewerTeamId!, { page: 1, pageSize: 50 }),
    enabled: match?.status === "VERIFIED" && Boolean(viewerTeamId),
  });

  const cancelBooking = useMutation({
    mutationFn: () => api.cancelBooking(match!.bookingId, undefined, cancelKey),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.match(matchId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.booking(match!.bookingId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.myMatches() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.actionQueue });
    },
    onError: (err) => {
      if (Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibilityWithOptions(
          `Couldn't cancel the Booking. ${errorText(err)}`,
          { queue: true },
        );
      }
    },
  });

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        matchQuery.refetch(),
        resultQuery.refetch(),
        lineupsQuery.refetch(),
        bookingQuery.refetch(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  if (matchQuery.isPending) {
    return (
      <View className="bg-transparent flex-1 px-4 pt-4">
        <ScreenState state="loading" />
      </View>
    );
  }
  if (matchQuery.isError || !match) {
    return (
      <View className="bg-transparent flex-1 px-4 pt-4">
        <ScreenState state="error" onRetry={() => void matchQuery.refetch()} />
      </View>
    );
  }

  const booking = bookingQuery.data;
  const ratingEntry = historyQuery.data?.items.find((e) => e.matchId === match.id) ?? null;
  const view = presentMatchPage({
    match,
    result: resultQuery.data ?? null,
    viewerSide: side,
    ratingEntry,
    booking: booking ?? null,
    now,
  });
  const steps = matchTimeline({
    match,
    booking: booking ?? null,
    result: resultQuery.data ?? null,
    now,
  });

  const viewerIsCaptain = side !== null && match.viewerActions.role.endsWith("_CAPTAIN");
  const captainTeamId = side === "home" ? match.homeTeamId : match.awayTeamId;
  const captainTeamName = side === "home" ? match.homeTeam.name : match.awayTeam.name;
  const captainSnapshot =
    (side === "home" ? lineupsQuery.data?.homeTeam.current : lineupsQuery.data?.awayTeam.current) ??
    null;

  const openDirections = () => {
    const platform = Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : "web";
    void Linking.openURL(
      mapsUrl(
        {
          label: match.pitch.name,
          lat: match.pitch.latitude,
          lng: match.pitch.longitude,
          address: match.pitch.address,
        },
        platform,
      ),
    );
  };

  const primary = view.primary;
  // A cancelled match opens its challenge, which only the Booking names.
  const showPrimary = primary && (primary.action !== "challenge" || Boolean(booking?.challengeId));
  const runPrimary = () => {
    if (!primary) return;
    if (primary.action === "lineup") setLineupOpen(true);
    else if (primary.action === "score") navigation.navigate("SubmitScore", { matchId });
    else if (primary.action === "dispute") navigation.navigate("DisputeScore", { matchId });
    else if (booking) navigation.navigate("ChallengeDetail", { challengeId: booking.challengeId });
  };

  return (
    <ScrollView
      className="bg-transparent flex-1"
      contentContainerClassName="gap-5 px-4 pb-10 pt-4"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={colors.brand}
          colors={[colors.brand]}
        />
      }
    >
      <MatchHeader match={match} status={view.status} now={now} onDirections={openDirections} />

      <View className="gap-3">
        <Text className="text-foreground text-base">{view.line}</Text>
        {showPrimary ? (
          <Button
            variant={primary.action === "dispute" ? "outline" : "default"}
            className="h-auto min-h-12 w-full"
            onPress={runPrimary}
          >
            <Text>{primary.label}</Text>
          </Button>
        ) : null}
      </View>

      <View accessibilityLiveRegion="polite" collapsable={false}>
        {cancelBooking.isError ? (
          <Alert variant="destructive" icon={CircleAlert}>
            <AlertTitle>Couldn't cancel the Booking</AlertTitle>
            <AlertDescription>{errorText(cancelBooking.error)}</AlertDescription>
          </Alert>
        ) : null}
      </View>

      <View>
        <Separator />
        <Section title="Lineup" defaultOpen={view.state === "upcoming"}>
          {lineupsQuery.isError ? (
            <ScreenState state="error" onRetry={() => void lineupsQuery.refetch()} />
          ) : (
            <>
              <LineupRows
                teamName={match.homeTeam.name}
                snapshot={lineupsQuery.data?.homeTeam.current ?? null}
              />
              <LineupRows
                teamName={match.awayTeam.name}
                snapshot={lineupsQuery.data?.awayTeam.current ?? null}
              />
            </>
          )}
        </Section>
        <Separator />
        <Section title="Booking" defaultOpen={view.state === "upcoming"}>
          <DetailRow label="Pitch" value={matchPlaceWords(match.pitch)} />
          <DetailRow label="Slot" value={formatWhenRange(match.startAt, match.endAt, now)} />
          <DetailRow
            label="Game Option"
            value={`${FORMAT_LABEL[match.format]} · ${formatDuration(matchMinutes(match))}`}
          />
          <DetailRow
            label="Price"
            value={`${formatDzd(match.priceAmountMinor)} · ${PAYMENT_LABEL[match.paymentStatus]}`}
          />
          {match.viewerActions.canCancel ? (
            <Button
              variant="outline"
              className="border-destructive h-auto min-h-11 w-full"
              disabled={cancelBooking.isPending}
              onPress={() => setConfirmCancel(true)}
            >
              <Text className="text-destructive">
                {cancelBooking.isPending ? "Cancelling…" : "Cancel the Booking"}
              </Text>
            </Button>
          ) : null}
        </Section>
        <Separator />
        <Section title="Timeline">
          <MatchTimeline steps={steps} />
        </Section>
        <Separator />
      </View>

      {viewerIsCaptain ? (
        <MatchLineupEditor
          match={match}
          open={lineupOpen}
          onClose={() => setLineupOpen(false)}
          captainTeamId={captainTeamId}
          captainTeamName={captainTeamName}
          currentCaptainSnapshot={captainSnapshot}
        />
      ) : null}

      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title="Cancel the Booking?"
        description="The match is called off for both Teams."
        confirmLabel="Cancel the Booking"
        onConfirm={() => cancelBooking.mutate()}
      />
    </ScrollView>
  );
}
