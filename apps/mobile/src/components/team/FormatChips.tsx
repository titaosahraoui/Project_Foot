import { PressBounce } from "@/components/stadium";
import type { FormatCode } from "@footconnect/shared";
import { colors, stadium } from "@footconnect/ui";
import { Text, View } from "react-native";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { FORMATS } from "../../lib/lineup";
import { FONT } from "../../theme/font-names";

/**
 * The Format chips over the Lineup: 5v5, 7v7, 11v11. A radio group, so a screen reader hears
 * "5v5, selected, 1 of 3". The chosen chip is white, never lime: lime is the screen's Save Lineup.
 */
export function FormatChips({ value, onChange }: { value: FormatCode; onChange: (format: FormatCode) => void }) {
  return (
    <View role="radiogroup" accessibilityLabel="Format" style={{ flexDirection: "row", gap: 6 }}>
      {FORMATS.map((f, i) => {
        const on = f === value;
        return (
          <PressBounce
            key={f}
            role="radio"
            accessibilityLabel={`${FORMAT_LABEL[f]}, ${i + 1} of ${FORMATS.length}`}
            aria-checked={on}
            accessibilityState={{ checked: on, selected: on }}
            onPress={() => onChange(f)}
            hitSlop={4}
            style={{
              minHeight: 36,
              minWidth: 52,
              paddingHorizontal: 12,
              borderRadius: 18,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: on ? colors.textPrimary : stadium.fillChip,
              borderWidth: 1,
              borderColor: on ? colors.textPrimary : colors.borderDefault,
            }}
          >
            <Text
              maxFontSizeMultiplier={1.3}
              style={{ fontFamily: FONT.sansBold, fontSize: 14, color: on ? colors.bgBase : colors.textSecondary, fontVariant: ["tabular-nums"] }}
            >
              {FORMAT_LABEL[f]}
            </Text>
          </PressBounce>
        );
      })}
    </View>
  );
}
