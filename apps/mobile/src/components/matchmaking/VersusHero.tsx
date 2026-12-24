import { CountdownBar, Crest, Eyebrow, KindChip, raisedSurface } from "@/components/stadium";
import type { MatchChallengeSummary, RecommendedTeamSummary } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import { versus } from "../../lib/challenge-board";
import type { ChallengeSide, StatusWords } from "../../lib/challenge-words";
import { deadlineCountdown } from "../../lib/countdown";
import { level, levelLabel } from "../../lib/strength-words";
import { formatClock, formatDay } from "../../lib/time-words";
import { FONT } from "../../theme/font-names";

function Side({ team, tag }: { team: RecommendedTeamSummary; tag: string }) {
  const { value, unit } = level(team);
  return (
    <View accessible accessibilityLabel={`${tag}: ${team.name}, ${levelLabel(team, null)}`} style={{ flex: 1, alignItems: "center", gap: 6 }}>
      <Eyebrow>{tag}</Eyebrow>
      <Crest teamId={team.id} name={team.name} size={64} />
      <Text numberOfLines={2} style={{ fontFamily: FONT.sansSemibold, fontSize: 15, lineHeight: 19, color: colors.textPrimary, textAlign: "center" }}>
        {team.name}
      </Text>
      <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 24, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
        {value}
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 12, color: colors.textSecondary }}>{` ${unit}`}</Text>
      </Text>
    </View>
  );
}

/**
 * The Challenge page's hero: the status as a large chip with its line, both crests face to face
 * (You, Challenger or Opponent, each with its Strength), the kick-off between them and the gap in
 * words. While it waits for an answer, a countdown drains to the response deadline.
 */
function VersusHero({
  challenge,
  side,
  status,
  now,
}: {
  challenge: MatchChallengeSummary;
  side: ChallengeSide;
  status: StatusWords;
  now: Date;
}) {
  const v = versus(challenge, side);
  const kickOff = formatClock(challenge.startAt);
  const day = formatDay(challenge.startAt, now);
  const waiting = challenge.status === "PENDING" && Date.parse(challenge.responseDeadline) > now.getTime();
  const countdown = waiting
    ? deadlineCountdown({ fromIso: challenge.createdAt, deadlineIso: challenge.responseDeadline, now })
    : null;
  const answerer = side === "received" ? "You have" : `${challenge.opponentTeam.name} has`;

  return (
    <View style={[raisedSurface, { padding: 18, gap: 16 }]}>
      <View style={{ gap: 8 }}>
        <KindChip kind={status.kind} word={status.label} size="large" />
        {status.line !== status.label ? (
          <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>{status.line}</Text>
        ) : null}
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Side team={challenge.challengerTeam} tag={v.challengerTag} />
        <View accessible accessibilityLabel={`Kick-off ${day}, ${kickOff}`} style={{ alignItems: "center", minWidth: 72 }}>
          <Text aria-hidden style={{ fontFamily: FONT.heading, fontSize: 16, color: colors.textMuted }}>
            VS
          </Text>
          <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 30, lineHeight: 32, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
            {kickOff}
          </Text>
          <Text numberOfLines={2} style={{ fontFamily: FONT.sansSemibold, fontSize: 12, color: colors.textSecondary, textAlign: "center" }}>
            {day}
          </Text>
        </View>
        <Side team={challenge.opponentTeam} tag={v.opponentTag} />
      </View>

      <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textSecondary, textAlign: "center" }}>{v.gap}</Text>

      {countdown?.left ? (
        <CountdownBar
          remainingMs={countdown.remainingMs}
          totalMs={countdown.totalMs}
          label={`${answerer} ${countdown.left} left to answer`}
        />
      ) : null}
    </View>
  );
}

export { VersusHero };
