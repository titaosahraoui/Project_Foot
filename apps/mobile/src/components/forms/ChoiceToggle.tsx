import { Platform } from "react-native";
import { Text } from "@/components/ui/text";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Choice } from "../../lib/matchmaking-forms";

/**
 * One choice from a short list, as a row of toggles. Each item is a radio, so screen readers
 * hear whether it's chosen (on web, the primitive would otherwise call it a button).
 */
function ChoiceToggle({
  nativeID,
  label,
  choices,
  value,
  onChange,
}: {
  nativeID: string;
  label: string;
  choices: readonly Choice[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      value={value}
      onValueChange={(next) => next && onChange(next)}
      aria-labelledby={nativeID}
      accessibilityLabel={Platform.OS === "ios" ? label : undefined}
      className="w-full"
    >
      {choices.map((c, i) => (
        <ToggleGroupItem
          key={c.value}
          value={c.value}
          role="radio"
          aria-label={c.label}
          isFirst={i === 0}
          isLast={i === choices.length - 1}
          className="h-11 flex-1"
        >
          <Text>{c.label}</Text>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export { ChoiceToggle };
