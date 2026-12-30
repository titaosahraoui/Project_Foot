import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { invalidateOwnerBookingQueries } from "./bookingQueries";
import { queryKeys } from "./queryKeys";

function seeded() {
  const qc = new QueryClient();
  const keys = [
    queryKeys.ownerBookings({ status: "PENDING_OWNER_CONFIRMATION" }),
    queryKeys.ownerTodayBookings("p1", "a", "b"),
    queryKeys.ownerScheduleBookings("p1", "a", "b"),
    queryKeys.viewerActionQueue(),
    queryKeys.directBookings(null, "a", "b"),
    queryKeys.directBooking("d1"),
    queryKeys.insights({ startDay: "a", endDay: "b" }),
    queryKeys.insightsUnpaid({ startDay: "a", endDay: "b" }),
    queryKeys.bookingDetail("b1"),
    queryKeys.bookingDetail("b2"),
    queryKeys.matchResultStatus("m1"),
    queryKeys.teamReliability("t1"),
    queryKeys.teamReliability("t2"),
  ];
  for (const k of keys) qc.setQueryData(k, {});
  return qc;
}
const stale = (qc: QueryClient, k: readonly unknown[]) => qc.getQueryState(k)?.isInvalidated === true;

describe("invalidateOwnerBookingQueries", () => {
  it("invalidates every Booking list and the action queue, but no detail without an id", async () => {
    const qc = seeded();
    await invalidateOwnerBookingQueries(qc);
    expect(stale(qc, queryKeys.ownerBookings({ status: "PENDING_OWNER_CONFIRMATION" }))).toBe(true);
    expect(stale(qc, queryKeys.ownerTodayBookings("p1", "a", "b"))).toBe(true);
    expect(stale(qc, queryKeys.ownerScheduleBookings("p1", "a", "b"))).toBe(true);
    expect(stale(qc, queryKeys.viewerActionQueue())).toBe(true);
    expect(stale(qc, queryKeys.directBookings(null, "a", "b"))).toBe(true);
    expect(stale(qc, queryKeys.directBooking("d1"))).toBe(true);
    expect(stale(qc, queryKeys.insights({ startDay: "a", endDay: "b" }))).toBe(true);
    expect(stale(qc, queryKeys.insightsUnpaid({ startDay: "a", endDay: "b" }))).toBe(true);
    expect(stale(qc, queryKeys.bookingDetail("b1"))).toBe(false);
    expect(stale(qc, queryKeys.matchResultStatus("m1"))).toBe(false);
    expect(stale(qc, queryKeys.teamReliability("t1"))).toBe(false);
  });

  it("invalidates only the given Booking, match and Teams", async () => {
    const qc = seeded();
    await invalidateOwnerBookingQueries(qc, { bookingId: "b1", matchId: "m1", teamIds: ["t1", null, undefined] });
    expect(stale(qc, queryKeys.bookingDetail("b1"))).toBe(true);
    expect(stale(qc, queryKeys.bookingDetail("b2"))).toBe(false);
    expect(stale(qc, queryKeys.matchResultStatus("m1"))).toBe(true);
    expect(stale(qc, queryKeys.teamReliability("t1"))).toBe(true);
    expect(stale(qc, queryKeys.teamReliability("t2"))).toBe(false);
  });
});
