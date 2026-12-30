import type { ReactNode } from "react";

/** One number of a page such as Today or Insights, with what explains it under it. */
export function NumberTile({ label, value, children }: { label: string; value: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-border bg-card p-4">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-2xl font-semibold text-foreground tabular-nums">{value}</span>
      {children}
    </div>
  );
}
