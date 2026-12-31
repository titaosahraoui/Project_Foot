import { ScreenState } from "@/components/screen";
import { Button, Entrance, Panel, Segmented } from "@/components/stadium";
import { Skeleton } from "@/components/stadium/motion";
import type { OpponentRecommendation, TeamAvailability } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useIsFocused } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import { CalendarPlus, History, Trophy } from "lucide-react-native";
import * as React from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { HomeTitle, SectionHeading } from "../components/home";
import { MatchRow } from "../components/match";
import {
  ChallengeRow,
  ChallengesEmpty,
  OpponentStrip,
  useChallengeLists,
  useOpponentCounts,
  WindowBoard,
  WindowRow,
} from "../components/matchmaking";
import { TournamentListRow, TournamentRow, useHosting } from "../components/tournament";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { orderChallenges } from "../lib/challenge-board";
import { bookStepFor, type ChallengeSide } from "../lib/challenge-words";
import { nextScheduledMatches } from "../lib/next-match";
import { queryKeys } from "../lib/query-keys";
import { yourLevelFrom } from "../lib/strength-words";
import { useNow } from "../lib/use-now";
import { activeTeam as pickActiveTeam, teamsCaptainedBy } from "../lib/team-summary";
import { HOSTING_REFUSAL, hostedRow } from "../lib/tournament-hosting";
import { orderWindows } from "../lib/window-list";
import { FONT } from "../theme/font-names";
import type { PlayStackParamList } from "../navigation";

type Props = NativeStackScreenProps<PlayStackParamList, "PlayHome">;

/** Enough challenges to order them here: the API lists them newest first. */
const CHALLENGE_PAGE = 50;
const CHALLENGES_SHOWN = 4;

const cardSkeleton = <Skeleton className="h-40 w-full rounded-xl" />;

/** A section's heading with, at most, one plain link beside it ("See all", "All"). */
function SectionHead({ title, count, link }: { title: string; count?: number; link?: { label: string; hint: string; onPress: () => void } }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
      <View style={{ flexShrink: 1 }}>
        <SectionHeading count={count}>{title}</SectionHeading>
      </View>
      {link ? <Button variant="plain" role="link" label={link.label} accessibilityHint={link.hint} onPress={link.onPress} /> : null}
    </View>
  );
}

/** Rows on one raised panel, edge to edge. */
function RowsPanel({ children }: { children: React.ReactNode }) {
  return <Panel style={{ padding: 0, gap: 0, overflow: "hidden" }}>{children}</Panel>;
}

