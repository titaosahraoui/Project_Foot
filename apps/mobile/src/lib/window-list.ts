import type { AvailabilityStatus } from "@footconnect/shared";
import type { StatusKind } from "./status-words";

/**
 * Open windows that haven't ended, next first, and everything else apart, most recent first.
 */
export function orderWindows<T extends { status: AvailabilityStatus; startAt: string; endAt: string }>(
  windows: readonly T[],
  now: Date,
): { open: T[]; past: T[] } {
  const isOpen = (w: T) => w.status === "OPEN" && Date.parse(w.endAt) > now.getTime();
  const byStart = (a: T, b: T) => Date.parse(a.startAt) - Date.parse(b.startAt);
  return {
    open: windows.filter(isOpen).sort(byStart),
    past: windows.filter((w) => !isOpen(w)).sort((a, b) => byStart(b, a)),
  };
}

const WINDOW_STATUS: Record<AvailabilityStatus, { kind: StatusKind; label: string }> = {
  OPEN: { kind: "waiting", label: "Open" },
  MATCHED: { kind: "confirmed", label: "Matched" },
  CANCELLED: { kind: "closed", label: "Closed" },
  EXPIRED: { kind: "closed", label: "Expired" },
};

/** A window's status as a word and a kind. A cancelled window reads "Closed", as Close window says. */
export function windowStatusWords(status: AvailabilityStatus): { kind: StatusKind; label: string } {
  return WINDOW_STATUS[status];
}
