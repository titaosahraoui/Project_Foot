import { useEffect, useRef } from "react";
import { Check, CircleSlash, TriangleAlert } from "lucide-react";
import type { DirectBookingClash, PitchDetail } from "@footconnect/shared";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatAlgiersShortDate, formatAlgiersTime } from "@/lib/formatTime";
import { cn } from "@/lib/utils";
import { agreementCopy, countDates } from "@/lib/weeklyBookings";
import type { WeeklyDatesState } from "./useWeeklyDates";

const KINDS: Record<DirectBookingClash["kind"], string> = {
  BOOKING: "Booking",
  DIRECT_BOOKING: "Direct Booking",
  CLOSURE: "Closure",
  TOURNAMENT_MATCH: "Tournament match",
};

interface WeeklyDatesProps {
  dates: WeeklyDatesState;
  pitch: PitchDetail | undefined;
  onOpenClash: (clash: DirectBookingClash) => void;
}

/** Every date of a Weekly Booking before it's saved: those that clash, those to know about, then the free ones. */
export function WeeklyDates({ dates, pitch, onOpenClash }: WeeklyDatesProps) {
  const { plan } = dates;
  const section = useRef<HTMLElement>(null);
  // They load below the box that was just ticked, often out of view. Only once: later the owner may be busy further up.
  const isLoaded = plan !== null;
  const shown = useRef(false);
  useEffect(() => {
    if (!isLoaded || shown.current) return;
    shown.current = true;
    section.current?.scrollIntoView({ block: "nearest" });
  }, [isLoaded]);

  if (dates.isChecking) return <Skeleton className="h-16 rounded-md" aria-label="Checking the dates" />;
  if (dates.checkFailed) {
    return (
      <div role="alert" className="flex items-center justify-between gap-3 text-sm text-destructive">
        The dates could not be checked.
        <Button type="button" size="sm" variant="outline" onClick={dates.checkAgain}>
          Try again
        </Button>
      </div>
    );
  }
  if (!plan) return null;
  const all = plan.adds + plan.clashing.length;

  return (
    <section ref={section} aria-label="Dates" className="flex flex-col gap-3 text-sm">
      <p role="status" className="font-medium text-foreground">
        {countDates(all)}
        {plan.clashing.length > 0 && `, ${plan.clashing.length} taken or closed`}
      </p>
      {plan.clashing.length > 0 && (
        <ul className="flex flex-col divide-y divide-border rounded-md border border-warning/40">
          {plan.clashing.map((date) => (
            <li key={date.startAt} className="flex items-start gap-2 px-3 py-2">
              <CircleSlash aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
              <span className="w-14 shrink-0 text-foreground tabular-nums">{formatAlgiersShortDate(date.startAt)}</span>
              <span className="flex min-w-0 flex-1 flex-col gap-1 text-muted-foreground">
                {date.clashes.map((clash) => (
                  <span key={clash.id} className="flex items-start justify-between gap-2">
                    <span className="min-w-0 break-words">{clashText(clash, pitch)}</span>
                    {(clash.kind === "BOOKING" || clash.kind === "DIRECT_BOOKING") && (
                      <Button
                        type="button"
                        variant="link"
                        className="h-auto shrink-0 p-0"
                        aria-label={`Open the ${KINDS[clash.kind]} on ${formatAlgiersShortDate(clash.startAt)}`}
                        onClick={() => onOpenClash(clash)}
                      >
                        Open
                      </Button>
                    )}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
      <DateGroup label="Outside Operating Hours" dates={plan.warned.filter((d) => d.warnings.includes("OUTSIDE_OPERATING_HOURS"))} isWarning />
      <DateGroup label={`Inside the ${pitch?.bufferMinutes ?? 0}-minute Buffer`} dates={plan.warned.filter((d) => d.warnings.includes("INSIDE_BUFFER"))} isWarning />
      <DateGroup label="Free" dates={plan.free} />
    </section>
  );
}

/** The dates that have the same thing to say, listed together. */
function DateGroup({ label, dates, isWarning = false }: { label: string; dates: readonly { startAt: string }[]; isWarning?: boolean }) {
  if (dates.length === 0) return null;
  const Icon = isWarning ? TriangleAlert : Check;
  return (
    <div className="flex items-start gap-2">
      <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", isWarning ? "text-warning" : "text-success")} />
      <div className="flex flex-col gap-1">
        <span className="text-muted-foreground">{label}</span>
        <ul aria-label={label} className="flex flex-wrap gap-x-3 gap-y-1 text-foreground tabular-nums">
          {dates.map((date) => (
            <li key={date.startAt}>{formatAlgiersShortDate(date.startAt)}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function clashText(clash: DirectBookingClash, pitch: PitchDetail | undefined): string {
  if (clash.kind !== "CLOSURE") return `${KINDS[clash.kind]}, ${formatAlgiersTime(clash.startAt)} to ${formatAlgiersTime(clash.endAt)}`;
  const reason = pitch?.blocks?.find((block) => block.id === clash.id)?.reason;
  return reason ? `Closure: ${reason}` : "Closure";
}

/** Above the submit button: what the owner agrees to by pressing it again, or why saving failed. */
export function WeeklyDatesAnswer({ dates }: { dates: WeeklyDatesState }) {
  const { asking, error, refused } = dates;
  const alert = useRef<HTMLDivElement>(null);
  // Read out, and one Tab away from the button that agrees.
  useEffect(() => {
    if (asking) alert.current?.focus();
  }, [asking?.question]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }
  if (!asking) {
    // What stood in the way is gone, so there's nothing to agree to, but the dates aren't those the button named.
    return refused ? (
      <Alert>
        <AlertDescription>Nothing was saved, because the dates changed. Look at them again, then save.</AlertDescription>
      </Alert>
    ) : null;
  }
  const { what, button } = agreementCopy(asking);
  return (
    <Alert ref={alert} tabIndex={-1} className="border-warning/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
      <TriangleAlert aria-hidden className="text-warning!" />
      <AlertTitle>
        {refused && "Nothing was saved, because the dates changed. "}
        {what}
      </AlertTitle>
      <AlertDescription>{button ? `Choose ${button} to go ahead, or change the time.` : "Choose another time."}</AlertDescription>
    </Alert>
  );
}

/** The submit button's words: what it does by default, or what it does once the owner agrees. */
export const submitWords = ({ asking }: WeeklyDatesState, usual: string): string => (asking && agreementCopy(asking).button) || usual;
