import { ConfirmDialog, ScreenState } from "@/components/screen";
import { PromotionStage } from "@/components/promotion";
import { Button, Dock, Entrance, Panel } from "@/components/stadium";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardList, Flag, Navigation, PenLine, Swords } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Linking, Platform, RefreshControl, ScrollView, View } from "react-native";
import {
  DivisionLine,
  LineupsPanel,
  MatchBookingPanel,
  MatchLineupEditor,
  MatchTimeline,
  ReplyQuestion,
  ResultCard,
  ScoreboardHero,
  useMatch,
  useMatchResult,
  WhosComingPanel,
} from "../components/match";
import { api } from "../lib/api";
import { useIdempotencyKey } from "../lib/idempotency";
import { matchTimeline, presentMatchPage, viewerSideOf } from "../lib/match-page";
import { whosComing } from "../lib/match-replies";
import { matchDock, matchHero } from "../lib/match-scoreboard";
import { mapsUrl } from "../lib/place-words";
import { useOccupied } from "../lib/player-activity";
import { matchDivisionLine } from "../lib/promotion-words";
import { queryKeys } from "../lib/query-keys";
import { useNow } from "../lib/use-now";
import type { SharedPagesParamList } from "../navigation";

type Props = NativeStackScreenProps<SharedPagesParamList, "MatchDetail">;

function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}

/**
 * The Match page, Scoreboard: the hero (status, both crests tagged You, Home or Away, and the
 * kick-off clock, LIVE, dashes or the score between them, with "Lineup locks in" before kick-off,
 * and for a tournament match its tournament and the time left to dispute), the result card once
 * verified with what it did to the viewer's Division, "Are you in?" and Who's coming, then Lineups,
 * Booking and Timeline as panels. The state's one action is docked above the tab bar.
 */
