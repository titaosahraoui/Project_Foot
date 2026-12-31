import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Fact = readonly [label: string, value: ReactNode];

/** A tournament's details as a list of words and values. One without a value is left out. */
export function Facts({ items, className }: { items: readonly Fact[]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-[9rem_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-xl border border-border bg-card p-5 text-sm", className)}>
      {items.map(([label, value]) =>
        value ? (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-words whitespace-pre-line text-foreground tabular-nums">{value}</dd>
          </div>
        ) : null,
      )}
    </dl>
  );
}
