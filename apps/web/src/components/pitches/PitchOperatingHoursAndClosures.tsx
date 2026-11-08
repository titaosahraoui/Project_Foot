"use client";

import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { BookingDto, CreatePitchBlockResponse, PitchDetail } from "@footconnect/shared";
import { api } from "@/lib/api";
import { formatAlgiersDateTime } from "@/lib/format-time";
import { AvailabilityRuleEditor } from "./AvailabilityRuleEditor";

interface PitchOperatingHoursAndClosuresProps {
  pitch: PitchDetail;
  isOwner: boolean;
}

export function PitchOperatingHoursAndClosures({
  pitch,
  isOwner,
}: PitchOperatingHoursAndClosuresProps) {
  const queryClient = useQueryClient();

  const [activeSection, setActiveSection] = useState<"hours" | "closures">("hours");

  // Closure Form State
  const [startDate, setStartDate] = useState<string>(() => {
    const d = new Date();
    return d.toISOString().split("T")[0]!;
  });
  const [startTime, setStartTime] = useState<string>("08:00");
  const [endDate, setEndDate] = useState<string>(() => {
    const d = new Date();
    return d.toISOString().split("T")[0]!;
  });
  const [endTime, setEndTime] = useState<string>("12:00");
  const [reason, setReason] = useState<string>("");

  // Feedback State
  const [closureError, setClosureError] = useState<string | null>(null);
  const [closureSuccess, setClosureSuccess] = useState<string | null>(null);
  const [overlappingBookingsWarning, setOverlappingBookingsWarning] = useState<BookingDto[] | null>(null);

  const activeClosures = useMemo(() => {
    return (pitch.blocks ?? []).filter((b) => b.cancelledAt === null);
  }, [pitch.blocks]);

  // Create Closure Mutation
  const createClosureMutation = useMutation({
    mutationFn: async () => {
      // Validate inputs
      if (!startDate || !startTime || !endDate || !endTime) {
        throw new Error("Start date, start time, end date, and end time are required.");
      }
      // Africa/Algiers timezone is UTC+1 (standard time, no DST)
      const startIso = `${startDate}T${startTime}:00+01:00`;
      const endIso = `${endDate}T${endTime}:00+01:00`;

      const startMs = new Date(startIso).getTime();
      const endMs = new Date(endIso).getTime();
      if (isNaN(startMs) || isNaN(endMs)) {
        throw new Error("Invalid date or time entered.");
      }
      if (endMs <= startMs) {
        throw new Error("Closure end time must be after the start time.");
      }

      return api.createPitchBlock(pitch.id, {
        startAt: new Date(startIso).toISOString(),
        endAt: new Date(endIso).toISOString(),
        reason: reason.trim() || undefined,
      });
    },
    onSuccess: (res: CreatePitchBlockResponse) => {
      void queryClient.invalidateQueries({ queryKey: ["pitch", pitch.id] });
      void queryClient.invalidateQueries({ queryKey: ["available-slots", pitch.id] });
      setClosureError(null);
      setReason("");

      if (res.overlappingBookings && res.overlappingBookings.length > 0) {
        setOverlappingBookingsWarning(res.overlappingBookings);
        setClosureSuccess("Closure scheduled successfully with overlapping bookings noted.");
      } else {
        setOverlappingBookingsWarning(null);
        setClosureSuccess("Closure scheduled successfully.");
      }

      setTimeout(() => setClosureSuccess(null), 5000);
    },
    onError: (err: Error) => {
      setClosureError(err.message || "Failed to schedule closure.");
    },
  });

  // Cancel Closure Mutation
  const cancelClosureMutation = useMutation({
    mutationFn: async (blockId: string) => {
      return api.cancelPitchBlock(pitch.id, blockId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["pitch", pitch.id] });
      void queryClient.invalidateQueries({ queryKey: ["available-slots", pitch.id] });
      setClosureError(null);
      setClosureSuccess("Closure removed successfully.");
      setTimeout(() => setClosureSuccess(null), 4000);
    },
    onError: (err: Error) => {
      setClosureError(err.message || "Failed to cancel closure.");
    },
  });

  const handleCreateClosure = (e: React.FormEvent) => {
    e.preventDefault();
    setClosureError(null);
    createClosureMutation.mutate();
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation tabs */}
      <div className="flex border-b border-white/10 gap-4">
        <button
          type="button"
          onClick={() => setActiveSection("hours")}
          className={`min-h-[44px] pb-3 text-xs font-headline font-bold uppercase tracking-wider transition-colors relative ${
            activeSection === "hours"
              ? "text-[#c3f400] border-b-2 border-[#c3f400]"
              : "text-[#c4c9ac] hover:text-white"
          }`}
        >
          Operating Hours
        </button>
        <button
          type="button"
          onClick={() => setActiveSection("closures")}
          className={`min-h-[44px] pb-3 text-xs font-headline font-bold uppercase tracking-wider transition-colors relative flex items-center gap-2 ${
            activeSection === "closures"
              ? "text-[#c3f400] border-b-2 border-[#c3f400]"
              : "text-[#c4c9ac] hover:text-white"
          }`}
        >
          <span>Closures & Maintenance</span>
          {activeClosures.length > 0 && (
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30">
              {activeClosures.length}
            </span>
          )}
        </button>
      </div>

      {activeSection === "hours" ? (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-headline font-bold uppercase tracking-wider text-white">
              Recurring Weekly Operating Hours
            </h2>
            <p className="text-xs text-[#c4c9ac] mt-1">
              Set the standard open windows for each day of the week on the half-hour. Slots are derived
              strictly within these recurring hours.
            </p>
          </div>

          <AvailabilityRuleEditor
            pitchId={pitch.id}
            isOwner={isOwner}
            onRulesUpdated={() => {
              void queryClient.invalidateQueries({ queryKey: ["pitch", pitch.id] });
            }}
          />
        </div>
      ) : (
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-headline font-bold uppercase tracking-wider text-white">
              Pitch Closures & Temporary Blocks
            </h2>
            <p className="text-xs text-[#c4c9ac] mt-1">
              Take the Pitch out of service for turf maintenance, facility repair, or private events.
              Slots during this time window will not be offered to players.
            </p>
          </div>

          {closureSuccess && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-[#00fd93]/30 bg-[#00fd93]/10 p-4 text-xs font-semibold text-[#00fd93]"
            >
              ✓ {closureSuccess}
            </div>
          )}

          {closureError && (
            <div
              role="alert"
              aria-live="polite"
              className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs font-semibold text-red-400"
            >
              {closureError}
            </div>
          )}

          {/* Overlapping Bookings Warning Banner */}
          {overlappingBookingsWarning && overlappingBookingsWarning.length > 0 && (
            <div
              role="alert"
              aria-live="polite"
              className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-amber-400 font-headline font-bold uppercase text-sm">
                  <span aria-hidden="true">⚠️</span>
                  <span>Overlap Warning: Existing Confirmed Bookings</span>
                </div>
                <button
                  type="button"
                  onClick={() => setOverlappingBookingsWarning(null)}
                  className="text-xs font-mono text-[#c4c9ac] hover:text-white"
                >
                  Dismiss ✕
                </button>
              </div>

              <p className="text-xs text-white leading-relaxed">
                This Closure overlaps <strong>{overlappingBookingsWarning.length}</strong> confirmed/blocking
                booking(s). Per FootConnect product rules, <strong>these bookings remain confirmed</strong> and
                are not automatically cancelled. Please coordinate with the organizers or cancel with a reason
                if the venue cannot host them:
              </p>

              <div className="space-y-2 pt-1">
                {overlappingBookingsWarning.map((booking) => (
                  <div
                    key={booking.id}
                    className="rounded-lg border border-white/10 bg-black/40 p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-mono font-bold text-[#c3f400] block">
                        {formatAlgiersDateTime(booking.startAt)} – {formatAlgiersDateTime(booking.endAt)}
                      </span>
                      <span className="text-[11px] text-[#c4c9ac]">
                        Booking ID: {booking.id.slice(0, 8)}… · Status: {booking.status}
                      </span>
                    </div>
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-white/10 text-white self-start sm:self-auto">
                      {booking.format ? booking.format.replace(/_/g, " ") : "Booking"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Add Closure Form */}
          <div className="rounded-xl border border-white/10 bg-[#111412] p-5 space-y-4">
            <h3 className="text-sm font-headline font-bold uppercase tracking-wider text-white">
              + Schedule New Closure
            </h3>

            <form onSubmit={handleCreateClosure} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Start Date & Time */}
                <div className="space-y-1">
                  <span className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac]">
                    Closure Start (Africa/Algiers) *
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      required
                      className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-mono text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                    />
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      required
                      className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-mono text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                    />
                  </div>
                </div>

                {/* End Date & Time */}
                <div className="space-y-1">
                  <span className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac]">
                    Closure End (Africa/Algiers) *
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      required
                      className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-mono text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                    />
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      required
                      className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-mono text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                    />
                  </div>
                </div>
              </div>

              {/* Reason */}
              <div>
                <label
                  htmlFor="closure-reason-input"
                  className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac] mb-1"
                >
                  Reason (optional)
                </label>
                <input
                  id="closure-reason-input"
                  type="text"
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Grass re-seeding, floodlight maintenance, private league tournament"
                  className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-xs text-white placeholder-[#8e9379] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={createClosureMutation.isPending}
                  className="min-h-[44px] rounded-lg bg-[#c3f400] px-5 py-2.5 text-xs font-headline font-bold uppercase tracking-wider text-[#161e00] hover:bg-[#abd600] transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  {createClosureMutation.isPending ? "Scheduling..." : "Schedule Closure"}
                </button>
              </div>
            </form>
          </div>

          {/* Active Closures List */}
          <div className="space-y-3">
            <h3 className="text-sm font-headline font-bold uppercase tracking-wider text-white">
              Scheduled Closures ({activeClosures.length})
            </h3>

            {activeClosures.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 bg-[#111412] p-6 text-center text-xs text-[#c4c9ac]">
                No active Closures scheduled for this pitch.
              </div>
            ) : (
              <div className="space-y-2">
                {activeClosures.map((closure) => (
                  <div
                    key={closure.id}
                    className="p-4 rounded-xl border border-white/10 bg-[#111412] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <span className="font-headline font-bold text-white text-sm block">
                        {formatAlgiersDateTime(closure.startAt)} – {formatAlgiersDateTime(closure.endAt)}
                      </span>
                      {closure.reason ? (
                        <p className="text-xs text-[#c4c9ac] mt-0.5">
                          Reason: <span className="text-white italic font-mono">“{closure.reason}”</span>
                        </p>
                      ) : (
                        <p className="text-xs text-[#8e9379] mt-0.5 italic">
                          No reason specified
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => cancelClosureMutation.mutate(closure.id)}
                      disabled={cancelClosureMutation.isPending}
                      className="min-h-[44px] rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-2 text-xs font-headline font-bold uppercase tracking-wider text-red-400 hover:bg-red-500/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white shrink-0"
                    >
                      Remove Closure
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
