import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

interface DisputeQueueHeaderProps {
  activeTab: "booking" | "match";
  title: string;
  subtitle: string;
  /** Optional control placed beside the queue tabs (used by Booking Outcome Disputes). */
  aside?: ReactNode;
}

const TAB_BASE =
  "inline-flex min-h-11 items-center rounded-lg px-3.5 py-2 font-mono text-xs font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Shared Admin disputes header with Today breadcrumb, title, and cross-tab links. */
export function DisputeQueueHeader({ activeTab, title, subtitle, aside }: DisputeQueueHeaderProps) {
  return (
    <div className="flex flex-col items-start justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-center">
      <div>
        <div className="mb-1 flex items-center gap-2 font-mono text-xs">
          <Link to="/" className="text-muted-foreground transition-colors hover:text-primary">
            ← Back to Today
          </Link>
          <span aria-hidden="true" className="text-muted-foreground">
            /
          </span>
          <span className="tracking-wider text-primary uppercase">Admin Center</span>
        </div>
        <h1 className="font-heading text-3xl font-black tracking-tight text-foreground uppercase">
          {title}
        </h1>
        <p className="mt-1 font-mono text-xs text-muted-foreground">{subtitle}</p>
      </div>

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
