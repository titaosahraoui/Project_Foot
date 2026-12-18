import { Progress } from "@/components/ui/progress";
import { Text } from "@/components/ui/text";
import { View } from "react-native";

/**
 * "Step 2 of 3" over a bar in three parts, one per step. Steps keep their numbers, so a skipped Game Option
 * step goes from 1 to 3.
 */
function StepHeader({ step, total = 3 }: { step: number; total?: number }) {
  const label = `Step ${step} of ${total}`;
  return (
    <View className="gap-2" accessible accessibilityLabel={label}>
      <Text className="text-text-secondary font-sans-medium text-sm tabular-nums">{label}</Text>
      <View className="flex-row gap-1" aria-hidden>
        {Array.from({ length: total }, (_, i) => (
          <Progress
            key={i}
            value={i < step ? 100 : 0}
            className="bg-muted h-1.5 flex-1"
            indicatorClassName="bg-primary"
          />
        ))}
      </View>
    </View>
  );
}

export { StepHeader };
