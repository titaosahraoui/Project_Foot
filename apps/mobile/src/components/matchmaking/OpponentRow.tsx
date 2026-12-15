import { Text } from "@/components/ui/text";
import type { OpponentRecommendation } from "@footconnect/shared";
import { Pressable, View } from "react-native";
import { describeFit } from "../../lib/fit-words";
import { reliabilityWords } from "../../lib/team-words";

function distanceWords(km: number): string {
  return km < 1 ? "under 1 km away" : `${Math.round(km)} km away`;
}

/**
 * One opponent for a window, and one tap target that opens Send challenge. The fit in words
 * sits under the meta; the trailing word says what the tap does.
 */
function OpponentRow({
  opponent,
  windowMinutes,
  onPress,
}: {
  opponent: OpponentRecommendation;
  windowMinutes: number;
  onPress: () => void;
}) {
  const meta = [
    `${Math.round(opponent.team.elo)} Elo`,
    distanceWords(opponent.distanceKm),
    reliabilityWords(opponent.reliability).headline,
  ];
  const fit = describeFit(opponent.explanation, windowMinutes);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[`Challenge ${opponent.team.name}`, ...meta, fit].join(", ")}
      className="min-h-14 flex-row items-center gap-3 py-3 active:opacity-70"
    >
      <View className="flex-1 gap-1">
        <Text numberOfLines={2} className="font-sans-medium text-foreground text-base">
          {opponent.team.name}
        </Text>
        <Text className="text-muted-foreground text-sm tabular-nums">{meta.join(" · ")}</Text>
        <Text className="text-text-secondary text-sm">{fit}</Text>
      </View>
      <Text className="font-sans-medium text-primary text-sm">Challenge</Text>
    </Pressable>
  );
}

export { OpponentRow };
