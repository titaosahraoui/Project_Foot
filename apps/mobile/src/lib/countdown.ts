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

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Time left in words: "3 d 3 h", "5 h 10 min", "25 min". Rounded up to the minute in the last hour. */
function leftWords(ms: number): string {
  if (ms >= DAY_MS) return `${Math.floor(ms / DAY_MS)} d ${Math.floor((ms % DAY_MS) / HOUR_MS)} h`;
  if (ms >= HOUR_MS) return `${Math.floor(ms / HOUR_MS)} h ${Math.floor((ms % HOUR_MS) / MINUTE_MS)} min`;
  return `${Math.max(1, Math.ceil(ms / MINUTE_MS))} min`;
}

export interface DeadlineCountdown {
  remainingMs: number;
  totalMs: number;
  /** The time left in words, or null once the deadline has passed. */
  left: string | null;
  fill: number;
  urgent: boolean;
}

/**
 * A deadline as a draining countdown, from the moment it started (`fromIso`, such as when the
 * challenge was sent) to the deadline. It turns amber in its last fifth.
 */
export function deadlineCountdown({
  fromIso,
  deadlineIso,
  now,
}: {
  fromIso: string;
  deadlineIso: string;
  now: Date;
}): DeadlineCountdown {
  const deadline = Date.parse(deadlineIso);
  const totalMs = Math.max(0, deadline - Date.parse(fromIso));
  const remainingMs = Math.max(0, deadline - now.getTime());
  const { fill, urgent } = countdownState({ remainingMs, totalMs });
  return { remainingMs, totalMs, left: remainingMs > 0 ? leftWords(remainingMs) : null, fill, urgent };
}
