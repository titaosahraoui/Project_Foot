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
import { api, isStateConflict } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useCommandKeys } from "@/lib/idempotency";
import { invalidateOwnerBookingQueries } from "@/lib/booking-queries";
import { OwnerShell } from "@/components/navigation/OwnerShell";
import { NeedsActionStrip } from "@/components/dashboard/NeedsActionStrip";
import { TodayTimeline } from "@/components/dashboard/TodayTimeline";
import { BookingDetailModal } from "@/components/bookings/BookingDetailModal";

function ApiStatus() {
  const { data, isLoading, isError } = useQuery<HealthStatus>({
    queryKey: ["health"],
    queryFn: () => api.health(),
    retry: false,
  });

  if (isLoading) return <span className="text-outline">checking API…</span>;
  if (isError || !data) return <span className="text-error">API unreachable</span>;

  const color =
    data.status === "ok"
      ? "text-success"
      : data.status === "degraded"
        ? "text-warning"
        : "text-error";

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
  const commandKeys = useCommandKeys();
  const [selectedPitchId, setSelectedPitchId] = useState<string | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<BookingDetailDto | null>(null);
  const [isProcessingBooking, setIsProcessingBooking] = useState(false);

  const isAdmin = user?.roles?.includes("ADMIN") ?? false;

  // 1. Fetch Owner Pitches
  const { data: pitchesData } = useQuery<Pitch[]>({
    queryKey: ["owner-pitches"],
    queryFn: () => api.getMyPitches(),
    enabled: !!user,
  });
  const pitches = pitchesData ?? [];

  // 2. Fetch Viewer Action Queue (Driven by unified action queue)
  const { data: actionQueue, isLoading: actionQueueLoading } = useQuery<ViewerActionQueueResponse>({
    queryKey: ["viewer-action-queue"],
    queryFn: () => api.getViewerActionQueue(),
    enabled: !!user,
  });

  const handleOpenBookingById = async (bookingId: string) => {
    try {
      const b = await api.getBooking(bookingId);
      setSelectedBooking(b);
    } catch {
      // Fallback
    }
  };

  // Errors propagate to BookingDetailModal, which shows them
  const runBookingCommand = async (command: string, bookingId: string, send: (key: string) => Promise<unknown>) => {
    setIsProcessingBooking(true);
    try {
      await send(commandKeys.keyFor(command));
      commandKeys.settle(command);
      await invalidateOwnerBookingQueries(queryClient, { bookingId });
    } catch (err) {
      if (isStateConflict(err)) commandKeys.settle(command);
      throw err;
    } finally {
      setIsProcessingBooking(false);
    }
  };

  const handleConfirmBooking = (bookingId: string) =>
    runBookingCommand(`confirm:${bookingId}`, bookingId, (key) => api.confirmBooking(bookingId, key));

  const handleDeclineBooking = (bookingId: string, reason: string) =>
    runBookingCommand(`decline:${bookingId}`, bookingId, (key) =>
      api.declineBooking(bookingId, key, { reason }),
    );

  // Unauthenticated Visitor View
  if (!loading && !user) {
    return (
      <div className="flex min-h-screen bg-layer-0 bg-grid-pattern flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-full bg-surface-container border border-outline/40 flex items-center justify-center font-headline text-2xl font-bold text-brand shadow-[0_0_20px_rgba(195,244,0,0.3)] mb-4">
          FC
        </div>
        <h1 className="font-headline text-4xl sm:text-5xl font-extrabold text-white tracking-tight">
          PITCH OWNER OPERATIONS HUB
        </h1>
        <p className="text-sm md:text-base text-on-surface-variant max-w-xl mt-3">
          Manage astroturf and turf pitches, accept real-time team match challenges, record attendance outcome reports, and oversee verified score consensus.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-4 mt-8">
          <Link
            href="/login"
            className="font-headline text-base font-bold uppercase tracking-wider bg-brand text-on-brand px-8 py-3 rounded-lg shadow-[0_0_15px_rgba(195,244,0,0.35)] hover:bg-brand-press transition-all"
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
    <OwnerShell>
        {/* Top App Bar Header */}
        <header className="h-16 border-b border-white/5 bg-surface/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <span className="md:hidden font-headline text-xl font-bold text-brand">
              TODAY
            </span>
            <span className="hidden md:inline font-headline text-lg font-bold text-white tracking-wide uppercase">
              Today&apos;s Pitch Operations
            </span>
            <span className="hidden lg:inline text-xs font-mono text-outline bg-white/5 px-2 py-0.5 rounded">
              Africa/Algiers (UTC+1)
            </span>
          </div>

          <div className="flex items-center gap-4">
            {loading ? (
              <span className="text-xs text-outline">Loading session.</span>
            ) : user ? (
              <div className="flex items-center gap-3">
                <span className="text-xs text-on-surface-variant hidden sm:inline">
                  Signed in as <strong className="text-white">{user.displayName}</strong>
                  {isAdmin && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-mono bg-brand text-on-brand font-bold">
                      ADMIN
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="min-h-[44px] inline-flex items-center text-xs font-semibold px-4 py-2 rounded-md border border-white/10 text-on-surface-variant hover:text-white hover:border-white/20 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="min-h-[44px] inline-flex items-center font-headline text-sm font-bold uppercase tracking-wider bg-brand text-on-brand px-5 py-2.5 rounded-md glow-neon transition-all hover:bg-brand-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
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
    </OwnerShell>
  );
}
