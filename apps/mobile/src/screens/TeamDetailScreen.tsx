import { ConfirmDialog, ListRow, ScreenState } from "@/components/screen";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import type { MatchSummary } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useNavigation } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive } from "lucide-react-native";
import * as React from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SectionTitle } from "../components/home";
import { LineupEditor, PlayerAvatar, TeamDetailSkeleton } from "../components/team";
import { CaptainActions } from "../components/team/CaptainActions";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { appearancesWords } from "../lib/lineup-words";
import { nextScheduledMatch } from "../lib/next-match";
import { queryKeys } from "../lib/query-keys";
import { getRatingDisplay } from "../lib/rating-display";
import { isCaptainMember, summarizeTeamDetail } from "../lib/team-summary";
import { ratingChangeSentence, recordWords, reliabilityWords } from "../lib/team-words";
import { formatDay, formatWhenRange } from "../lib/time-words";

type Tab = "roster" | "lineup" | "history";

/** The Team page: its standing, its next match, then the roster, the lineup and its Elo history. */
export function TeamDetailScreen({ route }: { route: { params: { teamId: string } } }) {
  const { teamId } = route.params;
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = React.useState<Tab>("roster");
  const [askLeave, setAskLeave] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);

  const teamQuery = useQuery({ queryKey: queryKeys.team(teamId), queryFn: () => api.getTeam(teamId) });
  const team = teamQuery.data;
  const isMember = Boolean(team?.members.some((m) => m.userId === user?.id));

  const matchesQuery = useQuery({
    queryKey: queryKeys.myMatches("upcoming", { pageSize: 10 }),
    queryFn: () => api.getMyMatches({ page: 1, pageSize: 10, state: "upcoming" }),
    enabled: isMember,
  });
  const historyQuery = useQuery({
    queryKey: queryKeys.teamRatingHistory(teamId, { pageSize: 20 }),
    queryFn: () => api.getTeamRatingHistory(teamId, { page: 1, pageSize: 20 }),
    enabled: tab === "history",
  });

  React.useLayoutEffect(() => {
    if (team?.name) navigation.setOptions({ title: team.name });
  }, [navigation, team?.name]);

  const leave = useMutation({
    mutationFn: () => api.leaveTeam(teamId, user!.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.myTeams });
      navigation.goBack();
    },
  });

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([teamQuery.refetch(), isMember ? matchesQuery.refetch() : null, tab === "history" ? historyQuery.refetch() : null]);
    } finally {
      setRefreshing(false);
    }
  };

  if (teamQuery.isPending) {
    return (
      <View className="bg-transparent flex-1 px-4 py-4">
        <ScreenState state="loading" skeleton={<TeamDetailSkeleton />} />
      </View>
    );
  }
  if (teamQuery.isError || !team) {
    return (
      <View className="bg-transparent flex-1 px-4 py-4">
        <ScreenState state="error" onRetry={() => void teamQuery.refetch()} />
      </View>
    );
  }

  const now = new Date();
  const summary = summarizeTeamDetail(team, user?.id);
  const rating = getRatingDisplay(team.competitive);
  const trust = reliabilityWords(team.reliability);
  const record = recordWords(team.competitive);
  const nextMatch: MatchSummary | undefined = nextScheduledMatch(
    (matchesQuery.data?.items ?? []).filter((m) => m.homeTeamId === teamId || m.awayTeamId === teamId),
  );
  // A Captain can't leave a Team that still has other Players: the Captaincy goes first.
  const canLeave = isMember && !(summary.viewerIsCaptain && team.members.length > 1);

  const openMatch = (match: MatchSummary) =>
    navigation.navigate("Play", { screen: "MatchDetail", params: { matchId: match.id }, initial: false });

  return (
    <ScrollView
      className="bg-transparent flex-1"
      contentContainerClassName="gap-6 px-4 pb-10 pt-4"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />
      }
    >
      {summary.isArchived ? (
        <Alert icon={Archive}>
          <AlertTitle>Archived</AlertTitle>
          <AlertDescription>This Team can't publish availability or receive challenges.</AlertDescription>
        </Alert>
      ) : null}

      <Card className="py-4">
        <CardContent className="gap-3 px-4">
          <View className="gap-1">
            <Text className="font-sans-bold text-foreground text-2xl tabular-nums">
              {rating.isRated ? `${rating.label} Elo` : "Unranked"}
            </Text>
            <Text className="text-text-secondary text-sm">
              {rating.isRated ? summary.playersLabel : "No verified match yet"}
            </Text>
          </View>
          <View className="gap-1">
            <Text className="font-sans-medium text-foreground text-base">{trust.headline}</Text>
            <Text className="text-text-secondary text-sm tabular-nums">{trust.detail}</Text>
          </View>
          <Text accessibilityLabel={record.label} className="text-foreground text-base tabular-nums">
            {record.text}
          </Text>
        </CardContent>
      </Card>

      {isMember ? (
        <View className="gap-2">
          <SectionTitle>Next match</SectionTitle>
          {nextMatch ? (
            <ListRow
              title={`${nextMatch.homeTeam.name} v ${nextMatch.awayTeam.name}`}
              meta={[formatWhenRange(nextMatch.startAt, nextMatch.endAt, now), nextMatch.pitch.name]}
              onPress={() => openMatch(nextMatch)}
            />
          ) : (
            <Text className="text-text-secondary text-base">No match booked yet.</Text>
          )}
        </View>
      ) : null}

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList className="h-auto min-h-12 w-full">
          <TabsTrigger value="roster" className="min-h-11 flex-1">
            <Text>Roster</Text>
          </TabsTrigger>
          <TabsTrigger value="lineup" className="min-h-11 flex-1">
            <Text>Lineup</Text>
          </TabsTrigger>
          <TabsTrigger value="history" className="min-h-11 flex-1">
            <Text>Elo history</Text>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {tab === "roster" ? (
        <View className="gap-6">
          <View>
            {summary.members.map((m, i) => {
              const meta = [
                isCaptainMember(m) ? "Captain" : undefined,
                m.primaryPosition ?? undefined,
                appearancesWords(m.verifiedAppearances),
              ].filter((part): part is string => Boolean(part));
              const name = m.userId === user?.id ? `${m.displayName} (you)` : m.displayName;
              return (
                <View key={m.userId}>
                  {i > 0 ? <Separator /> : null}
                  <View
                    accessible
                    accessibilityLabel={[name, ...meta].join(", ")}
                    className="min-h-14 flex-row items-center gap-3 py-3"
                  >
                    <PlayerAvatar name={m.displayName} uri={m.avatarUrl} />
                    <View className="flex-1 gap-0.5">
                      <Text className="font-sans-medium text-foreground text-base">{name}</Text>
                      <Text className="text-muted-foreground text-sm tabular-nums">{meta.join(" · ")}</Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>

          {summary.canManage && user ? (
            <View className="gap-4">
              <SectionTitle>Captain's actions</SectionTitle>
              <CaptainActions team={team} viewerId={user.id} />
            </View>
          ) : null}

          {canLeave ? (
            <View className="gap-3">
              {leave.isError ? (
                <View accessibilityLiveRegion="polite">
                  <Text className="text-destructive text-sm">Couldn't leave the Team. Try again.</Text>
                </View>
              ) : null}
              <Button
                variant="outline"
                className="h-auto min-h-11 w-full"
                disabled={leave.isPending}
                onPress={() => setAskLeave(true)}
              >
                <Text>Leave the Team</Text>
              </Button>
              <ConfirmDialog
                open={askLeave}
                onOpenChange={setAskLeave}
                title={`Leave ${team.name}?`}
                description="A Captain has to invite you again to come back."
                confirmLabel="Leave"
                cancelLabel="Stay"
                onConfirm={() => leave.mutate()}
              />
            </View>
          ) : isMember ? (
            <Text className="text-text-secondary text-sm">Transfer the Captaincy before you leave the Team.</Text>
          ) : null}
        </View>
      ) : null}

      {tab === "lineup" ? (
        <LineupEditor teamId={teamId} members={team.members} isCaptain={summary.canEditLineup} />
      ) : null}

      {tab === "history" ? (
        historyQuery.isPending ? (
          <ScreenState state="loading" />
        ) : historyQuery.isError ? (
          <ScreenState state="error" onRetry={() => void historyQuery.refetch()} />
        ) : historyQuery.data.items.length === 0 ? (
          <ScreenState state="empty" title="No Elo changes yet" message="Elo changes after each verified match." />
        ) : (
          <View>
            {historyQuery.data.items.map((entry, i) => (
              <View key={entry.id}>
                {i > 0 ? <Separator /> : null}
                <ListRow
                  title={ratingChangeSentence(entry)}
                  meta={[formatDay(new Date(entry.createdAt).toISOString(), now), `${entry.ratingAfter} Elo`]}
                />
              </View>
            ))}
          </View>
        )
      ) : null}
    </ScrollView>
  );
}
