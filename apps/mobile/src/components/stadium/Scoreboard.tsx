import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import { FONT } from "../../theme/font-names";
import { useCountUp } from "./motion";

export interface ScoreCell {
  label: string;
  /** A number counts up; a string (such as "3 of 7") shows as it is. */
  value: number | string;
  unit?: string;
  /** A change beside the value, such as +12 Elo. Shown with its sign, never by colour alone. */
  delta?: number;
}

function Value({ value, size }: { value: number | string; size: number }) {
  const counted = useCountUp(typeof value === "number" ? value : null);
  const shown = typeof value === "number" ? (counted ?? value) : value;
  return (
    <Text
      allowFontScaling={false}
      style={{ fontFamily: FONT.heading, fontSize: size, lineHeight: size * 1.05, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}
    >
      {shown}
    </Text>
  );
}

function deltaWords(delta: number): string {
  if (delta === 0) return "no change";
  return `${delta > 0 ? "up" : "down"} ${Math.abs(delta)}`;
}

/** A row of big Barlow numbers on a raised tile: numbers before sentences. Each cell reads as "label, value". */
export function Scoreboard({ cells }: { cells: readonly ScoreCell[] }) {
  return (
    <View
      style={{
        flexDirection: "row",
        borderRadius: 20,
        backgroundColor: colors.surfacePanel,
        borderWidth: 1,
        borderColor: colors.borderDefault,
        paddingVertical: 14,
        shadowColor: "#000",
        shadowOpacity: 0.5,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 10 },
      }}
    >
      {cells.map((cell, i) => (
        <View
          key={cell.label}
          accessible
          accessibilityLabel={`${cell.label}, ${cell.value}${cell.unit ? ` ${cell.unit}` : ""}${
            cell.delta !== undefined ? `, ${deltaWords(cell.delta)}` : ""
          }`}
          style={{
            flex: 1,
            alignItems: "center",
            gap: 2,
            paddingHorizontal: 6,
            borderLeftWidth: i === 0 ? 0 : 1,
            borderLeftColor: colors.borderSubtle,
          }}
        >
          <Text
            style={{ fontFamily: FONT.sansSemibold, fontSize: 11, letterSpacing: 1.1, textTransform: "uppercase", color: colors.textMuted }}
          >
            {cell.label}
          </Text>
          <Value value={cell.value} size={38} />
          {cell.unit ? (
            <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 11, color: colors.textSecondary }}>{cell.unit}</Text>
          ) : null}
          {cell.delta !== undefined ? (
            <Text
              style={{
                fontFamily: FONT.sansBold,
                fontSize: 12,
                fontVariant: ["tabular-nums"],
                color: cell.delta > 0 ? colors.win : cell.delta < 0 ? colors.loss : colors.textSecondary,
              }}
            >
              {cell.delta > 0 ? "▲ +" : cell.delta < 0 ? "▼ −" : "± "}
              {Math.abs(cell.delta)}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}
