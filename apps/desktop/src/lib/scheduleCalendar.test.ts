import { describe, expect, it } from "vitest";
import type { BookingDetailDto, DirectBooking, PitchDetail } from "@footconnect/shared";
import { getWeekBoundaries } from "./formatTime";
import type { HostedMatch } from "./tournamentMatches";
import type { HeldMatch } from "./tournamentProposals";
import {
  buildPitchWeekSchedule,
  getBookingStatusBadge,
  getPaymentStatusBadge,
} from "./scheduleCalendar";

describe("buildPitchWeekSchedule", () => {
  // Use a fixed reference date: Sunday 2026-09-13
  const refDate = new Date("2026-09-13T12:00:00.000Z");
  const week = getWeekBoundaries(refDate, 0);

  const mockPitch: PitchDetail = {
    id: "11111111-1111-4111-8111-111111111111",
    ownerId: "22222222-2222-4222-8222-222222222222",
    name: "Stade 5 Juillet Astroturf A",
    description: "High quality pitch",
    address: "Rue 1, Hydra",
    city: "Algiers",
    lat: 36.75,
    lng: 3.05,
    surface: "ARTIFICIAL_TURF",
    supportedFormats: ["FIVE_A_SIDE"],
    amenities: ["LIGHTING", "CHANGING_ROOMS"],
    photos: [],
    bufferMinutes: 10,
    leadTimeMinutes: 120,
    isActive: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    availabilityRules: [
      // Sunday (0): 09:00 to 22:00 (540 to 1320 mins)
      {
        id: "11111111-1111-4111-8111-000000000001",
        pitchId: "11111111-1111-4111-8111-111111111111",
        dayOfWeek: 0,
        startMinute: 540,
        endMinute: 1320,
        startTime: "09:00",
        endTime: "22:00",
        timezone: "Africa/Algiers",
        isActive: true,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      // Monday (1): 10:00 to 20:00 (600 to 1200 mins)
      {
        id: "11111111-1111-4111-8111-000000000002",
        pitchId: "11111111-1111-4111-8111-111111111111",
        dayOfWeek: 1,
        startMinute: 600,
        endMinute: 1200,
        startTime: "10:00",
        endTime: "20:00",
        timezone: "Africa/Algiers",
        isActive: true,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ],
    blocks: [
      {
        id: "22222222-2222-4222-8222-000000000001",
        pitchId: "11111111-1111-4111-8111-111111111111",
        createdById: "22222222-2222-4222-8222-222222222222",
        startAt: "2026-09-13T09:00:00.000Z", // 10:00 Algiers
        endAt: "2026-09-13T12:00:00.000Z", // 13:00 Algiers
        reason: "Floodlight maintenance",
        createdAt: "2026-09-10T10:00:00.000Z",
        cancelledAt: null,
      },
      {
        id: "22222222-2222-4222-8222-000000000002",
        pitchId: "11111111-1111-4111-8111-111111111111",
        createdById: "22222222-2222-4222-8222-222222222222",
        startAt: "2026-09-13T14:00:00.000Z",
        endAt: "2026-09-13T16:00:00.000Z",
        reason: "Old block",
        createdAt: "2026-09-10T10:00:00.000Z",
        cancelledAt: "2026-09-11T10:00:00.000Z",
      },
    ],
    gameOptions: [],
  };

  const createBooking = (overrides: Partial<BookingDetailDto>): BookingDetailDto => ({
    id: "33333333-3333-4333-8333-333333333333",
    pitchId: mockPitch.id,
    challengeId: "44444444-4444-4444-8444-444444444444",
    organizerUserId: "55555555-5555-4555-8555-555555555555",
    challengerTeamId: "66666666-6666-4666-8666-666666666666",
    opponentTeamId: "77777777-7777-4777-8777-777777777777",
    startAt: "2026-09-13T17:00:00.000Z",
    endAt: "2026-09-13T18:00:00.000Z",
    priceAmountMinor: 500000,
    currency: "DZD",
    format: "FIVE_A_SIDE",
    durationMinutes: 60,
    status: "CONFIRMED",
    paymentStatus: "UNPAID",
    ownerResponseDeadline: "2026-09-12T12:00:00.000Z",
    confirmedAt: "2026-09-12T11:00:00.000Z",
    declinedAt: null,
    cancelledAt: null,
    expiresAt: null,
    createdAt: "2026-09-10T10:00:00.000Z",
    updatedAt: "2026-09-12T11:00:00.000Z",
    challengerTeam: {
      id: "66666666-6666-4666-8666-666666666666",
      name: "El Harrach FC",
      logoUrl: null,
    },
    opponentTeam: {
      id: "77777777-7777-4777-8777-777777777777",
      name: "Mouloudia Stars",
      logoUrl: null,
    },
    ...overrides,
  });

  it("produces 7 days with correct Algiers operating hours and filters out cancelled closures", () => {
    const schedule = buildPitchWeekSchedule({
      days: week.days,
      pitch: mockPitch,
      bookings: [],
      todayDateStr: "2026-09-13",
    });

    expect(schedule.days).toHaveLength(7);

    // Sunday (index 0)
    const sunday = schedule.days[0]!;
    expect(sunday.dayOfWeek).toBe(0);
    expect(sunday.dayLabel).toBe("Sun");
    expect(sunday.dateStr).toBe("2026-09-13");
    expect(sunday.isToday).toBe(true);
    expect(sunday.isOpen).toBe(true);
    expect(sunday.operatingHoursLabel).toBe("09:00 – 22:00");
    expect(sunday.closures).toHaveLength(1);
    expect(sunday.closures[0]?.reason).toBe("Floodlight maintenance");
    expect(sunday.closures[0]?.timeLabel).toBe("10:00 – 13:00");

    // Monday (index 1)
    const monday = schedule.days[1]!;
    expect(monday.dayOfWeek).toBe(1);
    expect(monday.isOpen).toBe(true);
    expect(monday.operatingHoursLabel).toBe("10:00 – 20:00");
    expect(monday.closures).toHaveLength(0);

    // Tuesday (index 2) - No rule defined, so pitch is closed
    const tuesday = schedule.days[2]!;
    expect(tuesday.isOpen).toBe(false);
    expect(tuesday.operatingHoursLabel).toBe("Closed");
  });

  it("accurately buckets bookings into Algiers local days across UTC boundaries", () => {
    // 2026-09-13T23:30:00Z is 2026-09-14 00:30 in Algiers (UTC+1) -> belongs to Monday Sep 14!
    const lateUtcBooking = createBooking({
      id: "late-booking",
      startAt: "2026-09-13T23:30:00.000Z",
      endAt: "2026-09-14T00:30:00.000Z",
      status: "PENDING_OWNER_CONFIRMATION",
    });

    const sundayBooking = createBooking({
      id: "sun-booking",
      startAt: "2026-09-13T17:00:00.000Z", // 18:00 Algiers
      endAt: "2026-09-13T18:00:00.000Z", // 19:00 Algiers
      status: "CONFIRMED",
    });

    const schedule = buildPitchWeekSchedule({
      days: week.days,
      pitch: mockPitch,
      bookings: [lateUtcBooking, sundayBooking],
      todayDateStr: "2026-09-13",
    });

    const sunday = schedule.days[0]!;
    const monday = schedule.days[1]!;

    expect(sunday.bookings).toHaveLength(1);
    expect(sunday.bookings[0]?.id).toBe("sun-booking");
    expect(sunday.bookings[0]?.isConfirmed).toBe(true);
    expect(sunday.bookings[0]?.isPending).toBe(false);
    expect(sunday.bookings[0]?.timeRangeLabel).toBe("18:00 – 19:00");

    expect(monday.bookings).toHaveLength(1);
    expect(monday.bookings[0]?.id).toBe("late-booking");
    expect(monday.bookings[0]?.isPending).toBe(true);
    expect(monday.bookings[0]?.isConfirmed).toBe(false);
    expect(monday.bookings[0]?.timeRangeLabel).toBe("00:30 – 01:30");
  });

  it("excludes cancelled, declined, and expired bookings from the schedule and totals", () => {
    const confirmedBooking = createBooking({ id: "b-confirmed", status: "CONFIRMED" });
    const pendingBooking = createBooking({
      id: "b-pending",
      status: "PENDING_OWNER_CONFIRMATION",
      startAt: "2026-09-14T10:00:00.000Z",
      endAt: "2026-09-14T11:00:00.000Z",
    });
    const cancelledBooking = createBooking({
      id: "b-cancelled",
      status: "CANCELLED_BY_OWNER",
      startAt: "2026-09-13T12:00:00.000Z",
      endAt: "2026-09-13T13:00:00.000Z",
    });
    const declinedBooking = createBooking({
      id: "b-declined",
      status: "DECLINED",
      startAt: "2026-09-13T13:00:00.000Z",
      endAt: "2026-09-13T14:00:00.000Z",
    });
    const expiredBooking = createBooking({
      id: "b-expired",
      status: "EXPIRED",
      startAt: "2026-09-13T15:00:00.000Z",
      endAt: "2026-09-13T16:00:00.000Z",
    });

    const schedule = buildPitchWeekSchedule({
      days: week.days,
      pitch: mockPitch,
      bookings: [confirmedBooking, pendingBooking, cancelledBooking, declinedBooking, expiredBooking],
      todayDateStr: "2026-09-13",
    });

    // Only confirmed and pending bookings should be included
    expect(schedule.totals.totalBookings).toBe(2);
    expect(schedule.totals.confirmedBookings).toBe(1);
    expect(schedule.totals.pendingBookings).toBe(1);

    const sunday = schedule.days[0]!;
    expect(sunday.bookings).toHaveLength(1);
    expect(sunday.bookings[0]?.id).toBe("b-confirmed");
  });

  it("does not bleed midnight-ending closures into the next day", () => {
    // Closure ending at 23:00 UTC on Sunday = 00:00 on Monday Algiers time
    const midnightEndingPitch: PitchDetail = {
      ...mockPitch,
      blocks: [
        {
          id: "22222222-2222-4222-8222-000000000099",
          pitchId: mockPitch.id,
          createdById: mockPitch.ownerId,
          startAt: "2026-09-13T19:00:00.000Z", // 20:00 Algiers Sunday
          endAt: "2026-09-13T23:00:00.000Z", // 00:00 Algiers Monday
          reason: "Night maintenance",
          createdAt: "2026-09-10T10:00:00.000Z",
          cancelledAt: null,
        },
      ],
    };

    const schedule = buildPitchWeekSchedule({
      days: week.days,
      pitch: midnightEndingPitch,
      bookings: [],
      todayDateStr: "2026-09-13",
    });

    const sunday = schedule.days[0]!;
    const monday = schedule.days[1]!;

    expect(sunday.closures).toHaveLength(1);
    // Monday should NOT have a phantom closure
    expect(monday.closures).toHaveLength(0);
  });

  it("handles split operating hours on a single day", () => {
    const pitchWithSplitHours: PitchDetail = {
      ...mockPitch,
      availabilityRules: [
        {
          id: "11111111-1111-4111-8111-000000000003",
          pitchId: mockPitch.id,
          dayOfWeek: 0,
          startMinute: 540, // 09:00
          endMinute: 720, // 12:00
          startTime: "09:00",
          endTime: "12:00",
          timezone: "Africa/Algiers",
          isActive: true,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
        {
          id: "11111111-1111-4111-8111-000000000004",
          pitchId: mockPitch.id,
          dayOfWeek: 0,
          startMinute: 960, // 16:00
          endMinute: 1320, // 22:00
          startTime: "16:00",
          endTime: "22:00",
          timezone: "Africa/Algiers",
          isActive: true,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    };

    const schedule = buildPitchWeekSchedule({
      days: week.days,
      pitch: pitchWithSplitHours,
      bookings: [],
      todayDateStr: "2026-09-13",
    });

    const sunday = schedule.days[0]!;
    expect(sunday.isOpen).toBe(true);
    expect(sunday.operatingHoursLabel).toBe("09:00 – 12:00, 16:00 – 22:00");
  });

  it("sorts bookings chronologically regardless of input ordering", () => {
    const laterBooking = createBooking({
      id: "b-later",
      startAt: "2026-09-13T19:00:00.000Z", // 20:00 Algiers
      endAt: "2026-09-13T20:00:00.000Z",
    });

    const earlierBooking = createBooking({
      id: "b-earlier",
      startAt: "2026-09-13T14:00:00.000Z", // 15:00 Algiers
      endAt: "2026-09-13T15:00:00.000Z",
    });

    const schedule = buildPitchWeekSchedule({
      days: week.days,
      pitch: mockPitch,
      bookings: [laterBooking, earlierBooking], // deliberately out of order
      todayDateStr: "2026-09-13",
    });

    const sunday = schedule.days[0]!;
    expect(sunday.bookings).toHaveLength(2);
    expect(sunday.bookings[0]?.id).toBe("b-earlier");
    expect(sunday.bookings[1]?.id).toBe("b-later");
  });

  it("puts Direct Bookings on their day and counts the booked ones", () => {
    const direct = (id: string, status: DirectBooking["status"], startAt: string, endAt: string) => ({ id, status, startAt, endAt }) as DirectBooking;
    const schedule = buildPitchWeekSchedule({
      days: week.days,
      pitch: mockPitch,
      bookings: [createBooking({})],
      directBookings: [
        direct("sunday", "BOOKED", "2026-09-13T19:00:00.000Z", "2026-09-13T20:00:00.000Z"),
        direct("monday", "BOOKED", "2026-09-13T23:30:00.000Z", "2026-09-14T00:30:00.000Z"), // 00:30 Algiers
        direct("no-one-came", "DID_NOT_COME", "2026-09-13T15:00:00.000Z", "2026-09-13T16:00:00.000Z"),
        direct("cancelled", "CANCELLED", "2026-09-13T15:00:00.000Z", "2026-09-13T16:00:00.000Z"),
      ],
    });

    expect(schedule.days[0]?.directBookings.map((d) => d.id)).toEqual(["sunday", "no-one-came"]);
    expect(schedule.days[0]?.totalBookingsCount).toBe(2);
    expect(schedule.days[1]?.directBookings.map((d) => d.id)).toEqual(["monday"]);
    expect(schedule.totals).toMatchObject({ totalBookings: 3, confirmedBookings: 1, directBookings: 2 });
  });

  it("puts the tournament matches of this Pitch on their day and counts them", () => {
    const match = (id: string, pitchId: string, startAt: string, endAt: string) => ({ id, pitchId, startAt, endAt }) as HostedMatch;
    const schedule = buildPitchWeekSchedule({
      days: week.days,
      pitch: mockPitch,
      bookings: [createBooking({})],
      tournamentMatches: [
        match("sunday", mockPitch.id, "2026-09-13T19:00:00.000Z", "2026-09-13T20:00:00.000Z"),
        match("other Pitch", "p2", "2026-09-13T19:00:00.000Z", "2026-09-13T20:00:00.000Z"),
        match("across midnight", mockPitch.id, "2026-09-15T22:30:00.000Z", "2026-09-15T23:30:00.000Z"), // 23:30 to 00:30 in Algiers
      ],
    });
    expect(schedule.days.map((day) => day.tournamentMatches.map((m) => m.id))).toEqual([["sunday"], [], ["across midnight"], ["across midnight"], [], [], []]);
    expect(schedule.days[0]?.totalBookingsCount).toBe(2);
    expect(schedule.totals).toMatchObject({ totalBookings: 3, confirmedBookings: 1, tournamentMatches: 2 });
  });

  it("shows the times that offers hold on this Pitch, which aren't Bookings yet", () => {
    const held = (id: string, pitchId: string, startAt: string, endAt: string) => ({ id, pitchId, startAt, endAt, status: "HELD_MATCH" }) as HeldMatch;
    const schedule = buildPitchWeekSchedule({
      days: week.days,
      pitch: mockPitch,
      bookings: [],
      heldMatches: [
        held("across midnight", mockPitch.id, "2026-09-15T22:30:00.000Z", "2026-09-15T23:30:00.000Z"),
        held("other Pitch", "p2", "2026-09-13T19:00:00.000Z", "2026-09-13T20:00:00.000Z"),
      ],
    });
    expect(schedule.days.map((day) => day.heldMatches.map((m) => m.id))).toEqual([[], [], ["across midnight"], ["across midnight"], [], [], []]);
    expect(schedule.days[2]?.totalBookingsCount).toBe(0);
    expect(schedule.totals).toMatchObject({ totalBookings: 0, heldMatches: 1 });
  });

  it("handles empty or null pitch gracefully", () => {
    const schedule = buildPitchWeekSchedule({
      days: week.days,
      pitch: null,
      bookings: [],
      todayDateStr: "2026-09-13",
    });

    expect(schedule.days).toHaveLength(7);
    expect(schedule.days[0]?.isOpen).toBe(false);
    expect(schedule.days[0]?.operatingHoursLabel).toBe("Closed");
    expect(schedule.totals.totalBookings).toBe(0);
    expect(schedule.totals.totalClosures).toBe(0);
  });

  it("returns correct display badges for booking statuses", () => {
    const pending = getBookingStatusBadge("PENDING_OWNER_CONFIRMATION");
    expect(pending.label).toBe("Pending Confirmation");
    expect(pending.tone).toBe("warning");

    const confirmed = getBookingStatusBadge("CONFIRMED");
    expect(confirmed.label).toBe("Confirmed");
    expect(confirmed.tone).toBe("success");

    const cancelledByOwner = getBookingStatusBadge("CANCELLED_BY_OWNER");
    expect(cancelledByOwner.label).toBe("Cancelled by Owner");
    expect(cancelledByOwner.tone).toBe("danger");

    const cancelledByTeam = getBookingStatusBadge("CANCELLED_BY_TEAM");
    expect(cancelledByTeam.label).toBe("Cancelled by Team");
    expect(cancelledByTeam.tone).toBe("danger");

    const declined = getBookingStatusBadge("DECLINED");
    expect(declined.label).toBe("Declined");
    expect(declined.tone).toBe("neutral");

    const expired = getBookingStatusBadge("EXPIRED");
    expect(expired.label).toBe("Expired");
    expect(expired.tone).toBe("neutral");
  });

  it("returns correct display badges for payment statuses", () => {
    const paid = getPaymentStatusBadge("PAID_AT_VENUE");
    expect(paid.label).toBe("Paid at venue");
    expect(paid.isPaid).toBe(true);

    const waived = getPaymentStatusBadge("WAIVED");
    expect(waived.label).toBe("Waived");
    expect(waived.isPaid).toBe(true);

    const unpaid = getPaymentStatusBadge("UNPAID");
    expect(unpaid.label).toBe("Unpaid");
    expect(unpaid.isPaid).toBe(false);
  });
});
