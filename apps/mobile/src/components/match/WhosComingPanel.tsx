import { ApiProblem } from "@/components/auth";
import { ScreenState } from "@/components/screen";
import { Panel, PressBounce, StatusChip } from "@/components/stadium";
import type { MatchReplyAnswer, MatchSummary } from "@footconnect/shared";
import { colors, stadium } from "@footconnect/ui";
import { useQuery } from "@tanstack/react-query";
import { UserRoundX } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { api } from "../../lib/api";
import { replyCountsWords, shortWords, takesReplies, teamRepliesAfter } from "../../lib/match-replies";
import { queryKeys } from "../../lib/query-keys";
import { FONT } from "../../theme/font-names";
import { ReplyChoice } from "./ReplyChoice";
import { useReplies } from "./useReplies";

const GROUPS: { answer: MatchReplyAnswer | null; word: string }[] = [
  { answer: "IN", word: "In" },
  { answer: "OUT", word: "Out" },
  { answer: null, word: "No reply" },
];

/**
 * Who's coming, for the viewer's own Team: the counts, then the names under In, Out and No reply.
 * Until kick-off its Captain taps a name to answer for that Player, and reads how many are missing.
 */
function WhosComingPanel({ match, teamId, now }: { match: MatchSummary; teamId: string; now: Date }) {
  const { viewerId, changes, setReply, problem } = useReplies(match.id);
  const [openId, setOpenId] = React.useState<string | null>(null);
  const query = useQuery({
    queryKey: queryKeys.matchReplies(match.id, teamId),
    queryFn: () => api.getMatchReplies(match.id, teamId),
  });
  const home = teamId === match.homeTeamId;
  const inBoth = (match.viewerReplies?.length ?? 0) > 1;
  const title = inBoth ? `Who's coming · ${(home ? match.homeTeam : match.awayTeam).name}` : "Who's coming";

  if (!query.data) {
    return (
      <Panel title={title}>
        {query.isError ? <ScreenState state="error" onRetry={() => void query.refetch()} /> : <ScreenState state="loading" />}
      </Panel>
    );
  }

  const { counts, players } = teamRepliesAfter(query.data, changes);
  const canAnswer = viewerId === (home ? match.homeCaptainId : match.awayCaptainId) && takesReplies(match, now);
  const short = canAnswer ? shortWords(counts.in, match.format) : null;
  const failed = players.find((player) => player.userId === problem?.userId);
  const countsWords = replyCountsWords(counts);

  return (
    <Panel title={title}>
      <Text
        accessibilityLabel={countsWords.split(" · ").join(", ")}
        style={{ fontFamily: FONT.sansMedium, fontSize: 15, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}
      >
        {countsWords}
      </Text>
      {short ? <StatusChip word={short} icon={UserRoundX} tone="warn" /> : null}
      {GROUPS.map(({ answer, word }) => {
        const group = players.filter((player) => (player.reply?.answer ?? null) === answer);
        if (group.length === 0) return null;
        const open = canAnswer ? group.find((player) => player.userId === openId) : undefined;
        const heading = (
          <Text style={{ fontFamily: FONT.sansBold, fontSize: 12, textTransform: "uppercase", color: colors.textSecondary }}>{word}</Text>
        );
        if (!canAnswer) {
          const names = group.map((player) => player.displayName);
          return (
            <View key={word} accessible accessibilityLabel={`${word}: ${names.join(", ")}`} style={{ gap: 4 }}>
              {heading}
              <Text style={{ fontFamily: FONT.sansMedium, fontSize: 15, lineHeight: 22, color: colors.textPrimary }}>{names.join(" · ")}</Text>
            </View>
          );
        }
        return (
          <View key={word} style={{ gap: 8 }}>
            {heading}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {group.map((player) => (
                <PressBounce
                  key={player.userId}
                  role="button"
                  accessibilityLabel={`${player.displayName}, ${word}`}
                  accessibilityHint="Sets their Reply"
                  accessibilityState={{ expanded: player === open }}
                  onPress={() => setOpenId(player === open ? null : player.userId)}
                  style={{
                    minHeight: 44,
                    justifyContent: "center",
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: player === open ? colors.textPrimary : colors.borderDefault,
                    backgroundColor: stadium.fillFaint,
                  }}
                >
                  <Text style={{ fontFamily: FONT.sansMedium, fontSize: 15, color: colors.textPrimary }}>{player.displayName}</Text>
                </PressBounce>
              ))}
            </View>
            {open ? (
              <ReplyChoice
                label={`Is ${open.displayName} in?`}
                answer={answer}
                onAnswer={(next) => {
                  setOpenId(null);
                  setReply(teamId, open.userId, next);
                }}
              />
            ) : null}
          </View>
        );
      })}
      <ApiProblem title={`Couldn't save ${failed ? `${failed.displayName}'s` : "the"} Reply`} message={problem?.message} />
    </Panel>
  );
}

export { WhosComingPanel };
