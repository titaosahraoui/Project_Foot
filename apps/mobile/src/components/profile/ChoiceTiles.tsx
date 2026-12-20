import { Icon } from "@/components/ui/icon";
import { PressBounce } from "@/components/stadium";
import { colors, stadium } from "@footconnect/ui";
import { Check } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { FONT } from "../../theme/font-names";

/**
 * A choice that may be left unset, as tiles to tap: Position, Skill level. The chosen tile is white
 * with a check, never lime; tapping it again leaves the choice unset. Tiles don't portal, so they
 * work inside a form sheet where a Select would render behind it.
 */
export function ChoiceTiles<T extends string>({
  label,
  value,
  choices,
  columns,
  onChange,
}: {
  label: string;
  value: T | null;
  choices: readonly { value: T; label: string; short?: string }[];
  /** Tiles per row, so a short last row keeps the same tile width. */
  columns: number;
  onChange: (value: T | null) => void;
}) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textPrimary }}>
        {label} <Text style={{ color: colors.textMuted }}>Optional</Text>
      </Text>
      <View role="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {choices.map((c) => {
          const on = c.value === value;
          const fg = on ? colors.bgBase : colors.textPrimary;
          return (
            <PressBounce
              key={c.value}
              role="radio"
              accessibilityLabel={c.label}
              accessibilityState={{ checked: on }}
              accessibilityHint={on ? "Tap again to leave it unset" : undefined}
              onPress={() => onChange(on ? null : c.value)}
              scaleTo={0.97}
              style={{
                minHeight: 48,
                flexBasis: `${Math.floor(100 / columns) - 3}%`,
                flexGrow: 0,
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 12,
                alignItems: "center",
                justifyContent: "center",
                gap: 2,
                backgroundColor: on ? colors.textPrimary : stadium.fillFaint,
                borderWidth: 1,
                borderColor: on ? colors.textPrimary : colors.borderStrong,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                {on ? <Icon as={Check} aria-hidden color={fg} size={14} /> : null}
                <Text style={{ fontFamily: c.short ? FONT.heading : FONT.sansSemibold, fontSize: c.short ? 20 : 14, color: fg }}>
                  {c.short ?? c.label}
                </Text>
              </View>
              {c.short ? <Text style={{ fontFamily: FONT.sansMedium, fontSize: 11, color: fg }}>{c.label}</Text> : null}
            </PressBounce>
          );
        })}
      </View>
    </View>
  );
}
