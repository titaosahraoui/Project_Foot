import { Link } from "@tanstack/react-router";
import { Button, buttonVariants } from "@/components/ui/button";
import { actionCopy, dueLabel, type NeedsActionSummary, type OwnerActionItem } from "@/lib/needsAction";
import { useNow } from "@/lib/useNow";
import { cn } from "@/lib/utils";

interface NeedsActionPanelProps {
  needs: NeedsActionSummary;
  /** Opens the Booking panel on a request or an outcome to report. */
  onOpenBooking: (bookingId: string) => void;
}

/** Requests to answer, outcomes to report and scores to submit, by deadline. */
export function NeedsActionPanel({ needs, onOpenBooking }: NeedsActionPanelProps) {
  const now = useNow();
  return (
    <section aria-labelledby="needs-action-heading" className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <h2 id="needs-action-heading" className="text-base font-semibold text-foreground">
        Needs your action
      </h2>
      {needs.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing needs you right now.</p>
      ) : (
        <ul className="divide-y divide-border">
          {needs.items.map((item) => (
            <ActionRow key={item.id} item={item} now={now} onOpenBooking={onOpenBooking} />
          ))}
        </ul>
      )}
    </section>
  );
}

function ActionRow({ item, now, onOpenBooking }: { item: OwnerActionItem; now: Date; onOpenBooking: (bookingId: string) => void }) {
  const { verb, detail } = actionCopy(item);
  const due = item.deadline ? dueLabel(item.deadline, now) : null;
  const verbClass = "h-auto min-h-8 justify-start px-2 py-1 text-left whitespace-normal";

  return (
    <li className="flex flex-col gap-0.5 py-2.5">
      {item.type === "OWNER_SCORE" && item.matchId ? (
        <Link to="/matches/$id" params={{ id: item.matchId }} className={cn(buttonVariants({ variant: "link" }), verbClass)}>
          {verb}
        </Link>
      ) : item.bookingId ? (
        // A score without a match id still opens its Booking, whose panel holds the score form.
        <Button type="button" variant="link" className={verbClass} onClick={() => onOpenBooking(item.bookingId!)}>
          {verb}
        </Button>
      ) : (
        // Owner and Admin items always carry a Booking; a Captain's challenge items don't reach the dashboard.
        <span className="px-2 text-sm font-medium text-foreground">{verb}</span>
      )}
      <span className="px-2 text-sm text-foreground">{detail}</span>
      {due && <span className={cn("px-2 text-xs tabular-nums", due.urgent ? "text-destructive" : "text-muted-foreground")}>{due.text}</span>}
    </li>
  );
}
