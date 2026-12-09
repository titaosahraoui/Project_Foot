import type { ViewerActionQueueItem, ViewerActionQueueResponse } from "@footconnect/shared";

/** The action types the Pitch Owner acts on from Today. */
export type OwnerActionType = Extract<ViewerActionQueueItem["type"], "OWNER_CONFIRMATION" | "OWNER_REPORT" | "OWNER_SCORE">;
export type OwnerActionItem = ViewerActionQueueItem & { type: OwnerActionType };

/** Today shows this many cards; the rest are behind "View all". */
export const NEEDS_ACTION_CARD_LIMIT = 6;

const OWNER_ACTION_TYPES: readonly OwnerActionType[] = ["OWNER_CONFIRMATION", "OWNER_REPORT", "OWNER_SCORE"];

const isOwnerAction = (item: ViewerActionQueueItem): item is OwnerActionItem =>
  (OWNER_ACTION_TYPES as readonly string[]).includes(item.type);

export interface NeedsActionSummary {
  items: OwnerActionItem[];
  cards: OwnerActionItem[];
  total: number;
  hasMore: boolean;
  counts: { confirmations: number; reports: number; scores: number };
}

/** What Today's Needs Action strip shows from the viewer's action queue. */
export function summarizeNeedsAction(queue: ViewerActionQueueResponse | undefined): NeedsActionSummary {
  const items = (queue?.items ?? []).filter(isOwnerAction);
  const count = (type: OwnerActionType) => items.filter((i) => i.type === type).length;
  return {
    items,
    cards: items.slice(0, NEEDS_ACTION_CARD_LIMIT),
    total: items.length,
    hasMore: items.length > NEEDS_ACTION_CARD_LIMIT,
    counts: { confirmations: count("OWNER_CONFIRMATION"), reports: count("OWNER_REPORT"), scores: count("OWNER_SCORE") },
  };
}

/** "1 Pending Booking", "2 Outcomes Due": the noun takes the plural, the suffix stays. */
export function countLabel(count: number, noun: string, suffix?: string): string {
  return [`${count} ${noun}${count > 1 ? "s" : ""}`, suffix].filter(Boolean).join(" ");
}
