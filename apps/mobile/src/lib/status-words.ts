/** The statuses a Player sees, each shown as a word plus an icon, never colour alone. */
export type StatusKind = "waiting" | "confirmed" | "score-due" | "verified" | "disputed" | "closed";
export type StatusIconName =
  | "clock"
  | "circle-check"
  | "pen-line"
  | "shield-check"
  | "triangle-alert"
  | "circle-x";
export type StatusTone = "warning" | "success" | "destructive" | "muted";
export interface StatusStyle {
  icon: StatusIconName;
  tone: StatusTone;
  label: string;
}

const STATUS_STYLES: Record<StatusKind, StatusStyle> = {
  waiting: { icon: "clock", tone: "warning", label: "Waiting" },
  confirmed: { icon: "circle-check", tone: "success", label: "Confirmed" },
  "score-due": { icon: "pen-line", tone: "warning", label: "Score due" },
  verified: { icon: "shield-check", tone: "success", label: "Verified" },
  disputed: { icon: "triangle-alert", tone: "destructive", label: "Disputed" },
  closed: { icon: "circle-x", tone: "muted", label: "Cancelled" },
};

/** A status's icon, tone and default word. `StatusBadge` is the only place that shows one. */
export function statusStyle(kind: StatusKind): StatusStyle {
  return STATUS_STYLES[kind];
}
