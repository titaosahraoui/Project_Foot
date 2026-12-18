import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { Minus, Plus } from "lucide-react-native";
import { View } from "react-native";

const MIN = 0;
const MAX = 99;

/**
 * One Team's goals, from 0 to 99. Screen readers treat it as one adjustable control named
 * "{team} score", swiping up and down to change it; the two buttons are for touch.
 */
function ScoreStepper({
  team,
  value,
  onChange,
}: {
  team: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const set = (next: number) => onChange(Math.min(MAX, Math.max(MIN, next)));
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`${team} score`}
      accessibilityValue={{ min: MIN, max: MAX, now: value, text: String(value) }}
      aria-valuemin={MIN}
      aria-valuemax={MAX}
      aria-valuenow={value}
      aria-valuetext={String(value)}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) =>
        set(e.nativeEvent.actionName === "increment" ? value + 1 : value - 1)
      }
      className="gap-2"
    >
      <Text className="font-sans-medium text-foreground text-base">{team}</Text>
      <View className="flex-row items-center justify-between gap-4">
        <Button
          variant="outline"
          size="icon"
          className="size-12"
          accessibilityLabel="Decrease"
          importantForAccessibility="no"
          disabled={value <= MIN}
          onPress={() => set(value - 1)}
        >
          <Icon as={Minus} aria-hidden className="text-foreground size-5" />
        </Button>
        <Text className="font-sans-semibold text-foreground text-4xl tabular-nums">{value}</Text>
        <Button
          variant="outline"
          size="icon"
          className="size-12"
          accessibilityLabel="Increase"
          importantForAccessibility="no"
          disabled={value >= MAX}
          onPress={() => set(value + 1)}
        >
          <Icon as={Plus} aria-hidden className="text-foreground size-5" />
        </Button>
      </View>
    </View>
  );
}

export { ScoreStepper };
