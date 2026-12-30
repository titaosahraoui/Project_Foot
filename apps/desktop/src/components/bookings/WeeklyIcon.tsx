import { Repeat } from "lucide-react";

/** Marks a date of a Weekly Booking. A block or row that has a label of its own says it there too. */
export function WeeklyIcon({ className = "size-3.5" }: { className?: string }) {
  return (
    <span title="Repeats every week" className="inline-flex shrink-0">
      <Repeat aria-hidden className={className} />
      <span className="sr-only">Repeats every week</span>
    </span>
  );
}
