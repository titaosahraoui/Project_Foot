import { StatusBadge, TeamPair } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import type { MatchSummary } from "@footconnect/shared";
import { View } from "react-native";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { formatWhenRange } from "../../lib/time-words";
import { SectionTitle } from "./SectionTitle";

/**
 * The next scheduled match: when, who, where, and the two things to do before it.
 * With no match, an empty card, which holds "Find an opponent" when Home passes it.
 */
function NextMatchCard({
  match,
  now,
  onSetLineup,
  onDirections,
  onFindOpponent,
}: {
  match: MatchSummary | undefined;
  now: Date;
  onSetLineup: (match: MatchSummary) => void;
  onDirections: (match: MatchSummary) => void;
  onFindOpponent?: () => void;
}) {
  if (!match) {
    return (
      <View className="gap-3">
        <SectionTitle>Next match</SectionTitle>
        <Card className="py-4">
          <CardContent className="gap-3 px-4">
            <Text className="text-text-secondary text-base">No match booked yet.</Text>
            {onFindOpponent ? (
              <Button variant="outline" className="h-auto min-h-11 w-full" onPress={onFindOpponent}>
                <Text>Find an opponent</Text>
              </Button>
            ) : null}
          </CardContent>
        </Card>
      </View>
    );
  }
  const place = [match.pitch.name, match.pitch.address].filter(Boolean).join(" · ");
  const format = FORMAT_LABEL[match.format] ?? match.format;
  return (
    <View className="gap-3">
      <SectionTitle>Next match</SectionTitle>
      <Card className="py-4">
        <CardContent className="gap-3 px-4">
          <Text className="font-sans-semibold text-foreground text-base tabular-nums">
            {formatWhenRange(match.startAt, match.endAt, now)}
          </Text>
          <TeamPair home={{ name: match.homeTeam.name }} away={{ name: match.awayTeam.name }} />
          <View className="gap-1">
            <Text className="text-text-secondary text-sm">{place}</Text>
            <Text className="text-text-secondary text-sm">{format}</Text>
          </View>
          <StatusBadge kind="confirmed" />
          <View className="flex-row gap-3">
            <Button variant="outline" className="h-auto min-h-11 flex-1" onPress={() => onSetLineup(match)}>
              <Text>Set lineup</Text>
            </Button>
            <Button variant="outline" className="h-auto min-h-11 flex-1" onPress={() => onDirections(match)}>
              <Text>Directions</Text>
            </Button>
          </View>
        </CardContent>
      </Card>
    </View>
  );
}

export { NextMatchCard };
