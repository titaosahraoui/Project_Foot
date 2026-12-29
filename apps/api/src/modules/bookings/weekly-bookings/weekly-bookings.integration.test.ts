import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DirectBooking, WeeklyBooking, WeeklyBookingCheck } from "@footconnect/shared";
import { createApp } from "../../../app";
import { prisma } from "../../../lib/prisma";
import {
  authHeader,
  createTestUserWithRoles,
  disconnectTestDependencies,
} from "../../../test/integration-helpers";
import * as service from "../bookings.service";

const app = createApp();
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const DIRECT = "/api/v1/bookings/owner/direct";
const WEEKLY = "/api/v1/bookings/owner/weekly";

/** An hour in Algiers, `days` after today. */
function algiersTime(days: number, hour: number): Date {
  const now = Date.now() + HOUR_MS;
  return new Date(now - (now % DAY_MS) + days * DAY_MS + hour * HOUR_MS - HOUR_MS);
}
/** The day in Algiers, `days` after today. */
const algiersDay = (days: number) => algiersTime(days, 12).toISOString().slice(0, 10);

describe("Weekly Bookings (#327)", { timeout: 60_000 }, () => {
  let ownerId: string;
  let owner: string;
  let otherOwner: string;
  let admin: string;
  let player: string;
  const pitchIds: string[] = [];

  beforeAll(async () => {
    const accounts = await Promise.all([
      createTestUserWithRoles(app, ["PITCH_OWNER"]),
      createTestUserWithRoles(app, ["PITCH_OWNER"]),
      createTestUserWithRoles(app, ["ADMIN"]),
      createTestUserWithRoles(app, ["PLAYER"]),
    ]);
    ownerId = accounts[0].user.id;
    [owner, otherOwner, admin, player] = accounts.map((a) => a.accessToken) as [string, string, string, string];
  });

  afterAll(async () => {
    await prisma.pitch.deleteMany({ where: { id: { in: pitchIds } } });
    await disconnectTestDependencies();
  });

  /** Open every day from 08:00 to 23:00, with a 5v5 of 60 minutes at 4 000 DZD. */
  async function createPitch() {
    const pitch = await prisma.pitch.create({
      data: {
        ownerId,
        name: `Hydra ${randomUUID().slice(0, 8)}`,
        address: "Hydra",
        city: "Algiers",
        lat: 36.75,
        lng: 3.05,
        surface: "ARTIFICIAL_TURF",
        bufferMinutes: 0,
        availabilityRules: {
          create: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, startMinute: 480, endMinute: 1380 })),
        },
        gameOptions: { create: { format: "FIVE_A_SIDE", durationMinutes: 60, priceAmountMinor: 400_000 } },
      },
      include: { gameOptions: true },
    });
    pitchIds.push(pitch.id);
    return { id: pitch.id, gameOptionId: pitch.gameOptions[0]!.id };
  }

  const post = (path: string, body: object = {}, token = owner, key: string = randomUUID()) =>
    request(app).post(path).set(authHeader(token)).set("Idempotency-Key", key).send(body);
  /** Every week from tomorrow at 20:00, `weeks` dates. */
  const weekly = (pitchId: string, weeks: number, first: object = {}) => ({
    first: {
      pitchId,
      startAt: algiersTime(1, 20).toISOString(),
      durationMinutes: 60,
      priceAmountMinor: 350_000,
      customerName: "Karim",
      ...first,
    },
    endDay: algiersDay(1 + (weeks - 1) * 7),
  });
  async function added(pitchId: string, weeks: number, first: object = {}): Promise<WeeklyBooking> {
    const res = await post(WEEKLY, weekly(pitchId, weeks, first));
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body;
  }
  const close = (pitchId: string, days: number) =>
    request(app)
      .post(`/api/v1/pitches/${pitchId}/blocks`)
      .set(authHeader(owner))
      .send({ startAt: algiersTime(days, 19).toISOString(), endAt: algiersTime(days, 21).toISOString() })
      .expect(201);
  /** Its dates in order, as the owner reads them. */
  async function datesOf(pitchId: string): Promise<DirectBooking[]> {
    const items: DirectBooking[] = [];
    for (let days = 0; days < 217; days += 31) {
      const res = await request(app)
        .get(DIRECT)
        .set(authHeader(owner))
        .query({
          pitchId,
          from: algiersTime(days, 0).toISOString(),
          to: algiersTime(days + 31, 0).toISOString(),
        });
      items.push(...res.body.items);
    }
    return items;
  }
  const pay = (id: string) =>
    request(app)
      .patch(`${DIRECT}/${id}/payment`)
      .set(authHeader(owner))
      .send({ paymentStatus: "PAID_AT_VENUE" })
      .expect(200);
  const starts = (dates: { startAt: string }[]) => dates.map((d) => d.startAt);
  const weeksAt20 = (...weeks: number[]) => weeks.map((week) => algiersTime(1 + week * 7, 20).toISOString());

  it("adds a Direct Booking for every week until the end day, with the Game Option's values", async () => {
    const pitch = await createPitch();
    const body = {
      first: {
        pitchId: pitch.id,
        startAt: algiersTime(1, 20).toISOString(),
        gameOptionId: pitch.gameOptionId,
        customerName: "Karim",
        customerPhone: "0550123456",
      },
      endDay: algiersDay(1 + 3 * 7 + 6), // The day before a fifth date.
    };
    const res = await post(WEEKLY, body);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body).toMatchObject({
      dayOfWeek: new Date(algiersDay(1)).getUTCDay(),
      startMinute: 1200,
      durationMinutes: 60,
      endDay: body.endDay,
      priceAmountMinor: 400_000,
      format: "FIVE_A_SIDE",
      customerName: "Karim",
      stoppedAt: null,
      datesLeft: 4,
    });
    const dates = await datesOf(pitch.id);
    expect(starts(dates)).toEqual(weeksAt20(0, 1, 2, 3));
    for (const date of dates) {
      expect(date).toMatchObject({
        weeklyBookingId: res.body.id,
        durationMinutes: 60,
        gameOptionId: pitch.gameOptionId,
        priceAmountMinor: 400_000,
        customerPhone: "0550123456",
        status: "BOOKED",
        paymentStatus: "UNPAID",
      });
    }
    const read = await request(app).get(`${WEEKLY}/${res.body.id}`).set(authHeader(owner));
    expect(read.body).toEqual(res.body);
  });

  it("ends at most 26 weeks from today, and has at least one date", async () => {
    const pitch = await createPitch();
    const until = (days: number) => post(`${WEEKLY}/check`, { ...weekly(pitch.id, 1), endDay: algiersDay(days) });
    expect((await until(26 * 7)).body.dates).toHaveLength(26);
    expect((await until(26 * 7 + 1)).status).toBe(422);
    expect((await until(0)).status).toBe(422);
  });

  it("a repeated request creates one Weekly Booking, and the key can't be used for another", async () => {
    const pitch = await createPitch();
    const key = randomUUID();
    const body = weekly(pitch.id, 3);
    const [first, second] = await Promise.all([post(WEEKLY, body, owner, key), post(WEEKLY, body, owner, key)]);
    expect([first.status, second.status]).toEqual([201, 201]);
    expect(second.body.id).toBe(first.body.id);
    expect((await post(WEEKLY, weekly(pitch.id, 4), owner, key)).status).toBe(409);
    expect(await prisma.weeklyBooking.count({ where: { pitchId: pitch.id } })).toBe(1);
    expect(await datesOf(pitch.id)).toHaveLength(3);
    const stored = await prisma.idempotencyRecord.findFirstOrThrow({ where: { key } });
    expect(JSON.stringify(stored.responseBody)).not.toContain("Karim");
  });

  it("the check lists the clashes that saving finds, and only agreed dates are left out", async () => {
    const pitch = await createPitch();
    await close(pitch.id, 8);
    const body = weekly(pitch.id, 4);

    const check = await post(`${WEEKLY}/check`, body);
    expect(check.status).toBe(200);
    const clashes = (list: WeeklyBookingCheck) => list.dates.map((d) => d.clashes.map((c) => c.kind));
    expect(starts(check.body.dates)).toEqual(weeksAt20(0, 1, 2, 3));
    expect(clashes(check.body)).toEqual([[], ["CLOSURE"], [], []]);

    const refused = await post(WEEKLY, body);
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ code: "INVENTORY_CONFLICT", details: check.body });

    // Two customers take the third date after the owner agreed to leave out the second.
    const take = (hour: number) =>
      post(DIRECT, { ...body.first, durationMinutes: 30, startAt: algiersTime(15, hour).toISOString() }).expect(201);
    const between = [await take(20), await take(20.5)];
    const leaveOut = weeksAt20(1);
    const late = await post(WEEKLY, { ...body, leaveOut });
    expect(late.status).toBe(409);
    expect(clashes(late.body.details)).toEqual([[], ["CLOSURE"], ["DIRECT_BOOKING", "DIRECT_BOOKING"], []]);
    const ids = late.body.details.dates[2].clashes.map((c: { id: string }) => c.id);
    expect(ids).toEqual(between.map((res) => res.body.id));
    expect(await prisma.weeklyBooking.count({ where: { pitchId: pitch.id } })).toBe(0);
    expect(await datesOf(pitch.id)).toHaveLength(2);

    const saved = await post(WEEKLY, { ...body, leaveOut: [...leaveOut, ...weeksAt20(2)] });
    expect(saved.status).toBe(201);
    const dates = (await datesOf(pitch.id)).filter((d) => d.weeklyBookingId === saved.body.id);
    expect(starts(dates)).toEqual(weeksAt20(0, 3));

    expect((await post(WEEKLY, { ...body, leaveOut: weeksAt20(0, 1, 2, 3) })).status).toBe(422);
  });

  it("warns outside Operating Hours, and the owner decides for every date", async () => {
    const pitch = await createPitch();
    const late = { startAt: algiersTime(1, 22.5).toISOString() };
    const refused = await post(WEEKLY, weekly(pitch.id, 2, late));
    expect(refused.status).toBe(422);
    expect(refused.body.details.dates.map((d: { warnings: string[] }) => d.warnings)).toEqual([
      ["OUTSIDE_OPERATING_HOURS"],
      ["OUTSIDE_OPERATING_HOURS"],
    ]);
    await added(pitch.id, 2, { ...late, acceptWarnings: true });
  });

  it("two customers for the same evenings never both get them", async () => {
    const pitch = await createPitch();
    const results = await Promise.all([
      post(WEEKLY, weekly(pitch.id, 5)),
      post(WEEKLY, weekly(pitch.id, 5, { customerName: "Walid" })),
      post(DIRECT, { ...weekly(pitch.id, 1).first, startAt: algiersTime(15, 20).toISOString() }),
    ]);
    const dates = await datesOf(pitch.id);
    expect(new Set(starts(dates)).size).toBe(dates.length);
    expect(results.map((res) => res.status).sort()).toEqual([201, 409, 409]);
  });

  describe("changing this and the following", () => {
    const change = (id: string, body: object) =>
      request(app).patch(`${WEEKLY}/${id}`).set(authHeader(owner)).send(body);

    it("leaves earlier, paid and cancelled dates alone", async () => {
      const pitch = await createPitch();
      const { id } = await added(pitch.id, 5);
      const before = await datesOf(pitch.id);
      await pay(before[2]!.id);
      await post(`${DIRECT}/${before[3]!.id}/cancel`).expect(200);

      const res = await change(id, {
        fromDirectBookingId: before[1]!.id,
        customerName: "Walid",
        customerPhone: "0550123456",
        priceAmountMinor: 300_000,
      });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect(res.body).toMatchObject({ customerName: "Walid", priceAmountMinor: 300_000 });

      const after = await datesOf(pitch.id);
      expect(after.map((d) => [d.customerName, d.priceAmountMinor])).toEqual([
        ["Karim", 350_000],
        ["Walid", 300_000],
        ["Karim", 350_000],
        ["Karim", 350_000],
        ["Walid", 300_000],
      ]);
      expect(after[4]!.customerPhone).toBe("0550123456");

      // A date added later follows the change too.
      await post(`${WEEKLY}/${id}/extend`, { endDay: algiersDay(1 + 5 * 7) }).expect(200);
      expect((await datesOf(pitch.id))[5]).toMatchObject({ customerName: "Walid", priceAmountMinor: 300_000 });
    });

    it("starts from one of its own dates, and one date can change or move alone", async () => {
      const pitch = await createPitch();
      const { id } = await added(pitch.id, 3);
      const [first] = await datesOf(pitch.id);
      const other = await post(DIRECT, { ...weekly(pitch.id, 1).first, startAt: algiersTime(1, 10).toISOString() });
      expect((await change(id, { fromDirectBookingId: other.body.id, note: "Bibs" })).status).toBe(404);

      const moved = await request(app)
        .patch(`${DIRECT}/${first!.id}`)
        .set(authHeader(owner))
        .send({ startAt: algiersTime(1, 21).toISOString(), customerName: "Walid" });
      expect(moved.body).toMatchObject({ weeklyBookingId: id, customerName: "Walid" });
      const rest = (await datesOf(pitch.id)).filter((d) => d.weeklyBookingId === id).slice(1);
      expect(rest.map((d) => d.customerName)).toEqual(["Karim", "Karim"]);
      expect(starts(rest)).toEqual(weeksAt20(1, 2));
    });
  });

  it("stopping cancels the coming dates that aren't paid, and repeating it changes nothing", async () => {
    const pitch = await createPitch();
    // The first date is today and has started.
    const { id } = await added(pitch.id, 4, { startAt: algiersTime(0, 0).toISOString(), acceptWarnings: true });
    const before = await datesOf(pitch.id);
    await pay(before[2]!.id);

    const key = randomUUID();
    const stopped = await post(`${WEEKLY}/${id}/stop`, {}, owner, key);
    expect(stopped.status).toBe(200);
    expect(stopped.body).toMatchObject({ stoppedAt: expect.any(String), datesLeft: 1 });
    expect((await datesOf(pitch.id)).map((d) => d.status)).toEqual(["BOOKED", "CANCELLED", "BOOKED", "CANCELLED"]);
    expect((await post(`${WEEKLY}/${id}/stop`, {}, owner, key)).body).toEqual(stopped.body);
    expect((await post(`${WEEKLY}/${id}/stop`)).body).toEqual(stopped.body);

    const extend = await post(`${WEEKLY}/${id}/extend`, { endDay: algiersDay(60) });
    expect(extend.status).toBe(409);
  });

  describe("extending", () => {
    it("adds the dates after the old end, with the same check, once per key", async () => {
      const pitch = await createPitch();
      const { id } = await added(pitch.id, 2);
      const [first] = await datesOf(pitch.id);
      await post(`${DIRECT}/${first!.id}/cancel`).expect(200);
      await close(pitch.id, 1 + 3 * 7);
      const body = { endDay: algiersDay(1 + 4 * 7) };

      const check = await post(`${WEEKLY}/${id}/extend/check`, body);
      expect(check.status).toBe(200);
      expect(starts(check.body.dates)).toEqual(weeksAt20(2, 3, 4));
      const refused = await post(`${WEEKLY}/${id}/extend`, body);
      expect(refused.status).toBe(409);
      expect(refused.body.details).toEqual(check.body);

      const key = randomUUID();
      const agreed = { ...body, leaveOut: weeksAt20(3) };
      const [extended, again] = await Promise.all([1, 2].map(() => post(`${WEEKLY}/${id}/extend`, agreed, owner, key)));
      expect([extended!.status, again!.status]).toEqual([200, 200]);
      expect(extended!.body).toMatchObject({ endDay: body.endDay, datesLeft: 3 });
      expect(again!.body).toEqual(extended!.body);
      const booked = (await datesOf(pitch.id)).filter((d) => d.status === "BOOKED");
      expect(starts(booked)).toEqual(weeksAt20(1, 2, 4));

      // No sooner than the end it has, and at most 26 weeks from today.
      for (const days of [1 + 4 * 7, 1 + 4 * 7 + 6, 26 * 7 + 1]) {
        expect((await post(`${WEEKLY}/${id}/extend`, { endDay: algiersDay(days) })).status).toBe(422);
      }
    });

    it("starts from today when the end has passed", async () => {
      const pitch = await createPitch();
      const { id } = await added(pitch.id, 2);
      const later = algiersTime(1 + 4 * 7 - 2, 12); // Two days before what would be the fifth date.
      const extended = await service.extendWeeklyBooking(
        ownerId,
        id,
        { endDay: algiersDay(1 + 5 * 7), leaveOut: [], acceptWarnings: false },
        randomUUID(),
        later,
      );
      expect(extended.datesLeft).toBe(2);
      expect(starts(await datesOf(pitch.id))).toEqual(weeksAt20(0, 1, 4, 5));
    });
  });

  it("lists those with three dates or fewer left, for the owner's Today", async () => {
    const pitch = await createPitch();
    const four = await added(pitch.id, 4);
    const three = await added(pitch.id, 3, { startAt: algiersTime(1, 10).toISOString() });
    const stopped = await added(pitch.id, 2, { startAt: algiersTime(1, 12).toISOString() });
    await pay((await datesOf(pitch.id)).find((d) => d.weeklyBookingId === stopped.id)!.id);
    await post(`${WEEKLY}/${stopped.id}/stop`).expect(200);
    const ending = async (now?: Date) => {
      const { items } = await service.getEndingWeeklyBookings(ownerId, now);
      return items.filter((w) => w.pitchId === pitch.id).map((w) => [w.id, w.datesLeft]);
    };

    expect(await ending()).toEqual([[three.id, 3]]);
    expect(await ending(algiersTime(1, 23))).toEqual([[three.id, 2], [four.id, 3]]);
    expect(await ending(algiersTime(60, 0))).toEqual([]);

    const res = await request(app).get(`${WEEKLY}/ending`).set(authHeader(owner));
    expect(res.status).toBe(200);
    expect(res.body.items.find((w: WeeklyBooking) => w.id === three.id)).toEqual(three);
    expect((await request(app).get(`${WEEKLY}/ending`).set(authHeader(otherOwner))).body).toEqual({ items: [] });
  });

  it("another Pitch Owner, a Player or an Admin can't read or change one", async () => {
    const pitch = await createPitch();
    const { id } = await added(pitch.id, 2);
    const [first] = await datesOf(pitch.id);
    const endDay = algiersDay(30);
    for (const token of [otherOwner, player, admin]) {
      const refused = await Promise.all([
        request(app).get(`${WEEKLY}/${id}`).set(authHeader(token)),
        post(`${WEEKLY}/check`, weekly(pitch.id, 2), token),
        post(WEEKLY, weekly(pitch.id, 2), token),
        request(app)
          .patch(`${WEEKLY}/${id}`)
          .set(authHeader(token))
          .send({ fromDirectBookingId: first!.id, note: "Bibs" }),
        post(`${WEEKLY}/${id}/extend/check`, { endDay }, token),
        post(`${WEEKLY}/${id}/extend`, { endDay }, token),
        post(`${WEEKLY}/${id}/stop`, {}, token),
      ]);
      expect(refused.map((res) => res.status)).toEqual(Array(7).fill(403));
    }
    expect((await request(app).get(`${WEEKLY}/ending`)).status).toBe(401);
  });

  it("erases the customer 12 months after the last date ends, and not before", async () => {
    const pitch = await createPitch();
    const { id } = await added(pitch.id, 2, { customerPhone: "0550123456", note: "Bibs" });
    const read = () => prisma.weeklyBooking.findUniqueOrThrow({ where: { id } });
    const [firstEnd, lastEnd] = [algiersTime(1, 21), algiersTime(8, 21)].map((end) => {
      end.setUTCFullYear(end.getUTCFullYear() + 1);
      return new Date(end.getTime() + DAY_MS);
    });

    await service.eraseOldCustomerDetails(firstEnd);
    expect(await read()).toMatchObject({ customerName: "Karim", customerPhone: "0550123456", note: "Bibs" });
    await service.eraseOldCustomerDetails(lastEnd);
    expect(await read()).toMatchObject({
      customerName: null,
      customerPhone: null,
      note: null,
      priceAmountMinor: 350_000,
    });
    // Without its customer, it can't go on.
    const extend = service.extendWeeklyBooking(
      ownerId,
      id,
      { endDay: lastEnd!.toISOString().slice(0, 10), leaveOut: [], acceptWarnings: false },
      randomUUID(),
      lastEnd,
    );
    await expect(extend).rejects.toMatchObject({ status: 409 });
  });
});
