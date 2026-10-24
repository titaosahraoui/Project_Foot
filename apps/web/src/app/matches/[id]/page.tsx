"use client";

import React, { use, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type {
  FormatCode,
  MatchDetail,
  MatchLineupSnapshot,
  MatchLineupsResponse,
  MatchStatus,
} from "@footconnect/shared";
import { api } from "@/lib/api";
import { formatDzd } from "@/lib/format-money";
import { MatchResultSection } from "@/components/matches/MatchResultSection";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function MatchDetailPage({ params }: PageProps) {
  const { id: matchId } = use(params);
  const [activeLineupTab, setActiveLineupTab] = useState<"HOME" | "AWAY">("HOME");
  const [copiedShare, setCopiedShare] = useState(false);

  // 1. Query match details
  const {
    data: match,
    isLoading: isMatchLoading,
    error: matchError,
    refetch: refetchMatch,
  } = useQuery<MatchDetail>({
    queryKey: ["match", matchId],
    queryFn: () => api.getMatch(matchId),
    enabled: !!matchId,
  });

  // 2. Query match lineups
  const {
    data: lineups,
    isLoading: isLineupsLoading,
    error: lineupsError,
    refetch: refetchLineups,
  } = useQuery<MatchLineupsResponse>({
    queryKey: ["match-lineups", matchId],
    queryFn: () => api.getMatchLineups(matchId),
    enabled: !!matchId,
  });

  const isForbidden =
    (matchError as any)?.status === 403 ||
    matchError?.message?.toLowerCase().includes("forbidden") ||
    matchError?.message?.toLowerCase().includes("permission");

  const homeSnapshot: MatchLineupSnapshot | null = lineups?.homeTeam?.current ?? null;
  const awaySnapshot: MatchLineupSnapshot | null = lineups?.awayTeam?.current ?? null;
  const activeSnapshot = activeLineupTab === "HOME" ? homeSnapshot : awaySnapshot;

  const handleCopyShare = () => {
    if (!match) return;
    const lines = [
      `⚽ FOOTCONNECT FIXTURE`,
      `🏆 ${match.homeTeam.name} vs ${match.awayTeam.name}`,
      `📅 Date: ${match.algiersDateLabel}`,
      `⏰ Kickoff: ${match.algiersTimeRangeLabel} (Africa/Algiers, UTC+1)`,
      `🏟 Venue: ${match.pitch.name} (${match.pitch.city})`,
      `📍 Address: ${match.pitch.address || match.pitch.city}`,
      `📐 Format: ${match.format.replace(/_/g, " ")}`,
      `💰 Pitch Fee: ${formatDzd(match.priceAmountMinor)} (${match.paymentStatus})`,
      `⚡ Status: ${match.status.replace(/_/g, " ")}`,
    ];
    void navigator.clipboard.writeText(lines.join("\n"));
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 3000);
  };

  const getStatusBadge = (status: MatchStatus) => {
    switch (status) {
      case "SCHEDULED":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-[#00fd93]/15 text-[#00fd93] border border-[#00fd93]/30">
            <span className="w-2 h-2 rounded-full bg-[#00fd93] animate-pulse" />
            CONFIRMED FIXTURE
          </span>
        );
      case "CANCELLED":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-[#ff5449]/15 text-[#ff5449] border border-[#ff5449]/30">
            CANCELLED
          </span>
        );
      case "NO_SHOW":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-[#ffb200]/15 text-[#ffb200] border border-[#ffb200]/30">
            NO-SHOW
          </span>
        );
      case "VERIFIED":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-[#00fd93]/20 text-[#00fd93] border border-[#00fd93]/40">
            VERIFIED
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-white/10 text-[#c4c9ac] border border-white/10">
            {status.replace(/_/g, " ")}
          </span>
        );
    }
  };

  // 1. Loading State
  if (isMatchLoading) {
    return (
      <div className="min-h-screen bg-[#0A0F0A] bg-grid-pattern text-white flex flex-col items-center justify-center p-6">
        <div className="w-10 h-10 border-3 border-[#c3f400] border-t-transparent rounded-full animate-spin mb-4" />
        <h2 className="font-headline text-xl font-bold text-white tracking-wide">
          LOADING MATCH FIXTURE…
        </h2>
        <p className="text-xs text-[#8e9379] font-mono mt-1">
          Synchronizing tactical lineups and pitch booking details
        </p>
      </div>
    );
  }

  // 2. Forbidden State (403)
  if (isForbidden) {
    return (
      <div className="min-h-screen bg-[#0A0F0A] bg-grid-pattern text-white flex flex-col items-center justify-center p-6">
        <div className="layer-1 rounded-2xl p-8 border border-[#ff5449]/30 max-w-lg w-full text-center">
          <div className="w-16 h-16 rounded-full bg-[#ff5449]/10 border border-[#ff5449]/30 mx-auto flex items-center justify-center text-3xl mb-4">
            🔒
          </div>
          <h2 className="font-headline text-2xl font-bold text-[#ffb4ab]">
            ACCESS RESTRICTED (403)
          </h2>
          <p className="text-sm text-[#c4c9ac] mt-2 mb-6">
            You do not have permission to view this fixture. Match fixtures are accessible only to participating squad captains, players, the pitch facility owner, or administrators.
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              onClick={() => void refetchMatch()}
              className="px-5 py-2.5 bg-[#272b29] hover:bg-[#343a37] text-white rounded-lg text-xs font-headline font-bold uppercase transition-all"
            >
              Retry
            </button>
            <Link
              href="/"
              className="px-5 py-2.5 bg-[#c3f400] text-[#161e00] hover:bg-[#abd600] rounded-lg text-xs font-headline font-bold uppercase transition-all"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // 3. Error or Not Found
  if (matchError || !match) {
    return (
      <div className="min-h-screen bg-[#0A0F0A] bg-grid-pattern text-white flex flex-col items-center justify-center p-6">
        <div className="layer-1 rounded-2xl p-8 border border-[#ff5449]/30 max-w-lg w-full text-center">
          <div className="w-16 h-16 rounded-full bg-[#ff5449]/10 border border-[#ff5449]/30 mx-auto flex items-center justify-center text-3xl mb-4">
            ⚠️
          </div>
          <h2 className="font-headline text-2xl font-bold text-[#ffb4ab]">
            FIXTURE NOT FOUND
          </h2>
          <p className="text-sm text-[#c4c9ac] mt-2 mb-6">
            {matchError instanceof Error ? matchError.message : "The requested fixture does not exist or could not be loaded."}
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              onClick={() => void refetchMatch()}
              className="px-5 py-2.5 bg-[#272b29] hover:bg-[#343a37] text-white rounded-lg text-xs font-headline font-bold uppercase transition-all"
            >
              Retry
            </button>
            <Link
              href="/"
              className="px-5 py-2.5 bg-[#c3f400] text-[#161e00] hover:bg-[#abd600] rounded-lg text-xs font-headline font-bold uppercase transition-all"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isCancelled = match.status === "CANCELLED";
  const isNoShow = match.status === "NO_SHOW";

  return (
    <div className="min-h-screen bg-[#0A0F0A] bg-grid-pattern text-white flex flex-col">
      {/* Top Header */}
      <header className="h-16 border-b border-white/5 bg-[#111412]/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-20">
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="flex items-center gap-2 text-xs font-headline font-bold uppercase text-[#c4c9ac] hover:text-[#c3f400] transition-colors"
          >
            <span>←</span>
            <span>BACK TO HUB</span>
          </Link>
          <span className="text-white/20">|</span>
          <span className="font-mono text-xs text-[#8e9379] uppercase">
            MATCH FIXTURE #{match.id.slice(0, 8)}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/5 font-mono text-xs text-[#c4c9ac] border border-white/5">
            <span>🔒</span> READ-ONLY INSPECTION
          </span>
          <button
            onClick={handleCopyShare}
            className="px-3.5 py-1.5 rounded-lg bg-[#272b29] hover:bg-[#343a37] text-white font-headline text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-1.5"
          >
            <span>📋</span>
            <span>{copiedShare ? "COPIED!" : "SHARE FIXTURE"}</span>
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-6 md:p-8 flex flex-col gap-6">
        {/* Cancelled or No-Show Banners */}
        {isCancelled && (
          <div className="p-4 rounded-xl bg-[#ff5449]/10 border border-[#ff5449]/30 flex items-center gap-3 text-[#ffb4ab]">
            <span className="text-2xl">🛑</span>
            <div>
              <div className="font-headline text-base font-bold uppercase">
                THIS MATCH WAS CANCELLED
              </div>
              <div className="text-xs text-[#c4c9ac] mt-0.5">
                The scheduled pitch booking slot has been released back into facility availability.
              </div>
            </div>
          </div>
        )}

        {isNoShow && (
          <div className="p-4 rounded-xl bg-[#ffb200]/10 border border-[#ffb200]/30 flex items-center gap-3 text-[#ffb200]">
            <span className="text-2xl">⚠️</span>
            <div>
              <div className="font-headline text-base font-bold uppercase">
                NO-SHOW RECORDED FOR THIS FIXTURE
              </div>
              <div className="text-xs text-[#c4c9ac] mt-0.5">
                One or more participating teams failed to attend at kickoff time.
              </div>
            </div>
          </div>
        )}

        {/* Matchup Hero Card */}
        <div className="layer-1 rounded-2xl p-6 md:p-8 border border-white/5 relative overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-white/5">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-[#c3f400] uppercase tracking-wider">
                FOOTCONNECT SANCTIONED FIXTURE
              </span>
              <span className="font-mono text-xs text-[#8e9379]">·</span>
              <span className="font-mono text-xs text-[#8e9379]">
                AFRICA/ALGIERS LOCAL TIME
              </span>
            </div>
            <div>{getStatusBadge(match.status)}</div>
          </div>

          {/* Teams Header */}
          <div className="grid grid-cols-1 md:grid-cols-3 items-center gap-8 py-8">
            {/* Home Team */}
            <div className="flex flex-col items-center md:items-start text-center md:text-left gap-2">
              <div className="w-16 h-16 rounded-full bg-[#1d201e] border-2 border-[#c3f400] flex items-center justify-center font-display text-2xl font-bold text-[#c3f400] shadow-[0_0_20px_rgba(195,244,0,0.25)]">
                {match.homeTeam.name.slice(0, 2).toUpperCase()}
              </div>
              <h2 className="font-headline text-2xl md:text-3xl font-extrabold text-white mt-2 leading-none">
                {match.homeTeam.name.toUpperCase()}
              </h2>
              <div className="font-mono text-xs font-bold text-[#c3f400]">
                ELO {match.homeTeam.elo}
              </div>
              <div className="font-mono text-xs text-[#8e9379]">
                Captain: <span className="text-white">{match.homeCaptain.displayName}</span>
              </div>
            </div>

            {/* Match Center: Kickoff & Schedule */}
            <div className="flex flex-col items-center justify-center text-center gap-2">
              <div className="px-4 py-1.5 rounded-full bg-[#272b29] border border-white/10 font-headline text-sm font-bold text-[#c4c9ac]">
                VS
              </div>
              <div className="font-headline text-3xl font-extrabold text-[#c3f400] mt-1 tracking-wider">
                {match.algiersKickoffLabel}
              </div>
              <div className="font-headline text-sm font-bold text-white tracking-wide">
                {match.algiersDateLabel}
              </div>
              <div className="font-mono text-xs text-[#8e9379]">
                Window: {match.algiersTimeRangeLabel}
              </div>
            </div>

            {/* Away Team */}
            <div className="flex flex-col items-center md:items-end text-center md:text-right gap-2">
              <div className="w-16 h-16 rounded-full bg-[#1d201e] border-2 border-[#ffb200] flex items-center justify-center font-display text-2xl font-bold text-[#ffb200] shadow-[0_0_20px_rgba(255,178,0,0.25)]">
                {match.awayTeam.name.slice(0, 2).toUpperCase()}
              </div>
              <h2 className="font-headline text-2xl md:text-3xl font-extrabold text-white mt-2 leading-none">
                {match.awayTeam.name.toUpperCase()}
              </h2>
              <div className="font-mono text-xs font-bold text-[#ffb200]">
                ELO {match.awayTeam.elo}
              </div>
              <div className="font-mono text-xs text-[#8e9379]">
                Captain: <span className="text-white">{match.awayCaptain.displayName}</span>
              </div>
            </div>
          </div>

          {/* Quick Logistics Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-6 border-t border-white/5 text-xs font-mono">
            <div>
              <div className="text-[#8e9379] uppercase">Venue Pitch</div>
              <div className="font-semibold text-white mt-1">{match.pitch.name}</div>
              <div className="text-[11px] text-[#8e9379]">{match.pitch.city}</div>
            </div>
            <div>
              <div className="text-[#8e9379] uppercase">Pitch Surface</div>
              <div className="font-semibold text-white mt-1">
                {match.pitch.surface.replace(/_/g, " ")}
              </div>
              <div className="text-[11px] text-[#8e9379]">{match.format.replace(/_/g, " ")}</div>
            </div>
            <div>
              <div className="text-[#8e9379] uppercase">Facility Fee</div>
              <div className="font-semibold text-[#00fd93] mt-1">
                {formatDzd(match.priceAmountMinor)}
              </div>
              <div className="text-[11px] text-[#8e9379] uppercase">{match.paymentStatus}</div>
            </div>
            <div>
              <div className="text-[#8e9379] uppercase">Pitch Owner</div>
              <div className="font-semibold text-white mt-1">
                {match.pitchOwner.displayName}
              </div>
              <div className="text-[11px] text-[#8e9379]">Verified Partner</div>
            </div>
          </div>
        </div>

        {/* Three-Party Result Consensus Section */}
        <MatchResultSection match={match} onUpdated={() => void refetchMatch()} />

        {/* Read-Only Lineup & Tactical Section */}
        <div className="layer-1 rounded-2xl p-6 md:p-8 border border-white/5 flex flex-col gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/5">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold text-[#c3f400] uppercase tracking-wider">
                  TACTICAL SQUAD LINEUPS
                </span>
                {activeSnapshot && (
                  <span className="font-mono text-[10px] text-[#00fd93] bg-[#00fd93]/10 px-2 py-0.5 rounded border border-[#00fd93]/20">
                    VERSION {activeSnapshot.version}
                  </span>
                )}
              </div>
              <h3 className="font-headline text-2xl font-bold text-white mt-1">
                STARTING FORMATIONS & ROSTER
              </h3>
            </div>

            {/* Team Lineup Tab Switcher */}
            <div className="flex items-center gap-1.5 bg-[#141815] p-1 rounded-lg border border-white/5 text-xs font-headline font-semibold">
              <button
                onClick={() => setActiveLineupTab("HOME")}
                className={`px-4 py-2 rounded-md transition-all ${
                  activeLineupTab === "HOME"
                    ? "bg-[#272b29] text-[#c3f400] shadow-sm"
                    : "text-[#c4c9ac] hover:text-white"
                }`}
              >
                {match.homeTeam.name}
              </button>
              <button
                onClick={() => setActiveLineupTab("AWAY")}
                className={`px-4 py-2 rounded-md transition-all ${
                  activeLineupTab === "AWAY"
                    ? "bg-[#272b29] text-[#ffb200] shadow-sm"
                    : "text-[#c4c9ac] hover:text-white"
                }`}
              >
                {match.awayTeam.name}
              </button>
            </div>
          </div>

          {/* Active Lineup Snapshot Details */}
          {activeSnapshot ? (
            <div className="flex flex-col gap-6">
              {/* Formation Pitch Board Visualization */}
              <div className="bg-[#111412] rounded-xl p-5 border border-white/5">
                <div className="flex items-center justify-between mb-4">
                  <span className="font-mono text-xs text-[#c4c9ac]">
                    TACTICAL SHAPE:{" "}
                    <strong className="text-[#c3f400] font-headline text-sm font-bold">
                      {activeSnapshot.formationCode}
                    </strong>
                  </span>
                  <span className="font-mono text-xs text-[#8e9379]">
                    {activeSnapshot.players.length} Assigned Starters
                  </span>
                </div>

                {/* Football Pitch Graphic Canvas */}
                <div className="relative w-full h-80 rounded-xl bg-gradient-to-b from-[#142318] to-[#0c170f] border-2 border-[#8e9379]/30 flex flex-col justify-between p-6 overflow-hidden shadow-inner">
                  {/* Field Markings */}
                  <div className="absolute inset-0 pointer-events-none">
                    {/* Center Line */}
                    <div className="absolute top-1/2 left-0 right-0 h-0.5 bg-[#8e9379]/30 -translate-y-1/2" />
                    {/* Center Circle */}
                    <div className="absolute top-1/2 left-1/2 w-28 h-28 rounded-full border border-[#8e9379]/30 -translate-x-1/2 -translate-y-1/2" />
                    {/* Penalty Boxes */}
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-44 h-16 border-b border-x border-[#8e9379]/20" />
                    <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-44 h-16 border-t border-x border-[#8e9379]/20" />
                  </div>

                  {/* Player Positions Overlay */}
                  <div className="relative z-10 w-full h-full flex flex-wrap items-center justify-around gap-4">
                    {activeSnapshot.players.map((player) => (
                      <div
                        key={player.id}
                        className="flex flex-col items-center gap-1.5 p-2 rounded-lg bg-[#0c0f0d]/80 backdrop-blur-sm border border-white/10 shadow-lg"
                      >
                        <div className="w-10 h-10 rounded-full bg-[#1d201e] border-2 border-[#c3f400] flex items-center justify-center font-headline text-xs font-bold text-[#c3f400]">
                          {player.positionCode}
                        </div>
                        <span className="font-headline text-xs font-bold text-white max-w-[90px] truncate">
                          {player.displayName}
                        </span>
                        <span className="font-mono text-[9px] text-[#8e9379] uppercase">
                          {player.primaryPosition || player.positionCode}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Roster Cards Grid */}
              <div>
                <h4 className="font-headline text-sm font-bold text-[#c4c9ac] uppercase tracking-wider mb-3">
                  PUBLISHED STARTING SQUAD
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  {activeSnapshot.players.map((p) => (
                    <div
                      key={p.id}
                      className="p-3.5 rounded-xl bg-[#141815] border border-white/5 flex items-center gap-3"
                    >
                      <div className="w-10 h-10 rounded-lg bg-[#1d201e] border border-[#c3f400]/40 flex items-center justify-center font-headline text-sm font-bold text-[#c3f400]">
                        {p.positionCode}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-headline text-sm font-bold text-white truncate">
                          {p.displayName}
                        </div>
                        <div className="font-mono text-[11px] text-[#8e9379] truncate">
                          Position: {p.primaryPosition || p.positionCode}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="py-16 border border-dashed border-white/10 rounded-xl flex flex-col items-center justify-center text-center p-6">
              <span className="text-3xl mb-2">📋</span>
              <h4 className="font-headline text-lg font-bold text-white">
                NO LINEUP SUBMITTED YET
              </h4>
              <p className="text-xs text-[#c4c9ac] max-w-sm mt-1">
                The squad captain has not yet published their tactical lineup snapshot for this fixture. Starting rosters can be updated until match kickoff.
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
