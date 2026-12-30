import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import type { DirectBookingClash, WeeklyBooking } from "@footconnect/shared";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { api } from "@/lib/api";
import { customerLabel } from "@/lib/directBookings";
import { formatDzd } from "@/lib/formatMoney";
import { formatAlgiersMediumDate, getTodayBoundaries } from "@/lib/formatTime";
import { queryKeys } from "@/lib/queryKeys";
import { cn } from "@/lib/utils";
import { checkRepeatUntil, countDates, defaultRepeatUntil, lastRepeatDay, nextWeeklyDate, weeklyTime } from "@/lib/weeklyBookings";
import { ClashSheet } from "./DirectBookingSheet";
import { useWeeklyDates } from "./useWeeklyDates";
import { submitWords, WeeklyDates, WeeklyDatesAnswer } from "./WeeklyDates";

/** Adds dates to a Weekly Booking after the end it has, with the same check as a new one. */
export function ExtendWeeklySheet({ weekly, onClose }: { weekly: WeeklyBooking; onClose: () => void }) {
  const [clash, setClash] = useState<DirectBookingClash | null>(null);
  const [until, setUntil] = useState<string | null>(null);
  const pitch = useQuery({ queryKey: queryKeys.pitch(weekly.pitchId), queryFn: () => api.getPitch(weekly.pitchId) }).data;

  const today = getTodayBoundaries().dateStr;
  const next = nextWeeklyDate(weekly, today);
  const endDay = until ?? defaultRepeatUntil(next, today);
  const problem = checkRepeatUntil(endDay, next, today);

  const dates = useWeeklyDates({
    target: problem ? null : { id: weekly.id, endDay },
    check: ({ id, endDay }) => api.checkExtendWeeklyBooking(id, { endDay }),
    save: ({ id, endDay }, agreed, keyFor) => {
      const input = { endDay, ...agreed };
      return api.extendWeeklyBooking(id, input, keyFor(JSON.stringify(input)));
    },
    onSaved: (saved, added) => {
      toast.success(`${customerLabel(saved)}, ${weeklyTime(saved)}: ${countDates(added)} added.`);
      onClose();
    },
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (problem) document.getElementById("extend-until")?.focus();
    else dates.submit();
  }

  const hasAnswer = !!dates.asking || dates.refused || !!dates.error;
  return (
    <Sheet open onOpenChange={(open) => !open && !dates.isSaving && onClose()} disablePointerDismissal>
      <SheetContent side="right" className="w-full gap-0 p-0 data-[side=right]:sm:max-w-[440px]" initialFocus={() => document.getElementById("extend-until")}>
        <SheetHeader className="border-b border-border p-6 pr-12">
          <SheetTitle className="font-sans text-lg font-semibold">Extend {customerLabel(weekly)}</SheetTitle>
          <SheetDescription className="tabular-nums">
            {weeklyTime(weekly)}
            {pitch && `, ${pitch.name}`}. It ends on {formatAlgiersMediumDate(weekly.endDay)}. The new dates cost {formatDzd(weekly.priceAmountMinor)} each.
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={onSubmit} noValidate aria-label="Extend" className="flex min-h-0 flex-1 flex-col">
          <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-6">
            <Field data-invalid={!!problem}>
              <FieldLabel htmlFor="extend-until">Until</FieldLabel>
              <Input
                id="extend-until"
                type="date"
                min={next}
                max={lastRepeatDay(today)}
                value={endDay}
                onChange={(e) => {
                  if (dates.isSaving) return;
                  dates.reset();
                  setUntil(e.target.value);
                }}
                {...(problem && { "aria-invalid": true, "aria-describedby": "extend-until-problem" })}
              />
              <FieldError id="extend-until-problem">{problem}</FieldError>
            </Field>
            <WeeklyDates dates={dates} pitch={pitch} onOpenClash={setClash} />
          </div>
          {hasAnswer && (
            <div className="border-t border-border px-6 pt-4">
              <WeeklyDatesAnswer dates={dates} />
            </div>
          )}
          <SheetFooter className={cn("flex-row justify-end gap-2 p-4", !hasAnswer && "border-t border-border")}>
            <Button type="button" variant="outline" disabled={dates.isSaving} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" aria-disabled={dates.isSaving || dates.isChecking}>
              {dates.isSaving ? "Extending…" : submitWords(dates, "Extend")}
            </Button>
          </SheetFooter>
        </form>
        {clash && <ClashSheet clash={clash} onClose={() => setClash(null)} />}
      </SheetContent>
    </Sheet>
  );
}
