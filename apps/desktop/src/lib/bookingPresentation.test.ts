import { describe, expect, it } from "vitest";
import type { BookingDetailDto } from "@footconnect/shared";
import {
  answerBy,
  boardBlockStatus,
  bookingActions,
  bookingStatus,
  OUTCOME_LABELS,
  outcomePlan,
  PAYMENT_LABELS,
  reasonProblem,
  responseCountdown,
  sortByResponseDeadline,
} from "./bookingPresentation";

const now = new Date("2026-08-23T12:00:00.000Z");
const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString();

describe("responseCountdown", () => {
  it("says the deadline expired once it has passed", () => {
    expect(responseCountdown(at(-1), now)).toEqual({ label: "Deadline Expired", tone: "expired", isExpired: true });
    expect(responseCountdown(at(0), now).isExpired).toBe(true);
  });
  it("counts hours and minutes under 2 hours", () => {
    expect(responseCountdown(at(95), now)).toMatchObject({ label: "1h 35m left to respond", tone: "urgent" });
  });
  it("counts only minutes under one hour", () => {
    expect(responseCountdown(at(45), now).label).toBe("45m left to respond");
  });
  it("counts whole hours from 2 hours up", () => {
    expect(responseCountdown(at(150), now).label).toBe("2h left to respond");
    expect(responseCountdown(at(150), now).tone).toBe("urgent");
    expect(responseCountdown(at(5 * 60), now)).toMatchObject({ label: "5h left to respond", tone: "normal" });
  });
});

describe("sortByResponseDeadline", () => {
  it("puts the most urgent deadline first without changing the input", () => {
    const items = [
      { id: "late", ownerResponseDeadline: "2026-08-23T15:00:00.000Z" },
      { id: "soon", ownerResponseDeadline: "2026-08-23T12:30:00.000Z" },
      { id: "mid", ownerResponseDeadline: "2026-08-23T13:00:00.000Z" },
    ];
    expect(sortByResponseDeadline(items).map((i) => i.id)).toEqual(["soon", "mid", "late"]);
    expect(items[0]?.id).toBe("late");
  });
});

