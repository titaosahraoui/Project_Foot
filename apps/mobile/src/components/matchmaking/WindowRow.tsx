import { PressBounce } from "@/components/stadium";
import { KindChip } from "./KindChip";
import { Icon } from "@/components/ui/icon";
import type { TeamAvailability } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { ChevronRight } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { formatClock, formatDay } from "../../lib/time-words";
import { windowStatusWords } from "../../lib/window-list";
import { FONT } from "../../theme/font-names";

/**
 * One availability window: its kick-off big with the day, end time and Format, and how many
 * opponents it has. Only a past window shows a status. One item; it opens when given `onPress`.
 */
function WindowRow({
  window,
  now,
  opponentCount,
  past,
  first,
  onPress,
}: {
  window: TeamAvailability;
  now: Date;
  opponentCount?: number;
  past?: boolean;
  first?: boolean;
  onPress?: () => void;
}) {
  const kickOff = formatClock(window.startAt);
  const day = formatDay(window.startAt, now);
  const detail = `Ends ${formatClock(window.endAt)} · ${FORMAT_LABEL[window.format]}`;
  const status = past ? windowStatusWords(window.status) : undefined;
  const count = opponentCount === undefined ? undefined : `${opponentCount} ${opponentCount === 1 ? "opponent" : "opponents"}`;
  const label = [`${day}, ${kickOff}`, detail, count, status?.label].filter(Boolean).join(", ");
  const body = (
    <>
      <View style={{ width: 64 }}>
        <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 28, lineHeight: 30, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
          {kickOff}
        </Text>
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textPrimary }}>{day}</Text>
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textSecondary }}>{detail}</Text>
        {status ? <KindChip kind={status.kind} word={status.label} /> : null}
      </View>
      {opponentCount !== undefined ? (
        <View style={{ alignItems: "flex-end" }}>
          <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 24, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
            {opponentCount}
          </Text>
          <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 11, color: colors.textMuted }}>
            {opponentCount === 1 ? "opponent" : "opponents"}
          </Text>
        </View>
      ) : null}
      {onPress ? <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={16} /> : null}
    </>
  );
  const style = {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 64,
    borderTopWidth: first ? 0 : 1,
    borderTopColor: colors.borderSubtle,
  };
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} style={style}>
        {body}
      </View>
    );
  }
  return (
    <PressBounce role="button" accessibilityLabel={label} accessibilityHint="Opens its opponents" onPress={onPress} scaleTo={0.98} style={style}>
      {body}
    </PressBounce>
  );
}

export { WindowRow };
