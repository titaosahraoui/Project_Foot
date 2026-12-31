import type { Prisma } from "@prisma/client";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { insightsSchema, paginatedInsightsBookingsSchema } from "@footconnect/shared";
import { createApp } from "../../../app";
import { prisma } from "../../../lib/prisma";
import {
  authHeader,
  createTestUserWithRoles,
  disconnectTestDependencies,
} from "../../../test/integration-helpers";
import { clearMatchWorld, createTestPlayers, createTestTeam, type TestTeam } from "../../../test/match-world";
import { getInsights, listInsightsBookings } from "../bookings.service";

const app = createApp();
const BASE = "/api/v1/bookings/owner/insights";
const HOUR_MS = 3_600_000;
const JANUARY = { startDay: "2027-01-01", endDay: "2027-01-31" };

/** A time in Algiers. */
const at = (day: string, time: string) => new Date(`${day}T${time}:00+01:00`);
/** The evening of 12 January: a Booking from 19:30 is being played. */
const NOW = at("2027-01-12", "20:00");

describe("Insights (#334)", { timeout: 60_000 }, () => {
  let owner: { id: string; token: string };
  let otherOwner: { id: string; token: string };
  let admin: string;
  let player: string;
  let home: TestTeam;
  let away: TestTeam;
  let arena: string;
  let oldPitch: string;

  /** Open every day from 18:00 to 22:00. */
  const createPitch = async (ownerId: string, name: string, isActive = true) => {
    const { id } = await prisma.pitch.create({
      data: {
        ownerId,
        name,
        address: "Hydra",
        city: "Algiers",
        lat: 36.75,
        lng: 3.05,
        surface: "ARTIFICIAL_TURF",
        isActive,
        availabilityRules: {
          create: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, startMinute: 1080, endMinute: 1320 })),
        },
      },
    });
    return id;
  };

  const direct = (
    startAt: Date,
    priceDzd: number,
    over: Partial<Prisma.DirectBookingUncheckedCreateInput> = {},
    hours = 1,
  ) =>
    prisma.directBooking.create({
      data: {
        pitchId: arena,
        startAt,
        endAt: new Date(startAt.getTime() + hours * HOUR_MS),
        priceAmountMinor: priceDzd * 100,
        customerName: "Karim",
        customerPhone: "0550123456",
        ...over,
      },
    });

  const booking = async (
    startAt: Date,
    priceDzd: number,
    over: Partial<Prisma.BookingUncheckedCreateInput>,
  ) => {
    const window = { startAt, endAt: new Date(startAt.getTime() + HOUR_MS) };
    const availability = async (team: TestTeam) => {
      const { id } = await prisma.teamAvailability.create({
        data: {
          ...window,
          teamId: team.id,
          createdById: team.captainId,
          format: "FIVE_A_SIDE",
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 15,
          expiresAt: startAt,
          status: "EXPIRED",
        },
      });
      return id;
    };
    const challenge = await prisma.matchChallenge.create({
      data: {
        ...window,
        challengerTeamId: home.id,
        opponentTeamId: away.id,
        challengerAvailabilityId: await availability(home),
        opponentAvailabilityId: await availability(away),
        organizerUserId: home.captainId,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        responseDeadline: startAt,
        status: "ACCEPTED",
      },
    });
    return prisma.booking.create({
      data: {
        ...window,
        pitchId: arena,
        challengeId: challenge.id,
        organizerUserId: home.captainId,
        challengerTeamId: home.id,
        opponentTeamId: away.id,
        priceAmountMinor: priceDzd * 100,
        format: "FIVE_A_SIDE",
        ownerResponseDeadline: startAt,
        createdAt: at("2026-12-30", "10:00"),
        ...over,
      },
    });
  };

  beforeAll(async () => {
    const accounts = await Promise.all([
      createTestUserWithRoles(app, ["PITCH_OWNER"]),
      createTestUserWithRoles(app, ["PITCH_OWNER"]),
      createTestUserWithRoles(app, ["ADMIN"]),
      createTestUserWithRoles(app, ["PLAYER"]),
    ]);
    owner = { id: accounts[0].user.id, token: accounts[0].accessToken };
    otherOwner = { id: accounts[1].user.id, token: accounts[1].accessToken };
    admin = accounts[2].accessToken;
    player = accounts[3].accessToken;
    home = await createTestTeam(await createTestPlayers(1));
    away = await createTestTeam(await createTestPlayers(1));
    arena = await createPitch(owner.id, "Hydra Arena");
    oldPitch = await createPitch(owner.id, "Old Pitch", false);
    await prisma.pitchBlock.create({
      data: {
        pitchId: arena,
        startAt: at("2027-01-01", "18:00"),
        endAt: at("2027-01-01", "22:00"),
        createdById: owner.id,
      },
    });

    const confirmed = (time: string) => ({ status: "CONFIRMED" as const, confirmedAt: at("2026-12-30", time) });
    await Promise.all([
      // January, from the app.
      booking(at("2027-01-02", "18:00"), 4_000, { ...confirmed("10:30"), paymentStatus: "PAID_AT_VENUE" }),
      booking(at("2027-01-12", "19:30"), 5_000, confirmed("11:00")),
      booking(at("2027-01-05", "18:00"), 6_000, { status: "EXPIRED" }),
      booking(at("2027-01-05", "19:00"), 6_500, { status: "DECLINED", declinedAt: at("2026-12-30", "11:30") }),
      booking(at("2027-01-06", "18:00"), 6_500, { status: "CANCELLED_BY_TEAM" }),
      booking(at("2027-01-20", "18:00"), 6_500, {}),
      // January, by phone. The first customer on the 4th didn't come, so the time was booked twice.
      direct(at("2027-01-03", "18:00"), 7_000, {}, 2),
      direct(at("2027-01-04", "18:00"), 4_000, { status: "DID_NOT_COME", paymentStatus: "WAIVED" }),
      direct(at("2027-01-04", "18:00"), 4_000, { paymentStatus: "PAID_AT_VENUE", customerName: null }),
      direct(at("2027-01-04", "20:00"), 9_000, { status: "CANCELLED", paymentStatus: "PAID_AT_VENUE" }),
      direct(at("2027-01-25", "18:00"), 4_000),
      // 1 to 12 December, then the days after, which nothing is compared with.
      direct(at("2026-12-05", "18:00"), 2_000, { paymentStatus: "PAID_AT_VENUE" }),
      direct(at("2026-12-12", "21:00"), 2_000, { paymentStatus: "PAID_AT_VENUE" }),
      direct(at("2026-12-05", "18:00"), 1_000, { paymentStatus: "PAID_AT_VENUE", pitchId: oldPitch }),
      direct(at("2026-12-13", "18:00"), 9_000, { paymentStatus: "PAID_AT_VENUE" }),
      direct(at("2026-12-31", "21:00"), 9_000, { paymentStatus: "PAID_AT_VENUE" }),
    ]);
  });

  afterAll(async () => {
    await prisma.pitch.deleteMany({ where: { ownerId: { in: [owner.id, otherOwner.id] } } });
    await clearMatchWorld();
    await disconnectTestDependencies();
  });

  const get = (path: string, query: object, token = owner.token) =>
    request(app).get(`${BASE}${path}`).query(query).set(authHeader(token));

  it("adds up a month that isn't over, and compares it with the same days of the month before", async () => {
    const { hours, ...insights } = insightsSchema.parse(await getInsights(owner.id, JANUARY, NOW));
    expect(insights).toEqual({
      ...JANUARY,
      currency: "DZD",
      money: {
        takenAmountMinor: 800_000,
        unpaidAmountMinor: 700_000,
        unpaidCount: 1,
        waivedAmountMinor: 400_000,
        stillToComeAmountMinor: 900_000,
      },
      tournaments: { takenAmountMinor: 0, unpaidAmountMinor: 0, unpaidCount: 0 },
      bookings: { total: 6, footConnect: 2, direct: 4 },
      // Ten evenings of 4 hours and 2 hours of tonight, without the Closure on the 1st.
      occupancy: { percent: 11, bookedMinutes: 270, openMinutes: 2_520 },
      requests: {
        received: 6,
        confirmed: 2,
        declined: 1,
        expired: 1,
        expiredAmountMinor: 600_000,
        cancelledBeforeAnswer: 1,
        medianAnswerMinutes: 60,
      },
      // 8 000 DZD against 5 000, 5 Bookings so far against 3, and 11% against 3% on both Pitches.
      comparison: {
        startDay: "2026-12-01",
        endDay: "2026-12-12",
        takenPercent: 60,
        bookingsPercent: 67,
        occupancyPoints: 8,
      },
    });
    expect(hours).toHaveLength(7 * 4);
    // Sundays at 18:00: the 3rd, booked, and the 10th.
    expect(hours[0]).toEqual({ dayOfWeek: 0, hour: 18, percent: 50, bookedMinutes: 60, openMinutes: 120 });
  });

  it("shows one Pitch, and one that is switched off only where it had Bookings", async () => {
    const december = { startDay: "2026-12-01", endDay: "2026-12-12" };
    const old = await getInsights(owner.id, { ...december, pitchId: oldPitch }, NOW);
    expect(old).toMatchObject({
      money: { takenAmountMinor: 100_000 },
      bookings: { total: 1 },
      occupancy: { percent: 2, openMinutes: 12 * 240 },
      comparison: null,
    });
    const january = await getInsights(owner.id, { ...JANUARY, pitchId: oldPitch }, NOW);
    expect(january).toMatchObject({ bookings: { total: 0 }, occupancy: { percent: null }, hours: [] });
  });

  it("lists the Bookings behind the numbers page by page, with names and no phone numbers", async () => {
    const pages = await Promise.all([1, 2, 3].map((page) => get("/bookings", { ...JANUARY, page, pageSize: 4 })));
    const [first, second, third] = pages.map((res) => paginatedInsightsBookingsSchema.parse(res.body));
    expect([first!.items.length, second!.items.length, third!.items.length]).toEqual([4, 2, 0]);
    expect(first).toMatchObject({ total: 6, page: 1, pageSize: 4 });

    const items = [...first!.items, ...second!.items];
    const teams = await prisma.team.findMany({ where: { id: { in: [home.id, away.id] } } });
    const nameOf = (team: TestTeam) => teams.find((t) => t.id === team.id)!.name;
    expect(items[0]).toMatchObject({
      source: "FOOTCONNECT",
      pitchName: "Hydra Arena",
      startAt: "2027-01-02T17:00:00.000Z",
      teamNames: [nameOf(home), nameOf(away)],
      customerName: null,
      status: "CONFIRMED",
    });
    expect(items[1]).toMatchObject({ source: "DIRECT", teamNames: null, customerName: "Karim", status: "BOOKED" });
    // One came and was erased since, the other didn't come.
    expect(items.slice(2, 4).map((b) => b.customerName).sort()).toEqual(["Karim", null]);
    expect(JSON.stringify(pages.map((res) => res.body))).not.toContain("0550123456");

    const { money, bookings } = await getInsights(owner.id, JANUARY, NOW);
    const paid = items.filter((b) => b.paymentStatus === "PAID_AT_VENUE");
    expect(paid.reduce((total, b) => total + b.priceAmountMinor, 0)).toBe(money.takenAmountMinor);
    expect(items).toHaveLength(bookings.total);
  });

  it("lists only the ones behind Unpaid, once they are over", async () => {
    const { items, total } = await listInsightsBookings(owner.id, { ...JANUARY, unpaid: true, page: 1, pageSize: 20 }, NOW);
    // Not the one being played, nor the one on the 25th.
    expect(items.map((b) => [b.startAt, b.priceAmountMinor])).toEqual([["2027-01-03T17:00:00.000Z", 700_000]]);
    expect(total).toBe(1);

    const all = await listInsightsBookings(owner.id, { ...JANUARY, page: 1, pageSize: 20 }, NOW);
    expect(all.items.filter((b) => !b.isOver).map((b) => b.startAt)).toEqual(["2027-01-12T18:30:00.000Z", "2027-01-25T17:00:00.000Z"]);

    // Everything in December was paid.
    const december = { startDay: "2026-12-01", endDay: "2026-12-31" };
    expect((await get("/bookings", december)).body).toMatchObject({ total: 5 });
    expect((await get("/bookings", { ...december, unpaid: true })).body).toMatchObject({ items: [], total: 0 });
  });

  it("is only for the Pitch's owner, also when asked for the Pitch", async () => {
    for (const path of ["", "/bookings"]) {
      expect((await get(path, { ...JANUARY, pitchId: arena })).status).toBe(200);
      expect((await get(path, { ...JANUARY, pitchId: arena }, otherOwner.token)).status).toBe(404);
      expect((await get(path, JANUARY, admin)).status).toBe(403);
      expect((await get(path, JANUARY, player)).status).toBe(403);
      expect((await request(app).get(`${BASE}${path}`).query(JANUARY)).status).toBe(401);
      expect((await get(path, { ...JANUARY, endDay: "2027-04-11" })).status).toBe(400);
    }
    expect((await get("", JANUARY, otherOwner.token)).body).toMatchObject({
      money: { takenAmountMinor: 0, unpaidAmountMinor: 0 },
      bookings: { total: 0 },
      requests: { received: 0 },
    });
    expect((await get("/bookings", JANUARY, otherOwner.token)).body).toMatchObject({ items: [], total: 0 });
  });
});