describe("Booking presentation in the owner's words", () => {
  const start = "2026-12-10T20:00:00Z"; // 21:00 Algiers
  const end = "2026-12-10T21:00:00Z";
  const deadline = "2026-12-10T18:00:00Z"; // 19:00 Algiers
  const allowed = { canConfirm: true, canDecline: true, canCancel: true, canMarkPayment: true, canReportOutcome: false };

  it("names each state in the owner's words", () => {
    const at = (iso: string) => new Date(iso);
    expect(bookingStatus({ status: "PENDING_OWNER_CONFIRMATION", startAt: start, endAt: end }, at("2026-12-10T17:40:00Z"))).toEqual({ label: "Waiting for your answer", tone: "waiting" });
    expect(bookingStatus({ status: "CONFIRMED", startAt: start, endAt: end }, at("2026-12-10T17:40:00Z"))).toEqual({ label: "Confirmed", tone: "confirmed" });
    expect(bookingStatus({ status: "CONFIRMED", startAt: start, endAt: end }, at("2026-12-10T20:30:00Z"))).toEqual({ label: "Playing now", tone: "playing" });
    expect(bookingStatus({ status: "CONFIRMED", startAt: start, endAt: end }, at("2026-12-10T21:00:00Z"))).toEqual({ label: "Played", tone: "played" });
    expect(bookingStatus({ status: "CANCELLED_BY_OWNER", startAt: start, endAt: end }, at("2026-12-10T17:40:00Z"))).toEqual({ label: "Cancelled by you", tone: "closed" });
    expect(bookingStatus({ status: "DECLINED", startAt: start, endAt: end }, at(start))).toEqual({ label: "Declined", tone: "closed" });
    expect(bookingStatus({ status: "CANCELLED_BY_TEAM", startAt: start, endAt: end }, at(start))).toEqual({ label: "Cancelled by a Team", tone: "closed" });
    expect(bookingStatus({ status: "EXPIRED", startAt: start, endAt: end }, at(start))).toEqual({ label: "Expired", tone: "closed" });
  });

  it("labels payments and outcomes in plain words", () => {
    expect(PAYMENT_LABELS).toEqual({ UNPAID: "Not paid yet", PAID_AT_VENUE: "Paid", WAIVED: "Waived" });
    expect(OUTCOME_LABELS).toEqual({ COMPLETED: "Played", NO_SHOW: "No-show", LATE_CANCELLATION: "Cancelled late", EXCLUDED_OWNER_CANCELLATION: "Not counted" });
  });

  it("stops offering Confirm and Decline once the response deadline passes", () => {
    const pending = { status: "PENDING_OWNER_CONFIRMATION" as const, endAt: end, ownerResponseDeadline: deadline, outcomeReport: null, viewerPermissions: allowed };
    expect(bookingActions(pending, new Date("2026-12-10T17:40:00Z"))).toMatchObject({ confirm: true, decline: true, expired: false });
    expect(bookingActions(pending, new Date(deadline))).toMatchObject({ confirm: false, decline: false, expired: true });
    expect(answerBy(deadline, new Date("2026-12-10T17:40:00Z"))).toBe("Answer by 19:00, in 20 minutes.");
    expect(answerBy(deadline, new Date("2026-12-10T16:10:00Z"))).toBe("Answer by 19:00, in 1 hour 50 minutes.");
    expect(answerBy(deadline, new Date("2026-12-09T20:00:00Z"))).toBe("Answer by Thursday 10 December, 19:00.");
    expect(answerBy(deadline, new Date(deadline))).toBe("This request expired at 19:00.");
  });

  it("counts singular and whole hours in the deadline", () => {
    expect(answerBy(deadline, new Date("2026-12-10T17:59:00Z"))).toBe("Answer by 19:00, in 1 minute.");
    expect(answerBy(deadline, new Date("2026-12-10T16:00:00Z"))).toBe("Answer by 19:00, in 2 hours.");
    expect(answerBy(deadline, new Date("2026-12-10T16:59:00Z"))).toBe("Answer by 19:00, in 1 hour 1 minute.");
  });

  it("offers cancel and payment only on a confirmed Booking the owner may change", () => {
    const confirmed = { status: "CONFIRMED" as const, endAt: end, ownerResponseDeadline: deadline, outcomeReport: null, viewerPermissions: allowed };
    expect(bookingActions(confirmed, new Date("2026-12-10T17:40:00Z"))).toEqual({ confirm: false, decline: false, cancel: true, markPayment: true, reportOutcome: false, expired: false });
    expect(bookingActions({ ...confirmed, viewerPermissions: undefined }, new Date("2026-12-10T17:40:00Z"))).toMatchObject({ cancel: false, markPayment: false });
  });

  it("says less than a minute is left when the deadline falls mid-minute", () => {
    const midMinute = "2026-12-10T17:59:37Z"; // 18:59:37 Algiers
    expect(answerBy(midMinute, new Date("2026-12-10T17:59:00Z"))).toBe("Answer by 18:59, in less than a minute.");
    expect(answerBy(midMinute, new Date("2026-12-10T17:58:30Z"))).toBe("Answer by 18:59, in 1 minute.");
  });

  it("calls a pending request expired once its deadline passes, before the API sweeps it", () => {
    const pending = { status: "PENDING_OWNER_CONFIRMATION" as const, startAt: start, endAt: end, ownerResponseDeadline: deadline };
    expect(bookingStatus(pending, new Date("2026-12-10T17:59:59Z"))).toEqual({ label: "Waiting for your answer", tone: "waiting" });
    expect(bookingStatus(pending, new Date(deadline))).toEqual({ label: "Expired", tone: "closed" });
  });

  it("stops offering the outcome report once the API's 24-hour window closes", () => {
    const played = { status: "CONFIRMED" as const, endAt: end, ownerResponseDeadline: deadline, outcomeReport: null, viewerPermissions: { ...allowed, canReportOutcome: true } };
    expect(bookingActions(played, new Date("2026-12-11T21:00:00Z")).reportOutcome).toBe(true);
    expect(bookingActions(played, new Date("2026-12-11T21:00:01Z")).reportOutcome).toBe(false);
  });

  it("offers the outcome report only after the match ends, and only once", () => {
    const played = { status: "CONFIRMED" as const, endAt: end, ownerResponseDeadline: deadline, outcomeReport: null, viewerPermissions: { ...allowed, canReportOutcome: true } };
    expect(bookingActions(played, new Date("2026-12-10T20:30:00Z")).reportOutcome).toBe(false);
    expect(bookingActions(played, new Date(end)).reportOutcome).toBe(true);
    const reported = { ...played, outcomeReport: { id: "r1" } as NonNullable<BookingDetailDto["outcomeReport"]> };
    expect(bookingActions(reported, new Date(end)).reportOutcome).toBe(false);
  });

  it("offers only the outcomes the API accepts", () => {
    const teams = { challengerTeamId: "home", opponentTeamId: "away", responsibleTeamId: null, isLateCancellation: false };
    expect(outcomePlan({ ...teams, status: "CONFIRMED" })).toEqual({ kind: "choose", choices: [{ value: "COMPLETED", label: "Played" }, { value: "NO_SHOW", label: "No-show" }] });
    expect(outcomePlan({ ...teams, status: "CANCELLED_BY_OWNER" })).toEqual({ kind: "owner-cancelled", outcomes: [{ teamId: "home", type: "EXCLUDED_OWNER_CANCELLATION" }, { teamId: "away", type: "EXCLUDED_OWNER_CANCELLATION" }] });
    expect(outcomePlan({ ...teams, status: "CANCELLED_BY_TEAM", isLateCancellation: true, responsibleTeamId: "away" })).toEqual({ kind: "late-team-cancellation", responsibleTeamId: "away", outcomes: [{ teamId: "away", type: "LATE_CANCELLATION" }, { teamId: "home", type: "COMPLETED" }] });
    expect(outcomePlan({ ...teams, status: "CANCELLED_BY_TEAM", isLateCancellation: false })).toEqual({ kind: "none" });
    expect(outcomePlan({ ...teams, status: "PENDING_OWNER_CONFIRMATION" })).toEqual({ kind: "none" });
  });

  it("holds the challenger responsible for a late cancellation that names no Team, as the API does", () => {
    const teams = { challengerTeamId: "home", opponentTeamId: "away", responsibleTeamId: null, isLateCancellation: true };
    expect(outcomePlan({ ...teams, status: "CANCELLED_BY_TEAM" })).toMatchObject({ kind: "late-team-cancellation", responsibleTeamId: "home", outcomes: [{ teamId: "home", type: "LATE_CANCELLATION" }, { teamId: "away", type: "COMPLETED" }] });
  });

  it("asks for a reason before a decline or a cancellation", () => {
    expect(reasonProblem("  ", "decline")).toBe("Tell the Organizer why you're declining.");
    expect(reasonProblem("", "cancel")).toBe("Tell both Captains why you're cancelling.");
    expect(reasonProblem("x".repeat(281), "cancel")).toBe("Keep the reason to 280 characters or fewer.");
    expect(reasonProblem("x".repeat(280), "cancel")).toBeNull();
    expect(reasonProblem("Pitch flooded", "decline")).toBeNull();
  });
});

