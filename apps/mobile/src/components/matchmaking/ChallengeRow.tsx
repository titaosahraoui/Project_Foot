import { Crest, PressBounce } from "@/components/stadium";
import { KindChip } from "./KindChip";
import { Icon } from "@/components/ui/icon";
import type { MatchChallengeSummary } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { ChevronRight } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { challengeStatus, type BookStep, type ChallengeSide } from "../../lib/challenge-words";
import { deadlineCountdown } from "../../lib/countdown";
import { formatWhenRange } from "../../lib/time-words";
import { FONT } from "../../theme/font-names";

/**
 * One challenge in a list: the other Team's crest with FROM or TO, the time and Format, and the
 * status as a word plus an icon. While it waits for an answer, the time left to answer stands
 * where the Elo would. One item; a tap opens the Challenge page.
 */
function ChallengeRow({
  challenge,
  side,
  now,
  book,
  first,
  onPress,
}: {
  challenge: MatchChallengeSummary;
  side: ChallengeSide;
  now: Date;
  book?: BookStep;
  first?: boolean;
  onPress: () => void;
}) {
  const other = side === "received" ? challenge.challengerTeam : challenge.opponentTeam;
  const status = challengeStatus(challenge, side, now, book);
  const direction = side === "received" ? "From" : "To";
  const when = formatWhenRange(challenge.startAt, challenge.endAt, now);
  const format = FORMAT_LABEL[challenge.format];
  const waiting = challenge.status === "PENDING" && Date.parse(challenge.responseDeadline) > now.getTime();
  const left = waiting
    ? deadlineCountdown({ fromIso: challenge.createdAt, deadlineIso: challenge.responseDeadline, now })
    : null;
  const elo = Math.round(other.elo);
  const label = [
    `${direction} ${other.name}`,
    `${when}, ${format}`,
    status.label,
    left?.left ? `${left.left} left to answer` : `${elo} Elo`,
  ].join(", ");

  return (
    <PressBounce
      role="button"
      accessibilityLabel={label}
      accessibilityHint="Opens the challenge"
      onPress={onPress}
      scaleTo={0.98}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 12,
        minHeight: 72,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: colors.borderSubtle,
      }}
    >
      <Crest teamId={other.id} name={other.name} size={38} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text numberOfLines={2} style={{ fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary }}>
          <Text style={{ fontFamily: FONT.sansBold, fontSize: 11, letterSpacing: 1, color: colors.textMuted }}>
            {`${direction.toUpperCase()}  `}
          </Text>
          {other.name}
        </Text>
        <Text numberOfLines={2} style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
          {`${when} · ${format}`}
        </Text>
        <KindChip kind={status.kind} word={status.label} />
      </View>
      <View style={{ alignItems: "flex-end", gap: 1, maxWidth: 104 }}>
        {left?.left ? (
          <>
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={{ fontFamily: FONT.heading, fontSize: 18, color: left.urgent ? colors.warning : colors.textPrimary, fontVariant: ["tabular-nums"], textAlign: "right" }}
            >
              {left.left}
            </Text>
            <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 11, color: colors.textMuted }}>to answer</Text>
          </>
        ) : (
          <>
            <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 22, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
              {elo}
            </Text>
            <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 11, color: colors.textMuted }}>Elo</Text>
          </>
        )}
      </View>
      <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={16} />
    </PressBounce>
  );
}

export { ChallengeRow };
