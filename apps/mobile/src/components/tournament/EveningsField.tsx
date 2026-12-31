import { FormField } from "@/components/forms";
import { PressBounce } from "@/components/stadium";
import { colors, stadium } from "@footconnect/ui";
import * as React from "react";
import { Platform, Text, View } from "react-native";
import { EVENINGS } from "../../lib/tournament-hosting";
import { FONT } from "../../theme/font-names";

/** The evenings that suit the Host, each a checkbox. The chosen ones are white, as in a `ChoiceToggle`. */
export function EveningsField({
  chosen,
  onChange,
  description,
  error,
}: {
  chosen: readonly number[];
  onChange: (weekdays: number[]) => void;
  description: string;
  error?: string;
}) {
  return (
    <FormField label="Evenings" nativeID="host-evenings" description={description} error={error}>
      <View
        role="group"
        aria-labelledby="host-evenings"
        accessibilityLabel={Platform.OS === "ios" ? "Evenings" : undefined}
        style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
      >
        {EVENINGS.map(({ day, label, name }) => {
          const isChosen = chosen.includes(day);
          return (
            <PressBounce
              key={day}
              role="checkbox"
              accessibilityLabel={name}
              accessibilityState={{ checked: isChosen }}
              onPress={() => onChange(EVENINGS.map((e) => e.day).filter((d) => (d === day ? !isChosen : chosen.includes(d))))}
              scaleTo={0.97}
              style={{
                // Four in a row, or fewer with Larger Text.
                flexBasis: "23%",
                minWidth: "auto",
                minHeight: 44,
                paddingHorizontal: 8,
                borderRadius: 10,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: isChosen ? colors.textPrimary : stadium.fillSoft,
              }}
            >
              <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: isChosen ? colors.textOnLime : colors.textSecondary }}>{label}</Text>
            </PressBounce>
          );
        })}
      </View>
    </FormField>
  );
}
