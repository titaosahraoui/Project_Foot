import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import type { Prisma } from "@prisma/client";
import request, { type Response } from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DirectBooking } from "@footconnect/shared";
import { createApp } from "../../../app";
import { prisma } from "../../../lib/prisma";
import { withTransaction } from "../../../lib/transaction";
import {
  authHeader,
  createTestUserWithRoles,
  disconnectTestDependencies,
} from "../../../test/integration-helpers";
import { clearMatchWorld, createTestPlayers, createTestTeam, type TestTeam } from "../../../test/match-world";
import { lockPitchById } from "../../pitches/pitches.repository";
import * as service from "../bookings.service";

const app = createApp();
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const BASE = "/api/v1/bookings/owner/direct";

/** A half-hour in Algiers time, `days` after today. */
function algiersTime(days: number, hour: number): Date {
  const now = Date.now() + HOUR_MS;
  return new Date(now - (now % DAY_MS) + days * DAY_MS + hour * HOUR_MS - HOUR_MS);
}

describe("Direct Bookings (#326)", { timeout: 60_000 }, () => {
  let ownerId: string;
  let owner: string;
  let otherOwner: string;
  let admin: string;
  let player: string;
  let home: TestTeam;
  let away: TestTeam;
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
    home = await createTestTeam([accounts[3].user.id]);
    away = await createTestTeam(await createTestPlayers(1));
  });

  afterAll(async () => {
    await prisma.pitch.deleteMany({ where: { id: { in: pitchIds } } });
    await clearMatchWorld();
    await disconnectTestDependencies();
  });

  /** Open every day from 08:00 to 23:00, with a 5v5 of 60 minutes at 4 000 DZD. */
  async function createPitch(bufferMinutes = 0) {
    const pitch = await prisma.pitch.create({
      data: {
        ownerId,
        name: `Hydra ${randomUUID().slice(0, 8)}`,
        address: "Hydra",
        city: "Algiers",
        lat: 36.75,
        lng: 3.05,
        surface: "ARTIFICIAL_TURF",
        bufferMinutes,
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

  const add = (body: object, token = owner, key: string = randomUUID()) =>
    request(app).post(BASE).set(authHeader(token)).set("Idempotency-Key", key).send(body);
  const typed = (pitchId: string, startAt: Date, extra: object = {}) => ({
    pitchId,
    startAt: startAt.toISOString(),
    durationMinutes: 60,
    priceAmountMinor: 350_000,
    customerName: "Karim",
    ...extra,
  });
  async function added(pitchId: string, startAt: Date, extra: object = {}): Promise<DirectBooking> {
    const res = await add(typed(pitchId, startAt, extra));
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body;
  }
  const act = (id: string, action: "cancel" | "did-not-come", token = owner) =>
    request(app).post(`${BASE}/${id}/${action}`).set(authHeader(token));
  const change = (id: string, body: object, token = owner) =>
    request(app).patch(`${BASE}/${id}`).set(authHeader(token)).send(body);
  const pay = (id: string, paymentStatus: string, token = owner) =>
    request(app).patch(`${BASE}/${id}/payment`).set(authHeader(token)).send({ paymentStatus });

  /** The hours Players are offered on that day. */
  async function slotHours(pitch: { id: string; gameOptionId: string }, days: number): Promise<number[]> {
    const from = algiersTime(days, 0);
    const res = await request(app)
      .get(`/api/v1/pitches/${pitch.id}/available-slots`)
      .query({
        from: from.toISOString(),
        to: new Date(from.getTime() + DAY_MS).toISOString(),
        gameOptionId: pitch.gameOptionId,
      });
    expect(res.status).toBe(200);
    return res.body.map((s: { startAt: string }) => (new Date(s.startAt).getTime() - from.getTime()) / HOUR_MS);
  }

  async function acceptedChallenge(startAt: Date): Promise<string> {
    const window = { startAt, endAt: new Date(startAt.getTime() + HOUR_MS) };
    const availability = (team: TestTeam) =>
      prisma.teamAvailability.create({
        data: {
          ...window,
          teamId: team.id,
          createdById: team.captainId,
          format: "FIVE_A_SIDE",
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 15,
          expiresAt: startAt,
          status: "MATCHED",
        },
      });
    const challenge = await prisma.matchChallenge.create({
      data: {
        ...window,
        challengerTeamId: home.id,
        opponentTeamId: away.id,
        challengerAvailabilityId: (await availability(home)).id,
        opponentAvailabilityId: (await availability(away)).id,
        organizerUserId: home.captainId,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        status: "ACCEPTED",
        responseDeadline: startAt,
        bookingDeadline: new Date(startAt.getTime() - 2 * HOUR_MS),
      },
    });
    return challenge.id;
  }

  async function requestBooking(pitch: { id: string; gameOptionId: string }, startAt: Date, challengeId: string) {
    return request(app)
      .post("/api/v1/bookings")
      .set(authHeader(player))
      .set("Idempotency-Key", randomUUID())
      .send({ challengeId, pitchId: pitch.id, gameOptionId: pitch.gameOptionId, startAt: startAt.toISOString() });
  }

  describe("adding one", () => {
    it("copies the Game Option, and lets the owner set another Price", async () => {
      const pitch = await createPitch();
      const body = {
        pitchId: pitch.id,
        gameOptionId: pitch.gameOptionId,
        customerName: "Karim",
        customerPhone: "05 50 12 34 56",
      };
      const copied = await add({ ...body, startAt: algiersTime(1, 20).toISOString() });
      expect(copied.status).toBe(201);
      expect(copied.body).toMatchObject({
        startAt: algiersTime(1, 20).toISOString(),
        endAt: algiersTime(1, 21).toISOString(),
        durationMinutes: 60,
        format: "FIVE_A_SIDE",
        priceAmountMinor: 400_000,
        currency: "DZD",
        customerName: "Karim",
        customerPhone: "05 50 12 34 56",
        note: null,
        status: "BOOKED",
        paymentStatus: "UNPAID",
      });
      const cheaper = await add({ ...body, startAt: algiersTime(1, 21).toISOString(), priceAmountMinor: 300_000 });
      expect(cheaper.body.priceAmountMinor).toBe(300_000);
    });

    it("records a group that already played today, but no earlier day", async () => {
      const pitch = await createPitch();
      await added(pitch.id, algiersTime(0, 0), { acceptWarnings: true });
      const yesterday = await add(typed(pitch.id, algiersTime(-1, 23), { acceptWarnings: true }));
      expect(yesterday.status).toBe(422);
      expect(yesterday.body.details?.warnings).toBeUndefined();
    });

    it("a repeated request creates one, and the key can't be used for another", async () => {
      const pitch = await createPitch();
      const key = randomUUID();
      const body = typed(pitch.id, algiersTime(1, 20));
      const [first, second] = await Promise.all([add(body, owner, key), add(body, owner, key)]);
      expect([first.status, second.status]).toEqual([201, 201]);
      expect(second.body.id).toBe(first.body.id);
      expect((await add({ ...body, customerName: "Walid" }, owner, key)).status).toBe(409);
      expect(await prisma.directBooking.count({ where: { pitchId: pitch.id } })).toBe(1);
      const stored = await prisma.idempotencyRecord.findFirstOrThrow({ where: { key } });
      expect(JSON.stringify(stored.responseBody)).not.toContain("Karim");
    });

    it("says what already has the time: a Booking, a Direct Booking or a Closure", async () => {
      const pitch = await createPitch();
      const booking = await requestBooking(pitch, algiersTime(2, 10), await acceptedChallenge(algiersTime(2, 10)));
      expect(booking.status).toBe(201);
      const direct = await added(pitch.id, algiersTime(2, 12));
      const closure = await request(app)
        .post(`/api/v1/pitches/${pitch.id}/blocks`)
        .set(authHeader(owner))
        .send({ startAt: algiersTime(2, 14).toISOString(), endAt: algiersTime(2, 16).toISOString() });
      expect(closure.status).toBe(201);

      for (const [hour, kind, id] of [
        [10.5, "BOOKING", booking.body.id],
        [12.5, "DIRECT_BOOKING", direct.id],
        [15.5, "CLOSURE", closure.body.id],
      ] as const) {
        const res = await add(typed(pitch.id, algiersTime(2, hour), { acceptWarnings: true }));
        expect(res.status).toBe(409);
        expect(res.body).toMatchObject({ code: "INVENTORY_CONFLICT", details: { kind, id } });
      }
    });

    it("warns outside Operating Hours and inside a Buffer, and the owner decides", async () => {
      const pitch = await createPitch(30);
      await added(pitch.id, algiersTime(1, 20));
      const inBuffer = typed(pitch.id, algiersTime(1, 21));
      const refused = await add(inBuffer);
      expect(refused.status).toBe(422);
      expect(refused.body.details).toEqual({ warnings: ["INSIDE_BUFFER"] });
      expect((await add({ ...inBuffer, acceptWarnings: true })).status).toBe(201);

      // 22:30 to 23:30, and the Pitch closes at 23:00.
      const late = await add(typed(pitch.id, algiersTime(1, 22.5)));
      expect(late.body.details).toEqual({ warnings: ["OUTSIDE_OPERATING_HOURS"] });
    });
  });

  it("takes its Slots with its Buffer, and gives them back when it's cancelled or nobody came", async () => {
    const pitch = await createPitch(30);
    const free = await slotHours(pitch, 1);
    expect(free).toEqual(expect.arrayContaining([19, 19.5, 20, 21, 21.5]));

    const first = await added(pitch.id, algiersTime(1, 20));
    const taken = free.filter((hour) => ![19.5, 20, 20.5, 21].includes(hour));
    expect(await slotHours(pitch, 1)).toEqual(taken);
    expect((await act(first.id, "cancel")).body.status).toBe("CANCELLED");
    expect(await slotHours(pitch, 1)).toEqual(free);

    const second = await added(pitch.id, algiersTime(1, 20));
    expect((await act(second.id, "did-not-come")).status).toBe(409); // It hasn't started.
    await service.markDirectBookingDidNotCome(ownerId, second.id, algiersTime(1, 20.5));
    expect(await slotHours(pitch, 1)).toEqual(free);
    await added(pitch.id, algiersTime(1, 20));
  });

  it("a Booking request and a Direct Booking for the same time never both succeed", async () => {
    const pitch = await createPitch();
    const starts = [1, 2, 3].flatMap((days) => [8, 10, 12, 14, 16, 18, 20].map((h) => algiersTime(days + 2, h)));
    const challenges = await Promise.all(starts.map(acceptedChallenge));
    // A request takes longer to reach the calendar, so the Direct Bookings start a little later each
    // time: some come first, some last, and some while the request is between looking and writing.
    const results = await Promise.all(
      starts.map((startAt, i) =>
        Promise.all([
          requestBooking(pitch, startAt, challenges[i]!),
          setTimeout(i * 12).then(() => add(typed(pitch.id, startAt))),
        ]),
      ),
    );
    for (const pair of results) {
      expect(pair.map((res) => res.status).sort(), JSON.stringify(pair.map((r) => r.body))).toEqual([201, 409]);
    }
  });

  it("each waits for the other's transaction before it looks at the calendar", async () => {
    const pitch = await createPitch();
    /** Sends the request while another transaction has the Pitch and an unsaved record on it. */
    async function sendDuring(write: (tx: Prisma.TransactionClient) => Promise<unknown>, send: () => Promise<Response>) {
      let response!: Promise<Response>;
      await withTransaction(async (tx) => {
        await lockPitchById(pitch.id, tx);
        await write(tx);
        response = send();
        await setTimeout(500);
      });
      return response;
    }
    const window = (startAt: Date) => ({ startAt, endAt: new Date(startAt.getTime() + HOUR_MS) });

    const first = algiersTime(9, 10);
    const challengeId = await acceptedChallenge(first);
    const refusedBooking = await sendDuring(
      (tx) => tx.directBooking.create({ data: { pitchId: pitch.id, ...window(first), priceAmountMinor: 0 } }),
      () => requestBooking(pitch, first, challengeId),
    );
    expect(refusedBooking.status).toBe(409);

    const second = algiersTime(9, 12);
    const otherChallengeId = await acceptedChallenge(second);
    const refusedDirect = await sendDuring(
      (tx) =>
        tx.booking.create({
          data: {
            pitchId: pitch.id,
            challengeId: otherChallengeId,
            organizerUserId: home.captainId,
            challengerTeamId: home.id,
            opponentTeamId: away.id,
            ...window(second),
            priceAmountMinor: 0,
            ownerResponseDeadline: second,
          },
        }),
      async () => add(typed(pitch.id, second)),
    );
    expect(refusedDirect.status).toBe(409);
  });

  it("two Direct Bookings, or one and a Closure, take turns on a Pitch", async () => {
    const pitch = await createPitch();
    const close = (startAt: Date) =>
      request(app)
        .post(`/api/v1/pitches/${pitch.id}/blocks`)
        .set(authHeader(owner))
        .send({ startAt: startAt.toISOString(), endAt: new Date(startAt.getTime() + HOUR_MS).toISOString() });
    await Promise.all(
      [8, 10, 12, 14, 16, 18, 20].map(async (hour) => {
        const twins = await Promise.all([1, 2].map(() => add(typed(pitch.id, algiersTime(1, hour)))));
        expect(twins.map((res) => res.status).sort()).toEqual([201, 409]);

        const [closure, direct] = await Promise.all([
          close(algiersTime(2, hour)),
          add(typed(pitch.id, algiersTime(2, hour))),
        ]);
        expect(closure.status).toBe(201);
        // Either the Closure came first and the Direct Booking was refused, or it lists it.
        const listed = closure.body.overlappingDirectBookings.map((d: DirectBooking) => d.id);
        expect(listed).toEqual(direct.status === 201 ? [direct.body.id] : []);
      }),
    );
  });

  describe("changing one", () => {
    it("moves it, frees its old time and refuses a time that's taken", async () => {
      const pitch = await createPitch();
      const direct = await added(pitch.id, algiersTime(1, 20), { format: "FIVE_A_SIDE" });
      const next = await added(pitch.id, algiersTime(1, 21));

      // Half an hour later overlaps its own old time, which is fine, and the next one, which isn't.
      const clash = await change(direct.id, { startAt: algiersTime(1, 20.5).toISOString() });
      expect(clash.status).toBe(409);
      expect(clash.body.details).toMatchObject({ kind: "DIRECT_BOOKING", id: next.id });

      const moved = await change(direct.id, { startAt: algiersTime(1, 19.5).toISOString(), customerPhone: "0550123456" });
      expect(moved.status).toBe(200);
      expect(moved.body).toMatchObject({
        startAt: algiersTime(1, 19.5).toISOString(),
        endAt: algiersTime(1, 20.5).toISOString(),
        customerName: "Karim",
        customerPhone: "0550123456",
        priceAmountMinor: 350_000,
      });

      const fromOption = await change(moved.body.id, { gameOptionId: pitch.gameOptionId });
      expect(fromOption.body).toMatchObject({ gameOptionId: pitch.gameOptionId, priceAmountMinor: 400_000 });
      const typedAgain = await change(moved.body.id, { durationMinutes: 30, note: "Bibs" });
      expect(typedAgain.body).toMatchObject({ gameOptionId: null, durationMinutes: 30, note: "Bibs", format: "FIVE_A_SIDE" });
    });

    it("only while it's booked", async () => {
      const pitch = await createPitch();
      const direct = await added(pitch.id, algiersTime(1, 20));
      await act(direct.id, "cancel").expect(200);
      await act(direct.id, "cancel").expect(200); // Again changes nothing.
      expect((await change(direct.id, { customerName: "Walid" })).status).toBe(409);
      expect((await act(direct.id, "did-not-come")).status).toBe(409);
      expect((await pay(direct.id, "PAID_AT_VENUE")).status).toBe(409);
    });
  });

  it("keeps the payment of a customer who didn't come, until the owner waives it", async () => {
    const pitch = await createPitch();
    const direct = await added(pitch.id, algiersTime(0, 0), { acceptWarnings: true });
    expect((await act(direct.id, "did-not-come")).body).toMatchObject({
      status: "DID_NOT_COME",
      paymentStatus: "UNPAID",
    });
    expect((await pay(direct.id, "WAIVED")).body.paymentStatus).toBe("WAIVED");
  });

  it("another Pitch Owner, a Player or an Admin can't read or change one", async () => {
    const pitch = await createPitch();
    const direct = await added(pitch.id, algiersTime(1, 20));
    const range = { from: algiersTime(1, 0).toISOString(), to: algiersTime(2, 0).toISOString() };
    const list = (token: string, query: object = range) =>
      request(app).get(BASE).set(authHeader(token)).query(query);

    for (const token of [otherOwner, player, admin]) {
      const refused = await Promise.all([
        request(app).get(`${BASE}/${direct.id}`).set(authHeader(token)),
        add(typed(pitch.id, algiersTime(1, 10)), token),
        change(direct.id, { customerName: "Walid" }, token),
        act(direct.id, "cancel", token),
        act(direct.id, "did-not-come", token),
        pay(direct.id, "WAIVED", token),
      ]);
      expect(refused.map((res) => res.status)).toEqual([403, 403, 403, 403, 403, 403]);
    }
    expect((await list(player)).status).toBe(403);
    expect((await list(admin)).status).toBe(403);
    expect((await list(otherOwner)).body).toMatchObject({ items: [], total: 0 });
    expect((await list(otherOwner, { ...range, pitchId: pitch.id })).body).toMatchObject({ items: [], total: 0 });
    expect((await list(owner, { ...range, pitchId: pitch.id })).body).toMatchObject({ items: [direct], total: 1 });
    expect((await request(app).get(`${BASE}/${direct.id}`).set(authHeader(owner))).body).toEqual(direct);
    expect((await request(app).get(BASE)).status).toBe(401);
  });

  it("erases the customer 12 months after the end, and keeps the money", async () => {
    const pitch = await createPitch();
    const now = new Date("2027-06-15T12:00:00.000Z");
    const past = (endAt: string) =>
      prisma.directBooking.create({
        data: {
          pitchId: pitch.id,
          startAt: new Date(new Date(endAt).getTime() - HOUR_MS),
          endAt: new Date(endAt),
          priceAmountMinor: 350_000,
          customerName: "Karim",
          customerPhone: "0550123456",
          note: "Karim's brother pays",
          paymentStatus: "PAID_AT_VENUE",
        },
      });
    const old = await past("2026-06-15T12:00:00.000Z");
    const recent = await past("2026-06-15T13:00:00.000Z");

    await service.eraseOldCustomerDetails(now);
    await service.eraseOldCustomerDetails(now);

    expect(await prisma.directBooking.findUnique({ where: { id: old.id } })).toMatchObject({
      customerName: null,
      customerPhone: null,
      note: null,
      startAt: old.startAt,
      priceAmountMinor: 350_000,
      paymentStatus: "PAID_AT_VENUE",
    });
    expect(await prisma.directBooking.findUnique({ where: { id: recent.id } })).toEqual(recent);

    // An edit can't bring them back, but the Price can still be corrected.
    const edit = (body: object) =>
      service.updateDirectBooking(ownerId, old.id, { acceptWarnings: false, ...body }, now);
    await expect(edit({ customerName: "Karim" })).rejects.toMatchObject({ status: 422 });
    expect(await edit({ priceAmountMinor: 300_000 })).toMatchObject({ priceAmountMinor: 300_000, customerName: null });
  });
});
