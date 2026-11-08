"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import type { TeamReliabilitySummary } from "@footconnect/shared";
import { api } from "@/lib/api";

interface TeamReliabilityBadgeProps {
  teamId?: string | null;
  summary?: TeamReliabilitySummary | null;
  className?: string;
}

export function TeamReliabilityBadge({
  teamId,
  summary: initialSummary,
  className = "",
}: TeamReliabilityBadgeProps) {
  const { data: fetchedSummary, isLoading } = useQuery<TeamReliabilitySummary>({
    queryKey: ["team-reliability", teamId],
    queryFn: () => (teamId ? api.getTeamReliability(teamId) : Promise.reject("No teamId")),
    enabled: !initialSummary && !!teamId,
    staleTime: 60000,
  });

  const summary = initialSummary ?? fetchedSummary;

  if (!teamId && !summary) return null;

  if (isLoading && !summary) {
    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono bg-white/5 text-[#8e9379] ${className}`}>
        ...
      </span>
    );
  }

  const label = summary?.label ?? "NEW";
  const percentage = summary?.percentage;

  let colorClasses = "bg-[#c3f400]/10 border-[#c3f400]/30 text-[#c3f400]";
  if (label === "RELIABLE") {
    colorClasses = "bg-[#00fd93]/10 border-[#00fd93]/30 text-[#00fd93]";
  } else if (label === "AT_RISK") {
    colorClasses = "bg-[#ff5449]/10 border-[#ff5449]/30 text-[#ff5449]";
  }

  const tooltip = summary
    ? `Reliability: ${label} (${percentage != null ? `${percentage}%` : "No matches yet"}), ${summary.completed} completed, ${summary.lateCancellations} late, ${summary.noShows} no-shows`
    : undefined;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold border tracking-wider uppercase ${colorClasses} ${className}`}
      title={tooltip}
      aria-label={`Reliability: ${label}${percentage != null ? ` ${percentage}%` : ""}`}
    >
      <span>{label}</span>
      {percentage != null && <span>({percentage}%)</span>}
    </span>
  );
}
