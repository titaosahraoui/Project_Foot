import { RadioGroupItem } from "@/components/ui/radio-group";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import type { GameOption } from "@footconnect/shared";
import { Pressable, View } from "react-native";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { formatDzd } from "../../lib/money";
import { formatDuration } from "../../lib/time-words";

/** "5v5 · 60 min · 4,000 DZD". */
function gameOptionWords(option: GameOption): string {
  return [
    FORMAT_LABEL[option.format],
    formatDuration(option.durationMinutes),
    formatDzd(option.price.amountMinor),
  ].join(" · ");
}

/**
 * One Game Option in a RadioGroup. The whole row selects it. A row that is too long for the
 * window is disabled and says why.
 */
function GameOptionRow({
  option,
  selected,
  disabledReason,
  onSelect,
}: {
  option: GameOption;
  selected: boolean;
  disabledReason?: string;
  onSelect: () => void;
}) {
  const disabled = disabledReason !== undefined;
  const words = gameOptionWords(option);
  return (
    <Pressable
      onPress={disabled ? undefined : onSelect}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={[words, disabledReason].filter(Boolean).join(", ")}
      accessibilityState={{ checked: selected, disabled }}
      aria-checked={selected}
      aria-disabled={disabled}
      className={cn(
        "bg-card min-h-14 flex-row items-center gap-3 rounded-xl border px-4 py-3",
        selected ? "border-primary" : "border-border",
        disabled ? "opacity-50" : "active:opacity-70",
      )}
    >
      {/* The row is the one tap target; the radio only shows the state. */}
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        aria-hidden
      >
        <RadioGroupItem
          value={option.id}
          disabled={disabled}
          focusable={false}
          className="size-5"
        />
      </View>
      <View className="flex-1 gap-1">
        <Text className="font-sans-medium text-foreground text-base tabular-nums">
          {words}
        </Text>
        {disabledReason ? (
          <Text className="text-text-secondary text-sm">{disabledReason}</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export { GameOptionRow, gameOptionWords };
