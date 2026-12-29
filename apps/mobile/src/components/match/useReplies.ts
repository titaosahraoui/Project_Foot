import type { MatchDetail, MatchReplyAnswer, MatchSummary, PaginatedMatches } from "@footconnect/shared";
import { useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";
import { AccessibilityInfo, Platform } from "react-native";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth-context";
import { viewerRepliesAfter, type ReplyChange } from "../../lib/match-replies";
import { queryKeys } from "../../lib/query-keys";

/**
 * Sets Replies to a match. `changes` are the answers still being saved, from every page: draw them
 * over the API's Replies, so a choice shows at once and goes back by itself if saving fails.
 */
export function useReplies(matchId: string) {
  const { user } = useAuth();
  const viewerId = user?.id ?? "";
  const queryClient = useQueryClient();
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
      queryClient.setQueryData(queryKeys.matchReplies(matchId, change.teamId), team);
      queryClient.setQueryData<MatchDetail>(queryKeys.match(matchId), (match) => match && answered(match));
      queryClient.setQueriesData<PaginatedMatches>(
        { queryKey: queryKeys.myMatches() },
        (page) => page && { ...page, items: page.items.map(answered) },
      );
    },
    onError: (err) => {
      if (Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibilityWithOptions(`Couldn't save the Reply. ${errorText(err)}`, { queue: true });
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.matchReplies(matchId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.match(matchId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.myMatches() });
    },
  });
  return {
    viewerId,
    changes,
    setReply: (teamId: string, userId: string, answer: MatchReplyAnswer) =>
      mutation.mutate({ teamId, userId, actorId: viewerId, answer, at: new Date().toISOString() }),
    problem: mutation.isError ? errorText(mutation.error) : undefined,
  };
}

function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}
