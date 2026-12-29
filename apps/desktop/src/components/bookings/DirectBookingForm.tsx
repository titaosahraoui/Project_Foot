import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BOOKING_MESSAGE_MAX_LENGTH, minutesToTimeString, type DirectBooking, type DirectBookingClash, type MatchFormat, type Pitch } from "@footconnect/shared";
import { FormErrorSummary } from "@/components/forms/FormErrorSummary";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { SheetFooter } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { invalidateOwnerBookingQueries } from "@/lib/bookingQueries";
import {
  checkDirectBookingChange,
  checkNewDirectBooking,
  chosenGameOption,
  OTHER_GAME,
  readObstacle,
  shownPrice,
  type DirectBookingForm as FormState,
  type Obstacle,
} from "@/lib/directBookings";
import { formatMoney } from "@/lib/formatMoney";
import { gameOptionLabel } from "@/lib/formatPitch";
import { problemFor } from "@/lib/formProblems";
import { getTodayBoundaries } from "@/lib/formatTime";
import { useCommandKeys } from "@/lib/idempotency";
import { DURATION_OPTIONS, durationLabel, FORMAT_OPTIONS } from "@/lib/pitchForm";
import { queryKeys } from "@/lib/queryKeys";
import { cn } from "@/lib/utils";
import { DirectBookingObstacle } from "./DirectBookingObstacle";

const HALF_HOURS = Array.from({ length: 48 }, (_, i) => minutesToTimeString(i * 30));

const CHOICE =
  "flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md border border-border px-3 py-1.5 text-sm text-foreground has-checked:border-primary has-checked:bg-primary/15 has-focus-visible:ring-2 has-focus-visible:ring-ring";

interface DirectBookingFormProps {
  pitches: readonly Pick<Pitch, "id" | "name">[];
  /** The Direct Booking being changed. Its Pitch stays: cancel it and add one on the other Pitch. */
  booking?: DirectBooking;
  initial: () => FormState;
  onSaved: (booking: DirectBooking) => void;
  onCancel: () => void;
  /** The owner follows a link to another page. */
  onLeave: () => void;
  onOpenClash: (clash: DirectBookingClash) => void;
}

