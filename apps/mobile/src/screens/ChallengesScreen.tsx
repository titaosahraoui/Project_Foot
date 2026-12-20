import { ScreenState } from "@/components/screen";
import { Panel, Segmented } from "@/components/stadium";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import * as React from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { ChallengeRow, ChallengesEmpty, useChallengeLists } from "../components/matchmaking";
import { api } from "../lib/api";
import { orderChallenges } from "../lib/challenge-board";
import { bookStepFor, type ChallengeSide } from "../lib/challenge-words";
import { queryKeys } from "../lib/query-keys";
import { useNow } from "../lib/use-now";
import { FONT } from "../theme/font-names";
import type { PlayStackParamList } from "../navigation";

type Props = NativeStackScreenProps<PlayStackParamList, "Challenges">;

/** The most the API lists at once; the list is ordered here, so it loads them together. */
const PAGE_SIZE = 100;

/**
 * Challenges: Received and Sent behind a switch with their counts. Each list is in Play's order:
 * waiting for an answer, then upcoming accepted challenges by kick-off, then earlier ones.
 */
export function ChallengesScreen({ route, navigation }: Props) {
  const teamId = route.params?.teamId;
  const [side, setSide] = React.useState<ChallengeSide>(route.params?.tab ?? "received");
  const [refreshing, setRefreshing] = React.useState(false);
  const now = useNow();

  const lists = useChallengeLists({ teamId, pageSize: PAGE_SIZE });
  const queueQuery = useQuery({ queryKey: queryKeys.actionQueue, queryFn: () => api.getViewerActionQueue() });
  const current = side === "received" ? lists.received : lists.sent;

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([lists.received.refetch(), lists.sent.refetch(), queueQuery.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  const body = (() => {
    if (current.isPending) return <ScreenState state="loading" />;
    if (current.isError) return <ScreenState state="error" onRetry={() => void current.refetch()} />;
    const { items, total } = current.data;
    if (items.length === 0) return <ChallengesEmpty side={side} />;
    return (
      <View style={{ gap: 10 }}>
        <Panel style={{ padding: 0, gap: 0, overflow: "hidden" }}>
          {orderChallenges(items, now).map((c, i) => (
            <ChallengeRow
              key={c.id}
              challenge={c}
              side={side}
              now={now}
              first={i === 0}
              book={bookStepFor(queueQuery.data?.items, c.id)}
              onPress={() => navigation.navigate("ChallengeDetail", { challengeId: c.id })}
            />
          ))}
        </Panel>
        {total > items.length ? (
          <Text style={{ fontFamily: FONT.sans, fontSize: 13, color: colors.textMuted, textAlign: "center" }}>
            {`The latest ${items.length} of ${total} challenges.`}
          </Text>
        ) : null}
      </View>
    );
  })();

  return (
    <ScrollView
      className="bg-transparent flex-1"
      contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 14 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />}
    >
      <Segmented
        segments={[
          { value: "received", label: "Received", count: lists.received.data?.total },
          { value: "sent", label: "Sent", count: lists.sent.data?.total },
        ]}
        value={side}
        onChange={setSide}
      />
      {body}
    </ScrollView>
  );
}
