"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import type { BookingDetailDto, PaginatedBookings, Pitch } from "@footconnect/shared";
import { api } from "@/lib/api";
import { formatAlgiersTime, getTodayBoundaries } from "@/lib/format-time";
import { formatDzd } from "@/lib/format-money";
import { getFormatBadge } from "@/lib/format-pitch";
import { PaymentStatusBadge } from "@/components/bookings/PaymentStatusBadge";

interface TodayTimelineProps {
  pitches: Pitch[];
  selectedPitchId?: string | null;
  onSelectPitch?: (pitchId: string | null) => void;
  onOpenBookingDetail?: (booking: BookingDetailDto) => void;
  hasPendingActions?: boolean;
}

export function TodayTimeline({
  pitches,
  selectedPitchId,
  onSelectPitch,
  onOpenBookingDetail,
  hasPendingActions,
}: TodayTimelineProps) {
  const { from, to, label } = getTodayBoundaries();

  const {
    data: bookingsData,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<PaginatedBookings>({
    queryKey: ["owner-today-bookings", from, to, selectedPitchId],
    queryFn: () =>
      api.getOwnerBookings({
        page: 1,
        pageSize: 100,
        from,
        to,
        pitchId: selectedPitchId ?? undefined,
      }),
  });

  const bookings = bookingsData?.items ?? [];

  return (
    <section
      aria-labelledby="today-timeline-heading"
      className="layer-1 rounded-xl p-5 md:p-6 border border-white/5 transition-all flex flex-col gap-5"
    >
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/5">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-brand uppercase tracking-wider">
              Today&apos;s Operations
            </span>
            <span className="font-mono text-[10px] text-outline px-2 py-0.5 rounded bg-white/5">
              Africa/Algiers (UTC+1)
            </span>
          </div>
          <h2
            id="today-timeline-heading"
            className="font-headline text-2xl md:text-3xl font-bold text-white mt-0.5 tracking-tight"
          >
            {label}
          </h2>
        </div>

        {/* Pitch Filter Controls */}
        {pitches.length > 1 && (
          <div className="flex items-center gap-2">
            <label htmlFor="pitch-filter-select" className="sr-only">
              Filter by Pitch
            </label>
            <select
              id="pitch-filter-select"
              value={selectedPitchId ?? ""}
              onChange={(e) => onSelectPitch?.(e.target.value ? e.target.value : null)}
              className="min-h-[44px] bg-surface-tile border border-white/10 text-white text-xs font-headline font-semibold rounded-lg px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <option value="">All Pitches ({pitches.length})</option>
              {pitches.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Loading Skeletons */}
      {isLoading && (
        <div className="py-6 flex flex-col gap-3" aria-busy="true" aria-label="Loading bookings">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 bg-white/5 rounded-lg animate-pulse border border-white/5"
            />
          ))}
        </div>
      )}

      {/* Error Banner */}
      {!isLoading && isError && (
        <div
          role="alert"
          className="py-6 px-4 rounded-lg bg-error-container/20 border border-error/30 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left"
        >
          <div>
            <p className="text-sm font-semibold text-error">
              Failed to load today&apos;s bookings
            </p>
            <p className="text-xs text-on-surface-variant mt-0.5">
              {error instanceof Error ? error.message : "Network error or API unreachable"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refetch()}
            className="min-h-[44px] px-5 py-2.5 rounded-lg text-xs font-headline font-bold uppercase tracking-wider bg-error text-on-error hover:bg-white transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white flex items-center justify-center"
          >
            Retry Request
          </button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !isError && bookings.length === 0 && (
        <div className="py-14 text-center flex flex-col items-center justify-center border border-dashed border-white/10 rounded-xl px-4">
          <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center text-3xl mb-4 text-outline">
            📅
          </div>
          <h3 className="font-headline text-xl font-bold text-white">
            No Bookings Scheduled for Today
          </h3>
          <p className="text-xs md:text-sm text-on-surface-variant max-w-md mt-1.5 leading-relaxed">
            Your pitches currently have no bookings scheduled for today. When players confirm match challenges, their kickoff times, pitch assignments and payment details will appear here on your timeline.
          </p>
          {!hasPendingActions && (
            <span className="mt-4 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-success/10 border border-success/20 font-mono text-xs text-success">
              ✓ All clear — no pending operator actions
            </span>
          )}
        </div>
      )}

      {/* Timeline Bookings List */}
      {!isLoading && !isError && bookings.length > 0 && (
        <div className="flex flex-col gap-3">
          <div className="text-xs font-mono text-outline flex items-center justify-between px-1">
            <span>CHRONOLOGICAL TIMELINE ({bookings.length} BOOKING{bookings.length > 1 ? "S" : ""})</span>
            <span>ALGIERS LOCAL TIME</span>
          </div>

          <ul className="divide-y divide-white/5" aria-label="Today's bookings timeline">
            {bookings.map((booking: BookingDetailDto) => {
              const formatLabel = getFormatBadge(booking.format);
              const isConfirmed = booking.status === "CONFIRMED";

              return (
                <li
                  key={booking.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/[0.02] px-3 rounded-lg transition-colors"
                >
                  {/* Left: Time and Pitch Information */}
                  <div className="flex items-start sm:items-center gap-4">
                    <div className="bg-surface-container border border-white/10 rounded-lg px-3 py-2 text-center min-w-[90px] shadow-sm">
                      <span className="font-mono text-sm font-bold text-brand block">
                        {formatAlgiersTime(booking.startAt)}
                      </span>
                      <span className="text-[11px] text-outline font-mono block">
                        {formatAlgiersTime(booking.endAt)}
                      </span>
                    </div>

                    <div className="flex flex-col gap-1">
                      {/* Teams Headline */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-headline text-base md:text-lg font-bold text-white tracking-wide">
                          {booking.challengerTeam?.name ?? "Challenger Team"}
                        </span>
                        <span className="text-xs text-outline font-mono font-bold">vs</span>
                        <span className="font-headline text-base md:text-lg font-bold text-white tracking-wide">
                          {booking.opponentTeam?.name ?? "Opponent Team"}
                        </span>
                      </div>

                      {/* Pitch, Format, Duration, Price Metadata */}
                      <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                        <span className="font-medium text-white">
                          🏟️ {booking.pitch?.name ?? "Stadium Pitch"}
                        </span>
                        <span>•</span>
                        <span className="font-mono text-[11px] uppercase bg-white/5 px-2 py-0.5 rounded text-brand font-bold">
                          {formatLabel}
                        </span>
                        {booking.durationMinutes && (
                          <>
                            <span>•</span>
                            <span className="font-mono text-[11px] text-outline">
                              ⏱️ {booking.durationMinutes} min
                            </span>
                          </>
                        )}
                        <span>•</span>
                        <span className="font-mono text-xs font-bold text-success">
                          {formatDzd(booking.priceAmountMinor)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Payment Status and Actions */}
                  <div className="flex items-center gap-3 self-end sm:self-center">
                    {isConfirmed ? (
                      <PaymentStatusBadge status={booking.paymentStatus} />
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-white/10 text-on-surface-variant border border-white/10">
                        {booking.status === "PENDING_OWNER_CONFIRMATION"
                          ? "AWAITING YOUR CONFIRMATION"
                          : booking.status.replace(/_/g, " ")}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenBookingDetail?.(booking)}
                      className="min-h-[44px] inline-flex items-center justify-center text-xs font-headline font-bold uppercase tracking-wider px-4 py-2 rounded bg-white/5 hover:bg-white/10 text-white border border-white/10 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      Booking Details →
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