function PanelText({ children }: { children: string }) {
  return <Text style={{ padding: 16, fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>{children}</Text>;
}

/**
 * Play, the Matchday hub: your open window as a scoreboard with the screen's one lime button,
 * Find an opponent (Captains only), the window's opponents as crest tiles, Challenges (Received
 * and Sent), the next three matches, tournaments with Host a tournament, and Availability. A Player
 * sees no opponents, no count and no Find an opponent: recommendations are Captain-only. Without a
 * Team, tournaments are all there is to see.
 */
export function PlayScreen({ navigation }: Props) {
  const { user } = useAuth();
  const now = useNow();
  const [side, setSide] = React.useState<ChallengeSide>("received");
  const [refreshing, setRefreshing] = React.useState(false);

  const teamsQuery = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const teams = teamsQuery.data ?? [];
  const team = pickActiveTeam(teams, user?.id);
  const captainTeams = teamsCaptainedBy(teams, user?.id);
  const isCaptain = Boolean(team) && captainTeams.includes(team!);

  const windowsQuery = useQuery({ queryKey: queryKeys.myAvailability, queryFn: () => api.getMyAvailability() });
  const { open, past } = orderWindows(windowsQuery.data ?? [], now);
  // The active Team's next open window, as Home picks it.
  const window = open.find((w) => w.teamId === team?.id);
  const counts = useOpponentCounts(open, captainTeams.length > 0);

  const opponentsQuery = useQuery({
    queryKey: queryKeys.recommendations(window?.id ?? "", { page: 1, pageSize: 10 }),
    queryFn: () => api.getRecommendations(window!.id, { page: 1, pageSize: 10 }),
    enabled: isCaptain && Boolean(window),
  });
  const yourLevel = yourLevelFrom(opponentsQuery.data?.yourStrength, team);
  const queueQuery = useQuery({ queryKey: queryKeys.actionQueue, queryFn: () => api.getViewerActionQueue() });
  // The challenges of the Team in the top bar.
  const lists = useChallengeLists({ teamId: team?.id, pageSize: CHALLENGE_PAGE });
  // Home's request, so the two screens share one cache entry.
  const matchesQuery = useQuery({
    queryKey: queryKeys.myMatches("upcoming", { pageSize: 10 }),
    queryFn: () => api.getMyMatches({ page: 1, pageSize: 10, state: "upcoming" }),
  });
  const hostingQuery = useHosting();
  const tournamentsQuery = useQuery({
    queryKey: queryKeys.tournaments({ cities: user?.cities ?? [], teamIds: teams.map((t) => t.id) }),
    queryFn: () => api.listPlayerTournaments(),
    enabled: teamsQuery.isSuccess,
    // Read again on the way back to Play: a proposal may have become a tournament meanwhile.
    subscribed: useIsFocused(),
    // Or while Play is open, when the Host confirms on another phone.
    refetchInterval: hostingQuery.data?.current ? 15_000 : false,
  });

  // The top bar: the Team's mark, "Play", and the Team's name with "Captain".
  const titleKey = `${team?.id}|${team?.name}|${isCaptain}`;
  React.useLayoutEffect(() => {
    navigation.setOptions({
      title: "Play",
      headerTitle: team
        ? () => <HomeTitle team={team} title="Play" details={[team.name, ...(isCaptain ? ["Captain"] : [])]} />
        : undefined,
    });
    // titleKey stands for the Team and the viewer's part in it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigation, titleKey]);

  const refresh = async () => {
    setRefreshing(true);
    try {
      const queries = [teamsQuery, windowsQuery, opponentsQuery, queueQuery, lists.received, lists.sent, matchesQuery, tournamentsQuery, hostingQuery];
      await Promise.all(queries.filter((q) => !q.isPending || q.isError).map((q) => q.refetch()));
    } finally {
      setRefreshing(false);
    }
  };

  const openWindow = (w: TeamAvailability) =>
    navigation.navigate("RecommendedOpponents", { availabilityId: w.id, teamId: w.teamId, availability: w });
  const newWindow = () => navigation.navigate("LookingForMatchEditor", { teamId: team?.id });
  const openOpponent = (o: OpponentRecommendation) => {
    if (window) navigation.navigate("TeamCard", { recommendation: o, window, yourLevel });
  };

  if (teamsQuery.isPending) {
    return (
      <View style={{ flex: 1, padding: 16 }}>
        <ScreenState state="loading" skeleton={cardSkeleton} />
      </View>
    );
  }
  if (teamsQuery.isError) {
    return (
      <View style={{ flex: 1, padding: 16 }}>
        <ScreenState state="error" onRetry={() => void teamsQuery.refetch()} />
      </View>
    );
  }

  const tournaments = (() => {
    if (tournamentsQuery.isPending) return <View style={{ padding: 16 }}><ScreenState state="loading" /></View>;
    // A refresh that fails keeps the list it had.
    if (!tournamentsQuery.data) return <View style={{ padding: 16 }}><ScreenState state="error" onRetry={() => void tournamentsQuery.refetch()} /></View>;
    const { yours, inYourCities } = tournamentsQuery.data;
    const listed = [...yours, ...inYourCities];
    // The list has the one you host once it's open. Until then it's a proposal, and comes first.
    const hosted = hostingQuery.data?.current;
    const status = hosted && hostedRow(hosted, now);
    const ownRow = hosted && status ? { ...hosted, status } : null;
    if (listed.length === 0 && !ownRow) return <PanelText>No tournament in your cities. One appears here when its Host opens entries.</PanelText>;
    return (
      <>
        {ownRow ? (
          <TournamentListRow
            name={ownRow.name}
            terms={[ownRow.status.detail]}
            status={ownRow.status}
            hint="Opens your proposal"
            first
            onPress={() => navigation.navigate("TournamentProposal", { proposalId: ownRow.id })}
          />
        ) : null}
        {listed.map((t, i) => (
          <TournamentRow
            key={t.id}
            tournament={t}
            viewerId={user?.id}
            now={now}
            first={i === 0 && !ownRow}
            onPress={() => navigation.navigate("Tournament", { tournamentId: t.id })}
          />
        ))}
      </>
    );
  })();
  const refusal = hostingQuery.data?.refusal;
  const tournamentsSection = (
    <>
      <SectionHead title="Tournaments" />
      <RowsPanel>{tournaments}</RowsPanel>
      {refusal === null ? (
        <Button variant="outline" label="Host a tournament" icon={Trophy} onPress={() => navigation.navigate("HostTournament")} />
      ) : refusal ? (
        <Text style={{ fontFamily: FONT.sans, fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>{HOSTING_REFUSAL[refusal]}</Text>
      ) : hostingQuery.isError ? (
        <ScreenState state="error" message="Couldn't check whether you can host a tournament." onRetry={() => void hostingQuery.refetch()} />
      ) : null}
    </>
  );
  const refreshControl = <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />;

  if (!team) {
    return (
      <ScrollView className="bg-transparent flex-1" contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 26 }} refreshControl={refreshControl}>
        <View style={{ gap: 14 }}>
          <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 40, textTransform: "uppercase", color: colors.textPrimary }}>
            No Team yet
          </Text>
          <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
            Play starts with a Team: publish when you want to play, then challenge an opponent.
          </Text>
          <Button variant="lime" label="Create a Team" onPress={() => navigation.navigate("CreateTeam")} />
        </View>
        <View style={{ gap: 10 }}>
          {tournamentsSection}
        </View>
      </ScrollView>
    );
  }

  const current = side === "received" ? lists.received : lists.sent;
  const challenges = (() => {
    if (current.isPending) return <View style={{ padding: 16 }}><ScreenState state="loading" /></View>;
    if (current.isError) return <View style={{ padding: 16 }}><ScreenState state="error" onRetry={() => void current.refetch()} /></View>;
    const ordered = orderChallenges(current.data.items, now).slice(0, CHALLENGES_SHOWN);
    if (ordered.length === 0) return <View style={{ padding: 16 }}><ChallengesEmpty side={side} /></View>;
    return ordered.map((c, i) => (
      <ChallengeRow
        key={c.id}
        challenge={c}
        side={side}
        now={now}
        first={i === 0}
        book={bookStepFor(queueQuery.data?.items, c.id)}
        onPress={() => navigation.navigate("ChallengeDetail", { challengeId: c.id })}
      />
    ));
  })();

  const matches = (() => {
    if (matchesQuery.isPending) return <View style={{ padding: 16 }}><ScreenState state="loading" /></View>;
    if (matchesQuery.isError) return <View style={{ padding: 16 }}><ScreenState state="error" onRetry={() => void matchesQuery.refetch()} /></View>;
    const next = nextScheduledMatches(matchesQuery.data.items, 3);
    if (next.length === 0) return <PanelText>No match scheduled. A match appears here once the Pitch Owner confirms its Booking.</PanelText>;
    return next.map((m, i) => (
      <MatchRow key={m.id} match={m} now={now} first={i === 0} onPress={() => navigation.navigate("MatchDetail", { matchId: m.id })} />
    ));
  })();

  return (
    <ScrollView
      className="bg-transparent flex-1"
      contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 26 }}
      refreshControl={refreshControl}
    >
      <Entrance index={0}>
        {windowsQuery.isPending ? (
          <ScreenState state="loading" skeleton={cardSkeleton} />
        ) : windowsQuery.isError ? (
          <ScreenState state="error" onRetry={() => void windowsQuery.refetch()} />
        ) : (
          <WindowBoard
            window={window}
            now={now}
            isCaptain={isCaptain}
            opponentCount={isCaptain ? opponentsQuery.data?.total : undefined}
            onOpen={openWindow}
            onFind={newWindow}
          />
        )}
      </Entrance>

      {isCaptain && window ? (
        <Entrance index={1} style={{ gap: 10 }}>
          <SectionHead
            title="Opponents"
            count={opponentsQuery.data?.total}
            link={{ label: "See all", hint: "Opens every opponent for your window", onPress: () => openWindow(window) }}
          />
          {opponentsQuery.isPending ? (
            <ScreenState state="loading" />
          ) : opponentsQuery.isError ? (
            <ScreenState state="error" onRetry={() => void opponentsQuery.refetch()} />
          ) : opponentsQuery.data.items.length === 0 ? (
            <RowsPanel>
              <PanelText>No opponents for this window yet. New ones appear as Teams publish windows.</PanelText>
            </RowsPanel>
          ) : (
            <OpponentStrip opponents={opponentsQuery.data.items} yourLevel={yourLevel} onOpen={openOpponent} />
          )}
        </Entrance>
      ) : null}

      <Entrance index={2} style={{ gap: 10 }}>
        <SectionHead
          title="Challenges"
          link={{ label: "All", hint: "Opens every challenge", onPress: () => navigation.navigate("Challenges", { tab: side, teamId: team.id }) }}
        />
        <Segmented
          segments={[
            { value: "received", label: "Received", count: lists.received.data?.total },
            { value: "sent", label: "Sent", count: lists.sent.data?.total },
          ]}
          value={side}
          onChange={setSide}
        />
        <RowsPanel>{challenges}</RowsPanel>
      </Entrance>

      <Entrance index={3} style={{ gap: 10 }}>
        <SectionHead
          title="Matches"
          link={{ label: "All", hint: "Opens every match", onPress: () => navigation.navigate("UpcomingMatches") }}
        />
        <RowsPanel>{matches}</RowsPanel>
      </Entrance>

      <Entrance index={4} style={{ gap: 10 }}>
        {tournamentsSection}
      </Entrance>

      <Entrance index={5} style={{ gap: 10 }}>
        <SectionHead title="Availability" count={windowsQuery.isSuccess ? open.length : undefined} />
        <RowsPanel>
          {open.length === 0 ? (
            <PanelText>{isCaptain ? "No open window. Publish one to get opponents." : "No open window. Your Captain publishes the Team's windows."}</PanelText>
          ) : (
            open.map((w, i) => (
              <WindowRow
                key={w.id}
                window={w}
                now={now}
                first={i === 0}
                opponentCount={counts.get(w.id)}
                onPress={captainTeams.some((t) => t.id === w.teamId) ? () => openWindow(w) : undefined}
              />
            ))
          )}
        </RowsPanel>
        <View style={{ flexDirection: "row", gap: 10 }}>
          {captainTeams.length > 0 ? (
            <Button variant="outline" label="New window" icon={CalendarPlus} onPress={newWindow} style={{ flex: 1 }} />
          ) : null}
          <Button
            variant="outline"
            label={past.length > 0 ? `Past windows, ${past.length}` : "Past windows"}
            icon={History}
            onPress={() => navigation.navigate("LookingForMatchList")}
            style={{ flex: 1 }}
          />
        </View>
      </Entrance>
    </ScrollView>
  );
}
