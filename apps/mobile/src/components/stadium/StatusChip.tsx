import { Icon } from "@/components/ui/icon";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import { FONT } from "../../theme/font-names";

export type ChipTone = "neutral" | "good" | "warn" | "bad" | "info";

const TONES: Record<ChipTone, { fg: string; bg: string }> = {
  neutral: { fg: colors.textSecondary, bg: "rgba(255,255,255,0.08)" },
  good: { fg: colors.win, bg: colors.winBg },
  warn: { fg: colors.draw, bg: colors.drawBg },
  bad: { fg: colors.loss, bg: colors.lossBg },
  info: { fg: colors.info, bg: "rgba(52,183,255,0.14)" },
};

/** A status as a word plus an icon, so colour is never the only cue. It reads as one item. */
export function StatusChip({
  word,
  icon,
  tone = "neutral",
}: {
  word: string;
  icon: React.ComponentProps<typeof Icon>["as"];
  tone?: ChipTone;
}) {
  const { fg, bg } = TONES[tone];
  return (
    <View
      accessible
      accessibilityLabel={word}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        alignSelf: "flex-start",
        minHeight: 24,
        paddingHorizontal: 9,
        borderRadius: 12,
        backgroundColor: bg,
      }}
    >
      <Icon as={icon} aria-hidden color={fg} size={13} />
      <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 12, color: fg }}>{word}</Text>
    </View>
  );
}
