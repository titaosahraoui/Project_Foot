import { describe, expect, it } from "vitest";
import type { BookingStatus } from "@footconnect/shared";
import { algiersMinuteOfDay, boardBookings, boardOffset, boardStartAt, buildTodayBoard, DEFAULT_BOARD_WINDOW } from "./todayBoard";

// 2026-12-10 is a Thursday, dayOfWeek 4.
const dateStr = "2026-12-10";
const rule = (dayOfWeek: number, startMinute: number, endMinute: number, isActive = true) => ({ dayOfWeek, startMinute, endMinute, isActive });
const booking = (id: string, pitchId: string, status: BookingStatus, startAt: string, endAt: string) => ({ id, pitchId, status, startAt, endAt });
const now = new Date("2026-12-10T17:40:00Z"); // 18:40

describe("buildTodayBoard", () => {
  it("opens each lane with today's Operating Hours and places the Bookings", () => {
    const board = buildTodayBoard({
      dateStr,
      now,
      pitches: [
        { id: "hydra", rules: [rule(4, 540, 1380), rule(5, 600, 1380)] },
        { id: "casbah", rules: [rule(4, 1080, 1380)] },
      ],
      bookings: [booking("b2", "hydra", "CONFIRMED", "2026-12-10T18:00:00Z", "2026-12-10T19:30:00Z")],
    });
    expect(board.window).toEqual({ startMinute: 540, endMinute: 1380 });
    expect(board.lanes[0]).toEqual({
      pitchId: "hydra",
      open: [{ startMinute: 540, endMinute: 1380 }],
      hoursUnknown: false,
      blocks: [{ bookingId: "b2", startMinute: 1140, endMinute: 1230, clippedStart: false, clippedEnd: false }],
    });
    expect(board.lanes[1]?.open).toEqual([{ startMinute: 1080, endMinute: 1380 }]);
    expect(board.nowMinute).toBe(1120);
    expect(boardOffset(1140, board.window)).toBe(640);
  });

  it("leaves out Bookings that no longer block the Pitch", () => {
    const statuses: BookingStatus[] = ["DECLINED", "EXPIRED", "CANCELLED_BY_TEAM", "CANCELLED_BY_OWNER"];
    const board = buildTodayBoard({
      dateStr,
      now,
      pitches: [{ id: "hydra", rules: [rule(4, 540, 1380)] }],
      bookings: statuses.map((s, i) => booking(`x${i}`, "hydra", s, "2026-12-10T18:00:00Z", "2026-12-10T19:00:00Z")),
    });
    expect(board.lanes[0]?.blocks).toEqual([]);
  });

  it("clamps a Booking that runs past midnight to the end of the board", () => {
    const board = buildTodayBoard({
      dateStr,
      now,
      pitches: [{ id: "hydra", rules: [rule(4, 540, 1380)] }],
      bookings: [booking("late", "hydra", "CONFIRMED", "2026-12-10T22:30:00Z", "2026-12-10T23:30:00Z")],
    });
    expect(board.window.endMinute).toBe(1440);
    expect(board.lanes[0]?.blocks[0]).toMatchObject({ startMinute: 1410, endMinute: 1440, clippedEnd: true });
  });

  it("shades the whole lane when a Pitch has no Operating Hours today but still shows its Bookings", () => {
    const board = buildTodayBoard({
      dateStr,
      now,
      pitches: [{ id: "new", rules: [rule(5, 600, 1200)] }],
      bookings: [booking("b9", "new", "PENDING_OWNER_CONFIRMATION", "2026-12-10T09:00:00Z", "2026-12-10T10:00:00Z")],
    });
    expect(board.lanes[0]?.open).toEqual([]);
    expect(board.lanes[0]?.blocks).toHaveLength(1);
    expect(board.window).toEqual(DEFAULT_BOARD_WINDOW);
  });

  it("hides the now line on another day", () => {
    const board = buildTodayBoard({ dateStr, now: new Date("2026-12-11T09:00:00Z"), pitches: [], bookings: [] });
    expect(board.nowMinute).toBeNull();
  });

  it("widens the board to early Operating Hours and an early Booking, to whole hours", () => {
    const board = buildTodayBoard({
      dateStr,
      now,
      pitches: [{ id: "hydra", rules: [rule(4, 450, 1380), rule(4, 300, 400, false)] }],
      bookings: [booking("early", "hydra", "CONFIRMED", "2026-12-10T05:15:00Z", "2026-12-10T06:15:00Z")],
    });
    expect(board.window).toEqual({ startMinute: 360, endMinute: 1380 });
    expect(board.lanes[0]?.open).toEqual([{ startMinute: 450, endMinute: 1380 }]);
  });

  it("sorts a lane's Operating Hours by start", () => {
    const board = buildTodayBoard({ dateStr, now, pitches: [{ id: "split", rules: [rule(4, 1080, 1380), rule(4, 540, 780)] }], bookings: [] });
    expect(board.lanes[0]?.open).toEqual([{ startMinute: 540, endMinute: 780 }, { startMinute: 1080, endMinute: 1380 }]);
  });

  it("places a Booking only in its own Pitch's lane", () => {
    const board = buildTodayBoard({
      dateStr,
      now,
      pitches: [{ id: "hydra", rules: [] }, { id: "casbah", rules: [] }],
      bookings: [booking("c1", "casbah", "CONFIRMED", "2026-12-10T18:00:00Z", "2026-12-10T19:00:00Z")],
    });
    expect(board.lanes.map((lane) => lane.blocks.map((b) => b.bookingId))).toEqual([[], ["c1"]]);
  });
});

