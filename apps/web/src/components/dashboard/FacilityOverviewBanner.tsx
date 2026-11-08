"use client";

import React from "react";
import Link from "next/link";
import type { Pitch } from "@footconnect/shared";

interface FacilityOverviewBannerProps {
  pitches: Pitch[];
  isLoading: boolean;
  selectedPitchId: string | null;
  onSelectPitch: (pitchId: string | null) => void;
}

export function FacilityOverviewBanner({
  pitches,
  isLoading,
  selectedPitchId,
  onSelectPitch,
}: FacilityOverviewBannerProps) {
  if (isLoading) {
    return (
      <div
        className="layer-1 rounded-xl p-6 border border-white/5 animate-pulse h-36"
        aria-busy="true"
        aria-label="Loading facility overview"
      />
    );
  }

  // 1. Zero Pitches Case
  if (pitches.length === 0) {
    return (
      <div
        role="region"
        aria-labelledby="facility-overview-heading"
        className="layer-1 rounded-xl p-6 md:p-8 border-elite relative overflow-hidden flex flex-col md:flex-row items-start md:items-center justify-between gap-6"
      >
        <div className="z-10 max-w-2xl">
          <span className="font-mono text-xs font-semibold text-[#00fd93] uppercase tracking-wider">
            Stadium Facility Center
          </span>
          <h2
            id="facility-overview-heading"
            className="font-headline text-2xl md:text-3xl font-extrabold text-white mt-1"
          >
            No Football Pitches Registered
          </h2>
          <p className="text-xs md:text-sm text-[#c4c9ac] mt-1.5 leading-relaxed">
            You do not currently have any pitches listed on FootConnect. Add your facility to configure availability slots, receive player match challenges, and host competitive amateur fixtures with automated Elo updates.
          </p>
        </div>

        <div className="flex items-center gap-3 z-10 shrink-0">
          <Link
            href="/pitches/new"
            className="font-headline text-sm font-bold uppercase tracking-wider bg-[#c3f400] text-[#161e00] px-5 py-3 rounded-lg shadow-[0_0_15px_rgba(195,244,0,0.35)] hover:bg-[#abd600] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
          >
            + Register Your First Pitch
          </Link>
        </div>
      </div>
    );
  }

  // 2. One Pitch Case
  if (pitches.length === 1) {
    const pitch = pitches[0]!;

    return (
      <div
        role="region"
        aria-labelledby="facility-overview-heading"
        className="layer-1 rounded-xl p-6 border border-white/5 relative overflow-hidden flex flex-col md:flex-row items-start md:items-center justify-between gap-6"
      >
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-[#00fd93] uppercase tracking-wider">
              Single Venue Facility
            </span>
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-[#00fd93]/15 text-[#00fd93] border border-[#00fd93]/30">
              <span className="w-1.5 h-1.5 rounded-full bg-[#00fd93] animate-pulse" />
              100% OPERATIONAL
            </span>
          </div>

          <h2
            id="facility-overview-heading"
            className="font-headline text-2xl md:text-3xl font-extrabold text-white mt-1"
          >
            {pitch.name}
          </h2>
          <p className="text-xs text-[#c4c9ac] mt-1">
            📍 {pitch.address}, {pitch.city} • Surface: {pitch.surface.replace(/_/g, " ")} • Formats:{" "}
            {pitch.supportedFormats.length > 0
              ? pitch.supportedFormats.map((f) => f.replace(/_/g, " ")).join(", ")
              : "none yet"}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href={`/pitches/${pitch.id}/availability`}
            className="min-h-[44px] inline-flex items-center justify-center px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-white border border-white/10 font-headline text-xs font-bold uppercase tracking-wider transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
          >
            Availability Rules
          </Link>
          <Link
            href={`/pitches/${pitch.id}`}
            className="min-h-[44px] inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#c3f400] text-[#161e00] font-headline text-xs font-bold uppercase tracking-wider hover:bg-[#abd600] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
          >
            Manage Pitch
          </Link>
        </div>
      </div>
    );
  }

  // 3. Many Pitches Case (> 1)
  return (
    <div
      role="region"
      aria-labelledby="facility-overview-heading"
      className="layer-1 rounded-xl p-6 border border-white/5 flex flex-col gap-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-[#c3f400] uppercase tracking-wider">
              Multi-Pitch Operations
            </span>
            <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-[#c3f400]/20 text-[#c3f400] border border-[#c3f400]/40">
              {pitches.length} PITCHES ACTIVE
            </span>
          </div>
          <h2
            id="facility-overview-heading"
            className="font-headline text-2xl md:text-3xl font-extrabold text-white mt-1"
          >
            Stadium Network Facility Hub
          </h2>
          <p className="text-xs text-[#c4c9ac] mt-0.5">
            Filter schedule and action queues by stadium pitch, or manage network availability.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/pitches/new"
            className="min-h-[44px] inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#c3f400] text-[#161e00] font-headline text-xs font-bold uppercase tracking-wider hover:bg-[#abd600] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
          >
            + Add Another Pitch
          </Link>
        </div>
      </div>

      {/* Pitch Selector Filter Bar */}
      <div className="pt-3 border-t border-white/5 flex flex-wrap items-center gap-2">
        <span className="text-xs font-mono text-[#8e9379] mr-1">Filter Pitch:</span>
        <button
          type="button"
          onClick={() => onSelectPitch(null)}
          className={`min-h-[44px] px-4 py-2 rounded-md text-xs font-semibold font-headline transition-all inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400] ${
            selectedPitchId === null
              ? "bg-[#c3f400] text-[#161e00] shadow-[0_0_8px_rgba(195,244,0,0.3)]"
              : "bg-white/5 text-[#c4c9ac] hover:text-white hover:bg-white/10"
          }`}
          aria-pressed={selectedPitchId === null}
        >
          All Pitches ({pitches.length})
        </button>

        {pitches.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onSelectPitch(p.id)}
            className={`min-h-[44px] px-4 py-2 rounded-md text-xs font-semibold font-headline transition-all inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400] ${
              selectedPitchId === p.id
                ? "bg-[#c3f400] text-[#161e00] shadow-[0_0_8px_rgba(195,244,0,0.3)]"
                : "bg-white/5 text-[#c4c9ac] hover:text-white hover:bg-white/10"
            }`}
            aria-pressed={selectedPitchId === p.id}
          >
            🏟️ {p.name}
          </button>
        ))}
      </div>
    </div>
  );
}
