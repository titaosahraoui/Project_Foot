import { Pager, ScreenState } from "@/components/screen";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import * as React from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { ChallengeRow, ChallengesEmpty, ChallengeTabs, useChallengeLists } from "../components/matchmaking";
import { api } from "../lib/api";
import { bookStepFor, type ChallengeSide } from "../lib/challenge-words";
import { queryKeys } from "../lib/query-keys";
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
      return <ChallengesEmpty side={tab} />;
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
        <Pager page={p} pages={pages} onChange={go} />
      </View>
    );
  })();

  return (
    <ScrollView
      className="bg-transparent flex-1"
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
