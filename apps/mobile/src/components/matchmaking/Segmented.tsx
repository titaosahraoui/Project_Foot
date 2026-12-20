import { colors, stadium } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import { FONT } from "../../theme/font-names";
import { PressBounce } from "@/components/stadium";

export interface Segment<T extends string> {
  value: T;
  label: string;
  /** A count beside the label, read as part of its name. */
  count?: number;
}

/**
 * A two- or three-way switch, such as Received and Sent with their counts. The chosen segment is
 * white, never lime: lime is the screen's one primary action. Each segment is a tab for screen readers.
 */
export function Segmented<T extends string>({
  segments,
  value,
  onChange,
}: {
  segments: readonly Segment<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View
      role="tablist"
      style={{ flexDirection: "row", padding: 4, gap: 4, borderRadius: 14, backgroundColor: stadium.fillSoft }}
    >
      {segments.map((s) => {
        const on = s.value === value;
        const fg = on ? colors.textOnLime : colors.textSecondary;
        return (
          <PressBounce
            key={s.value}
            role="tab"
            accessibilityLabel={s.count === undefined ? s.label : `${s.label}, ${s.count}`}
            accessibilityState={{ selected: on }}
            onPress={() => onChange(s.value)}
            scaleTo={0.97}
            style={{
              flex: 1,
              minHeight: 44,
              borderRadius: 10,
              flexDirection: "row",
              gap: 6,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 8,
              backgroundColor: on ? colors.textPrimary : "transparent",
            }}
          >
            <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: fg }}>{s.label}</Text>
            {s.count !== undefined ? (
              <Text style={{ fontFamily: FONT.heading, fontSize: 17, color: fg, fontVariant: ["tabular-nums"] }}>{s.count}</Text>
            ) : null}
          </PressBounce>
        );
      })}
    </View>
  );
}
