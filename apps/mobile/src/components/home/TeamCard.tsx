import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import type { RatingHistoryEntry, TeamCompetitiveSummary, TeamReliabilitySummary } from "@footconnect/shared";
import { View } from "react-native";
import { getRatingDisplay } from "../../lib/rating-display";
import { rankWords, ratingChangeSentence, recordWords, reliabilityWords } from "../../lib/team-words";
import { SectionTitle } from "./SectionTitle";

/** The Team's standing in words: Elo, rank, reliability, record and the last rating change. */
function TeamCard({
  competitive,
  rank,
  reliability,
  latest,
  onLeaderboard,
}: {
  competitive: TeamCompetitiveSummary | undefined;
  rank: number | null;
  reliability: TeamReliabilitySummary | null | undefined;
  latest: RatingHistoryEntry | undefined;
  onLeaderboard: () => void;
}) {
  const rating = getRatingDisplay(competitive);
  const record = recordWords({
    wins: competitive?.wins ?? 0,
    draws: competitive?.draws ?? 0,
    losses: competitive?.losses ?? 0,
  });
  const trust = reliabilityWords(reliability);
  return (
    <View className="gap-3">
      <SectionTitle>Your Team</SectionTitle>
      <Card className="py-4">
        <CardContent className="gap-3 px-4">
          <View className="gap-1">
            <Text className="font-sans-bold text-foreground text-2xl tabular-nums">
              {rating.isRated ? `${rating.label} Elo` : rating.label}
            </Text>
            <Text className="text-text-secondary text-sm">
              {rating.isRated ? rankWords(rank) : "No verified match yet"}
            </Text>
          </View>
          <View className="gap-1">
            <Text className="font-sans-medium text-foreground text-base">{trust.headline}</Text>
            <Text className="text-text-secondary text-sm tabular-nums">{trust.detail}</Text>
          </View>
          <Text accessibilityLabel={record.label} className="text-foreground text-base tabular-nums">
            {record.text}
          </Text>
          {latest ? (
            <Text className="text-text-secondary text-sm tabular-nums">{ratingChangeSentence(latest)}</Text>
          ) : null}
          <Button variant="link" className="h-auto min-h-11 self-start px-0" onPress={onLeaderboard}>
            <Text>Leaderboard</Text>
          </Button>
        </CardContent>
      </Card>
    </View>
  );
}

export { TeamCard };
