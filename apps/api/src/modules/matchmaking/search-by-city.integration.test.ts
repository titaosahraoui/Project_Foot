/** Searching by city, and keeping the Captain's saved location private (Spec 19, #285). */

import { randomUUID } from "node:crypto";
import { CITIES, haversineKm, type City, type Coordinates } from "@footconnect/shared";
import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { env } from "../../config/env";
import { prisma } from "../../lib/prisma";
import {
  authHeader,
  disconnectTestDependencies,
  registerTestUser,
  createTestUserWithRoles,
} from "../../test/integration-helpers";

const app = createApp();
const openCities = env.OPEN_CITIES;
const HOUR_MS = 60 * 60 * 1000;
const WINDOWS = "/api/v1/matchmaking/availability";
const CHALLENGES = "/api/v1/matchmaking/challenges";

// In Algiers, 9 km from its centre, and rounded as the API saves it.
const SAVED = { lat: 36.71, lng: 3.15 };
const ALGIERS_AREA = { lat: 36.75, lng: 3.06 };
const ORAN_AREA = { lat: 35.7, lng: -0.63 };

const userIds: string[] = [];
const teamIds: string[] = [];
const pitchIds: string[] = [];

interface Captain {
  token: string;
  userId: string;
  teamId: string;
}

async function captain({ saved, city = "ALGIERS" }: { saved?: Coordinates; city?: City } = {}): Promise<Captain> {
  const { user, accessToken } = await registerTestUser(app);
  userIds.push(user.id);
  if (saved) await prisma.user.update({ where: { id: user.id }, data: saved });
  const team = await prisma.team.create({
    data: { name: `City ${randomUUID().slice(0, 8)}`, city, members: { create: { userId: user.id, role: "CAPTAIN" } } },
  });
  teamIds.push(team.id);
  return { token: accessToken, userId: user.id, teamId: team.id };
}

// Each test plays at its own hour, so its windows only meet each other.
let start = Math.ceil(Date.now() / HOUR_MS) * HOUR_MS + 200 * HOUR_MS;
beforeEach(() => {
  env.OPEN_CITIES = ["ALGIERS", "BLIDA", "ORAN"];
  start += 6 * HOUR_MS;
});
afterEach(() => {
  env.OPEN_CITIES = openCities;
});

const times = (from = start) => ({
  startAt: new Date(from).toISOString(),
  endAt: new Date(from + 2 * HOUR_MS).toISOString(),
});

const publish = (by: Captain, body: object) =>
  request(app)
    .post(WINDOWS)
    .set(authHeader(by.token))
    .send({ teamId: by.teamId, format: "FIVE_A_SIDE", ...times(), ...body });

const edit = (by: Captain, id: string, body: object) =>
  request(app).patch(`${WINDOWS}/${id}`).set(authHeader(by.token)).send(body);

/** What a search really uses: private, so no response has it. */
const search = async (id: string) => {
  const { originLat, originLng, radiusKm, city } = await prisma.teamAvailability.findUniqueOrThrow({ where: { id } });
  return { centre: { lat: originLat, lng: originLng }, radiusKm, city };
};

const challenge = (by: Captain, mine: string, theirs: string) =>
  request(app)
    .post(CHALLENGES)
    .set(authHeader(by.token))
    .set("Idempotency-Key", randomUUID())
    .send({ challengerAvailabilityId: mine, opponentAvailabilityId: theirs });

const get = (by: { token: string }, path: string) => request(app).get(path).set(authHeader(by.token));

async function pitchOwner() {
  const { user, accessToken } = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
  userIds.push(user.id);
  return { token: accessToken, userId: user.id };
}

/** An active Pitch at a position, bookable all day, with one 60-minute 5-a-side Game Option. */
async function pitchAt(ownerId: string, position: Coordinates) {
  const pitch = await prisma.pitch.create({
    data: {
      ownerId,
      name: `Pitch ${randomUUID().slice(0, 8)}`,
      address: "Somewhere",
      city: "Algiers",
      ...position,
      surface: "ARTIFICIAL_TURF",
      currency: "DZD",
      gameOptions: { create: { format: "FIVE_A_SIDE", durationMinutes: 60, priceAmountMinor: 400000 } },
      availabilityRules: {
        create: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, startMinute: 0, endMinute: 1440 })),
      },
    },
    include: { gameOptions: true },
  });
  pitchIds.push(pitch.id);
  return { id: pitch.id, gameOptionId: pitch.gameOptions[0]!.id };
}

