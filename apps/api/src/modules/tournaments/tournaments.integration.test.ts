import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import type { Prisma } from "@prisma/client";
import request, { type Response } from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PublishTournamentInput, Tournament, TournamentSchedule } from "@footconnect/shared";
import { createApp } from "../../app";
import { prisma } from "../../lib/prisma";
import { withTransaction } from "../../lib/transaction";
import {
  authHeader,
  createTestUserWithRoles,
  disconnectTestDependencies,
} from "../../test/integration-helpers";
import {
  clearMatchWorld,
  createAcceptedChallenge,
  createTestPlayers,
  createTestTeam,
  type TestTeam,
} from "../../test/match-world";
import { lockPitch } from "../pitches/pitches.service";

const app = createApp();
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const BASE = "/api/v1/tournaments";
const DIRECT = "/api/v1/bookings/owner/direct";
/** The first evening, in days after today. */
const FIRST = 5;

/** An hour in Algiers, `days` after today. */
function algiersTime(days: number, hour: number): Date {
  const now = Date.now() + HOUR_MS;
  return new Date(now - (now % DAY_MS) + days * DAY_MS + hour * HOUR_MS - HOUR_MS);
}
const algiersDay = (days: number) => algiersTime(days, 12).toISOString().slice(0, 10);
const WEEK = { days: Array.from({ length: 7 }, (_, i) => algiersDay(FIRST + i)) };

interface TestPitch {
  id: string;
  gameOptionId: string;
}

