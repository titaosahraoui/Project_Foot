import { ApiError } from "@footconnect/api-client";
import type { MatchDetail, MatchReplyAnswer, MatchSummary, MatchTeamReplies, PaginatedMatches } from "@footconnect/shared";
import { useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AccessibilityInfo, Platform } from "react-native";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth-context";
import { takesReplies, teamRepliesAfter, viewerRepliesAfter, type ReplyChange } from "../../lib/match-replies";
import { queryKeys } from "../../lib/query-keys";
import { useNow } from "../../lib/use-now";

/**
 * Sets Replies to a match. `changes` are the answers still being saved, from every page: draw them
 * over the API's Replies, so a choice shows at once and goes back by itself if saving fails.
 */
export function useReplies(match: Pick<MatchSummary, "id" | "status" | "startAt">) {
  const matchId = match.id;
  const open = takesReplies(match, useNow(match.startAt));
  const { user } = useAuth();
  const viewerId = user?.id ?? "";
  const queryClient = useQueryClient();
  // Kept here because a mutation only reports its latest call, and an earlier one can fail behind it.
  const [problem, setProblem] = React.useState<{ userId: string; message: string }>();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.matchReplies(matchId) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.match(matchId) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.myMatches() });
  };
  const mutationKey = queryKeys.setReply(matchId);
  const changes = useMutationState({
    filters: { mutationKey, status: "pending" },
    select: (mutation) => mutation.state.variables as ReplyChange,
  });
  const mutation = useMutation({
    mutationKey,
    // One at a time, so the last answer tapped is the one that stays.
    scope: { id: `reply-${matchId}` },
    mutationFn: (change: ReplyChange) => api.setMatchReply(matchId, change.teamId, change.userId, { answer: change.answer }),
    onSuccess: (team, change) => {
      const answered = <T extends MatchSummary>(match: T): T =>
        match.id === matchId && match.viewerReplies
          ? { ...match, viewerReplies: viewerRepliesAfter(match.viewerReplies, [change], viewerId) }
          : match;
      // Both Teams' panels: In for one is Out for the other.
      queryClient.setQueriesData<MatchTeamReplies>(
        { queryKey: queryKeys.matchReplies(matchId) },
        (saved) => saved && teamRepliesAfter(saved, [change]),
      );
      queryClient.setQueryData(queryKeys.matchReplies(matchId, change.teamId), team);
      queryClient.setQueryData<MatchDetail>(queryKeys.match(matchId), (match) => match && answered(match));
      queryClient.setQueriesData<PaginatedMatches>(
        { queryKey: queryKeys.myMatches() },
        (page) => page && { ...page, items: page.items.map(answered) },
      );
      refresh();
      setProblem((last) => (last?.userId === change.userId ? undefined : last));
    },
    onError: (err, change) => {
      setProblem({ userId: change.userId, message: errorText(err) });
      // Only when the API refused: with no connection or the API down, a refetch would fail too and hide the match.
      if (err instanceof ApiError && err.status < 500) refresh();
      if (Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibilityWithOptions(`Couldn't save the Reply. ${errorText(err)}`, { queue: true });
      }
    },
  });
  return {
    viewerId,
    /** Until kick-off, to the second. */
    open,
    changes,
    setReply: (teamId: string, userId: string, answer: MatchReplyAnswer) =>
      mutation.mutate({ teamId, userId, actorId: viewerId, answer, at: new Date().toISOString() }),
    /** The last answer that couldn't be saved, until that Player's next one is. */
    problem,
  };
}

function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}
