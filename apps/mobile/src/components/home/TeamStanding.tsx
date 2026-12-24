import { ScreenState } from "@/components/screen";
import { Skeleton } from "@/components/ui/skeleton";
import type { TeamCompetitiveSummary } from "@footconnect/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { queryKeys } from "../../lib/query-keys";
import { getRatingDisplay } from "../../lib/rating-display";
import { lastChange, rankWords, recentForm } from "../../lib/standing";
import { StandingBoard } from "./StandingBoard";

/**
 * A Team's standing as Home's scoreboard, with the queries behind it: Rank, the first page of the
 * rating history (last change and form) and reliability. A tap opens the Leaderboard.
 */
function TeamStanding({
  team,
  onOpenLeaderboard,
}: {
  team: { id: string; competitive?: TeamCompetitiveSummary | null };
  onOpenLeaderboard: () => void;
}) {
  const rating = useQuery({ queryKey: queryKeys.teamRating(team.id), queryFn: () => api.getTeamRating(team.id) });
  const history = useQuery({
    queryKey: queryKeys.teamRatingHistory(team.id, { pageSize: 5 }),
    queryFn: () => api.getTeamRatingHistory(team.id, { page: 1, pageSize: 5 }),
  });
  const reliability = useQuery({ queryKey: queryKeys.teamReliability(team.id), queryFn: () => api.getTeamReliability(team.id) });
  const queries = [rating, history, reliability];

  if (queries.some((q) => q.isError)) {
    return <ScreenState state="error" onRetry={() => queries.filter((q) => q.isError).forEach((q) => void q.refetch())} />;
  }
  if (queries.some((q) => q.isPending)) {
    return <ScreenState state="loading" skeleton={<Skeleton className="h-40 w-full rounded-xl" />} />;
  }
  const items = history.data?.items ?? [];
  return (
    <StandingBoard
      rating={getRatingDisplay(team.competitive ?? undefined)}
      division={team.competitive?.division ?? null}
      change={lastChange(items)}
      rank={rankWords({ rank: rating.data?.rank, rankedTeamsCount: rating.data?.rankedTeamsCount })}
      form={recentForm(items)}
      record={{
        wins: team.competitive?.wins ?? 0,
        draws: team.competitive?.draws ?? 0,
        losses: team.competitive?.losses ?? 0,
      }}
      reliability={reliability.data?.percentage ?? null}
      onPress={onOpenLeaderboard}
    />
  );
}

export { TeamStanding };
