import { StatusChip } from "@/components/stadium";
import { colors } from "@footconnect/ui";
import { TriangleAlert } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import type { PossibleDate } from "../../lib/tournaments";
import { FONT } from "../../theme/font-names";

/** Every evening a Team could play, with what it already plays then. Each evening is one item. */
export function DateList({ dates }: { dates: readonly PossibleDate[] }) {
  return (
    <View>
      {dates.map(({ date, stages, kickOffs, clashes }, i) => {
        const warnings = clashes.map((clash) => `You already play ${clash}`);
        return (
          <View
            key={date}
            accessible
            accessibilityLabel={[date, stages, kickOffs, ...warnings].join(", ")}
            style={{ gap: 3, paddingVertical: 10, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.borderSubtle }}
          >
            <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>{date}</Text>
            <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
              {`${stages} · ${kickOffs}`}
            </Text>
            {warnings.map((warning) => (
              <StatusChip key={warning} word={warning} icon={TriangleAlert} tone="warn" />
            ))}
          </View>
        );
      })}
    </View>
  );
}
