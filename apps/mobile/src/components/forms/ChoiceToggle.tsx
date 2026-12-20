import { Segmented } from "@/components/stadium";
import { Platform } from "react-native";
import type { Choice } from "../../lib/matchmaking-forms";

/**
 * One choice from a short list, as the Stadium switch with each segment a radio, so screen readers
 * hear whether it's chosen. The chosen one is white, never lime.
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
    <Segmented
      role="radio"
      labelledBy={nativeID}
      accessibilityLabel={Platform.OS === "ios" ? label : undefined}
      segments={choices}
      value={value}
      onChange={onChange}
    />
  );
}

export { ChoiceToggle };
