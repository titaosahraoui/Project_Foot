import { ScreenState } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import * as React from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { ChallengeRow, ChallengeTabs } from "../components/matchmaking";
import { api } from "../lib/api";
import { bookStepFor, type ChallengeSide } from "../lib/challenge-words";
import { queryKeys } from "../lib/query-keys";
import { useChallengeLists } from "../lib/use-challenge-lists";
import type { PlayStackParamList } from "../navigation";

type Props = NativeStackScreenProps<PlayStackParamList, "Challenges">;

const PAGE_SIZE = 10;

/** Challenges: Received and Sent as tabs with their counts, newest first, ten to a page. */
export function ChallengesScreen({ route, navigation }: Props) {
  const teamId = route.params?.teamId;
  const [tab, setTab] = React.useState<ChallengeSide>(route.params?.tab ?? "received");
  const [page, setPage] = React.useState({ received: 1, sent: 1 });
  const [refreshing, setRefreshing] = React.useState(false);
  const now = new Date();

  const lists = useChallengeLists({ teamId, page, pageSize: PAGE_SIZE });
  const queueQuery = useQuery({ queryKey: queryKeys.actionQueue, queryFn: () => api.getViewerActionQueue() });
  const current = tab === "received" ? lists.received : lists.sent;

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
    if (items.length === 0) {
      return (
        <Text className="text-muted-foreground py-3 text-base">
          {tab === "received" ? "No challenge received yet." : "No challenge sent yet."}
        </Text>
      );
    }
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const p = page[tab];
    const go = (next: number) => setPage((old) => ({ ...old, [tab]: next }));
    return (
      <View>
        {items.map((c) => (
          <View key={c.id}>
            <ChallengeRow
              challenge={c}
              side={tab}
              now={now}
              book={bookStepFor(queueQuery.data?.items, c.id)}
              onPress={() => navigation.navigate("ChallengeDetail", { challengeId: c.id })}
            />
            <Separator />
          </View>
        ))}
        {pages > 1 ? (
          <View className="flex-row items-center gap-3 pt-3">
            <Button variant="outline" className="h-auto min-h-11 flex-1" disabled={p <= 1} onPress={() => go(p - 1)}>
              <Text>Previous</Text>
            </Button>
            <Text className="text-muted-foreground text-sm tabular-nums">
              {p} of {pages}
            </Text>
            <Button variant="outline" className="h-auto min-h-11 flex-1" disabled={p >= pages} onPress={() => go(p + 1)}>
              <Text>Next</Text>
            </Button>
          </View>
        ) : null}
      </View>
    );
  })();

  return (
    <ScrollView
      className="bg-background flex-1"
      contentContainerClassName="gap-4 px-4 pb-10 pt-4"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />
      }
    >
      <ChallengeTabs
        value={tab}
        onChange={setTab}
        received={lists.received.data?.total}
        sent={lists.sent.data?.total}
      />
      {body}
    </ScrollView>
  );
}
