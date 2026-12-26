import type { ViewerActionQueueItem } from "@footconnect/shared";

/** What the new-request alert remembers between two readings of the action queue. */
export interface RequestTracker {
  /** Every Booking request waiting at the last reading. */
  waiting: ViewerActionQueueItem[];
  /** The ones that arrived while the owner was signed in and that they haven't looked at yet. */
  unseen: ViewerActionQueueItem[];
}

/**
 * Compares a new reading with the last one. The first reading alerts for nothing: the Requests badge
 * already shows what was waiting at sign-in. A request that is no longer waiting is no longer unseen.
 */
export function trackRequests(
  last: RequestTracker | null,
  waiting: ViewerActionQueueItem[],
): RequestTracker & { arrived: boolean; changed: boolean } {
  if (!last) return { waiting, unseen: [], arrived: false, changed: false };
  const before = new Set(last.waiting.map((item) => item.id));
  const unseenBefore = new Set(last.unseen.map((item) => item.id));
  const arrivals = waiting.filter((item) => !before.has(item.id));
  return {
    waiting,
    unseen: waiting.filter((item) => unseenBefore.has(item.id) || !before.has(item.id)),
    arrived: arrivals.length > 0,
    changed: arrivals.length > 0 || waiting.length !== last.waiting.length,
  };
}

/** The alert's words: one request names its Teams and Pitch, several are counted. */
export function newRequestsMessage(unseen: ViewerActionQueueItem[]): { title: string; description: string } {
  const [first] = unseen;
  if (first && unseen.length === 1) {
    return {
      title: "New Booking request",
      description: [first.description, first.pitchName].filter(Boolean).join(" · "),
    };
  }
  return { title: `${unseen.length} new Booking requests`, description: "Answer each one before its deadline." };
}
