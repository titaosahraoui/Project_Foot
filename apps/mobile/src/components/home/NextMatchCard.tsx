import { Button, MatchdayCard, Panel, StatusChip } from "@/components/stadium";
import type { MatchSummary } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { CircleCheck, Navigation, Shirt } from "lucide-react-native";
import { Text, View } from "react-native";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { matchTournamentWords } from "../../lib/match-page";
import { statusStyle } from "../../lib/status-words";
import { formatWhen } from "../../lib/time-words";
import { FONT } from "../../theme/font-names";
import { ReplyQuestion } from "../match";
import { SectionHeading } from "./SectionHeading";

/**
 * The next scheduled match as a matchday card: both crests, its tournament and stage if it has one,
 * the kick-off with its day, where, and the status. The card opens the match; "Are you in?", Set lineup and Directions sit under it. With no match, an empty card, which holds "Find an opponent" when Home passes it.
 */
function NextMatchCard({
  match,
  now,
  onOpen,
  onSetLineup,
  onDirections,
  onFindOpponent,
}: {
  match: MatchSummary | undefined;
  now: Date;
  onOpen: (match: MatchSummary) => void;
  /** The Lineup is set on the Match page. */
  onSetLineup: (match: MatchSummary) => void;
  onDirections: (match: MatchSummary) => void;
  onFindOpponent?: () => void;
}) {
  if (!match) {
    return (
      <View style={{ gap: 10 }}>
        <SectionHeading>Next match</SectionHeading>
        <Panel>
          <Text style={{ fontFamily: FONT.sans, fontSize: 15, color: colors.textSecondary }}>No match booked yet.</Text>
          {onFindOpponent ? <Button variant="outline" label="Find an opponent" onPress={onFindOpponent} /> : null}
        </Panel>
      </View>
    );
  }
  const confirmed = statusStyle("confirmed");
  const where = [match.pitch.name, FORMAT_LABEL[match.format] ?? match.format].filter(Boolean).join(" · ");
  return (
    <View style={{ gap: 10 }}>
      <SectionHeading>Next match</SectionHeading>
      <MatchdayCard
        home={match.homeTeam}
        away={match.awayTeam}
        competition={match.tournament ? matchTournamentWords(match.tournament) : undefined}
        when={`Kick-off ${formatWhen(match.startAt, now)}`}
        where={where}
        status={<StatusChip word={confirmed.label} icon={CircleCheck} tone="good" />}
        onPress={() => onOpen(match)}
      />
      <ReplyQuestion key={match.id} match={match} />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button variant="outline" label="Set lineup" icon={Shirt} onPress={() => onSetLineup(match)} style={{ flex: 1 }} />
        <Button variant="outline" label="Directions" icon={Navigation} onPress={() => onDirections(match)} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

export { NextMatchCard };