describe("algiersMinuteOfDay", () => {
  it("counts from Algiers midnight of the given day, past either end", () => {
    expect(algiersMinuteOfDay("2026-12-10T17:40:00Z", dateStr)).toBe(1120);
    expect(algiersMinuteOfDay("2026-12-10T23:30:00Z", dateStr)).toBe(1470);
    expect(algiersMinuteOfDay("2026-12-09T22:30:00Z", dateStr)).toBe(-30);
  });
});

describe("the board's Bookings", () => {
  it("lists only the Bookings the board draws: waiting or confirmed", () => {
    const day = [
      booking("c", "p1", "CONFIRMED", "2026-12-10T18:00:00Z", "2026-12-10T19:00:00Z"),
      booking("w", "p1", "PENDING_OWNER_CONFIRMATION", "2026-12-10T19:00:00Z", "2026-12-10T20:00:00Z"),
      booking("x", "p1", "CANCELLED_BY_TEAM", "2026-12-10T20:00:00Z", "2026-12-10T21:00:00Z"),
      booking("d", "p1", "DECLINED", "2026-12-10T21:00:00Z", "2026-12-10T22:00:00Z"),
    ];
    expect(boardBookings(day).map((b) => b.id)).toEqual(["c", "w"]);
  });

  it("leaves a lane unshaded when its Operating Hours could not be loaded, and still shows its Bookings", () => {
    const board = buildTodayBoard({
      dateStr,
      now,
      pitches: [{ id: "p1", rules: null }],
      bookings: [booking("c", "p1", "CONFIRMED", "2026-12-10T18:00:00Z", "2026-12-10T19:00:00Z")],
    });
    expect(board.lanes[0]?.hoursUnknown).toBe(true);
    expect(board.lanes[0]?.open).toEqual([{ startMinute: board.window.startMinute, endMinute: board.window.endMinute }]);
    expect(board.lanes[0]?.blocks).toHaveLength(1);
  });
});

describe("Direct Bookings on the board", () => {
  it("draws the booked ones only: the others freed their time", () => {
    const direct = (id: string, status: "BOOKED" | "CANCELLED" | "DID_NOT_COME") => ({ id, pitchId: "p1", status, startAt: "2026-12-10T18:00:00Z", endAt: "2026-12-10T19:00:00Z" });
    const board = buildTodayBoard({
      dateStr,
      now,
      pitches: [{ id: "p1", rules: [] }],
      bookings: [direct("d", "BOOKED"), direct("x", "CANCELLED"), direct("n", "DID_NOT_COME")],
    });
    expect(board.lanes[0]?.blocks.map((b) => b.bookingId)).toEqual(["d"]);
  });
});

describe("tournament matches on the board", () => {
  it("are drawn at their time beside the Bookings, and widen the board like them", () => {
    const board = buildTodayBoard({
      dateStr,
      now,
      pitches: [{ id: "p1", rules: [] }],
      bookings: [{ id: "m13", pitchId: "p1", status: "TOURNAMENT_MATCH", startAt: "2026-12-10T22:30:00Z", endAt: "2026-12-10T23:30:00Z" }],
    });
    expect(board.window.endMinute).toBe(1440);
    expect(board.lanes[0]?.blocks).toMatchObject([{ bookingId: "m13", startMinute: 1410, clippedEnd: true }]);
  });
});

describe("boardStartAt", () => {
  it("turns a click into the half-hour it fell in, and never past the board", () => {
    // The board starts at 09:00 and an hour is 64 px.
    expect(boardStartAt(0, DEFAULT_BOARD_WINDOW, dateStr)).toBe("2026-12-10T08:00:00.000Z");
    expect(boardStartAt(11 * 64 + 40, DEFAULT_BOARD_WINDOW, dateStr)).toBe("2026-12-10T19:30:00.000Z");
    expect(boardStartAt(14 * 64, DEFAULT_BOARD_WINDOW, dateStr)).toBe("2026-12-10T21:30:00.000Z");
  });
});
