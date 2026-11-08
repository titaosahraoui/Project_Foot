"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { BookingDetailDto, Pitch } from "@footconnect/shared";
import { api } from "@/lib/api";
import { formatDzd } from "@/lib/format-money";
import { getFormatBadge, getSurfaceLabel } from "@/lib/format-pitch";
import { getTodayBoundaries, getWeekBoundaries } from "@/lib/format-time";
import {
  buildPitchWeekSchedule,
  getPaymentStatusBadge,
  type PitchScheduleDay,
  type ScheduledBooking,
} from "@/lib/schedule-calendar";
import { BookingDetailModal } from "@/components/bookings/BookingDetailModal";

export function OwnerSchedule() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryPitchId = searchParams.get("pitchId");

  // Week offset state (0 = current week, -1 = previous, +1 = next)
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [selectedPitchIdState, setSelectedPitchIdState] = useState<string | null>(queryPitchId);

  // Selected Booking for shared modal
  const [selectedBooking, setSelectedBooking] = useState<BookingDetailDto | null>(null);

  // 1. Fetch Owner's Pitches
  const {
    data: pitches,
    isLoading: pitchesLoading,
    error: pitchesError,
    refetch: refetchPitches,
  } = useQuery<Pitch[]>({
    queryKey: ["owner-pitches"],
    queryFn: () => api.getMyPitches(),
    refetchInterval: 30000,
  });

  // Effective pitch ID
  const selectedPitchId = useMemo(() => {
    if (selectedPitchIdState && pitches?.some((p) => p.id === selectedPitchIdState)) {
      return selectedPitchIdState;
    }
    if (queryPitchId && pitches?.some((p) => p.id === queryPitchId)) {
      return queryPitchId;
    }
    return pitches?.[0]?.id ?? null;
  }, [pitches, selectedPitchIdState, queryPitchId]);

  // Handle switching pitch with URL query persistence
  const handleSelectPitch = (pitchId: string) => {
    setSelectedPitchIdState(pitchId);
    const params = new URLSearchParams(searchParams.toString());
    params.set("pitchId", pitchId);
    router.replace(`${pathname}?${params.toString()}`);
  };

  // 2. Fetch Selected Pitch Details (including availabilityRules & blocks/closures)
  const { data: pitchDetail, isLoading: pitchDetailLoading } = useQuery({
    queryKey: ["pitch", selectedPitchId],
    queryFn: () => api.getPitch(selectedPitchId!),
    enabled: !!selectedPitchId,
    refetchInterval: 30000,
  });

  // 3. Compute week boundaries in Africa/Algiers timezone
  const { from, to, weekLabel, days } = useMemo(() => {
    return getWeekBoundaries(undefined, weekOffset);
  }, [weekOffset]);

  const todayBoundaries = useMemo(() => {
    return getTodayBoundaries();
  }, []);

  // 4. Query Bookings for the selected pitch & week time-range
  const {
    data: bookingsData,
    isLoading: bookingsLoading,
    error: bookingsError,
    refetch: refetchBookings,
  } = useQuery({
    queryKey: ["owner-schedule-bookings", selectedPitchId, from, to],
    queryFn: () =>
      api.getOwnerBookings({
        pitchId: selectedPitchId!,
        from,
        to,
        pageSize: 100,
      }),
    enabled: !!selectedPitchId,
    refetchInterval: 20000,
  });

  // 5. Build week schedule structure
  const schedule = useMemo(() => {
    return buildPitchWeekSchedule({
      days,
      pitch: pitchDetail,
      bookings: bookingsData?.items ?? [],
      todayDateStr: todayBoundaries.dateStr,
    });
  }, [days, pitchDetail, bookingsData, todayBoundaries.dateStr]);

  // 6. Loading state for pitches
  if (pitchesLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center text-center">
        <div className="w-8 h-8 border-2 border-[#c3f400] border-t-transparent rounded-full animate-spin mb-4" />
        <span className="text-xs text-[#8e9379] font-mono">
          Loading pitches and schedule in Algiers time.
        </span>
      </div>
    );
  }

  // 7. Error state loading pitches
  if (pitchesError) {
    return (
      <div className="py-12 border border-[#ff5449]/20 rounded-xl bg-[#ff5449]/5 flex flex-col items-center justify-center text-center p-6">
        <span className="text-3xl mb-2">⚠️</span>
        <h4 className="font-headline text-lg font-bold text-[#ffb4ab]">
          FAILED TO LOAD PITCHES
        </h4>
        <p className="text-xs text-[#c4c9ac] max-w-md mt-1 mb-4">
          {pitchesError instanceof Error ? pitchesError.message : "Unable to load pitches."}
        </p>
        <button
          type="button"
          onClick={() => void refetchPitches()}
          className="px-4 py-2 bg-[#272b29] hover:bg-[#343a37] text-white rounded-lg text-xs font-headline font-bold uppercase transition-all"
        >
          Retry
        </button>
      </div>
    );
  }

  // 8. Empty state: Owner has no pitches
  if (!pitches || pitches.length === 0) {
    return (
      <div className="py-16 border border-dashed border-white/10 rounded-2xl flex flex-col items-center justify-center text-center p-8 bg-[#111412]/50">
        <span className="text-4xl mb-3">🏟️</span>
        <h3 className="font-headline text-2xl font-bold text-white">NO PITCHES FOUND</h3>
        <p className="text-sm text-[#c4c9ac] max-w-md mt-2 mb-6">
          You need at least one Pitch with Operating Hours to view and manage its weekly schedule.
        </p>
        <Link
          href="/pitches/new"
          className="min-h-[44px] inline-flex items-center gap-2 font-headline text-xs font-bold uppercase tracking-wider bg-[#c3f400] text-[#161e00] px-6 py-2.5 rounded-lg shadow-[0_0_15px_rgba(195,244,0,0.3)] hover:bg-[#abd600] transition-all"
        >
          <span>＋</span>
          <span>Create First Pitch</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Pitch Selector Tabs */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-[#c3f400] uppercase tracking-wider">
              PITCHES
            </span>
            <span className="text-xs text-[#8e9379]">Select a Pitch to view week schedule</span>
          </div>

          {selectedPitchId && (
            <Link
              href={`/pitches/${selectedPitchId}`}
              className="text-xs text-[#c4c9ac] hover:text-white flex items-center gap-1 font-mono transition-colors"
            >
              <span>Pitch Settings</span>
              <span className="text-xs">↗</span>
            </Link>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin">
          {pitches.map((pitch) => {
            const isSelected = pitch.id === selectedPitchId;
            return (
              <button
                key={pitch.id}
                type="button"
                onClick={() => handleSelectPitch(pitch.id)}
                className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl border text-xs font-headline font-bold transition-all shrink-0 ${
                  isSelected
                    ? "bg-[#c3f400] text-[#161e00] border-[#c3f400] shadow-[0_0_15px_rgba(195,244,0,0.25)]"
                    : "bg-[#141815] text-[#c4c9ac] border-white/5 hover:border-white/20 hover:text-white"
                }`}
              >
                <span>🏟️</span>
                <span className="tracking-wide">{pitch.name}</span>
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded-md ${
                    isSelected ? "bg-[#161e00]/15 text-[#161e00]" : "bg-white/5 text-[#8e9379]"
                  }`}
                >
                  {getSurfaceLabel(pitch.surface)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Week Navigator & Metrics Control Bar */}
      <div className="rounded-2xl border border-white/5 bg-[#141815] p-4 md:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Left: Week Controls */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 bg-[#1d201e] p-1 rounded-xl border border-white/5">
            <button
              type="button"
              onClick={() => setWeekOffset((prev) => prev - 1)}
              aria-label="Previous week"
              className="px-3 py-1.5 rounded-lg text-xs font-headline font-bold text-[#c4c9ac] hover:text-white hover:bg-white/5 transition-all"
            >
              ← Prev
            </button>
            <button
              type="button"
              onClick={() => setWeekOffset(0)}
              disabled={weekOffset === 0}
              className="px-3 py-1.5 rounded-lg text-xs font-headline font-bold text-[#c4c9ac] hover:text-white hover:bg-white/5 disabled:opacity-40 disabled:hover:bg-transparent transition-all"
            >
              This Week
            </button>
            <button
              type="button"
              onClick={() => setWeekOffset((prev) => prev + 1)}
              aria-label="Next week"
              className="px-3 py-1.5 rounded-lg text-xs font-headline font-bold text-[#c4c9ac] hover:text-white hover:bg-white/5 transition-all"
            >
              Next →
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-headline text-base font-bold text-white tracking-wide">
              {weekLabel}
            </span>
            <span className="font-mono text-[10px] text-[#8e9379] px-2 py-0.5 rounded bg-white/5">
              Africa/Algiers (UTC+1)
            </span>
          </div>
        </div>

        {/* Right: Week Totals & Legend */}
        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
          <div className="flex items-center gap-1.5 bg-white/5 px-3 py-1.5 rounded-lg border border-white/5">
            <span className="text-[#c4c9ac]">Total:</span>
            <span className="font-bold text-white">{schedule.totals.totalBookings}</span>
          </div>

          <div className="flex items-center gap-1.5 bg-[#00fd93]/10 px-3 py-1.5 rounded-lg border border-[#00fd93]/20">
            <span className="w-2 h-2 rounded-full bg-[#00fd93]" />
            <span className="font-bold text-[#00fd93]">
              {schedule.totals.confirmedBookings} Confirmed
            </span>
          </div>

          <div className="flex items-center gap-1.5 bg-[#ffb200]/10 px-3 py-1.5 rounded-lg border border-[#ffb200]/20">
            <span className="w-2 h-2 rounded-full bg-[#ffb200] animate-pulse" />
            <span className="font-bold text-[#ffb200]">
              {schedule.totals.pendingBookings} Pending
            </span>
          </div>

          {schedule.totals.totalClosures > 0 && (
            <div className="flex items-center gap-1.5 bg-[#ff5449]/10 px-3 py-1.5 rounded-lg border border-[#ff5449]/20">
              <span className="text-[#ff5449]">🚫</span>
              <span className="font-bold text-[#ffb4ab]">
                {schedule.totals.totalClosures} Closures
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Detail or Booking Errors */}
      {bookingsError && (
        <div className="rounded-xl border border-[#ff5449]/20 bg-[#ff5449]/5 p-4 text-xs text-[#ffb4ab] flex items-center justify-between">
          <span>
            Failed to load bookings:{" "}
            {bookingsError instanceof Error ? bookingsError.message : "Network error."}
          </span>
          <button
            type="button"
            onClick={() => void refetchBookings()}
            className="px-3 py-1 bg-[#272b29] hover:bg-[#343a37] text-white rounded text-xs font-bold"
          >
            Retry
          </button>
        </div>
      )}

      {/* 7-Day Calendar Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-7 gap-3 overflow-x-auto">
        {schedule.days.map((day) => (
          <DayColumn
            key={day.dateStr}
            day={day}
            isLoading={bookingsLoading || pitchDetailLoading}
            onSelectBooking={(b) => setSelectedBooking(b.raw)}
          />
        ))}
      </div>

      {/* Shared Booking Detail Modal */}
      {selectedBooking && (
        <BookingDetailModal
          bookingId={selectedBooking.id}
          initialBooking={selectedBooking}
          isOpen={!!selectedBooking}
          onClose={() => setSelectedBooking(null)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Single Day Column Component
// ---------------------------------------------------------------------------

interface DayColumnProps {
  day: PitchScheduleDay;
  isLoading: boolean;
  onSelectBooking: (booking: ScheduledBooking) => void;
}

function DayColumn({ day, isLoading, onSelectBooking }: DayColumnProps) {
  return (
    <div
      className={`rounded-2xl border flex flex-col min-h-[380px] p-3 transition-all ${
        day.isToday
          ? "bg-[#141815] border-[#c3f400]/40 shadow-[0_0_20px_rgba(195,244,0,0.08)]"
          : "bg-[#111412] border-white/5 hover:border-white/10"
      }`}
    >
      {/* Day Header */}
      <div className="pb-2.5 mb-2.5 border-b border-white/5 flex flex-col gap-1">
        <div className="flex items-center justify-between">
          <span
            className={`font-headline text-xs font-black uppercase tracking-wider ${
              day.isToday ? "text-[#c3f400]" : "text-white"
            }`}
          >
            {day.dayLabel}
          </span>

          {day.isToday && (
            <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#c3f400] text-[#161e00]">
              TODAY
            </span>
          )}
        </div>

        <div className="flex items-baseline justify-between">
          <span className="font-headline text-sm font-bold text-white tracking-tight">
            {day.dateLabel}
          </span>
          <span className="font-mono text-[10px] text-[#8e9379]">
            {day.bookings.length} {day.bookings.length === 1 ? "booking" : "bookings"}
          </span>
        </div>

        {/* Operating Hours indicator */}
        <div className="mt-1 flex items-center gap-1.5 text-[10px] font-mono text-[#8e9379]">
          <span>⏰</span>
          <span className={day.isOpen ? "text-[#c4c9ac]" : "text-[#8e9379]/70 italic"}>
            {day.operatingHoursLabel}
          </span>
        </div>
      </div>

      {/* Closures Strip (if any active closures overlap this day) */}
      {day.closures.length > 0 && (
        <div className="space-y-1.5 mb-3">
          {day.closures.map((closure) => (
            <div
              key={closure.id}
              className="rounded-lg border border-[#ff5449]/30 bg-[#ff5449]/10 p-2 text-left"
            >
              <div className="flex items-center gap-1.5 font-headline text-[10px] font-bold text-[#ffb4ab]">
                <span>🚫</span>
                <span>PITCH CLOSED</span>
              </div>
              <div className="font-mono text-[10px] font-semibold text-white mt-0.5">
                {closure.timeLabel}
              </div>
              {closure.reason && (
                <p className="text-[10px] text-[#c4c9ac] mt-0.5 italic line-clamp-2">
                  “{closure.reason}”
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Bookings Stack */}
      <div className="flex-1 space-y-2 overflow-y-auto">
        {isLoading ? (
          <div className="space-y-2 py-4">
            <div className="h-16 rounded-xl bg-white/5 animate-pulse" />
            <div className="h-16 rounded-xl bg-white/5 animate-pulse" />
          </div>
        ) : day.bookings.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center py-8 text-center">
            <span className="text-xl opacity-40">⚽</span>
            <span className="text-[11px] font-mono text-[#8e9379]/60 mt-1 italic">
              No bookings
            </span>
          </div>
        ) : (
          day.bookings.map((booking) => (
            <BookingCard key={booking.id} booking={booking} onSelect={onSelectBooking} />
          ))
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Booking Card Component
// ---------------------------------------------------------------------------

interface BookingCardProps {
  booking: ScheduledBooking;
  onSelect: (booking: ScheduledBooking) => void;
}

function BookingCard({ booking, onSelect }: BookingCardProps) {
  const paymentBadge = getPaymentStatusBadge(booking.paymentStatus);
  const isPending = booking.isPending;

  const borderClass = isPending
    ? "border-[#ffb200]/40 hover:border-[#ffb200] bg-[#ffb200]/5 hover:bg-[#ffb200]/10 shadow-[0_0_10px_rgba(255,178,0,0.1)]"
    : "border-[#00fd93]/30 hover:border-[#00fd93] bg-[#141815] hover:bg-[#1a201b]";

  return (
    <button
      type="button"
      onClick={() => onSelect(booking)}
      className={`w-full text-left rounded-xl border p-2.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400] ${borderClass}`}
    >
      {/* Top: Status Badges */}
      <div className="flex items-center justify-between gap-1 mb-1.5 flex-wrap">
        {isPending ? (
          <span className="inline-flex items-center gap-1 font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#ffb200]/20 text-[#ffb200] border border-[#ffb200]/30">
            <span className="w-1.5 h-1.5 rounded-full bg-[#ffb200] animate-pulse" />
            PENDING
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#00fd93]/20 text-[#00fd93] border border-[#00fd93]/30">
            CONFIRMED
          </span>
        )}

        {/* Payment Badge for confirmed bookings */}
        {!isPending && (
          <span
            className={`font-mono text-[9px] px-1.5 py-0.2 rounded border ${
              paymentBadge.isPaid
                ? "bg-[#00fd93]/10 text-[#00fd93] border-[#00fd93]/30 font-semibold"
                : "bg-[#ffb200]/10 text-[#ffb200] border-[#ffb200]/30 font-semibold"
            }`}
          >
            {paymentBadge.label}
          </span>
        )}
      </div>

      {/* Time & Format */}
      <div className="flex items-baseline justify-between gap-1">
        <span className="font-mono text-xs font-bold text-white tracking-tight">
          {booking.timeRangeLabel}
        </span>
        {booking.format && (
          <span className="font-mono text-[10px] text-[#c3f400] font-semibold">
            {getFormatBadge(booking.format)}
          </span>
        )}
      </div>

      {/* Matchup Teams */}
      <div className="mt-1 space-y-0.5">
        <div className="font-headline text-xs font-bold text-white truncate">
          {booking.challengerTeamName}
        </div>
        <div className="font-mono text-[10px] text-[#8e9379] truncate">
          vs {booking.opponentTeamName}
        </div>
      </div>

      {/* Bottom: Price */}
      <div className="mt-2 pt-1.5 border-t border-white/5 flex items-center justify-between text-[10px] font-mono">
        <span className="text-[#8e9379]">Fee</span>
        <span className="font-bold text-white">{formatDzd(booking.priceAmountMinor)}</span>
      </div>
    </button>
  );
}
