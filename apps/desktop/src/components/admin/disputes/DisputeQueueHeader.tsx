import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

interface DisputeQueueHeaderProps {
  activeTab: "booking" | "match";
  /** Optional control placed beside the queue tabs (used by Booking Outcome Disputes). */
  aside?: ReactNode;
}

const TAB_BASE =
  "inline-flex min-h-11 items-center rounded-lg px-3.5 py-2 font-mono text-xs font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** The Admin dispute queues' tabs, with an optional control beside them. `PageHeader` carries the title. */
export function DisputeQueueHeader({ activeTab, aside }: DisputeQueueHeaderProps) {
  return (
    <div className="flex flex-col items-start gap-4 border-b border-border pb-6 sm:flex-row sm:items-center">
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
        <nav aria-label="Dispute queues" className="flex items-center gap-2">
          <Link
            to="/admin/disputes"
            aria-current={activeTab === "booking" ? "page" : undefined}
            className={cn(
              TAB_BASE,
              activeTab === "booking"
                ? "bg-primary text-primary-foreground"
                : "border border-border text-muted-foreground hover:border-border-strong hover:text-foreground",
            )}
          >
            Booking Outcome Disputes
          </Link>
          <Link
            to="/admin/match-disputes"
            aria-current={activeTab === "match" ? "page" : undefined}
            className={cn(
              TAB_BASE,
              activeTab === "match"
                ? "bg-primary text-primary-foreground"
                : "border border-border text-muted-foreground hover:border-border-strong hover:text-foreground",
            )}
          >
            Match Result Disputes
          </Link>
        </nav>
        {aside}
      </div>
    </div>
  );
}
