import { Icon } from "@/components/ui/icon";
import { colors, stadium } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import { FONT } from "../../theme/font-names";

export type ChipTone = "neutral" | "good" | "warn" | "bad" | "info";

const TONES: Record<ChipTone, { fg: string; bg: string }> = {
  neutral: { fg: colors.textSecondary, bg: stadium.fillChip },
  good: { fg: colors.win, bg: colors.winBg },
  warn: { fg: colors.draw, bg: colors.drawBg },
  bad: { fg: colors.loss, bg: colors.lossBg },
  info: { fg: colors.info, bg: stadium.infoBg },
};

/** A status as a word plus an icon, so colour is never the only cue. It reads as one item. */
export function StatusChip({
  word,
  icon,
  tone = "neutral",
  size = "small",
}: {
  word: string;
  icon: React.ComponentProps<typeof Icon>["as"];
  tone?: ChipTone;
  /** "large" is the hero's chip, such as the Challenge page's status. */
  size?: "small" | "large";
}) {
  const { fg, bg } = TONES[tone];
  const large = size === "large";
  return (
    <View
      accessible
      accessibilityLabel={word}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: large ? 7 : 5,
        alignSelf: "flex-start",
        minHeight: large ? 34 : 24,
        paddingHorizontal: large ? 14 : 9,
        paddingVertical: large ? 6 : 0,
        borderRadius: large ? 17 : 12,
        backgroundColor: bg,
      }}
    >
      <Icon as={icon} aria-hidden color={fg} size={large ? 17 : 13} />
      <Text style={{ fontFamily: FONT.sansSemibold, fontSize: large ? 15 : 12, color: fg, flexShrink: 1 }}>{word}</Text>
    </View>
  );
}
