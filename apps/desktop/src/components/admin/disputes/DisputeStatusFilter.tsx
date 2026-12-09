import type { DisputeStatusFilter } from "@/lib/adminDisputes";
import { cn } from "@/lib/utils";

interface DisputeStatusFilterProps {
  value: DisputeStatusFilter;
  onChange: (next: DisputeStatusFilter) => void;
  className?: string;
}

const OPTION_BASE =
  "min-h-11 rounded-md px-3.5 py-2 font-mono text-xs font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Toggle between OPEN ONLY and ALL DISPUTES on both Admin dispute queues. */
export function DisputeStatusFilter({ value, onChange, className }: DisputeStatusFilterProps) {
  return (
    <div
      role="group"
      aria-label="Filter disputes by status"
      className={cn("flex items-center rounded-lg border border-border bg-card p-1", className)}
    >
      <button
        type="button"
        aria-pressed={value === "OPEN"}
        onClick={() => onChange("OPEN")}
        className={cn(
          OPTION_BASE,
          value === "OPEN"
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        OPEN ONLY
      </button>
      <button
        type="button"
        aria-pressed={value === undefined}
        onClick={() => onChange(undefined)}
        className={cn(
          OPTION_BASE,
          value === undefined
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        ALL DISPUTES
      </button>
    </div>
  );
}
