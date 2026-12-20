import { Button, Eyebrow, PressBounce, raisedSurface, useCountUp } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import type { TeamAvailability } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { CalendarPlus, ChevronRight } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { formatClock, formatDay } from "../../lib/time-words";
import { FONT } from "../../theme/font-names";

/**
 * Your open window as a scoreboard: the kick-off big, then the day, the end time and the Format.
 * A Captain also sees the number of opponents counting up and the screen's one lime button, Find
 * an opponent, which opens the window editor when no window is open. A Player sees the window only.
 */
function WindowBoard({
  window,
  now,
  isCaptain,
  opponentCount,
  onOpen,
  onFind,
}: {
  window: TeamAvailability | undefined;
  now: Date;
  isCaptain: boolean;
  /** Undefined while it loads, or for a Player. */
  opponentCount?: number;
  onOpen: (window: TeamAvailability) => void;
  onFind: () => void;
}) {
  const count = useCountUp(opponentCount ?? null);
  if (!window) {
    return (
      <View style={[raisedSurface, { padding: 18, gap: 12 }]}>
        <View
          accessible
          accessibilityLabel={`No open window. ${isCaptain ? "Publish when you want to play, and get opponents for it." : "Your Captain publishes the Team's windows."}`}
          style={{ gap: 4 }}
        >
          <Eyebrow>Your open window</Eyebrow>
          <Text style={{ fontFamily: FONT.heading, fontSize: 30, textTransform: "uppercase", color: colors.textPrimary }}>
            No open window
          </Text>
          <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
            {isCaptain ? "Publish when you want to play, and get opponents for it." : "Your Captain publishes the Team's windows."}
          </Text>
        </View>
        {isCaptain ? <Button variant="lime" label="Find an opponent" icon={CalendarPlus} onPress={onFind} /> : null}
      </View>
    );
  }

  const kickOff = formatClock(window.startAt);
  const day = formatDay(window.startAt, now);
  const ends = `Ends ${formatClock(window.endAt)}`;
  const format = FORMAT_LABEL[window.format];
  const counted = opponentCount === undefined ? null : `${opponentCount} ${opponentCount === 1 ? "opponent" : "opponents"}`;
  const label = ["Your open window", `${day}, ${kickOff}`, ends, format, isCaptain ? counted : null].filter(Boolean).join(", ");

  const board = (
    <>
      <View style={{ flex: 1, gap: 2 }}>
        <Eyebrow>Your open window</Eyebrow>
        <Text
          allowFontScaling={false}
          style={{ fontFamily: FONT.heading, fontSize: 56, lineHeight: 58, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}
        >
          {kickOff}
        </Text>
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textPrimary }}>{day}</Text>
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textSecondary }}>{`${ends} · ${format}`}</Text>
      </View>
      {isCaptain ? (
        <View style={{ alignItems: "center", minWidth: 76, paddingLeft: 12, borderLeftWidth: 1, borderLeftColor: colors.borderSubtle }}>
          <Text
            allowFontScaling={false}
            style={{ fontFamily: FONT.heading, fontSize: 44, lineHeight: 46, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}
          >
            {count ?? "–"}
          </Text>
          <Eyebrow>{opponentCount === 1 ? "Opponent" : "Opponents"}</Eyebrow>
        </View>
      ) : null}
    </>
  );
  const row = { flexDirection: "row" as const, alignItems: "center" as const, gap: 12 };

  // Recommendations are Captain-only, so a Player's board doesn't open them.
  if (!isCaptain) {
    return (
      <View accessible accessibilityLabel={label} style={[raisedSurface, row, { padding: 18 }]}>
        {board}
      </View>
    );
  }
  return (
    <View style={[raisedSurface, { padding: 18, gap: 14 }]}>
      <PressBounce
        role="button"
        accessibilityLabel={label}
        accessibilityHint="Opens its opponents"
        onPress={() => onOpen(window)}
        scaleTo={0.98}
        style={row}
      >
        {board}
        <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={18} />
      </PressBounce>
      <Button variant="lime" label="Find an opponent" onPress={() => onOpen(window)} />
    </View>
  );
}

export { WindowBoard };
