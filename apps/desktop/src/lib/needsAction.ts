import type { ViewerActionQueueItem, ViewerActionQueueResponse } from "@footconnect/shared";
import { ALGIERS_TIMEZONE, formatAlgiersLongDate, formatAlgiersTime } from "./formatTime";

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

const deadlineTime = (item: OwnerActionItem) => (item.deadline ? new Date(item.deadline).getTime() : Number.POSITIVE_INFINITY);

/** What Today's needs-your-action panel shows from the viewer's action queue: earliest deadline first, undated last. */
export function summarizeNeedsAction(queue: ViewerActionQueueResponse | undefined): NeedsActionSummary {
  const items = (queue?.items ?? []).filter(isOwnerAction).sort((a, b) => deadlineTime(a) - deadlineTime(b));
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

const VERBS: Record<OwnerActionType, "Answer the request" | "Report the outcome" | "Submit your score"> = {
  OWNER_CONFIRMATION: "Answer the request",
  OWNER_REPORT: "Report the outcome",
  OWNER_SCORE: "Submit your score",
};

/** One verb for what the owner must do, and the match it is about. */
export function actionCopy(item: OwnerActionItem): { verb: (typeof VERBS)[OwnerActionType]; detail: string } {
  const match =
    item.challengerTeamName && item.opponentTeamName ? `${item.challengerTeamName} v ${item.opponentTeamName}` : null;
  const detail = match ? [match, item.pitchName].filter(Boolean).join(", ") : item.title;
  return { verb: VERBS[item.type], detail };
}

const algiersDayKey = new Intl.DateTimeFormat("en-CA", { timeZone: ALGIERS_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const DAY_MS = 24 * 60 * 60_000;

/** When an action is due, from the API's deadline. Urgent under an hour, or once overdue. */
export function dueLabel(deadlineIso: string, now: Date): { text: string; urgent: boolean } {
  const deadline = new Date(deadlineIso);
  const diffMs = deadline.getTime() - now.getTime();
  const sameDay = algiersDayKey.format(deadline) === algiersDayKey.format(now);
  const time = formatAlgiersTime(deadline);

  if (diffMs <= 0) {
    return { text: `Overdue since ${sameDay ? time : formatAlgiersLongDate(deadline)}`, urgent: true };
  }
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 60) {
    const text = minutes === 0 ? "Due in less than a minute" : `Due in ${minutes} minute${minutes === 1 ? "" : "s"}`;
    return { text, urgent: true };
  }
  if (sameDay) return { text: `Due today at ${time}`, urgent: false };
  if (algiersDayKey.format(deadline) === algiersDayKey.format(new Date(now.getTime() + DAY_MS))) {
    return { text: `Due tomorrow at ${time}`, urgent: false };
  }
  return { text: `Due ${formatAlgiersLongDate(deadline)} at ${time}`, urgent: false };
}
