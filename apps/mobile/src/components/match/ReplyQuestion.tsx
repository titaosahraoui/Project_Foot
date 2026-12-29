import { ApiProblem } from "@/components/auth";
import { Panel } from "@/components/stadium";
import type { MatchSummary } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text } from "react-native";
import { takesReplies, viewerRepliesAfter } from "../../lib/match-replies";
import { FONT } from "../../theme/font-names";
import { ReplyChoice } from "./ReplyChoice";
import { useReplies } from "./useReplies";

/**
 * "Are you in?", answered in one tap, on Home's next match and on the match page. A Player in both
 * Teams is asked for each. Nothing after kick-off, or from an API without Replies.
 */
function ReplyQuestion({ match, now }: { match: MatchSummary; now: Date }) {
  const { viewerId, changes, setReply, problem } = useReplies(match.id);
  if (!match.viewerReplies?.length || !takesReplies(match, now)) return null;
  const replies = viewerRepliesAfter(match.viewerReplies, changes, viewerId);
  return (
    <Panel>
      {replies.map(({ teamId, reply }) => {
        const team = teamId === match.homeTeamId ? match.homeTeam : match.awayTeam;
        const question = replies.length > 1 ? `Are you in for ${team.name}?` : "Are you in?";
        return (
          <React.Fragment key={teamId}>
            <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 17, color: colors.textPrimary }}>{question}</Text>
            <ReplyChoice label={question} answer={reply?.answer ?? null} onAnswer={(answer) => setReply(teamId, viewerId, answer)} />
            {reply?.setByCaptain ? (
              <Text style={{ fontFamily: FONT.sans, fontSize: 14, color: colors.textSecondary }}>Set by your Captain</Text>
            ) : null}
          </React.Fragment>
        );
      })}
      <ApiProblem title="Couldn't save your Reply" message={problem?.message} />
    </Panel>
  );
}

export { ReplyQuestion };
