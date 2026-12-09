import type { BookingOutcomeDisputeStatus, MatchResultDisputeStatus } from "@footconnect/shared";
import { cn } from "@/lib/utils";

/** OPEN / RESOLVED status pill used across Admin dispute lists and detail headers. */
export function DisputeStatusBadge({
  status,
  prefix,
  className,
}: {
  status: BookingOutcomeDisputeStatus | MatchResultDisputeStatus;
  prefix?: string;
  className?: string;
}) {
  const isOpen = status === "OPEN";
  return (
    <span
      className={cn(
        "shrink-0 rounded border px-2 py-0.5 font-mono text-[10px] font-bold uppercase",
        isOpen
          ? "border-destructive/30 bg-destructive/10 text-destructive"
          : "border-success/30 bg-success/10 text-success",
        className,
      )}
    >
      {prefix}
      {status}
    </span>
  );
}