describe("boardBlockStatus", () => {
  const start = "2026-12-10T20:00:00Z"; // 21:00 Algiers
  const end = "2026-12-10T21:00:00Z";
  const deadline = "2026-12-10T18:00:00Z"; // 19:00 Algiers
  const before = new Date("2026-12-10T17:40:00Z");
  const block = (status: "PENDING_OWNER_CONFIRMATION" | "CONFIRMED", paymentStatus: "UNPAID" | "PAID_AT_VENUE" | "WAIVED") => ({
    status,
    startAt: start,
    endAt: end,
    ownerResponseDeadline: deadline,
    paymentStatus,
  });

  it("adds what the owner still has to do to a block's status", () => {
    expect(boardBlockStatus(block("PENDING_OWNER_CONFIRMATION", "UNPAID"), before)).toEqual({ label: "Waiting, answer by 19:00", tone: "waiting" });
    expect(boardBlockStatus(block("CONFIRMED", "UNPAID"), before)).toEqual({ label: "Confirmed, not paid yet", tone: "confirmed" });
    expect(boardBlockStatus(block("CONFIRMED", "PAID_AT_VENUE"), before)).toEqual({ label: "Confirmed", tone: "confirmed" });
  });

  it("keeps the plain status once the match starts or the request lapses", () => {
    expect(boardBlockStatus(block("CONFIRMED", "UNPAID"), new Date("2026-12-10T20:30:00Z"))).toEqual({ label: "Playing now", tone: "playing" });
    expect(boardBlockStatus(block("PENDING_OWNER_CONFIRMATION", "UNPAID"), new Date(deadline))).toEqual({ label: "Expired", tone: "closed" });
  });
});