/** The body and footer of a panel that adds a Direct Booking, or changes one. */
export function DirectBookingForm({ pitches, booking, initial, onSaved, onCancel, onLeave, onOpenClash }: DirectBookingFormProps) {
  const queryClient = useQueryClient();
  const { keyFor } = useCommandKeys();
  const [form, setForm] = useState(initial);
  const [attempted, setAttempted] = useState(false);
  const [refused, setRefused] = useState<{ obstacle: Obstacle; minutes: number } | null>(null);
  const summary = useRef<HTMLDivElement>(null);
  const refusal = useRef<HTMLDivElement>(null);

  const pitchQuery = useQuery({ queryKey: queryKeys.pitch(form.pitchId), queryFn: () => api.getPitch(form.pitchId) });
  const options = pitchQuery.data?.gameOptions ?? [];
  const option = chosenGameOption(form, options);
  const minutes = option?.durationMinutes ?? form.durationMinutes;
  // A Game Option can change while the form is open, and a warning is only about the length that was sent.
  const obstacle = refused?.minutes === minutes ? refused.obstacle : null;

  const today = getTodayBoundaries().dateStr;
  const check = booking ? checkDirectBookingChange(form, option, booking, today) : checkNewDirectBooking(form, option, today);
  // A Change form can open over another form, to clear a clash, so its fields need ids of their own.
  const id = (field: string) => (booking ? `${booking.id}-${field}` : field);
  const checkProblems = check.ok ? [] : check.problems.map((p) => ({ ...p, field: id(p.field) }));
  const problems = attempted ? checkProblems : [];
  const words = booking ? { save: "Save changes", saving: "Saving…", anyway: "Save anyway" } : { save: "Add booking", saving: "Adding…", anyway: "Add anyway" };

  const save = useMutation({
    mutationFn: ({ acceptWarnings }: { acceptWarnings: boolean; minutes: number }): Promise<DirectBooking> => {
      if (booking) {
        const change = checkDirectBookingChange(form, option, booking, today);
        if (!change.ok) throw new Error("The form has problems.");
        return Object.keys(change.input).length === 0 ? Promise.resolve(booking) : api.updateDirectBooking(booking.id, { ...change.input, acceptWarnings });
      }
      const added = checkNewDirectBooking(form, option, today);
      if (!added.ok) throw new Error("The form has problems.");
      const input = { ...added.input, acceptWarnings };
      // One key for each input: a retry after a lost answer replays it, and a corrected form is a new booking.
      return api.createDirectBooking(input, keyFor(JSON.stringify(input)));
    },
    onSuccess: async (saved) => {
      onSaved(saved);
      await invalidateOwnerBookingQueries(queryClient);
    },
    onError: async (err, sent) => {
      const found = readObstacle(err);
      setRefused(found && { obstacle: found, minutes: sent.minutes });
      // The refusal means the calendar on screen is behind.
      await Promise.all([invalidateOwnerBookingQueries(queryClient), queryClient.invalidateQueries({ queryKey: queryKeys.pitch(form.pitchId) })]);
    },
  });

  const failed = save.isError && !refused;

  // Read out, and one Tab away from its button.
  useEffect(() => {
    if (obstacle) refusal.current?.focus();
  }, [obstacle]);

  // While saving, the form stays what was sent: the answer, and any warning accepted, is about that.
  function change(patch: Partial<FormState>) {
    if (save.isPending) return;
    setForm((current) => ({ ...current, ...patch }));
  }
  /** Another time: what was in the way of the last one no longer matters, nor does accepting it. */
  function changeTime(patch: Partial<FormState>) {
    if (save.isPending) return;
    change(patch);
    setRefused(null);
    save.reset();
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (save.isPending || pitchQuery.isLoading) return;
    setAttempted(true);
    if (!check.ok) {
      const first = checkProblems[0]?.field ?? "";
      if (checkProblems.length === 1) document.getElementById(first)?.focus();
      else setTimeout(() => summary.current?.focus());
      return;
    }
    setRefused(null);
    save.mutate({ acceptWarnings: obstacle?.kind === "warnings", minutes });
  }

  const invalid = (field: string) => (problemFor(problems, id(field)) ? { "aria-invalid": true, "aria-describedby": `${id(field)}-problem` } : {});
  const problem = (field: string) => <FieldError id={`${id(field)}-problem`}>{problemFor(problems, id(field))}</FieldError>;

  return (
    <form onSubmit={onSubmit} noValidate aria-label={booking ? "Change booking" : "New booking"} className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-6">
        <FormErrorSummary ref={summary} problems={problems} action={booking ? "save this booking" : "add this booking"} />

        {!booking && (
          <Field>
            <FieldLabel htmlFor={id("booking-pitch")}>Pitch</FieldLabel>
            <NativeSelect
              id={id("booking-pitch")}
              value={form.pitchId}
              // Game Options and prices belong to the Pitch.
              onChange={(e) => changeTime({ pitchId: e.target.value, game: null, priceDzd: null })}
            >
              {pitches.map((pitch) => (
                <NativeSelectOption key={pitch.id} value={pitch.id}>
                  {pitch.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        )}

        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Field data-invalid={!!problemFor(problems, id("booking-date"))}>
              <FieldLabel htmlFor={id("booking-date")}>Day</FieldLabel>
              <Input
                id={id("booking-date")}
                type="date"
                min={booking ? undefined : today}
                value={form.dateStr}
                onChange={(e) => changeTime({ dateStr: e.target.value })}
                {...invalid("booking-date")}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={id("booking-time")}>Kick-off</FieldLabel>
              <NativeSelect id={id("booking-time")} className="tabular-nums" value={form.timeStr} onChange={(e) => changeTime({ timeStr: e.target.value })}>
                {HALF_HOURS.map((time) => (
                  <NativeSelectOption key={time} value={time}>
                    {time}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
          </div>
          {problem("booking-date")}
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-3 text-sm font-medium text-foreground">Game</legend>
          {pitchQuery.isLoading ? (
            <Skeleton className="h-24 rounded-md" />
          ) : (
            <>
              {pitchQuery.isError && <p className="text-sm text-warning">The Pitch's Game Options could not be loaded. You can type the game instead.</p>}
              {options.map((o) => (
                <label key={o.id} className={CHOICE}>
                  <input
                    type="radio"
                    name="booking-game"
                    className="accent-primary outline-none"
                    checked={option?.id === o.id}
                    onChange={() => changeTime({ game: o.id, priceDzd: null })}
                  />
                  <span className="flex-1">{gameOptionLabel(o.format, o.durationMinutes)}</span>
                  <span className="text-muted-foreground tabular-nums">{formatMoney(o.price)}</span>
                </label>
              ))}
              <label className={CHOICE}>
                <input
                  type="radio"
                  name="booking-game"
                  className="accent-primary outline-none"
                  checked={!option}
                  // Starts from the Game Option it replaces, so only the difference is typed.
                  onChange={() =>
                    changeTime({ game: OTHER_GAME, priceDzd: shownPrice(form, option), ...(option && { format: option.format, durationMinutes: option.durationMinutes }) })
                  }
                />
                Other
              </label>
              {!option && (
                <div className="mt-2 grid grid-cols-2 gap-3">
                  <Field>
                    <FieldLabel htmlFor={id("booking-format")}>Format</FieldLabel>
                    <NativeSelect id={id("booking-format")} value={form.format} onChange={(e) => change({ format: e.target.value as MatchFormat | "" })}>
                      <NativeSelectOption value="">Not said</NativeSelectOption>
                      {FORMAT_OPTIONS.map(({ value, label }) => (
                        <NativeSelectOption key={value} value={value}>
                          {label}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={id("booking-duration")}>Length</FieldLabel>
                    <NativeSelect id={id("booking-duration")} value={form.durationMinutes} onChange={(e) => changeTime({ durationMinutes: Number(e.target.value) })}>
                      {DURATION_OPTIONS.map((minutes) => (
                        <NativeSelectOption key={minutes} value={minutes}>
                          {durationLabel(minutes)}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </Field>
                </div>
              )}
            </>
          )}
        </fieldset>

        <Field data-invalid={!!problemFor(problems, id("booking-customer"))}>
          <FieldLabel htmlFor={id("booking-customer")}>Customer</FieldLabel>
          <Input
            id={id("booking-customer")}
            autoComplete="off"
            maxLength={80}
            value={form.customerName}
            onChange={(e) => change({ customerName: e.target.value })}
            {...invalid("booking-customer")}
          />
          {problem("booking-customer")}
        </Field>

        <Field data-invalid={!!problemFor(problems, id("booking-phone"))}>
          <OptionalLabel htmlFor={id("booking-phone")}>Phone</OptionalLabel>
          <Input
            id={id("booking-phone")}
            type="tel"
            autoComplete="off"
            maxLength={25}
            className="tabular-nums"
            value={form.customerPhone}
            onChange={(e) => change({ customerPhone: e.target.value })}
            {...invalid("booking-phone")}
          />
          {problem("booking-phone")}
        </Field>

        <Field data-invalid={!!problemFor(problems, id("booking-price"))}>
          <FieldLabel htmlFor={id("booking-price")}>Price</FieldLabel>
          <InputGroup>
            <InputGroupInput
              id={id("booking-price")}
              inputMode="numeric"
              autoComplete="off"
              className="tabular-nums"
              value={shownPrice(form, option)}
              onChange={(e) => change({ priceDzd: e.target.value })}
              {...invalid("booking-price")}
            />
            <InputGroupAddon align="inline-end">
              <InputGroupText>DZD</InputGroupText>
            </InputGroupAddon>
          </InputGroup>
          {problem("booking-price")}
        </Field>

        <Field data-invalid={!!problemFor(problems, id("booking-note"))}>
          <OptionalLabel htmlFor={id("booking-note")}>Note</OptionalLabel>
          <Input
            id={id("booking-note")}
            autoComplete="off"
            maxLength={BOOKING_MESSAGE_MAX_LENGTH}
            value={form.note}
            onChange={(e) => change({ note: e.target.value })}
            {...invalid("booking-note")}
          />
          {problem("booking-note")}
        </Field>
      </div>

      {/* Outside the scrolling part, so the reason and its way out are always in view. */}
      {(obstacle || failed) && (
        <div className="border-t border-border px-6 pt-4">
          {obstacle ? (
            <DirectBookingObstacle ref={refusal} obstacle={obstacle} pitch={pitchQuery.data} anyway={words.anyway} onOpenClash={onOpenClash} onLeave={onLeave} />
          ) : (
            <Alert variant="destructive">
              <AlertDescription>{save.error?.message || "The booking could not be saved. Try again."}</AlertDescription>
            </Alert>
          )}
        </div>
      )}

      <SheetFooter className={cn("flex-row justify-end gap-2 p-4", !obstacle && !failed && "border-t border-border")}>
        <Button type="button" variant="outline" disabled={save.isPending} onClick={onCancel}>
          {booking ? "Back" : "Cancel"}
        </Button>
        {/* Not `disabled` while saving: that would drop the keyboard's place. */}
        <Button type="submit" aria-disabled={save.isPending || pitchQuery.isLoading}>
          {save.isPending ? words.saving : obstacle?.kind === "warnings" ? words.anyway : words.save}
        </Button>
      </SheetFooter>
    </form>
  );
}

function OptionalLabel({ htmlFor, children }: { htmlFor: string; children: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <FieldLabel htmlFor={htmlFor}>{children}</FieldLabel>
      <span className="text-xs text-muted-foreground">Optional</span>
    </div>
  );
}