describe("Tournaments (#363)", { timeout: 60_000 }, () => {
  let ownerId: string;
  let owner: string;
  let otherOwner: string;
  let admin: string;
  let player: string;
  let home: TestTeam;
  let away: TestTeam;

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
    await prisma.pitch.deleteMany({ where: { ownerId } });
    await prisma.tournament.deleteMany({ where: { hostId: ownerId } });
    await clearMatchWorld();
    await disconnectTestDependencies();
  });

  /** Open every day from 08:00 to 23:00, with a 5v5 of 60 minutes. */
  async function createPitch(change: { bufferMinutes?: number; lat?: number; lng?: number } = {}): Promise<TestPitch> {
    const pitch = await prisma.pitch.create({
      data: {
        ownerId,
        name: `Hydra ${randomUUID().slice(0, 8)}`,
        address: "Hydra",
        city: "Algiers",
        lat: 36.75,
        lng: 3.05,
        surface: "ARTIFICIAL_TURF",
        availabilityRules: {
          create: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, startMinute: 480, endMinute: 1380 })),
        },
        gameOptions: { create: { format: "FIVE_A_SIDE", durationMinutes: 60, priceAmountMinor: 400_000 } },
        ...change,
      },
      include: { gameOptions: true },
    });
    return { id: pitch.id, gameOptionId: pitch.gameOptions[0]!.id };
  }

  const post = (path: string, body: object, token = owner, key: string = randomUUID()) =>
    request(app).post(path).set(authHeader(token)).set("Idempotency-Key", key).send(body);
  const plan = (change: object = {}) => ({
    places: 8,
    durationMinutes: 60,
    closesAt: algiersTime(FIRST - 2, 18).toISOString(),
    ...change,
  });
  /** Five evenings from 18:00 to 22:00. */
  const propose = (pitches: TestPitch[], change: object = {}, token = owner) =>
    post(
      `${BASE}/schedule`,
      {
        ...plan(),
        pitchIds: pitches.map((p) => p.id),
        days: Array.from({ length: 5 }, (_, i) => algiersDay(FIRST + i)),
        startMinute: 18 * 60,
        endMinute: 22 * 60,
        ...change,
      },
      token,
    );
  const timesOf = ({ matches }: Pick<PublishTournamentInput, "matches">) =>
    matches.map(({ number, pitchId, startAt }) => ({ number, pitchId, startAt }));
  const details = (matches: PublishTournamentInput["matches"], change: object = {}) => ({
    ...plan(),
    name: "Hydra Ramadan Cup 2027",
    format: "FIVE_A_SIDE",
    entryFeeAmountMinor: 500_000,
    prize: "50 000 DZD and a trophy",
    matches,
    ...change,
  });
  async function proposed(pitches: TestPitch[], change: object = {}): Promise<PublishTournamentInput["matches"]> {
    const res = await propose(pitches, change);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return timesOf(res.body);
  }
  async function published(pitches: TestPitch[], hours: object = {}): Promise<Tournament> {
    const res = await post(BASE, details(await proposed(pitches, hours)));
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body;
  }
  const cancel = (id: string, token = owner, key?: string, reason = "The floodlights are out") =>
    post(`${BASE}/${id}/cancel`, { reason }, token, key);
  const read = (id: string, token = owner) => request(app).get(`${BASE}/${id}`).set(authHeader(token));

  const windowOf = (startAt: Date) => ({ startAt, endAt: new Date(startAt.getTime() + HOUR_MS) });
  const direct = (pitchId: string, startAt: Date) => ({
    pitchId,
    startAt: startAt.toISOString(),
    durationMinutes: 60,
    priceAmountMinor: 350_000,
    customerName: "Karim",
  });
  /** Each of the other ways to take an hour on a Pitch. */
  const take = {
    BOOKING: async (pitch: TestPitch, startAt: Date) => {
      const challengeId = await createAcceptedChallenge(home, away, startAt);
      return (delayMs = 0) =>
        setTimeout(delayMs).then(() =>
          post(
            "/api/v1/bookings",
            { challengeId, pitchId: pitch.id, gameOptionId: pitch.gameOptionId, startAt: startAt.toISOString() },
            player,
          ),
        );
    },
    DIRECT_BOOKING: async (pitch: TestPitch, startAt: Date) => (delayMs = 0) =>
      setTimeout(delayMs).then(() => post(DIRECT, direct(pitch.id, startAt))),
    CLOSURE: async (pitch: TestPitch, startAt: Date) => (delayMs = 0) =>
      setTimeout(delayMs).then(() => {
        const { endAt } = windowOf(startAt);
        return post(`/api/v1/pitches/${pitch.id}/blocks`, { startAt: startAt.toISOString(), endAt: endAt.toISOString() });
      }),
  };

  /** The hours Players are offered on that day. */
  async function slotHours(pitch: TestPitch, days: number): Promise<number[]> {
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

  it("takes its Slots from publication to the final, and gives them back when it's cancelled", async () => {
    const pitch = await createPitch();
    const free = await slotHours(pitch, FIRST);
    const finalDay = FIRST + 4;
    const tournament = await published([pitch]);
    expect(tournament).toMatchObject({
      hostId: ownerId,
      pitchOwnerId: ownerId,
      city: "ALGIERS",
      name: "Hydra Ramadan Cup 2027",
      places: 8,
      note: null,
      status: "OPEN",
      cancelledAt: null,
    });
    expect(tournament.matches).toHaveLength(15);
    expect(tournament.matches[14]).toMatchObject({
      stage: "FINAL",
      group: null,
      home: "W13",
      away: "W14",
      startAt: algiersTime(finalDay, 18).toISOString(),
      endAt: algiersTime(finalDay, 19).toISOString(),
    });
    expect((await read(tournament.id)).body).toEqual(tournament);

    expect(await slotHours(pitch, FIRST)).toEqual(free.filter((hour) => hour <= 17 || hour >= 22));
    expect(await slotHours(pitch, finalDay)).toEqual(free.filter((hour) => hour <= 17 || hour >= 19));

    const cancelled = await cancel(tournament.id);
    expect(cancelled.body).toMatchObject({ status: "CANCELLED", cancellationReason: "The floodlights are out" });
    expect(await slotHours(pitch, FIRST)).toEqual(free);
    expect(await slotHours(pitch, finalDay)).toEqual(free);
    await published([pitch]);
  });

  it("goes around what is on the calendar, and says what is there when the Host doesn't", async () => {
    const pitch = await createPitch();
    const asked = await proposed([pitch]);
    const there = {
      1: ["BOOKING", await (await take.BOOKING(pitch, algiersTime(FIRST, 18)))()],
      2: ["DIRECT_BOOKING", await (await take.DIRECT_BOOKING(pitch, algiersTime(FIRST, 19)))()],
      15: ["CLOSURE", await (await take.CLOSURE(pitch, algiersTime(FIRST + 4, 18)))()],
    } as const;

    const refused = await post(BASE, details(asked, { acceptWarnings: true }));
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe("INVENTORY_CONFLICT");
    const clashing = (refused.body.details as TournamentSchedule).matches.filter((m) => m.clashes.length > 0);
    expect(clashing.map((m) => [m.number, m.clashes.map(({ kind, id }) => [kind, id])])).toEqual(
      Object.entries(there).map(([number, [kind, taken]]) => [Number(number), [[kind, taken.body.id]]]),
    );
    const checked = await post(`${BASE}/schedule/check`, plan({ matches: asked }));
    expect(checked.status).toBe(200);
    expect(checked.body).toEqual(refused.body.details);
    expect(await prisma.tournamentMatch.count({ where: { pitchId: pitch.id } })).toBe(0);

    const full = await propose([pitch]);
    expect(full.status).toBe(422);
    expect(full.body.message).toMatch(/^Only \d+ of the 15 matches fit in these days and hours\./);
    const around = await published([pitch], WEEK);

    const second = await post(BASE, details(timesOf(around)));
    expect(second.status).toBe(409);
    expect(second.body.details.matches[0].clashes).toMatchObject([
      { kind: "TOURNAMENT_MATCH", id: around.matches[0]!.id },
    ]);
  });

  it("warns outside Operating Hours, across midnight and inside a Buffer, and the Host decides", async () => {
    // The Pitch closes at 23:00.
    const pitch = await createPitch({ bufferMinutes: 30 });
    const late = await propose([pitch], { startMinute: 21.5 * 60, endMinute: 3.5 * 60 });
    expect(late.status, JSON.stringify(late.body)).toBe(200);
    const [first, second, third] = late.body.matches as TournamentSchedule["matches"];
    expect([first, second, third].map((m) => [m!.startAt, m!.warnings])).toEqual([
      [algiersTime(FIRST, 21.5).toISOString(), []],
      [algiersTime(FIRST, 23).toISOString(), ["OUTSIDE_OPERATING_HOURS"]],
      [algiersTime(FIRST, 24.5).toISOString(), ["OUTSIDE_OPERATING_HOURS"]],
    ]);

    const matches = timesOf(late.body).map((m) =>
      m.number === 2 ? { ...m, startAt: algiersTime(FIRST, 23.5).toISOString() } : m,
    );
    const refused = await post(BASE, details(matches));
    expect(refused.status).toBe(422);
    const warnings = (refused.body.details as TournamentSchedule).matches.map((m) => m.warnings);
    expect(warnings[1]).toEqual(["OUTSIDE_OPERATING_HOURS", "ACROSS_MIDNIGHT"]);
    expect(warnings[2]).toEqual(["OUTSIDE_OPERATING_HOURS", "INSIDE_BUFFER"]);
    expect((await post(BASE, details(matches, { acceptWarnings: true }))).status).toBe(201);
  });

  it("nothing else can take its time, and each refusal says so", async () => {
    const pitch = await createPitch({ bufferMinutes: 30 });
    const tournament = await published([pitch], WEEK);
    const { id, startAt } = tournament.matches[0]!;
    const clash = { kind: "TOURNAMENT_MATCH", id, startAt };
    const at = new Date(startAt);

    expect((await (await take.BOOKING(pitch, at))()).status).toBe(409);
    const refusedDirect = await (await take.DIRECT_BOOKING(pitch, at))();
    expect(refusedDirect.status).toBe(409);
    expect(refusedDirect.body).toMatchObject({ message: "A tournament match already has this time", details: clash });
    const refusedClosure = await (await take.CLOSURE(pitch, at))();
    expect(refusedClosure.status).toBe(409);
    expect(refusedClosure.body.details).toMatchObject(clash);
    const weekly = await post("/api/v1/bookings/owner/weekly/check", {
      first: direct(pitch.id, at),
      endDay: algiersDay(FIRST + 7),
    });
    expect(weekly.body.dates.map((date: { clashes: object[] }) => date.clashes)).toMatchObject([[clash], []]);

    // The Buffer after it, as after a Booking.
    const lastOfDay = tournament.matches.filter((m) => new Date(m.endAt) < algiersTime(FIRST + 1, 0)).at(-1)!;
    const inBuffer = await post(DIRECT, direct(pitch.id, new Date(lastOfDay.endAt)));
    expect(inBuffer.body.details).toEqual({ warnings: ["INSIDE_BUFFER"] });
  });

  it("another Pitch Owner, a Player or an Admin can't publish, read or cancel one", async () => {
    const pitch = await createPitch();
    const matches = await proposed([pitch]);
    const tournament = await published([pitch]);
    for (const token of [otherOwner, player, admin]) {
      const refused = await Promise.all([
        propose([pitch], {}, token),
        post(`${BASE}/schedule/check`, plan({ matches }), token),
        post(BASE, details(matches), token),
        read(tournament.id, token),
        cancel(tournament.id, token),
      ]);
      expect(refused.map((res) => res.status)).toEqual([403, 403, 403, 403, 403]);
    }
    expect((await read(tournament.id)).body).toEqual(tournament);
    expect((await request(app).get(`${BASE}/${tournament.id}`)).status).toBe(401);
    expect((await read(randomUUID())).status).toBe(404);
  });

  it("refuses times that can't be a tournament, and Pitches of two Cities", async () => {
    const pitch = await createPitch();
    const matches = await proposed([pitch]);
    const moved = (number: number, startAt: Date) =>
      matches.map((m) => (m.number === number ? { ...m, startAt: startAt.toISOString() } : m));
    const messageOf = async (body: object) => {
      const res = await post(BASE, body);
      expect(res.status).toBe(422);
      return res.body.message;
    };

    expect(await messageOf(details(moved(5, algiersTime(FIRST, 22))))).toContain("A1 would play twice on the same day");
    const closesAt = (hour: number) => ({ closesAt: algiersTime(FIRST - 2, hour).toISOString() });
    expect(await messageOf(details(matches, closesAt(18.5)))).toContain("at least 48 hours");
    expect(await messageOf(details(matches, { closesAt: new Date().toISOString() }))).toContain("in the past");
    const oran = await createPitch({ lat: 35.7, lng: -0.63 });
    const inOran = matches.map((m) => (m.number === 15 ? { ...m, pitchId: oran.id } : m));
    expect(await messageOf(details(inOran))).toContain("same City");
    for (const incomplete of [matches.slice(1), [...matches.slice(1), matches[1]!]]) {
      expect((await post(BASE, details(incomplete))).status).toBe(400);
    }
  });

  it("a repeated request publishes or cancels once", async () => {
    const pitch = await createPitch();
    const body = details(await proposed([pitch]));
    const key = randomUUID();
    const [first, second] = await Promise.all([post(BASE, body, owner, key), post(BASE, body, owner, key)]);
    expect([first.status, second.status]).toEqual([201, 201]);
    expect(second.body).toEqual(first.body);
    expect(await prisma.tournamentMatch.count({ where: { pitchId: pitch.id } })).toBe(15);
    expect((await post(BASE, { ...body, name: "Another cup" }, owner, key)).status).toBe(409);

    const cancelled = await cancel(first.body.id, owner, key);
    expect(cancelled.status).toBe(200);
    expect((await cancel(first.body.id, owner, key)).body).toEqual(cancelled.body);
    // Also with a new key: the first reason stays.
    expect((await cancel(first.body.id, owner, undefined, "Another reason")).body).toEqual(cancelled.body);
  });

  describe("sent together with something else", () => {
    it.each(["BOOKING", "DIRECT_BOOKING", "CLOSURE"] as const)("a tournament and a %s never both succeed", async (kind) => {
      // One Pitch for each match of the tournament, so every one of them is raced for, with a
      // different head start each time.
      const results = await Promise.all(
        Array.from({ length: 15 }, async (_, i) => {
          const pitch = await createPitch();
          const matches = await proposed([pitch]);
          const other = await take[kind](pitch, new Date(matches[i]!.startAt));
          return Promise.all([setTimeout((i % 3) * 10).then(() => post(BASE, details(matches))), other((i % 5) * 8)]);
        }),
      );
      for (const pair of results) {
        expect(pair.map((res) => res.status).sort(), JSON.stringify(pair.map((r) => r.body))).toEqual([201, 409]);
      }
    });

    it("two tournaments on the same Pitches never both succeed, nor wait for each other forever", async () => {
      const results = await Promise.all(
        Array.from({ length: 10 }, async () => {
          const pitches = await Promise.all([createPitch(), createPitch()]);
          const matches = await proposed(pitches);
          // Each names its own Pitch first, so locking them in the order they come would deadlock.
          const startingWith = (first: TestPitch) =>
            details([...matches].sort((a, b) => Number(b.pitchId === first.id) - Number(a.pitchId === first.id)));
          return Promise.all(pitches.map((pitch) => post(BASE, startingWith(pitch))));
        }),
      );
      for (const pair of results) expect(pair.map((res) => res.status).sort()).toEqual([201, 409]);
    });

    it("each waits for the other's transaction before it looks at the calendar", async () => {
      const pitch = await createPitch();
      const matches = await proposed([pitch]);
      const startAt = new Date(matches[0]!.startAt);
      /** Sends the request while another transaction has the Pitch and an unsaved record on it. */
      async function sendDuring(write: (tx: Prisma.TransactionClient) => Promise<unknown>, send: () => Promise<Response>) {
        let response!: Promise<Response>;
        await withTransaction(async (tx) => {
          await lockPitch(pitch.id, tx);
          await write(tx);
          response = send();
          await setTimeout(300);
        });
        return response;
      }

      const later = await sendDuring(
        (tx) => tx.directBooking.create({ data: { pitchId: pitch.id, ...windowOf(startAt), priceAmountMinor: 0 } }),
        async () => post(BASE, details(matches)),
      );
      expect(later.status).toBe(409);
      await prisma.directBooking.deleteMany({ where: { pitchId: pitch.id } });

      const requests = await Promise.all(Object.values(take).map((prepare) => prepare(pitch, startAt)));
      for (const send of requests) {
        const refused = await sendDuring(
          (tx) =>
            tx.tournament.create({
              data: {
                hostId: ownerId,
                pitchOwnerId: ownerId,
                city: "ALGIERS",
                name: "Unsaved",
                format: "FIVE_A_SIDE",
                durationMinutes: 60,
                places: 8,
                entryFeeAmountMinor: 0,
                prize: "None",
                closesAt: startAt,
                matches: {
                  create: { number: 1, stage: "GROUP", home: "A1", away: "A2", pitchId: pitch.id, ...windowOf(startAt) },
                },
              },
            }),
          () => send(),
        );
        expect(refused.status).toBe(409);
        await prisma.tournament.deleteMany({ where: { name: "Unsaved" } });
      }
    });
  });
});
