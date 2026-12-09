import { useQuery } from "@tanstack/react-query";
import type { TeamReliabilitySummary } from "@footconnect/shared";
import { cn } from "cn";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";

interface TeamReliabilityBadgeProps {
  teamId?: string | null;
  /** A summary already in hand; skips the request. */
  summary?: TeamReliabilitySummary | null;
  className?: string;
}

/** A Team's reliability label and percentage. */
export function TeamReliabilityBadge({ teamId, summary: given, className }: TeamReliabilityBadgeProps) {
  const { data: fetched, isLoading } = useQuery<TeamReliabilitySummary>({
    queryKey: queryKeys.teamReliability(teamId),
    queryFn: () => api.getTeamReliability(teamId as string),
    enabled: !given && !!teamId,
    staleTime: 60_000,
  });
  const summary = given ?? fetched;

  if (!teamId && !summary) return null;
  if (isLoading && !summary) {
    return (
      <span className={cn("inline-flex items-center rounded bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground", className)}>
        …
      </span>
    );
  }

  const label = summary?.label ?? "NEW";
  const percentage = summary?.percentage;
  const tone =
    label === "RELIABLE"
      ? "border-success/30 bg-success/10 text-success"
      : label === "AT_RISK"
        ? "border-destructive/30 bg-destructive/10 text-destructive"
        : "border-primary/30 bg-primary/10 text-primary";
  const title = summary
    ? `Reliability: ${label} (${percentage != null ? `${percentage}%` : "No matches yet"}), ${summary.completed} completed, ${summary.lateCancellations} late, ${summary.noShows} no-shows`
    : undefined;

  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider uppercase", tone, className)}
      title={title}
      aria-label={`Reliability: ${label}${percentage != null ? ` ${percentage}%` : ""}`}
    >
      <span>{label.replace(/_/g, " ")}</span>
      {percentage != null && <span>({percentage}%)</span>}
    </span>
  );
}
