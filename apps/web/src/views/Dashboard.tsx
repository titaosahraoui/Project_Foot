"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { HealthStatus, Pitch, OwnerActionsResponse } from "@footconnect/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { FacilityOverviewBanner } from "@/components/dashboard/FacilityOverviewBanner";
import { TodayScheduleCard } from "@/components/dashboard/TodayScheduleCard";
import { PendingBookingsCard } from "@/components/dashboard/PendingBookingsCard";
import { OutcomeReportsDueCard } from "@/components/dashboard/OutcomeReportsDueCard";
import { ScoreSubmissionsDueCard } from "@/components/dashboard/ScoreSubmissionsDueCard";
import { ActiveDisputesCard } from "@/components/dashboard/ActiveDisputesCard";
import { AdminQueuesCard } from "@/components/dashboard/AdminQueuesCard";

function ApiStatus() {
  const { data, isLoading, isError } = useQuery<HealthStatus>({
    queryKey: ["health"],
    queryFn: () => api.health(),
    retry: false,
  });

  if (isLoading) return <span className="text-[#8e9379]">checking API…</span>;
  if (isError || !data) return <span className="text-[#ffb4ab]">API unreachable</span>;

  const color =
    data.status === "ok"
      ? "text-[#00fd93]"
      : data.status === "degraded"
        ? "text-[#ffb200]"
        : "text-[#ffb4ab]";

  return (
    <span className={`text-xs font-mono font-medium ${color}`}>
      LIVE SYSTEM: {data.status.toUpperCase()} · DB {data.db ? "✓" : "✗"} · REDIS{" "}
      {data.redis ? "✓" : "✗"}
    </span>
  );
}