async function firstSlot(by: Captain, pitch: { id: string; gameOptionId: string }): Promise<string> {
  const { startAt, endAt } = times();
  const query = new URLSearchParams({ from: startAt, to: endAt, gameOptionId: pitch.gameOptionId });
  const slots = await get(by, `/api/v1/pitches/${pitch.id}/available-slots?${query.toString()}`);
  expect(slots.status).toBe(200);
  return slots.body[0].startAt;
}

async function book(by: Captain, challengeId: string, pitch: { id: string; gameOptionId: string }) {
  return request(app)
    .post("/api/v1/bookings")
    .set(authHeader(by.token))
    .set("Idempotency-Key", randomUUID())
    .send({ challengeId, pitchId: pitch.id, gameOptionId: pitch.gameOptionId, startAt: await firstSlot(by, pitch) });
}

afterAll(async () => {
  await prisma.booking.deleteMany({ where: { pitchId: { in: pitchIds } } });
  await prisma.team.deleteMany({ where: { id: { in: teamIds } } });
  await prisma.pitch.deleteMany({ where: { id: { in: pitchIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await disconnectTestDependencies();
});

describe("a window's city (integration)", () => {
  it("centres a search in Oran on Oran for a Captain whose location is in Algiers", async () => {
    const by = await captain({ saved: SAVED });
    const window = await publish(by, { city: "ORAN" });
    expect(window.status).toBe(201);
    expect(window.body).toMatchObject({ city: "ORAN", radiusKm: 20, approximateArea: ORAN_AREA });
    expect(await search(window.body.id)).toEqual({ centre: CITIES.ORAN.centre, radiusKm: 20, city: "ORAN" });
  });

  it("centres on the city without a location, and on the Captain's location inside the city", async () => {
    const without = await publish(await captain(), { city: "ALGIERS" });
    expect((await search(without.body.id)).centre).toEqual({ lat: 36.7538, lng: 3.0588 });

    const inside = await publish(await captain({ saved: SAVED }), { city: "ALGIERS", radiusKm: 5 });
    expect(await search(inside.body.id)).toEqual({ centre: SAVED, radiusKm: 5, city: "ALGIERS" });
  });

  it("refuses a city that isn't open, and a window with neither a city nor an origin", async () => {
    env.OPEN_CITIES = ["ALGIERS"];
    const by = await captain();
    const closed = await publish(by, { city: "ORAN" });
    expect(closed.status).toBe(422);
    expect(closed.body.message).toBe("Oran isn't open yet.");
    expect((await publish(by, {})).status).toBe(400);
    // An older app names no city, so its Team's home city must be open.
    expect((await publish(await captain({ city: "ORAN" }), { origin: SAVED })).status).toBe(422);
  });

  it("leaves the centre and the radius alone when only the time changes", async () => {
    const by = await captain({ saved: SAVED });
    const window = await publish(by, { city: "ALGIERS", radiusKm: 7 });
    await prisma.user.update({ where: { id: by.userId }, data: { lat: null, lng: null } });

    const later = await edit(by, window.body.id, times(start + HOUR_MS));
    expect(later.status).toBe(200);
    // The same city again is no change either.
    await edit(by, window.body.id, { city: "ALGIERS" });
    expect(await search(window.body.id)).toEqual({ centre: SAVED, radiusKm: 7, city: "ALGIERS" });
  });

  it("moves to another city's centre and starting radius, unless the edit chooses a radius", async () => {
    const by = await captain({ saved: SAVED });
    const { id } = (await publish(by, { city: "ALGIERS", radiusKm: 7 })).body;
    const moved = await edit(by, id, { city: "ORAN" });
    expect(moved.body).toMatchObject({ city: "ORAN", radiusKm: 20, approximateArea: ORAN_AREA });
    expect((await search(id)).centre).toEqual(CITIES.ORAN.centre);

    await edit(by, id, { city: "BLIDA", radiusKm: 10 });
    expect(await search(id)).toEqual({ centre: CITIES.BLIDA.centre, radiusKm: 10, city: "BLIDA" });

    env.OPEN_CITIES = ["ALGIERS"];
    expect((await edit(by, id, { city: "ORAN" })).status).toBe(422);
    // A city that closed since doesn't stop other edits.
    expect((await edit(by, id, { radiusKm: 12 })).status).toBe(200);
  });

  it("still takes an origin from an older app, and lets both apps edit that window", async () => {
    const by = await captain({ city: "ORAN" });
    const window = await publish(by, { origin: SAVED });
    expect(window.status).toBe(201);
    // It has no city of its own, so it shows its Team's.
    expect(window.body).toMatchObject({ city: "ORAN", radiusKm: 10, approximateArea: ORAN_AREA });

    await edit(by, window.body.id, { ...times(start + HOUR_MS), city: "ORAN" });
    expect(await search(window.body.id)).toEqual({ centre: SAVED, radiusKm: 10, city: null });

    const moved = await edit(by, window.body.id, { city: "ALGIERS" });
    expect(moved.body).toMatchObject({ city: "ALGIERS", radiusKm: 25 });
    // Once it has a city, that decides the centre, whatever an older app sends.
    await edit(by, window.body.id, { origin: ORAN_AREA });
    expect((await search(window.body.id)).centre).toEqual(CITIES.ALGIERS.centre);
  });
});

describe("a challenge's agreed area (integration)", () => {
  it("is the challenger window's city: its centre and starting radius, whatever radius the Captains chose", async () => {
    const [a, b] = [await captain({ saved: SAVED }), await captain()];
    const mine = (await publish(a, { city: "ALGIERS", radiusKm: 15 })).body.id;
    const theirs = (await publish(b, { city: "ALGIERS", radiusKm: 15 })).body.id;
    const sent = await challenge(a, mine, theirs);
    expect(sent.status).toBe(201);
    expect(sent.body).toMatchObject({ city: "ALGIERS", approximateArea: ALGIERS_AREA, radiusKm: 25 });
  });

  it("is the challenger Team's home city for a window without one", async () => {
    const [a, b] = [await captain({ city: "ORAN" }), await captain({ city: "ORAN" })];
    const origin = { lat: 35.65, lng: -0.6 };
    const mine = (await publish(a, { origin })).body.id;
    const theirs = (await publish(b, { origin })).body.id;
    const sent = await challenge(a, mine, theirs);
    expect(sent.body).toMatchObject({ city: "ORAN", approximateArea: ORAN_AREA, radiusKm: 20 });
  });

  it("lists exactly the Pitches the Booking check accepts, right up to the edge", async () => {
    const [a, b] = [await captain({ saved: SAVED }), await captain()];
    const mine = (await publish(a, { city: "ALGIERS" })).body.id;
    const theirs = (await publish(b, { city: "ALGIERS" })).body.id;
    const sent = (await challenge(a, mine, theirs)).body;
    expect((await request(app).post(`${CHALLENGES}/${sent.id}/accept`).set(authHeader(b.token))).status).toBe(200);

    // 0.1 km inside and outside the 25 km around the published centre, due south.
    const kmToDegrees = 180 / (Math.PI * 6371);
    const owner = await pitchOwner();
    const inside = await pitchAt(owner.userId, { lat: 36.75 - 24.9 * kmToDegrees, lng: 3.06 });
    const outside = await pitchAt(owner.userId, { lat: 36.75 - 25.1 * kmToDegrees, lng: 3.06 });

    // The same request as an installed app's: the challenge's area and radius.
    const { lat, lng } = sent.approximateArea;
    const listed = await get(a, `/api/v1/pitches?format=FIVE_A_SIDE&lat=${lat}&lng=${lng}&radiusKm=${sent.radiusKm}`);
    const ids = listed.body.map((pitch: { id: string }) => pitch.id);
    expect(ids).toContain(inside.id);
    expect(ids).not.toContain(outside.id);

    const refused = await book(a, sent.id, outside);
    expect(refused.status).toBe(422);
    expect(refused.body.message).toContain("exceeds accepted radius");
    expect((await book(a, sent.id, inside)).status).toBe(201);
  });
});

describe("from a search to a Booking request in Oran (integration)", () => {
  it("takes a Captain from Algiers to an Oran Team, and to a Pitch there", async () => {
    const visitor = await captain({ saved: SAVED });
    const [host, neighbour] = [await captain({ city: "ORAN" }), await captain()];
    const mine = (await publish(visitor, { city: "ORAN" })).body.id;
    const theirs = (await publish(host, { city: "ORAN" })).body.id;
    // At the same time, but in Algiers: near the visitor's home, not near this search.
    await publish(neighbour, { city: "ALGIERS" });

    const found = await get(visitor, `${WINDOWS}/${mine}/recommendations`);
    expect(found.status).toBe(200);
    expect(found.body.items.map((item: { availabilityId: string }) => item.availabilityId)).toEqual([theirs]);

    const sent = await challenge(visitor, mine, theirs);
    expect(sent.status).toBe(201);
    expect(sent.body).toMatchObject({ city: "ORAN", approximateArea: ORAN_AREA, radiusKm: 20 });
    expect((await request(app).post(`${CHALLENGES}/${sent.body.id}/accept`).set(authHeader(host.token))).status).toBe(200);

    const owner = await pitchOwner();
    const inOran = await pitchAt(owner.userId, { lat: 35.7105, lng: -0.62 });
    const inAlgiers = await pitchAt(owner.userId, SAVED);
    const { lat, lng } = sent.body.approximateArea;
    const listed = await get(
      visitor,
      `/api/v1/pitches?format=FIVE_A_SIDE&lat=${lat}&lng=${lng}&radiusKm=${sent.body.radiusKm}`,
    );
    const ids = listed.body.map((pitch: { id: string }) => pitch.id);
    expect(ids).toContain(inOran.id);
    expect(ids).not.toContain(inAlgiers.id);

    const booking = await book(visitor, sent.body.id, inOran);
    expect(booking.status).toBe(201);
    expect(booking.body).toMatchObject({ pitchId: inOran.id, status: "PENDING_OWNER_CONFIRMATION" });
  });
});

describe("a Captain's saved location (integration)", () => {
  /** Every number in a response, with the name it has there. */
  function numbers(body: unknown, name = ""): [string, number][] {
    if (typeof body === "number") return [[name, body]];
    if (typeof body !== "object" || body === null) return [];
    return Object.entries(body).flatMap(([key, value]) => numbers(value, Array.isArray(body) ? name : key));
  }

  it("is in nothing anyone else gets, and neither is an exact distance from it", async () => {
    const [a, b] = [await captain({ saved: SAVED }), await captain()];
    const mate = await registerTestUser(app);
    userIds.push(mate.user.id);
    await prisma.teamMembership.create({ data: { teamId: a.teamId, userId: mate.user.id, role: "MEMBER" } });
    const teammate = { token: mate.accessToken };
    const owner = await pitchOwner();
    const pitch = await pitchAt(owner.userId, CITIES.ALGIERS.centre);

    const mine = (await publish(a, { city: "ALGIERS", radiusKm: 15 })).body.id;
    const theirs = (await publish(b, { city: "ALGIERS", radiusKm: 15 })).body.id;
    const recommendations = await get(b, `${WINDOWS}/${theirs}/recommendations`);
    const sent = (await challenge(a, mine, theirs)).body;
    const received = await get(b, `${CHALLENGES}/${sent.id}`);
    const accepted = await request(app).post(`${CHALLENGES}/${sent.id}/accept`).set(authHeader(b.token));
    const booking = await book(a, sent.id, pitch);
    expect(booking.status).toBe(201);

    const responses = {
      windows: await get(teammate, `${WINDOWS}/mine`),
      window: await get(teammate, `${WINDOWS}/${mine}`),
      recommendations,
      received,
      accepted,
      inbox: await get(b, `${CHALLENGES}/inbox`),
      outbox: await get(teammate, `${CHALLENGES}/outbox`),
      bookingForOpponent: await get(b, `/api/v1/bookings/${booking.body.id}`),
      bookingForOwner: await get({ token: owner.token }, `/api/v1/bookings/${booking.body.id}`),
    };

    const exact = haversineKm(SAVED, CITIES.ALGIERS.centre);
    for (const [name, response] of Object.entries(responses)) {
      expect(response.status, name).toBe(200);
      const found = numbers(response.body);
      expect(found.length, name).toBeGreaterThan(0);
      for (const [key, value] of found) {
        expect([SAVED.lat, SAVED.lng], `${name}: ${key}`).not.toContain(value);
        expect(Math.abs(value - exact), `${name}: ${key}`).toBeGreaterThan(0.01);
      }
    }

    // 9.4 km away, rounded up. The scores say no more than the whole kilometres do.
    const [opponent] = recommendations.body.items;
    expect(opponent.distanceKm).toBe(10);
    expect(opponent.explanation.distanceKm).toBe(10);
    expect(opponent.explanation.distanceScore).toBeCloseTo(1 - 10 / 15, 10);
    expect(opponent.score).toBe(Math.round(65 + 35 * (1 - 10 / 15)));
    expect(bookingAreaOf(responses.bookingForOwner.body)).toEqual(ALGIERS_AREA);
  });

  it("can't be narrowed down by changing the search radius", async () => {
    const [a, b] = [await captain({ saved: SAVED }), await captain()];
    await publish(a, { city: "ALGIERS" });
    const theirs = (await publish(b, { city: "ALGIERS", radiusKm: 10 })).body.id;
    const found = async () => (await get(b, `${WINDOWS}/${theirs}/recommendations`)).body.items;
    expect((await found())[0].distanceKm).toBe(10);
    // Gone at 9 km is what "10" already says: more than 9.
    await edit(b, theirs, { radiusKm: 9 });
    expect(await found()).toEqual([]);
  });

  const bookingAreaOf = (body: { comparison: { agreedOriginLat: number; agreedOriginLng: number } }) => ({
    lat: body.comparison.agreedOriginLat,
    lng: body.comparison.agreedOriginLng,
  });

  it("stays out of a Booking made before challenges had a city", async () => {
    const [a, b] = [await captain({ saved: SAVED }), await captain()];
    const mine = (await publish(a, { origin: SAVED, radiusKm: 15 })).body.id;
    const theirs = (await publish(b, { origin: SAVED, radiusKm: 15 })).body.id;
    const sent = (await challenge(a, mine, theirs)).body;
    await request(app).post(`${CHALLENGES}/${sent.id}/accept`).set(authHeader(b.token));
    const owner = await pitchOwner();
    const pitch = await pitchAt(owner.userId, { lat: 36.7, lng: 3.2 });
    const booking = await book(a, sent.id, pitch);
    // As the released API left it: centred on the Captain, with the radius they chose.
    await prisma.matchChallenge.update({
      where: { id: sent.id },
      data: { originLat: SAVED.lat, originLng: SAVED.lng, radiusKm: 10 },
    });

    const detail = await get({ token: owner.token }, `/api/v1/bookings/${booking.body.id}`);
    expect(bookingAreaOf(detail.body)).toEqual(ALGIERS_AREA);
    // From the city's centre, not from the Captain (4.6 km).
    expect(detail.body.comparison.pitchDistanceKm).toBe(13.7);
    // It was inside the area agreed then, so the Pitch Owner gets no warning.
    expect(detail.body.comparison.withinRadius).toBe(true);

    // The Pitch Owner can't find the Captain by moving the Pitch and watching for the warning.
    await prisma.pitch.update({ where: { id: pitch.id }, data: { lat: 36.4, lng: 3.6 } });
    const moved = await get({ token: owner.token }, `/api/v1/bookings/${booking.body.id}`);
    expect(moved.body.comparison.withinRadius).toBe(true);
  });
});
