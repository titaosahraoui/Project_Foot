import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { BookingDto, CreatePitchBlockResponse, PitchDetail } from "@footconnect/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { getFormatBadge } from "@/lib/formatPitch";
import { formatAlgiersDateTime, getTodayBoundaries } from "@/lib/formatTime";
import { invalidateOperatingHoursQueries } from "@/lib/pitchQueries";
import { FormBanner } from "./FormBanner";
import { FIELD_LABEL_CLASS, SECTION_CLASS, SECTION_TITLE_CLASS } from "./pitchFieldStyles";
import { useSaveMessage } from "./useSaveMessage";

/** Algiers is UTC+1 all year, so a typed date and time is an instant by appending the offset. */
function algiersInstant(date: string, time: string): Date {
  return new Date(`${date}T${time}:00+01:00`);
}

/** The Closures sub-tab: take the Pitch out of service over a date and time range (Algiers). */
export function PitchClosures({ pitch }: { pitch: PitchDetail }) {
  const queryClient = useQueryClient();
  const message = useSaveMessage();

  const today = useMemo(() => getTodayBoundaries().dateStr, []);
  const [startDate, setStartDate] = useState(today);
  const [startTime, setStartTime] = useState("08:00");
  const [endDate, setEndDate] = useState(today);
  const [endTime, setEndTime] = useState("12:00");
  const [reason, setReason] = useState("");
  const [overlapping, setOverlapping] = useState<BookingDto[]>([]);

  const closures = (pitch.blocks ?? []).filter((block) => !block.cancelledAt);

  const createMutation = useMutation({
    mutationFn: ({ startAt, endAt }: { startAt: Date; endAt: Date }) =>
      api.createPitchBlock(pitch.id, { startAt: startAt.toISOString(), endAt: endAt.toISOString(), reason: reason.trim() || undefined }),
    onSuccess: async (response: CreatePitchBlockResponse) => {
      setReason("");
      setOverlapping(response.overlappingBookings ?? []);
      message.succeed(
        response.overlappingBookings?.length
          ? "Closure scheduled successfully with overlapping Bookings noted."
          : "Closure scheduled successfully.",
      );
      await invalidateOperatingHoursQueries(queryClient, pitch.id);
    },
    onError: (err) => message.fail(err instanceof Error && err.message ? err.message : "Failed to schedule Closure."),
  });

  const removeMutation = useMutation({
    mutationFn: (blockId: string) => api.cancelPitchBlock(pitch.id, blockId),
    onSuccess: async () => {
      message.succeed("Closure removed successfully.");
      await invalidateOperatingHoursQueries(queryClient, pitch.id);
    },
    onError: (err) => message.fail(err instanceof Error && err.message ? err.message : "Failed to remove Closure."),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    message.clear();
    if (!startDate || !startTime || !endDate || !endTime) {
      message.fail("Start date, start time, end date and end time are required.");
      return;
    }
    const startAt = algiersInstant(startDate, startTime);
    const endAt = algiersInstant(endDate, endTime);
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
      message.fail("Invalid date or time entered.");
      return;
    }
    if (endAt.getTime() <= startAt.getTime()) {
      message.fail("Closure end time must be after the start time.");
      return;
    }
    createMutation.mutate({ startAt, endAt });
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-heading text-lg font-bold tracking-wider text-foreground uppercase">Pitch Closures</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Take the Pitch out of service for maintenance, repairs or private events. Slots in that window are not offered to Players.
        </p>
      </div>

      <FormBanner kind="success" message={message.success} />
      <FormBanner kind="error" message={message.error} />

      {overlapping.length > 0 && (
        <div role="alert" className="space-y-3 rounded-xl border border-warning/40 bg-warning/15 p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-heading text-sm font-bold text-warning uppercase">
              <span aria-hidden="true">⚠️</span>
              <span>Overlap Warning: Existing Bookings</span>
            </div>
            <button type="button" onClick={() => setOverlapping([])} className="font-mono text-xs text-muted-foreground hover:text-foreground">
              Dismiss ✕
            </button>
          </div>
          <p className="text-xs leading-relaxed text-foreground">
            This Closure overlaps <strong>{overlapping.length}</strong> pending or confirmed Booking(s). <strong>These Bookings are not cancelled automatically</strong>.
            Coordinate with the Organizers, or decline or cancel with a reason if the Pitch cannot host them:
          </p>
          <ul className="space-y-2 pt-1">
            {overlapping.map((booking) => (
              <li key={booking.id} className="flex flex-col justify-between gap-2 rounded-lg border border-border bg-card p-3 text-xs sm:flex-row sm:items-center">
                <div>
                  <span className="block font-mono font-bold text-primary">
                    {formatAlgiersDateTime(booking.startAt)} – {formatAlgiersDateTime(booking.endAt)}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    Booking ID: {booking.id.slice(0, 8)}… · Status: {booking.status}
                  </span>
                </div>
                <span className="self-start rounded bg-muted px-2 py-0.5 font-mono text-xs text-foreground sm:self-auto">
                  {booking.format ? getFormatBadge(booking.format) : "Booking"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <section className={SECTION_CLASS} aria-labelledby="new-closure-title">
        <h3 id="new-closure-title" className={SECTION_TITLE_CLASS}>
          + Schedule New Closure
        </h3>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <fieldset className="space-y-1">
              <legend className={FIELD_LABEL_CLASS}>Closure Start (Africa/Algiers) *</legend>
              <div className="grid grid-cols-2 gap-2">
                <Input type="date" aria-label="Closure start date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-11 font-mono" />
                <Input type="time" aria-label="Closure start time" required value={startTime} onChange={(e) => setStartTime(e.target.value)} className="h-11 font-mono" />
              </div>
            </fieldset>
            <fieldset className="space-y-1">
              <legend className={FIELD_LABEL_CLASS}>Closure End (Africa/Algiers) *</legend>
              <div className="grid grid-cols-2 gap-2">
                <Input type="date" aria-label="Closure end date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} className="h-11 font-mono" />
                <Input type="time" aria-label="Closure end time" required value={endTime} onChange={(e) => setEndTime(e.target.value)} className="h-11 font-mono" />
              </div>
            </fieldset>
          </div>
          <div>
            <label htmlFor="closure-reason" className={FIELD_LABEL_CLASS}>
              Reason (optional)
            </label>
            <Input
              id="closure-reason"
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Grass re-seeding, floodlight maintenance, private tournament"
              className="h-11"
            />
          </div>
          <div className="flex justify-end">
            <Button type="submit" size="lg" className="min-h-11" disabled={createMutation.isPending}>
              {createMutation.isPending ? "Scheduling..." : "Schedule Closure"}
            </Button>
          </div>
        </form>
      </section>

      <div className="space-y-3">
        <h3 className={SECTION_TITLE_CLASS}>Scheduled Closures ({closures.length})</h3>
        {closures.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-xs text-muted-foreground">
            No active Closures scheduled for this Pitch.
          </p>
        ) : (
          <ul className="space-y-2">
            {closures.map((closure) => (
              <li key={closure.id} className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center">
                <div>
                  <span className="block font-heading text-sm font-bold text-foreground">
                    {formatAlgiersDateTime(closure.startAt)} – {formatAlgiersDateTime(closure.endAt)}
                  </span>
                  {closure.reason ? (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Reason: <span className="font-mono text-foreground italic">“{closure.reason}”</span>
                    </p>
                  ) : (
                    <p className="mt-0.5 text-xs text-muted-foreground italic">No reason specified</p>
                  )}
                </div>
                <Button
                  type="button"
                  variant="destructive"
                  className="min-h-11 shrink-0"
                  disabled={removeMutation.isPending}
                  onClick={() => {
                    message.clear();
                    removeMutation.mutate(closure.id);
                  }}
                >
                  Remove Closure
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