export function Dashboard() {
  const { user, loading, logout } = useAuth();
  const [selectedPitchId, setSelectedPitchId] = useState<string | null>(null);

  const isAdmin = user?.roles?.includes("ADMIN") ?? false;

  // 1. Fetch Owner Pitches (Handles 0, 1, and many pitches)
  const { data: pitchesData, isLoading: loadingPitches } = useQuery<Pitch[]>({
    queryKey: ["owner-pitches"],
    queryFn: () => api.getMyPitches(),
    enabled: !!user,
    refetchInterval: 30000,
  });
  const pitches = pitchesData ?? [];

  // 2. Fetch Owner Action Queues (Pending Bookings, Outcomes Due, Scores Due, Active Disputes)
  const {
    data: actionsData,
    isLoading: actionsLoading,
    isError: actionsError,
    error: actionsErrObj,
    refetch: refetchActions,
  } = useQuery<OwnerActionsResponse>({
    queryKey: ["owner-actions"],
    queryFn: () => api.getOwnerActions(),
    enabled: !!user,
    refetchInterval: 15000,
  });

  const counts = actionsData?.counts ?? {
    pendingBookings: 0,
    outcomeReportsDue: 0,
    scoreSubmissionsDue: 0,
    activeDisputes: 0,
    total: 0,
  };

  // Unauthenticated Visitor View
  if (!loading && !user) {
    return (
      <div className="flex min-h-screen bg-[#0A0F0A] bg-grid-pattern flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-full bg-[#1d201e] border border-[#8e9379]/40 flex items-center justify-center font-headline text-2xl font-bold text-[#c3f400] shadow-[0_0_20px_rgba(195,244,0,0.3)] mb-4">
          FC
        </div>
        <h1 className="font-headline text-4xl sm:text-5xl font-extrabold text-white tracking-tight">
          ARENA OWNER OPERATIONS HUB
        </h1>
        <p className="text-sm md:text-base text-[#c4c9ac] max-w-xl mt-3">
          Manage astroturf and turf pitches, accept real-time team match challenges, record attendance outcome reports, and oversee verified score consensus.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-4 mt-8">
          <Link
            href="/login"
            className="font-headline text-base font-bold uppercase tracking-wider bg-[#c3f400] text-[#161e00] px-8 py-3 rounded-lg shadow-[0_0_15px_rgba(195,244,0,0.35)] hover:bg-[#abd600] transition-all"
          >
            Sign In to Hub
          </Link>
        </div>

        <div className="mt-12">
          <ApiStatus />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#0A0F0A] bg-grid-pattern">
      {/* Navigation Drawer (Desktop) */}
      <aside
        aria-label="Owner navigation drawer"
        className="hidden md:flex flex-col w-64 border-r border-white/10 bg-[#0c0f0d] py-6 px-4 fixed h-full z-30"
      >
        <div className="flex items-center gap-3 px-3 mb-8">
          <div className="w-10 h-10 rounded-full bg-[#1d201e] border border-[#8e9379]/40 flex items-center justify-center font-headline text-lg font-bold text-[#c3f400] shadow-[0_0_12px_rgba(195,244,0,0.25)]">
            FC
          </div>
          <div>
            <h1 className="font-headline text-xl font-bold tracking-tight text-[#c3f400] leading-none m-0">
              ARENA HUB
            </h1>
            <p className="font-mono text-[10px] text-[#c4c9ac] tracking-wider uppercase m-0 mt-0.5">
              Pitch Operations
            </p>
          </div>
        </div>

        <nav aria-label="Main sidebar navigation" className="flex-1 flex flex-col gap-1.5">
          <Link
            href="/"
            className="min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-lg bg-[#272b29]/80 border-l-4 border-[#c3f400] text-[#c3f400] font-headline text-sm font-semibold tracking-wide transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
          >
            <span>⚡</span>
            <span>DASHBOARD</span>
          </Link>
          <Link
            href="/pitches"
            className="min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-[#c4c9ac] hover:text-white hover:bg-[#1d201e] font-headline text-sm font-semibold tracking-wide transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
          >
            <span>🏟️</span>
            <span>MY PITCHES ({pitches.length})</span>
          </Link>
          <a
            href="#schedule"
            className="min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-[#c4c9ac] hover:text-white hover:bg-[#1d201e] font-headline text-sm font-semibold tracking-wide transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
          >
            <span>📅</span>
            <span>TODAY&apos;S SCHEDULE</span>
          </a>
          <a
            href="#pending-bookings"
            className="min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-lg text-[#c4c9ac] hover:text-white hover:bg-[#1d201e] font-headline text-sm font-semibold tracking-wide transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
          >
            <div className="flex items-center gap-3">
              <span>📋</span>
              <span>BOOKINGS</span>
            </div>
            {counts.pendingBookings > 0 && (
              <span className="font-mono text-xs px-1.5 py-0.2 rounded bg-[#c3f400] text-[#161e00] font-bold">
                {counts.pendingBookings}
              </span>
            )}
          </a>
          <a
            href="#outcomes-due"
            className="min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-lg text-[#c4c9ac] hover:text-white hover:bg-[#1d201e] font-headline text-sm font-semibold tracking-wide transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
          >
            <div className="flex items-center gap-3">
              <span>🛡️</span>
              <span>OUTCOMES DUE</span>
            </div>
            {counts.outcomeReportsDue > 0 && (
              <span className="font-mono text-xs px-1.5 py-0.2 rounded bg-[#00fd93] text-[#00391d] font-bold">
                {counts.outcomeReportsDue}
              </span>
            )}
          </a>
          <a
            href="#scores-due"
            className="min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-lg text-[#c4c9ac] hover:text-white hover:bg-[#1d201e] font-headline text-sm font-semibold tracking-wide transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
          >
            <div className="flex items-center gap-3">
              <span>⚽</span>
              <span>SCORES DUE</span>
            </div>
            {counts.scoreSubmissionsDue > 0 && (
              <span className="font-mono text-xs px-1.5 py-0.2 rounded bg-[#ffb200] text-[#1f1400] font-bold">
                {counts.scoreSubmissionsDue}
              </span>
            )}
          </a>
          <a
            href="#active-disputes"
            className="min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-lg text-[#c4c9ac] hover:text-white hover:bg-[#1d201e] font-headline text-sm font-semibold tracking-wide transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
          >
            <div className="flex items-center gap-3">
              <span>⚖️</span>
              <span>DISPUTES</span>
            </div>
            {counts.activeDisputes > 0 && (
              <span className="font-mono text-xs px-1.5 py-0.2 rounded bg-[#ff5449] text-white font-bold">
                {counts.activeDisputes}
              </span>
            )}
          </a>

          {/* Admin Queues Sidebar Link */}
          {isAdmin && (
            <div className="mt-4 pt-4 border-t border-white/10 flex flex-col gap-1.5">
              <span className="px-3.5 text-[10px] font-mono font-bold uppercase text-[#c3f400] tracking-wider">
                Admin Controls
              </span>
              <Link
                href="/admin/disputes"
                className="min-h-[44px] flex items-center gap-3 px-3.5 py-2 rounded-lg text-[#c4c9ac] hover:text-[#c3f400] hover:bg-[#1d201e] font-headline text-xs font-semibold tracking-wide transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
              >
                <span>⚖️</span>
                <span>OUTCOME QUEUE</span>
              </Link>
              <Link
                href="/admin/match-disputes"
                className="min-h-[44px] flex items-center gap-3 px-3.5 py-2 rounded-lg text-[#c4c9ac] hover:text-[#ffb200] hover:bg-[#1d201e] font-headline text-xs font-semibold tracking-wide transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
              >
                <span>🏆</span>
                <span>MATCH QUEUE</span>
              </Link>
              <Link
                href="/admin/pitch-owners/create"
                className="min-h-[44px] flex items-center gap-3 px-3.5 py-2 rounded-lg text-[#c4c9ac] hover:text-[#c3f400] hover:bg-[#1d201e] font-headline text-xs font-semibold tracking-wide transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
              >
                <span>👥</span>
                <span>PITCH OWNERS</span>
              </Link>
            </div>
          )}

          <div className="mt-auto">
            <Link
              href="/profile"
              className="min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-[#c4c9ac] hover:text-white hover:bg-[#1d201e] font-headline text-sm font-semibold tracking-wide transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
            >
              <span>⚙️</span>
              <span>SETTINGS</span>
            </Link>
          </div>
        </nav>

        <div className="pt-4 border-t border-white/5 px-2">
          <ApiStatus />
        </div>
      </aside>

      {/* Main Content Area */}
      <main id="main-content" className="flex-1 md:pl-64 flex flex-col min-h-screen">
        {/* Top App Bar Header */}
        <header className="h-16 border-b border-white/5 bg-[#111412]/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <span className="md:hidden font-headline text-xl font-bold text-[#c3f400]">
              ARENA HUB
            </span>
            <span className="hidden md:inline font-headline text-lg font-bold text-white tracking-wide uppercase">
              Stadium Infrastructure & Action Center
            </span>
            <span className="hidden lg:inline text-xs font-mono text-[#8e9379] bg-white/5 px-2 py-0.5 rounded">
              Africa/Algiers (UTC+1)
            </span>
          </div>

          <div className="flex items-center gap-4">
            {loading ? (
              <span className="text-xs text-[#8e9379]">Loading session.</span>
            ) : user ? (
              <div className="flex items-center gap-3">
                <span className="text-xs text-[#c4c9ac] hidden sm:inline">
                  Signed in as <strong className="text-white">{user.displayName}</strong>
                  {isAdmin && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#c3f400] text-[#161e00] font-bold">
                      ADMIN
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="min-h-[44px] inline-flex items-center text-xs font-semibold px-4 py-2 rounded-md border border-white/10 text-[#c4c9ac] hover:text-white hover:border-white/20 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="min-h-[44px] inline-flex items-center font-headline text-sm font-bold uppercase tracking-wider bg-[#c3f400] text-[#161e00] px-5 py-2.5 rounded-md glow-neon transition-all hover:bg-[#abd600] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Sign In
              </Link>
            )}
          </div>
        </header>

        {/* Dashboard Canvas */}
        <div className="p-6 md:p-8 flex flex-col gap-8 max-w-7xl">
          {/* 1. Facility Status Banner (Zero, One, and Many Pitches handling) */}
          <FacilityOverviewBanner
            pitches={pitches}
            isLoading={loadingPitches}
            selectedPitchId={selectedPitchId}
            onSelectPitch={setSelectedPitchId}
          />

          {/* 2. Action Metrics Summary Overview */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Action queues summary metrics">
            <div className="layer-1 rounded-xl p-4 border border-white/5 flex flex-col justify-between">
              <span className="text-[#8e9379] font-mono text-xs uppercase tracking-wider">
                Pending Bookings
              </span>
              <div className="font-mono text-3xl font-bold text-[#c3f400] mt-1.5">
                {counts.pendingBookings}
              </div>
              <span className="text-[11px] text-[#c4c9ac] mt-1">Awaiting confirmation</span>
            </div>

            <div className="layer-1 rounded-xl p-4 border border-white/5 flex flex-col justify-between">
              <span className="text-[#8e9379] font-mono text-xs uppercase tracking-wider">
                Outcomes Due
              </span>
              <div className="font-mono text-3xl font-bold text-[#00fd93] mt-1.5">
                {counts.outcomeReportsDue}
              </div>
              <span className="text-[11px] text-[#c4c9ac] mt-1">24h attendance window</span>
            </div>

            <div className="layer-1 rounded-xl p-4 border border-white/5 flex flex-col justify-between">
              <span className="text-[#8e9379] font-mono text-xs uppercase tracking-wider">
                Scores Due
              </span>
              <div className="font-mono text-3xl font-bold text-[#ffb200] mt-1.5">
                {counts.scoreSubmissionsDue}
              </div>
              <span className="text-[11px] text-[#c4c9ac] mt-1">Consensus participation</span>
            </div>

            <div className="layer-1 rounded-xl p-4 border border-white/5 flex flex-col justify-between">
              <span className="text-[#8e9379] font-mono text-xs uppercase tracking-wider">
                Active Disputes
              </span>
              <div className="font-mono text-3xl font-bold text-[#ff5449] mt-1.5">
                {counts.activeDisputes}
              </div>
              <span className="text-[11px] text-[#c4c9ac] mt-1">Contested claims</span>
            </div>
          </div>

          {/* 3. ADMIN Resolution Queues (Only for ADMIN users) */}
          {isAdmin && (
            <div id="admin-queues">
              <AdminQueuesCard />
            </div>
          )}

          {/* 4. Today's Schedule Card */}
          <div id="schedule">
            <TodayScheduleCard pitchIdFilter={selectedPitchId} />
          </div>

          {/* 5. Pending Booking Requests Card */}
          <div id="pending-bookings">
            <PendingBookingsCard
              items={actionsData?.pendingBookings ?? []}
              isLoading={actionsLoading}
              isError={actionsError}
              error={actionsErrObj}
              onRetry={() => void refetchActions()}
              pitchIdFilter={selectedPitchId}
            />
          </div>

          {/* 6. Outcome Reports Due Card */}
          <div id="outcomes-due">
            <OutcomeReportsDueCard
              items={actionsData?.outcomeReportsDue ?? []}
              isLoading={actionsLoading}
              isError={actionsError}
              error={actionsErrObj}
              onRetry={() => void refetchActions()}
              pitchIdFilter={selectedPitchId}
            />
          </div>

          {/* 7. Score Submissions Due Card */}
          <div id="scores-due">
            <ScoreSubmissionsDueCard
              items={actionsData?.scoreSubmissionsDue ?? []}
              isLoading={actionsLoading}
              isError={actionsError}
              error={actionsErrObj}
              onRetry={() => void refetchActions()}
              pitchIdFilter={selectedPitchId}
            />
          </div>

          {/* 8. Active Disputes Card */}
          <div id="active-disputes">
            <ActiveDisputesCard
              items={actionsData?.activeDisputes ?? []}
              isLoading={actionsLoading}
              isError={actionsError}
              error={actionsErrObj}
              onRetry={() => void refetchActions()}
              pitchIdFilter={selectedPitchId}
              isAdmin={isAdmin}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
