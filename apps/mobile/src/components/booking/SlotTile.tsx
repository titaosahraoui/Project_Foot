import { PressBounce } from "@/components/stadium";
import type { AvailableSlot } from "@footconnect/shared";
import { colors, stadium } from "@footconnect/ui";
import * as React from "react";
import { Text } from "react-native";
import { slotTile } from "../../lib/booking-flow";
import { FONT } from "../../theme/font-names";
import { ChosenMark } from "./ChosenMark";

/**
 * A Slot on step 3: its Algiers kick-off big. The chosen tile turns white and says "Chosen".
 * VoiceOver reads its day and range, and "chosen".
 */
function SlotTile({ slot, now, chosen, onPress }: { slot: AvailableSlot; now: Date; chosen: boolean; onPress: () => void }) {
  const { time, label } = slotTile(slot, now, chosen);
  return (
    <PressBounce
      role="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: chosen }}
      aria-checked={chosen}
      onPress={onPress}
      style={{
        flex: 1,
        minHeight: 72,
        borderRadius: 16,
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
        paddingVertical: 8,
        backgroundColor: chosen ? colors.textPrimary : stadium.fillSoft,
        borderWidth: 1,
        borderColor: chosen ? colors.textPrimary : colors.borderDefault,
      }}
    >
      <Text
        style={{
          fontFamily: FONT.heading,
          fontSize: 28,
          lineHeight: 30,
          color: chosen ? colors.bgBase : colors.textPrimary,
          fontVariant: ["tabular-nums"],
        }}
      >
        {time}
      </Text>
      {chosen ? <ChosenMark onWhite /> : null}
    </PressBounce>
  );
}

export { SlotTile };
