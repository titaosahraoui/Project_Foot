import { StatusBadge } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import type { MatchDetail } from "@footconnect/shared";
import { View } from "react-native";
import type { MatchPageView } from "../../lib/match-page";
import { matchTermsWords } from "../../lib/match-page";
import { formatWhenRange } from "../../lib/time-words";

/**
 * The top of the match page, in reading order: the status, both Teams, the time with its day,
 * the Pitch with its address and Directions, then the Game Option, price and payment.
 */
function MatchHeader({
  match,
  status,
  now,
  onDirections,
}: {
  match: MatchDetail;
  status: MatchPageView["status"];
  now: Date;
  onDirections: () => void;
}) {
  const place = [match.pitch.name, match.pitch.address].filter(Boolean).join(" · ");
  return (
    <View className="gap-3">
      <View className="flex-row">
        <StatusBadge kind={status.kind} label={status.label} />
      </View>
      <Text accessibilityRole="header" className="font-sans-semibold text-foreground text-xl">
        {match.homeTeam.name} v {match.awayTeam.name}
      </Text>
      <Text className="font-sans-medium text-foreground text-base tabular-nums">
        {formatWhenRange(match.startAt, match.endAt, now)}
      </Text>
      <View className="flex-row items-center gap-3">
        <Text className="text-text-secondary flex-1 text-base">{place}</Text>
        <Button
          variant="outline"
          className="h-auto min-h-11"
          accessibilityLabel={`Directions to ${match.pitch.name}`}
          onPress={onDirections}
        >
          <Text>Directions</Text>
        </Button>
      </View>
      <Text className="text-text-secondary text-sm tabular-nums">{matchTermsWords(match)}</Text>
    </View>
  );
}

export { MatchHeader };