export function MatchDetailScreen({ route, navigation }: Props) {
  const { matchId } = route.params;
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = React.useState(false);
  const [lineupOpen, setLineupOpen] = React.useState(false);
  const [confirmCancel, setConfirmCancel] = React.useState(false);
  const [replaying, setReplaying] = React.useState(false);
  useOccupied(replaying);
  // A retry of the same cancel keeps its key, so it can't apply twice.
  const { idempotencyKey: cancelKey } = useIdempotencyKey();

  const matchQuery = useMatch(matchId);
  const match = matchQuery.data;
  // Submit the score and Dispute go at the deadline, not half a minute later.
  const now = useNow(match?.viewerActions.resultDeadline ?? undefined);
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
        AccessibilityInfo.announceForAccessibilityWithOptions(`Couldn't cancel the Booking. ${errorText(err)}`, { queue: true });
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
        queryClient.refetchQueries({ queryKey: queryKeys.matchReplies(matchId), type: "active" }),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  if (matchQuery.isPending) {
    return (
      <View style={{ flex: 1, padding: 16 }}>
        <ScreenState state="loading" />
      </View>
    );
  }
  if (matchQuery.isError || !match) {
    return (
      <View style={{ flex: 1, padding: 16 }}>
        <ScreenState state="error" onRetry={() => void matchQuery.refetch()} />
      </View>
    );
  }

  const booking = bookingQuery.data ?? null;
  const challengeId = booking?.challengeId;
  const result = resultQuery.data ?? null;
  const side = viewerSideOf(match.viewerActions.role);
  const viewerIsCaptain = side !== null && match.viewerActions.role.endsWith("_CAPTAIN");
  const myTeam = side === "home" ? match.homeTeam : side === "away" ? match.awayTeam : null;
  // The result card carries the Elo change, so the line under the hero leaves it out.
  const view = presentMatchPage({ match, result, viewerSide: side, booking, now });
  const hero = matchHero({ match, view, result, viewerSide: side, viewerIsCaptain, now });
  const dock = matchDock(view, { canOpenChallenge: Boolean(challengeId) });
  const divisionLine = matchDivisionLine(match, result?.result ?? null);
  const coming = whosComing(match, now);
  const steps = matchTimeline({ match, booking, result, now });

  const captainTeamId = side === "home" ? match.homeTeamId : match.awayTeamId;
  const captainTeamName = side === "home" ? match.homeTeam.name : match.awayTeam.name;
  const canChangeLineup = viewerIsCaptain && match.viewerActions.canSubmitLineup;

  const openDirections = () => {
    const platform = Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : "web";
    void Linking.openURL(
      mapsUrl({ label: match.pitch.name, lat: match.pitch.latitude, lng: match.pitch.longitude, address: match.pitch.address }, platform),
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        className="bg-transparent flex-1"
        contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 18 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />}
      >
        <Entrance index={0}>
          <ScoreboardHero
            match={match}
            view={view}
            hero={hero}
            onOpenTournament={(tournamentId) => navigation.navigate("Tournament", { tournamentId })}
          />
        </Entrance>

        {hero.result && myTeam ? (
          <Entrance index={1}>
            <ResultCard result={hero.result} teamName={myTeam.name} />
          </Entrance>
        ) : null}

        {divisionLine ? (
          <Entrance index={2}>
            <DivisionLine line={divisionLine} onReplay={() => setReplaying(true)} />
          </Entrance>
        ) : null}

        {coming.length > 0 ? (
          <Entrance index={3} style={{ gap: 18 }}>
            <ReplyQuestion match={match} />
            {coming.map(({ teamId }) => (
              <WhosComingPanel key={teamId} match={match} teamId={teamId} />
            ))}
          </Entrance>
        ) : null}

        <Entrance index={4}>
          {lineupsQuery.isError ? (
            <Panel title="Lineups">
              <ScreenState state="error" onRetry={() => void lineupsQuery.refetch()} />
            </Panel>
          ) : (
            <LineupsPanel
              home={{ team: match.homeTeam, snapshot: lineupsQuery.data?.homeTeam.current ?? null }}
              away={{ team: match.awayTeam, snapshot: lineupsQuery.data?.awayTeam.current ?? null }}
              {...(canChangeLineup ? { onChange: () => setLineupOpen(true) } : {})}
            />
          )}
        </Entrance>

        <Entrance index={5}>
          <MatchBookingPanel
            match={match}
            now={now}
            onDirections={openDirections}
            {...(match.viewerActions.canCancel ? { onCancel: () => setConfirmCancel(true) } : {})}
            cancelling={cancelBooking.isPending}
            cancelError={cancelBooking.isError ? errorText(cancelBooking.error) : undefined}
          />
        </Entrance>

        <Entrance index={6}>
          <Panel title="Timeline">
            <MatchTimeline steps={steps} />
          </Panel>
        </Entrance>
      </ScrollView>

      <Dock>
        {dock.lime === "lineup" ? (
          <Button variant="lime" label="Set lineup" icon={ClipboardList} onPress={() => setLineupOpen(true)} />
        ) : dock.lime === "score" ? (
          <Button variant="lime" label="Submit the score" icon={PenLine} onPress={() => navigation.navigate("SubmitScore", { matchId })} />
        ) : null}
        {dock.outline === "dispute" ? (
          <Button variant="outline" label="Dispute" icon={Flag} onPress={() => navigation.navigate("DisputeScore", { matchId })} />
        ) : dock.outline === "directions" ? (
          <Button variant="outline" label="Directions" icon={Navigation} accessibilityLabel={`Directions to ${match.pitch.name}`} onPress={openDirections} />
        ) : dock.outline === "challenge" && challengeId ? (
          <Button
            variant="outline"
            label="Open the challenge"
            icon={Swords}
            onPress={() => navigation.navigate("ChallengeDetail", { challengeId })}
          />
        ) : null}
      </Dock>

      {viewerIsCaptain ? (
        <MatchLineupEditor
          match={match}
          open={lineupOpen}
          onClose={() => setLineupOpen(false)}
          captainTeamId={captainTeamId}
          captainTeamName={captainTeamName}
        />
      ) : null}

      {replaying && divisionLine?.replay ? (
        <PromotionStage promotion={divisionLine.replay} onClose={() => setReplaying(false)} />
      ) : null}

      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title="Cancel the Booking?"
        description="The match is called off for both Teams."
        confirmLabel="Cancel the Booking"
        onConfirm={() => cancelBooking.mutate()}
      />
    </View>
  );
}
