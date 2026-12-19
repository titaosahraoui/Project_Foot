/** The share of the total time that is left when a countdown turns amber: its last fifth. */
export const URGENT_SHARE = 0.2;

/** A countdown bar's fill (0 to 1) and whether it is in its last fifth. */
export function countdownState({ remainingMs, totalMs }: { remainingMs: number; totalMs: number }): {
  fill: number;
  urgent: boolean;
} {
  if (totalMs <= 0) return { fill: 0, urgent: true };
  const fill = Math.min(1, Math.max(0, remainingMs / totalMs));
  return { fill, urgent: fill <= URGENT_SHARE };
}
