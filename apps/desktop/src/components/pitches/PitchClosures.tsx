import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import type { BookingDto, CreatePitchBlockResponse, DirectBooking, PitchDetail } from "@footconnect/shared";
import { useBookingPanels } from "@/components/bookings/BookingPanels";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { bookingStatus } from "@/lib/bookingPresentation";
import { customerLabel, directBookingStatus } from "@/lib/directBookings";
import { getFormatBadge } from "@/lib/formatPitch";
import { algiersInstant, formatAlgiersDateTime, getTodayBoundaries } from "@/lib/formatTime";
import { invalidateOperatingHoursQueries } from "@/lib/pitchQueries";

function errorText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/** The Closures sub-tab: take the Pitch out of service over a date and time range (Algiers). */
export function PitchClosures({ pitch }: { pitch: PitchDetail }) {
  const queryClient = useQueryClient();

  const today = useMemo(() => getTodayBoundaries().dateStr, []);
  const [startDate, setStartDate] = useState(today);
  const [startTime, setStartTime] = useState("08:00");
  const [endDate, setEndDate] = useState(today);
  const [endTime, setEndTime] = useState("12:00");
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [overlapping, setOverlapping] = useState<BookingDto[]>([]);
  const [overlappingDirect, setOverlappingDirect] = useState<DirectBooking[]>([]);
  const overlapCount = overlapping.length + overlappingDirect.length;
  const { openDirectBooking } = useBookingPanels();

  const closures = (pitch.blocks ?? []).filter((block) => !block.cancelledAt);

  const createMutation = useMutation({
    mutationFn: ({ startAt, endAt }: { startAt: Date; endAt: Date }) =>
      api.createPitchBlock(pitch.id, { startAt: startAt.toISOString(), endAt: endAt.toISOString(), reason: reason.trim() || undefined }),
    onSuccess: async (response: CreatePitchBlockResponse) => {
      setReason("");
      setOverlapping(response.overlappingBookings ?? []);
      setOverlappingDirect(response.overlappingDirectBookings ?? []);
      toast.success("Closure added.");
      await invalidateOperatingHoursQueries(queryClient, pitch.id);
    },
  });

  const removeMutation = useMutation({
    mutationFn: (blockId: string) => api.cancelPitchBlock(pitch.id, blockId),
    onSuccess: async () => {
      toast.success("Closure removed.");
      await invalidateOperatingHoursQueries(queryClient, pitch.id);
    },
    onError: (err) => toast.error(errorText(err, "The Closure could not be removed. Try again.")),
  });

  function fail(message: string, field: string) {
    setProblem(message);
    document.getElementById(field)?.focus();
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    createMutation.reset();
    if (!startDate || !startTime || !endDate || !endTime) return fail("Start date, start time, end date and end time are required.", "closure-start-date");
    const startAt = algiersInstant(startDate, startTime);
    const endAt = algiersInstant(endDate, endTime);
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) return fail("Invalid date or time entered.", "closure-start-date");
    if (endAt.getTime() <= startAt.getTime()) return fail("Closure end time must be after the start time.", "closure-end-date");
    setProblem(null);
    createMutation.mutate({ startAt, endAt });
  }

  const now = new Date();
  const invalid = problem ? { "aria-invalid": true, "aria-describedby": "closure-add-error" } : {};

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <div>
        <h2 className="text-base font-semibold text-foreground">Closures</h2>
        <p className="text-sm text-muted-foreground">
          Take the Pitch out of service for maintenance, repairs or a private event. Players can't book it during a Closure.
        </p>
      </div>

      {overlapCount > 0 && (
        <Alert>
          <AlertTitle className="text-warning">This Closure overlaps {overlapCount === 1 ? "1 Booking" : `${overlapCount} Bookings`}</AlertTitle>
          <AlertDescription className="flex flex-col gap-3">
            <p>
              They are not cancelled. Talk to the Organizers, or decline or cancel them with a reason if the Pitch can't host them.
              {overlappingDirect.length > 0 && " Call the customers of the Direct ones."}
            </p>
            <ul className="flex flex-col gap-2">
              {overlapping.map((booking) => (
                <li key={booking.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm">
                  <span className="text-foreground tabular-nums">
                    {formatAlgiersDateTime(booking.startAt)} to {formatAlgiersDateTime(booking.endAt)}
                  </span>
                  <span className="text-muted-foreground">
                    {booking.format ? `${getFormatBadge(booking.format)}, ` : ""}
                    {bookingStatus(booking, now).label}
                  </span>
                </li>
              ))}
              {overlappingDirect.map((booking) => (
                <li key={booking.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm">
                  <span className="text-foreground tabular-nums">
                    {formatAlgiersDateTime(booking.startAt)} to {formatAlgiersDateTime(booking.endAt)}
                  </span>
                  <span className="flex items-center gap-2 text-muted-foreground">
                    {directBookingStatus(booking, now).label}
                    <Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={() => openDirectBooking(booking)}>
                      {customerLabel(booking)}
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              onClick={() => {
                setOverlapping([]);
                setOverlappingDirect([]);
              }}
            >
              Dismiss
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4 rounded-xl border border-border p-4">
        <FieldSet>
          <FieldLegend>Add a Closure</FieldLegend>
          <FieldDescription>Algiers time.</FieldDescription>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="grid grid-cols-2 gap-2">
              <Field data-invalid={!!problem}>
                <FieldLabel htmlFor="closure-start-date">Starts on</FieldLabel>
                <Input id="closure-start-date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} {...invalid} />
              </Field>
              <Field data-invalid={!!problem}>
                <FieldLabel htmlFor="closure-start-time">at</FieldLabel>
                <Input id="closure-start-time" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="tabular-nums" {...invalid} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field data-invalid={!!problem}>
                <FieldLabel htmlFor="closure-end-date">Ends on</FieldLabel>
                <Input id="closure-end-date" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} {...invalid} />
              </Field>
              <Field data-invalid={!!problem}>
                <FieldLabel htmlFor="closure-end-time">at</FieldLabel>
                <Input id="closure-end-time" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="tabular-nums" {...invalid} />
              </Field>
            </div>
          </div>
          {problem && <FieldError id="closure-add-error">{problem}</FieldError>}
          <Field>
            <div className="flex items-baseline justify-between gap-2">
              <FieldLabel htmlFor="closure-reason">Reason</FieldLabel>
              <span className="text-xs text-muted-foreground">Optional</span>
            </div>
            <Input id="closure-reason" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Floodlight maintenance" />
          </Field>
        </FieldSet>

        {createMutation.isError && (
          <Alert variant="destructive">
            <AlertDescription>{errorText(createMutation.error, "The Closure could not be added. Try again.")}</AlertDescription>
          </Alert>
        )}

        <div className="flex justify-end">
          <Button type="submit" className="h-9" disabled={createMutation.isPending}>
            <Plus aria-hidden />
            {createMutation.isPending ? "Adding" : "Add Closure"}
          </Button>
        </div>
      </form>

      <section aria-labelledby="closures-list-heading" className="flex flex-col gap-3">
        <h3 id="closures-list-heading" className="text-sm font-medium text-foreground">
          Upcoming Closures
        </h3>
        {closures.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No Closures.</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {closures.map((closure) => (
              <li key={closure.id} className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                <div>
                  <span className="block text-sm text-foreground tabular-nums">
                    {formatAlgiersDateTime(closure.startAt)} to {formatAlgiersDateTime(closure.endAt)}
                  </span>
                  <span className="text-sm text-muted-foreground">{closure.reason ? closure.reason : "No reason given"}</span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-9 shrink-0 text-destructive"
                  aria-label={`Remove the Closure from ${formatAlgiersDateTime(closure.startAt)} to ${formatAlgiersDateTime(closure.endAt)}`}
                  disabled={removeMutation.isPending}
                  onClick={() => removeMutation.mutate(closure.id)}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
