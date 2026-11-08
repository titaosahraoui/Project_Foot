"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  HealthStatus,
  Pitch,
  ViewerActionQueueResponse,
  BookingDetailDto,
} from "@footconnect/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { generateIdempotencyKey } from "@/lib/idempotency";
import { OwnerNavigation } from "@/components/navigation/OwnerNavigation";
import { NeedsActionStrip } from "@/components/dashboard/NeedsActionStrip";
import { TodayTimeline } from "@/components/dashboard/TodayTimeline";
import { BookingDetailModal } from "@/components/bookings/BookingDetailModal";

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
  const queryClient = useQueryClient();
  const [selectedPitchId, setSelectedPitchId] = useState<string | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<BookingDetailDto | null>(null);
  const [isProcessingBooking, setIsProcessingBooking] = useState(false);

  const isAdmin = user?.roles?.includes("ADMIN") ?? false;

  // 1. Fetch Owner Pitches
  const { data: pitchesData } = useQuery<Pitch[]>({
    queryKey: ["owner-pitches"],
    queryFn: () => api.getMyPitches(),
    enabled: !!user,
    refetchInterval: 30000,
  });
  const pitches = pitchesData ?? [];

  // 2. Fetch Viewer Action Queue (Driven by unified action queue)
  const { data: actionQueue, isLoading: actionQueueLoading } = useQuery<ViewerActionQueueResponse>({
    queryKey: ["viewer-action-queue"],
    queryFn: () => api.getViewerActionQueue(),
    enabled: !!user,
    refetchInterval: 15000,
  });

  const handleOpenBookingById = async (bookingId: string) => {
    try {
      const b = await api.getBooking(bookingId);
      setSelectedBooking(b);
    } catch {
      // Fallback
    }
  };

  const handleConfirmBooking = async (bookingId: string) => {
    setIsProcessingBooking(true);
    const idempotencyKey = generateIdempotencyKey();
    try {
      await api.confirmBooking(bookingId, idempotencyKey);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["owner-today-bookings"] }),
        queryClient.invalidateQueries({ queryKey: ["viewer-action-queue"] }),
        queryClient.invalidateQueries({ queryKey: ["owner-actions"] }),
      ]);
    } finally {
      setIsProcessingBooking(false);
    }
  };

  const handleDeclineBooking = async (bookingId: string, reason?: string) => {
    setIsProcessingBooking(true);
    const idempotencyKey = generateIdempotencyKey();
    try {
      await api.declineBooking(bookingId, idempotencyKey, { reason });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["owner-today-bookings"] }),
        queryClient.invalidateQueries({ queryKey: ["viewer-action-queue"] }),
        queryClient.invalidateQueries({ queryKey: ["owner-actions"] }),
      ]);
    } finally {
      setIsProcessingBooking(false);
    }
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
      {/* 5-section Owner Navigation Drawer */}
      <OwnerNavigation />

      {/* Main Content Area */}
      <main id="main-content" className="flex-1 md:pl-64 flex flex-col min-h-screen pb-20 md:pb-8">
        {/* Top App Bar Header */}
        <header className="h-16 border-b border-white/5 bg-[#111412]/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <span className="md:hidden font-headline text-xl font-bold text-[#c3f400]">
              TODAY
            </span>
            <span className="hidden md:inline font-headline text-lg font-bold text-white tracking-wide uppercase">
              Today&apos;s Pitch Operations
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

        {/* Today Dashboard Canvas */}
        <div className="p-4 md:p-8 flex flex-col gap-6 max-w-7xl w-full mx-auto">
          {/* 1. Needs Action Strip (Pending Bookings, Outcomes Due, Scores Due) */}
          <NeedsActionStrip
            actionQueue={actionQueue}
            isLoading={actionQueueLoading}
            onSelectBooking={handleOpenBookingById}
          />

          {/* 2. Today Timeline: One timeline of today's Bookings across all Pitches */}
          <TodayTimeline
            pitches={pitches}
            selectedPitchId={selectedPitchId}
            onSelectPitch={setSelectedPitchId}
            onOpenBookingDetail={(b) => setSelectedBooking(b)}
            hasPendingActions={(actionQueue?.items?.length ?? 0) > 0}
          />
        </div>
      </main>

      {/* Booking Detail Modal */}
      {selectedBooking && (
        <BookingDetailModal
          bookingId={selectedBooking.id}
          initialBooking={selectedBooking}
          isOpen={!!selectedBooking}
          onClose={() => setSelectedBooking(null)}
          onConfirm={handleConfirmBooking}
          onDecline={handleDeclineBooking}
          isProcessing={isProcessingBooking}
        />
      )}
    </div>
  );
}
