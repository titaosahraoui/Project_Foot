import { describe, expect, it } from "vitest";
import type { ViewerActionQueueItem, ViewerActionQueueResponse } from "@footconnect/shared";
import { NEEDS_ACTION_CARD_LIMIT, countLabel, summarizeNeedsAction } from "./needsAction";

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
