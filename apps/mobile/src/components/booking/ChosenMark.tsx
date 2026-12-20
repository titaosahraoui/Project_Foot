import { Icon } from "@/components/ui/icon";
import { colors } from "@footconnect/ui";
import { Check } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { FONT } from "../../theme/font-names";

/**
 * A choice in the Booking flow: a check and the word "Chosen", never lime (lime is the docked
 * button). `onWhite` is for a tile that turns white when chosen. Hidden from screen readers: the
 * tile says "chosen" in its own label.
 */
function ChosenMark({ onWhite = false }: { onWhite?: boolean }) {
  const tint = onWhite ? colors.bgBase : colors.textPrimary;
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <Icon as={Check} aria-hidden color={tint} size={14} />
      <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 12, color: tint }}>Chosen</Text>
    </View>
  );
}

export { ChosenMark };
