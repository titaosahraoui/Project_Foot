import { describe, expect, it } from "vitest";
import type { ViewerActionQueueItem, ViewerActionQueueResponse } from "@footconnect/shared";
import { NEEDS_ACTION_CARD_LIMIT, actionCopy, countLabel, dueLabel, summarizeNeedsAction, type OwnerActionItem } from "./needsAction";

const item = (id: string, type: ViewerActionQueueItem["type"]): ViewerActionQueueItem => ({
  id,
  bookingId: "00000000-0000-4000-8000-000000000001",
  type,
  title: id,
  canAct: true,
  createdAt: "2026-08-23T12:00:00.000Z",
});
const queue = (items: ViewerActionQueueItem[]): ViewerActionQueueResponse => ({
  items,
  ownerReportsPending: [],
  captainReviewsPending: [],
});

describe("summarizeNeedsAction", () => {
  it("keeps only the owner's three action types, in queue order", () => {
    const summary = summarizeNeedsAction(
      queue([
        item("a", "OWNER_REPORT"),
        item("b", "CAPTAIN_REVIEW"),
        item("c", "OWNER_CONFIRMATION"),
        item("d", "ADMIN_DISPUTE"),
        item("e", "OWNER_SCORE"),
      ]),
    );
    expect(summary.items.map((i) => i.id)).toEqual(["a", "c", "e"]);
    expect(summary.total).toBe(3);
  });
  it("counts each type for the header", () => {
    const summary = summarizeNeedsAction(
      queue([item("a", "OWNER_CONFIRMATION"), item("b", "OWNER_CONFIRMATION"), item("c", "OWNER_SCORE")]),
    );
    expect(summary.counts).toEqual({ confirmations: 2, reports: 0, scores: 1 });
  });
  it("shows at most six cards and says how many more there are", () => {
    const many = Array.from({ length: 8 }, (_, n) => item(`i${n}`, "OWNER_REPORT"));
    const summary = summarizeNeedsAction(queue(many));
    expect(NEEDS_ACTION_CARD_LIMIT).toBe(6);
    expect(summary.cards).toHaveLength(6);
    expect(summary.total).toBe(8);
    expect(summary.hasMore).toBe(true);
  });
  it("is empty without a queue", () => {
    expect(summarizeNeedsAction(undefined)).toMatchObject({ total: 0, cards: [], hasMore: false });
  });
});

describe("countLabel", () => {
  it("pluralises the noun, not the suffix", () => {
    expect(countLabel(1, "Pending Booking")).toBe("1 Pending Booking");
    expect(countLabel(2, "Pending Booking")).toBe("2 Pending Bookings");
    expect(countLabel(1, "Outcome", "Due")).toBe("1 Outcome Due");
    expect(countLabel(3, "Score", "Due")).toBe("3 Scores Due");
  });
});

describe("needs-your-action copy", () => {
  const now = new Date("2026-12-10T17:40:00Z"); // 18:40

  it("says when an action is due, in the owner's words", () => {
    expect(dueLabel("2026-12-10T17:41:00Z", now)).toEqual({ text: "Due in 1 minute", urgent: true });
    expect(dueLabel("2026-12-10T18:00:00Z", now)).toEqual({ text: "Due in 20 minutes", urgent: true });
    expect(dueLabel("2026-12-10T20:00:00Z", now)).toEqual({ text: "Due today at 21:00", urgent: false });
    expect(dueLabel("2026-12-11T17:00:00Z", now)).toEqual({ text: "Due tomorrow at 18:00", urgent: false });
    expect(dueLabel("2026-12-13T17:00:00Z", now)).toEqual({ text: "Due Sunday 13 December at 18:00", urgent: false });
    expect(dueLabel("2026-12-10T17:00:00Z", now)).toEqual({ text: "Overdue since 18:00", urgent: true });
  });

  it("says less than a minute, and names the day of an overdue action from another day", () => {
    expect(dueLabel("2026-12-10T17:40:30Z", now)).toEqual({ text: "Due in less than a minute", urgent: true });
    expect(dueLabel("2026-12-09T17:00:00Z", now)).toEqual({ text: "Overdue since Wednesday 9 December", urgent: true });
    expect(dueLabel("2026-12-10T18:40:00Z", now)).toEqual({ text: "Due today at 19:40", urgent: false });
  });

  it("gives each action one verb and names the match", () => {
    const item = {
      id: "1",
      bookingId: "b3",
      type: "OWNER_CONFIRMATION",
      title: "Booking request",
      challengerTeamName: "El Biar Sporting",
      opponentTeamName: "Bab El Oued FC",
      pitchName: "Hydra Arena",
    } as OwnerActionItem;
    expect(actionCopy(item)).toEqual({ verb: "Answer the request", detail: "El Biar Sporting v Bab El Oued FC, Hydra Arena" });
    expect(actionCopy({ ...item, type: "OWNER_REPORT" }).verb).toBe("Report the outcome");
    expect(actionCopy({ ...item, type: "OWNER_SCORE" }).verb).toBe("Submit your score");
    expect(actionCopy({ ...item, challengerTeamName: undefined }).detail).toBe("Booking request");
    expect(actionCopy({ ...item, pitchName: undefined }).detail).toBe("El Biar Sporting v Bab El Oued FC");
  });

  it("lists the earliest deadline first", () => {
    const q = {
      items: [
        { id: "a", bookingId: "b1", type: "OWNER_REPORT", title: "A", deadline: "2026-12-11T17:00:00Z" },
        { id: "b", bookingId: "b2", type: "OWNER_CONFIRMATION", title: "B", deadline: "2026-12-10T18:00:00Z" },
        { id: "c", bookingId: "b3", type: "OWNER_SCORE", title: "C" },
      ],
    } as ViewerActionQueueResponse;
    expect(summarizeNeedsAction(q).items.map((i) => i.id)).toEqual(["b", "a", "c"]);
  });
});
