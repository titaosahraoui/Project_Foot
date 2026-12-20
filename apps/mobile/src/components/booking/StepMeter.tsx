import { colors, stadium } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import { bookingStepMeter, type BookingStep } from "../../lib/booking-flow";
import { FONT } from "../../theme/font-names";

const BAR = { done: colors.textSecondary, current: colors.textPrimary, todo: stadium.fillTrack } as const;
const WORD = { done: colors.textSecondary, current: colors.textPrimary, todo: colors.textMuted } as const;

/**
 * Three segments, with "1. Pitch · 2. Game Option · 3. Slot" under them carrying the state: the
 * step you're on is white and bold, the ones behind are chosen, the ones ahead are dim. Never
 * lime. It reads as one item: "Step 2 of 3: Pitch, chosen. Game Option, now. Slot, next."
 */
function StepMeter({ step }: { step: BookingStep }) {
  const meter = bookingStepMeter(step);
  return (
    <View accessible accessibilityLabel={meter.label} style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {meter.segments.map((s) => (
          <View key={s.number} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: BAR[s.state] }} />
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {meter.segments.map((s) => (
          <Text
            key={s.number}
            style={{
              flex: 1,
              fontFamily: s.state === "current" ? FONT.sansBold : FONT.sansMedium,
              fontSize: 12,
              color: WORD[s.state],
            }}
          >
            {`${s.number}. ${s.word}`}
          </Text>
        ))}
      </View>
    </View>
  );
}

export { StepMeter };
