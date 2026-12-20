import { CountdownBar, Crest, raisedSurface } from "@/components/stadium";
import type { MatchChallengeSummary } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { deadlineCountdown } from "../../lib/countdown";
import { formatClock, formatDay, formatWhen } from "../../lib/time-words";
import { FONT } from "../../theme/font-names";

/**
 * The match the Booking is for, on every step: both crests, the kick-off big with its day, the
 * Format and the end time. With `bookBy` (step 1), "Book by" drains from the acceptance to the
 * booking deadline, amber in its last fifth.
 */
function MatchStrip({
  challenge,
  now,
  bookBy = false,
}: {
  challenge: MatchChallengeSummary;
  now: Date;
  bookBy?: boolean;
}) {
  const { challengerTeam: home, opponentTeam: away } = challenge;
  const kickOff = formatClock(challenge.startAt);
  const day = formatDay(challenge.startAt, now);
  const details = `${FORMAT_LABEL[challenge.format]} · ends ${formatClock(challenge.endAt)}`;
  const countdown =
    bookBy && challenge.bookingDeadline
      ? deadlineCountdown({
          fromIso: challenge.respondedAt ?? challenge.createdAt,
          deadlineIso: challenge.bookingDeadline,
          now,
        })
      : null;

  return (
    <View style={[raisedSurface, { padding: 14, gap: 12 }]}>
      <View
        accessible
        accessibilityLabel={`${home.name} versus ${away.name}, kick-off ${day}, ${kickOff}, ${details}`}
        style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
      >
        <Crest teamId={home.id} name={home.name} size={36} />
        <View style={{ flex: 1, alignItems: "center" }}>
          <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 12, color: colors.textSecondary }}>{day}</Text>
          <Text
            allowFontScaling={false}
            style={{ fontFamily: FONT.heading, fontSize: 32, lineHeight: 34, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}
          >
            {kickOff}
          </Text>
          <Text numberOfLines={1} style={{ fontFamily: FONT.sansMedium, fontSize: 12, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
            {details}
          </Text>
        </View>
        <Crest teamId={away.id} name={away.name} size={36} />
      </View>
      {countdown?.left ? (
        <CountdownBar remainingMs={countdown.remainingMs} totalMs={countdown.totalMs} label={`Book by ${formatWhen(challenge.bookingDeadline!, now)} · ${countdown.left} left`} />
      ) : null}
    </View>
  );
}

export { MatchStrip };
