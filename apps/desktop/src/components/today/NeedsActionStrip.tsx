import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import type { ViewerActionQueueResponse } from "@footconnect/shared";
import { buttonVariants } from "@/components/ui/button";
import { formatAlgiersDeadline } from "@/lib/formatTime";
import { countLabel, summarizeNeedsAction, type OwnerActionItem, type OwnerActionType } from "@/lib/needsAction";

const TYPE_LABEL: Record<OwnerActionType, string> = {
  OWNER_CONFIRMATION: "Booking Confirmation",
  OWNER_REPORT: "Report Outcome",
  OWNER_SCORE: "Submit Score",
};

const TYPE_TONE: Record<OwnerActionType, string> = {
  OWNER_CONFIRMATION: "border-primary/30 bg-primary/15 text-primary",
  OWNER_REPORT: "border-success/30 bg-success/15 text-success",
  OWNER_SCORE: "border-warning/30 bg-warning/15 text-warning",
};

const ACTION_CLASS = cn(buttonVariants({ size: "lg" }), "font-heading text-xs font-bold tracking-wider uppercase");

interface NeedsActionStripProps {
  actionQueue: ViewerActionQueueResponse | undefined;
  isLoading: boolean;
  /** "Report Outcome →" opens the Booking modal on this Booking. */
  onReportOutcome: (bookingId: string) => void;
}

/** The Pitch Owner's open actions: Booking requests, outcomes and scores due. Hidden when there are none. */
export function NeedsActionStrip({ actionQueue, isLoading, onReportOutcome }: NeedsActionStripProps) {
  if (isLoading) {
    return <div aria-busy="true" aria-label="Loading actions queue" className="h-14 w-full animate-pulse rounded-xl border border-border bg-muted" />;
  }

  const summary = summarizeNeedsAction(actionQueue);
  if (summary.total === 0) return null;
  const { confirmations, reports, scores } = summary.counts;
  const now = new Date();

  return (
    <section aria-label="Needs Action Strip" className="flex flex-col gap-3 rounded-xl border border-primary/40 bg-card p-4 md:p-5">
      <div className="flex flex-col justify-between gap-2 border-b border-border pb-2.5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5">
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-75" />
            <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
          </span>
          <h2 className="font-heading text-base font-bold tracking-wide text-foreground uppercase">NEEDS ACTION ({summary.total})</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-semibold">
          {confirmations > 0 && <span className={cn("rounded border px-2 py-0.5", TYPE_TONE.OWNER_CONFIRMATION)}>{countLabel(confirmations, "Pending Booking")}</span>}
          {reports > 0 && <span className={cn("rounded border px-2 py-0.5", TYPE_TONE.OWNER_REPORT)}>{countLabel(reports, "Outcome", "Due")}</span>}
          {scores > 0 && <span className={cn("rounded border px-2 py-0.5", TYPE_TONE.OWNER_SCORE)}>{countLabel(scores, "Score", "Due")}</span>}
        </div>
      </div>

      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {summary.cards.map((item) => (
          <ActionCard key={item.id} item={item} now={now} onReportOutcome={onReportOutcome} />
        ))}
      </ul>

      {summary.hasMore && (
        <div className="mt-3 flex justify-end">
          <Link to="/requests" className="font-heading text-xs font-bold tracking-wider text-primary uppercase hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            View all {summary.total} pending items in Requests →
          </Link>
        </div>
      )}
    </section>
  );
}

function ActionCard({ item, now, onReportOutcome }: { item: OwnerActionItem; now: Date; onReportOutcome: (bookingId: string) => void }) {
  const deadline = item.deadline ? formatAlgiersDeadline(item.deadline, now) : null;

  return (
    <li className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-background p-3.5 transition-colors hover:border-border-strong">
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <span className={cn("rounded border px-2 py-0.5 font-mono text-[10px] font-bold uppercase", TYPE_TONE[item.type])}>{TYPE_LABEL[item.type]}</span>
          {deadline && (
            <span title={deadline.formatted} className={cn("font-mono text-[11px] font-bold", deadline.isUrgent ? "animate-pulse text-destructive" : "text-muted-foreground")}>
              ⏳ {deadline.relative}
            </span>
          )}
        </div>
        <div className="mt-1 font-heading text-sm font-bold text-foreground">{item.pitchName ?? "Pitch"}</div>
        <div className="line-clamp-1 text-xs font-medium text-muted-foreground">{item.description || item.title}</div>
      </div>

      <div className="flex items-center justify-end border-t border-border pt-2">
        {item.type === "OWNER_CONFIRMATION" ? (
          <Link to="/requests" className={ACTION_CLASS}>
            Review Request →
          </Link>
        ) : item.type === "OWNER_REPORT" ? (
          <button type="button" onClick={() => onReportOutcome(item.bookingId)} className={cn(ACTION_CLASS, "bg-success text-background hover:bg-success/80")}>
            Report Outcome →
          </button>
        ) : item.matchId ? (
          <Link to="/matches/$id" params={{ id: item.matchId }} className={cn(ACTION_CLASS, "bg-warning text-on-warning hover:bg-warning/80")}>
            Submit Score →
          </Link>
        ) : (
          <Link to="/" className={cn(ACTION_CLASS, "bg-warning text-on-warning hover:bg-warning/80")}>
            Submit Score →
          </Link>
        )}
      </div>
    </li>
  );
}
