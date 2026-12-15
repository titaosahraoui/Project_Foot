import { ListRow } from "@/components/screen";
import type { MatchChallengeSummary } from "@footconnect/shared";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { challengeStatus, type ChallengeSide } from "../../lib/challenge-words";
import { formatWhenRange } from "../../lib/time-words";

/** One challenge in a list: the other Team, the time and Format, and the status in words. */
function ChallengeRow({
  challenge,
  side,
  now,
  book,
  onPress,
}: {
  challenge: MatchChallengeSummary;
  side: ChallengeSide;
  now: Date;
  book?: { verb: string; deadline: string };
  onPress: () => void;
}) {
  const other = side === "received" ? challenge.challengerTeam.name : challenge.opponentTeam.name;
  const status = challengeStatus(challenge, side, now, book);
  return (
    <ListRow
      title={side === "received" ? `From ${other}` : `To ${other}`}
      meta={[formatWhenRange(challenge.startAt, challenge.endAt, now), FORMAT_LABEL[challenge.format]]}
      status={{ kind: status.kind, label: status.label }}
      onPress={onPress}
    />
  );
}

export { ChallengeRow };
