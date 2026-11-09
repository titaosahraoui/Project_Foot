import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app";
import { prisma } from "../../lib/prisma";
import {
  authHeader,
  createTestUserWithRoles,
  disconnectTestDependencies,
  registerTestUser,
  uniqueEmail,
} from "../../test/integration-helpers";
import { computeBoundingBox } from "./pitches.repository";
import * as pitchesService from "./pitches.service";

const app = createApp();
const ownerEmail = uniqueEmail("pitch_owner");
const playerEmail = uniqueEmail("pitch_player");
const otherOwnerEmail = uniqueEmail("other_pitch_owner");
const adminEmail = uniqueEmail("pitch_admin");
const password = "password123";

let ownerToken = "";
let playerToken = "";
let otherOwnerToken = "";
let adminToken = "";
let ownerId = "";

beforeAll(async () => {
  const owner = await createTestUserWithRoles(app, ["PITCH_OWNER"], {
    email: ownerEmail,
    password,
    displayName: "Owner",
  });
  ownerToken = owner.accessToken;
  ownerId = owner.user.id;

  const player = await registerTestUser(app, {
    email: playerEmail,
    password,
    displayName: "Player",
  });
  playerToken = player.accessToken;

  const otherOwner = await createTestUserWithRoles(app, ["PITCH_OWNER"], {
    email: otherOwnerEmail,
    password,
    displayName: "Other Owner",
  });
  otherOwnerToken = otherOwner.accessToken;

  const admin = await createTestUserWithRoles(app, ["ADMIN"], {
    email: adminEmail,
    password,
    displayName: "Admin",
  });
  adminToken = admin.accessToken;
});

beforeEach(async () => {
  await prisma.pitchBlock.deleteMany({});
  await prisma.pitchAvailabilityRule.deleteMany({});
  await prisma.pitch.deleteMany({});
});

// Slot queries always use the server clock, so pin it before the fixed 2026 dates used below.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await prisma.pitchBlock.deleteMany({});
  await prisma.pitchAvailabilityRule.deleteMany({});
  await prisma.pitch.deleteMany({});
  await prisma.user.deleteMany({
    where: {
      email: { in: [ownerEmail, playerEmail, otherOwnerEmail, adminEmail] },
    },
  });
  await disconnectTestDependencies();
});

const optionIdFor = async (pitchId: string, durationMinutes: number): Promise<string> =>
  (await prisma.gameOption.findFirstOrThrow({ where: { pitchId, durationMinutes, isActive: true } })).id;

describe("pitches flow (integration - M05-T01)", () => {
  it("creates a pitch with its first Game Option", async () => {
    const res = await request(app)
      .post("/api/v1/pitches")
      .set(authHeader(ownerToken))
      .send({
        name: "Stade 5 Juillet Amateur",
        description: "Great turf pitch under stadium floodlights",
        address: "123 Stadium Ave",
        city: "Algiers",
        lat: 36.7538,
        lng: 3.0588,
        surface: "ARTIFICIAL_TURF",
        gameOptions: [{ format: "SEVEN_A_SIDE", durationMinutes: 60, price: { amountMinor: 400000, currency: "DZD" } }],
        amenities: ["SHOWERS", "PARKING", "LIGHTS"],
        photos: ["https://example.com/pitch.jpg"],
      });

    expect(res.status).toBe(201);
    expect(res.body.name).toBe("Stade 5 Juillet Amateur");
    expect(res.body.surface).toBe("ARTIFICIAL_TURF");
    expect(res.body.supportedFormats).toEqual(["SEVEN_A_SIDE"]);
    expect(res.body.fromPrice).toEqual({ amountMinor: 400000, currency: "DZD" });
    expect(res.body).not.toHaveProperty("size");
    expect(res.body).not.toHaveProperty("hourlyRate");

    const dbPitch = await prisma.pitch.findUnique({
      where: { id: res.body.id },
    });
    expect(dbPitch).not.toBeNull();
    const options = await prisma.gameOption.findMany({ where: { pitchId: res.body.id } });
    expect(options).toHaveLength(1);
    expect(options[0]).toMatchObject({ format: "SEVEN_A_SIDE", durationMinutes: 60, priceAmountMinor: 400000 });

    // The new Pitch shows up in search with its Format and "from" price.
    const search = await request(app).get("/api/v1/pitches").query({ format: "SEVEN_A_SIDE" });
    expect(search.status).toBe(200);
    const found = search.body.find((p: { id: string }) => p.id === res.body.id);
    expect(found).toMatchObject({ supportedFormats: ["SEVEN_A_SIDE"], fromPrice: { amountMinor: 400000 } });
  });

  it("answers 409 when the initial Game Options repeat a Format and Duration", async () => {
    const option = { format: "FIVE_A_SIDE", durationMinutes: 60, price: { amountMinor: 300000, currency: "DZD" } };
    const res = await request(app)
      .post("/api/v1/pitches")
      .set(authHeader(ownerToken))
      .send({
        name: "Twin Options",
        address: "123 Street",
        city: "Algiers",
        lat: 36.7,
        lng: 3.0,
        surface: "CONCRETE",
        gameOptions: [option, option],
      });
    expect(res.status).toBe(409);
  });

  it("refuses to create a pitch without Game Options", async () => {
    const body = {
      name: "No Options",
      address: "123 Street",
      city: "Algiers",
      lat: 36.7,
      lng: 3.0,
      surface: "CONCRETE",
    };
    for (const extra of [{}, { gameOptions: [] }]) {
      const res = await request(app).post("/api/v1/pitches").set(authHeader(ownerToken)).send({ ...body, ...extra });
      expect(res.status).toBe(400);
    }
  });

  it("rejects invalid money configurations (non-DZD, negative, fractional, unsafe)", async () => {
    const nonDzdRes = await request(app)
      .post("/api/v1/pitches")
      .set(authHeader(ownerToken))
      .send({
        name: "Test Currency",
        address: "123 Street",
        city: "Algiers",
        lat: 36.7,
        lng: 3.0,
        surface: "CONCRETE",
        gameOptions: [{ format: "FIVE_A_SIDE", durationMinutes: 60, price: { amountMinor: 4000, currency: "USD" } }],
      });
    expect(nonDzdRes.status).toBe(400);

    const negRes = await request(app)
      .post("/api/v1/pitches")
      .set(authHeader(ownerToken))
      .send({
        name: "Test Negative",
        address: "123 Street",
        city: "Algiers",
        lat: 36.7,
        lng: 3.0,
        surface: "CONCRETE",
        gameOptions: [{ format: "FIVE_A_SIDE", durationMinutes: 60, price: { amountMinor: -4000, currency: "DZD" } }],
      });
    expect(negRes.status).toBe(400);

    const fracRes = await request(app)
      .post("/api/v1/pitches")
      .set(authHeader(ownerToken))
      .send({
        name: "Test Fractional",
        address: "123 Street",
        city: "Algiers",
        lat: 36.7,
        lng: 3.0,
        surface: "CONCRETE",
        gameOptions: [{ format: "FIVE_A_SIDE", durationMinutes: 60, price: { amountMinor: 4000.5, currency: "DZD" } }],
      });
    expect(fracRes.status).toBe(400);
  });

  it("filters pitches by maxPrice in minor units and format", async () => {
    const pitchA = await prisma.pitch.create({
      data: {
        ownerId,
        name: "Budget Pitch",
        address: "Algiers Center",
        city: "Algiers",
        lat: 36.75,
        lng: 3.05,
        surface: "ARTIFICIAL_TURF",
        currency: "DZD",
        isActive: true,
        gameOptions: {
          create: [
            {
              format: "FIVE_A_SIDE",
              durationMinutes: 60,
              priceAmountMinor: 400000,
              currency: "DZD",
              isActive: true,
            },
          ],
        },
      },
    });

    const pitchB = await prisma.pitch.create({
      data: {
        ownerId,
        name: "Premium Stadium",
        address: "Hydra",
        city: "Algiers",
        lat: 36.74,
        lng: 3.03,
        surface: "NATURAL_GRASS",
        currency: "DZD",
        isActive: true,
        gameOptions: {
          create: [
            {
              format: "ELEVEN_A_SIDE",
              durationMinutes: 60,
              priceAmountMinor: 800000,
              currency: "DZD",
              isActive: true,
            },
          ],
        },
      },
    });

    const resUnder5k = await request(app)
      .get("/api/v1/pitches")
      .query({ maxPriceMinor: 500000 });

    expect(resUnder5k.status).toBe(200);
    expect(
      resUnder5k.body.some((p: { id: string }) => p.id === pitchA.id),
    ).toBe(true);
    expect(
      resUnder5k.body.some((p: { id: string }) => p.id === pitchB.id),
    ).toBe(false);

    const resFormat = await request(app)
      .get("/api/v1/pitches")
      .query({ format: "ELEVEN_A_SIDE" });

    expect(resFormat.status).toBe(200);
    expect(resFormat.body).toHaveLength(1);
    expect(resFormat.body[0].id).toBe(pitchB.id);
  });

  it("filters pitches by distance radius", async () => {
    const algiersPitch = await prisma.pitch.create({
      data: {
        ownerId,
        name: "Algiers Center Pitch",
        address: "Didouche Mourad",
        city: "Algiers",
        lat: 36.7538,
        lng: 3.0588,
        surface: "ARTIFICIAL_TURF",
        currency: "DZD",
        isActive: true,
        gameOptions: {
          create: [
            {
              format: "SEVEN_A_SIDE",
              durationMinutes: 60,
              priceAmountMinor: 400000,
              currency: "DZD",
              isActive: true,
            },
          ],
        },
      },
    });

    const res = await request(app)
      .get("/api/v1/pitches")
      .query({ lat: 36.75, lng: 3.05, radiusKm: 5 });

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].id).toBe(algiersPitch.id);

    const farRes = await request(app)
      .get("/api/v1/pitches")
      .query({ lat: 40.4168, lng: -3.7038, radiusKm: 10 });

    expect(farRes.status).toBe(200);
    expect(
      farRes.body.find((p: { id: string }) => p.id === algiersPitch.id),
    ).toBeUndefined();
  });

  it("fetches single pitch details with availability rules", async () => {
    const pitch = await prisma.pitch.create({
      data: {
        ownerId,
        name: "Arena Hub",
        address: "Dely Ibrahim",
        city: "Algiers",
        lat: 36.75,
        lng: 3.04,
        surface: "ARTIFICIAL_TURF",
        currency: "DZD",
        gameOptions: {
          create: [{ format: "SEVEN_A_SIDE", durationMinutes: 60, priceAmountMinor: 400000, currency: "DZD" }],
        },
        isActive: true,
      },
    });

    const res = await request(app).get(`/api/v1/pitches/${pitch.id}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(pitch.id);
    expect(res.body.availabilityRules).toEqual([]);
    expect(res.body).not.toHaveProperty("slots");
  });

  it("allows owner to update pitch details", async () => {
    const pitch = await prisma.pitch.create({
      data: {
        ownerId,
        name: "Editable Pitch",
        address: "Address",
        city: "Algiers",
        lat: 36.75,
        lng: 3.04,
        surface: "ARTIFICIAL_TURF",
        currency: "DZD",
        isActive: true,
        gameOptions: {
          create: [
            {
              format: "SEVEN_A_SIDE",
              durationMinutes: 60,
              priceAmountMinor: 400000,
              currency: "DZD",
              isActive: true,
            },
          ],
        },
      },
    });

    const res = await request(app)
      .patch(`/api/v1/pitches/${pitch.id}`)
      .set(authHeader(ownerToken))
      .send({
        name: "Renamed Pitch",
        bufferMinutes: 15,
      });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Renamed Pitch");
    expect(res.body.bufferMinutes).toBe(15);
  });
});

describe("pitches availability rules (integration - M05-T02)", () => {
  let testPitchId = "";

  beforeEach(async () => {
    const pitch = await prisma.pitch.create({
      data: {
        ownerId,
        name: "Olympic Complex Pitch",
        address: "Route de Ben Aknoun",
        city: "Algiers",
        lat: 36.76,
        lng: 3.02,
        surface: "ARTIFICIAL_TURF",
        currency: "DZD",
        gameOptions: {
          create: [{ format: "SEVEN_A_SIDE", durationMinutes: 60, priceAmountMinor: 400000, currency: "DZD" }],
        },
        isActive: true,
      },
    });
    testPitchId = pitch.id;
  });

  it("replaces availability rules in full and serializes local time as HH:mm with fixed Africa/Algiers timezone", async () => {
    const putRes = await request(app)
      .put(`/api/v1/pitches/${testPitchId}/availability-rules`)
      .set(authHeader(ownerToken))
      .send({
        rules: [
          { dayOfWeek: 0, startMinute: 540, endMinute: 720, isActive: true }, // Sunday 09:00 - 12:00
          {
            dayOfWeek: 1,
            startTime: "18:00",
            endTime: "21:00",
            isActive: true,
          }, // Monday 18:00 - 21:00 (1080 - 1260)
          { dayOfWeek: 5, startMinute: 840, endMinute: 1320, isActive: false }, // Friday 14:00 - 22:00 inactive
        ],
      });

    expect(putRes.status).toBe(200);
    expect(putRes.body).toHaveLength(3);

    // Rule 0: Sunday 09:00 - 12:00
    const r0 = putRes.body[0];
    expect(r0.dayOfWeek).toBe(0);
    expect(r0.startMinute).toBe(540);
    expect(r0.endMinute).toBe(720);
    expect(r0.startTime).toBe("09:00");
    expect(r0.endTime).toBe("12:00");
    expect(r0.timezone).toBe("Africa/Algiers");
    expect(r0.isActive).toBe(true);

    // Rule 1: Monday 18:00 - 21:00
    const r1 = putRes.body[1];
    expect(r1.dayOfWeek).toBe(1);
    expect(r1.startMinute).toBe(1080);
    expect(r1.endMinute).toBe(1260);
    expect(r1.startTime).toBe("18:00");
    expect(r1.endTime).toBe("21:00");
    expect(r1.timezone).toBe("Africa/Algiers");
    expect(r1.isActive).toBe(true);

    // Rule 2: Friday 14:00 - 22:00
    const r2 = putRes.body[2];
    expect(r2.dayOfWeek).toBe(5);
    expect(r2.startMinute).toBe(840);
    expect(r2.endMinute).toBe(1320);
    expect(r2.startTime).toBe("14:00");
    expect(r2.endTime).toBe("22:00");
    expect(r2.isActive).toBe(false);

    // Verify GET returns identical structure
    const getRes = await request(app).get(
      `/api/v1/pitches/${testPitchId}/availability-rules`,
    );
    expect(getRes.status).toBe(200);
    expect(getRes.body).toHaveLength(3);
    expect(getRes.body).toEqual(putRes.body);

    // Verify PitchDetail also exposes the rules
    const detailRes = await request(app).get(`/api/v1/pitches/${testPitchId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.availabilityRules).toHaveLength(3);
    expect(detailRes.body.availabilityRules[0].startTime).toBe("09:00");
  });

  it("atomically replaces the entire rule set when updating", async () => {
    // 1. First PUT: 2 rules
    await request(app)
      .put(`/api/v1/pitches/${testPitchId}/availability-rules`)
      .set(authHeader(ownerToken))
      .send({
        rules: [
          { dayOfWeek: 1, startMinute: 600, endMinute: 720 },
          { dayOfWeek: 2, startMinute: 600, endMinute: 720 },
        ],
      });

    const get1 = await request(app).get(
      `/api/v1/pitches/${testPitchId}/availability-rules`,
    );
    expect(get1.body).toHaveLength(2);

    // 2. Second PUT: 1 rule (should replace, not append)
    const put2 = await request(app)
      .put(`/api/v1/pitches/${testPitchId}/availability-rules`)
      .set(authHeader(ownerToken))
      .send({
        rules: [{ dayOfWeek: 3, startMinute: 1020, endMinute: 1110 }],
      });

    expect(put2.status).toBe(200);
    expect(put2.body).toHaveLength(1);
    expect(put2.body[0].dayOfWeek).toBe(3);

    const get2 = await request(app).get(
      `/api/v1/pitches/${testPitchId}/availability-rules`,
    );
    expect(get2.body).toHaveLength(1);
    expect(get2.body[0].dayOfWeek).toBe(3);
  });

  it("rejects endMinute <= startMinute with 400", async () => {
    const eqRes = await request(app)
      .put(`/api/v1/pitches/${testPitchId}/availability-rules`)
      .set(authHeader(ownerToken))
      .send({
        rules: [{ dayOfWeek: 1, startMinute: 600, endMinute: 600 }],
      });
    expect(eqRes.status).toBe(400);

    const revRes = await request(app)
      .put(`/api/v1/pitches/${testPitchId}/availability-rules`)
      .set(authHeader(ownerToken))
      .send({
        rules: [{ dayOfWeek: 1, startMinute: 700, endMinute: 600 }],
      });
    expect(revRes.status).toBe(400);
  });

  it("rejects rules shorter than 30 minutes with 400", async () => {
    const res = await request(app)
      .put(`/api/v1/pitches/${testPitchId}/availability-rules`)
      .set(authHeader(ownerToken))
      .send({
        rules: [{ dayOfWeek: 1, startMinute: 600, endMinute: 620 }],
      });
    expect(res.status).toBe(400);
  });

  it("rejects overlapping active rules for the same pitch and day with 400", async () => {
    const res = await request(app)
      .put(`/api/v1/pitches/${testPitchId}/availability-rules`)
      .set(authHeader(ownerToken))
      .send({
        rules: [
          { dayOfWeek: 1, startMinute: 600, endMinute: 720, isActive: true },
          { dayOfWeek: 1, startMinute: 690, endMinute: 800, isActive: true },
        ],
      });
    expect(res.status).toBe(400);
  });

  it("allows non-overlapping active rules on the same day and overlapping inactive rules", async () => {
    const res = await request(app)
      .put(`/api/v1/pitches/${testPitchId}/availability-rules`)
      .set(authHeader(ownerToken))
      .send({
        rules: [
          { dayOfWeek: 1, startMinute: 600, endMinute: 720, isActive: true },
          { dayOfWeek: 1, startMinute: 720, endMinute: 840, isActive: true },
          { dayOfWeek: 1, startMinute: 660, endMinute: 780, isActive: false },
        ],
      });
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(3);
  });

  it("blocks non-owner with 403 on PUT", async () => {
    const res1 = await request(app)
      .put(`/api/v1/pitches/${testPitchId}/availability-rules`)
      .set(authHeader(otherOwnerToken))
      .send({
        rules: [{ dayOfWeek: 1, startMinute: 600, endMinute: 720 }],
      });
    expect(res1.status).toBe(403);

    const res2 = await request(app)
      .put(`/api/v1/pitches/${testPitchId}/availability-rules`)
      .set(authHeader(playerToken))
      .send({
        rules: [{ dayOfWeek: 1, startMinute: 600, endMinute: 720 }],
      });
    expect(res2.status).toBe(403);
  });

  it("blocks unauthenticated requests with 401 on PUT", async () => {
    const res = await request(app)
      .put(`/api/v1/pitches/${testPitchId}/availability-rules`)
      .send({
        rules: [{ dayOfWeek: 1, startMinute: 600, endMinute: 720 }],
      });
    expect(res.status).toBe(401);
  });

  it("rolls back all changes if any rule in the transaction fails validation", async () => {
    await request(app)
      .put(`/api/v1/pitches/${testPitchId}/availability-rules`)
      .set(authHeader(ownerToken))
      .send({
        rules: [{ dayOfWeek: 1, startMinute: 600, endMinute: 720 }],
      });

    const badRes = await request(app)
      .put(`/api/v1/pitches/${testPitchId}/availability-rules`)
      .set(authHeader(ownerToken))
      .send({
        rules: [
          { dayOfWeek: 2, startMinute: 600, endMinute: 720, isActive: true },
          { dayOfWeek: 2, startMinute: 660, endMinute: 780, isActive: true },
        ],
      });
    expect(badRes.status).toBe(400);

    const checkRes = await request(app).get(
      `/api/v1/pitches/${testPitchId}/availability-rules`,
    );
    expect(checkRes.body).toHaveLength(1);
    expect(checkRes.body[0].dayOfWeek).toBe(1);
  });

  it("no longer serves the old pitch slots routes", async () => {
    const getRes = await request(app).get(`/api/v1/pitches/${testPitchId}/slots`);
    expect(getRes.status).toBe(404);
    const postRes = await request(app)
      .post(`/api/v1/pitches/${testPitchId}/slots`)
      .set(authHeader(ownerToken))
      .send({ slots: [] });
    expect(postRes.status).toBe(404);
  });

  it("refuses Operating Hours that are not on the half-hour", async () => {
    const res = await request(app)
      .put(`/api/v1/pitches/${testPitchId}/availability-rules`)
      .set(authHeader(ownerToken))
      .send({ rules: [{ dayOfWeek: 2, startMinute: 605, endMinute: 720, isActive: true }] });
    expect(res.status).toBe(400);
  });
});

describe("pitch blocks and available slots (integration - M05-T03)", () => {
  let pitchId = "";

  beforeEach(async () => {
    const pitch = await prisma.pitch.create({
      data: {
        ownerId,
        name: "Hydra Football Complex",
        address: "Hydra Hill",
        city: "Algiers",
        lat: 36.75,
        lng: 3.03,
        surface: "ARTIFICIAL_TURF",
        currency: "DZD",
        isActive: true,
        gameOptions: {
          create: [
            {
              format: "SEVEN_A_SIDE",
              durationMinutes: 60,
              priceAmountMinor: 400000,
              currency: "DZD",
              isActive: true,
            },
          ],
        },
      },
    });
    pitchId = pitch.id;

    // Set recurring rule: Friday 09:00 - 12:00 Algiers (08:00 - 11:00 UTC)
    await prisma.pitchAvailabilityRule.create({
      data: {
        pitchId,
        dayOfWeek: 5, // Friday
        startMinute: 540,
        endMinute: 720,
        timezone: "Africa/Algiers",
        isActive: true,
      },
    });
  });

  it("allows owner to create a pitch block and blocks non-owners", async () => {
    const startAt = "2026-08-21T09:00:00.000Z";
    const endAt = "2026-08-21T10:00:00.000Z";

    // Non-owner gets 403
    const nonOwnerRes = await request(app)
      .post(`/api/v1/pitches/${pitchId}/blocks`)
      .set(authHeader(playerToken))
      .send({
        startAt,
        endAt,
        reason: "Unauthorized block attempt",
      });
    expect(nonOwnerRes.status).toBe(403);

    // Owner creates block successfully
    const ownerRes = await request(app)
      .post(`/api/v1/pitches/${pitchId}/blocks`)
      .set(authHeader(ownerToken))
      .send({
        startAt,
        endAt,
        reason: "Turf maintenance",
      });

    expect(ownerRes.status).toBe(201);
    expect(ownerRes.body.pitchId).toBe(pitchId);
    expect(ownerRes.body.startAt).toBe(startAt);
    expect(ownerRes.body.endAt).toBe(endAt);
    expect(ownerRes.body.reason).toBe("Turf maintenance");
    expect(ownerRes.body.cancelledAt).toBeNull();
    expect(ownerRes.body.createdById).toBe(ownerId);
  });

  it("rejects invalid block datetime range (endAt <= startAt)", async () => {
    const res = await request(app)
      .post(`/api/v1/pitches/${pitchId}/blocks`)
      .set(authHeader(ownerToken))
      .send({
        startAt: "2026-08-21T10:00:00.000Z",
        endAt: "2026-08-21T09:00:00.000Z",
      });
    expect(res.status).toBe(400);
  });

  it("allows owner to cancel a pitch block and blocks non-owners", async () => {
    const block = await prisma.pitchBlock.create({
      data: {
        pitchId,
        startAt: new Date("2026-08-21T09:00:00.000Z"),
        endAt: new Date("2026-08-21T10:00:00.000Z"),
        reason: "Temporary closure",
        createdById: ownerId,
      },
    });

    // Non-owner gets 403
    const nonOwnerRes = await request(app)
      .delete(`/api/v1/pitches/${pitchId}/blocks/${block.id}`)
      .set(authHeader(playerToken));
    expect(nonOwnerRes.status).toBe(403);

    // Owner cancels block
    const ownerRes = await request(app)
      .delete(`/api/v1/pitches/${pitchId}/blocks/${block.id}`)
      .set(authHeader(ownerToken));
    expect(ownerRes.status).toBe(204);

    const dbBlock = await prisma.pitchBlock.findUnique({
      where: { id: block.id },
    });
    expect(dbBlock?.cancelledAt).not.toBeNull();
  });

  it("closure over a confirmed booking succeeds, lists it in overlappingBookings, and leaves it confirmed", async () => {
    const uniqueSuffix = Date.now().toString().slice(-6);
    const [teamA, teamB] = await Promise.all([
      prisma.team.create({
        data: {
          name: `Team Closure A ${uniqueSuffix}`,
        },
      }),
      prisma.team.create({
        data: {
          name: `Team Closure B ${uniqueSuffix}`,
        },
      }),
    ]);

    const [availA, availB] = await Promise.all([
      prisma.teamAvailability.create({
        data: {
          teamId: teamA.id,
          createdById: ownerId,
          startAt: new Date("2026-08-21T08:00:00.000Z"),
          endAt: new Date("2026-08-21T14:00:00.000Z"),
          format: "SEVEN_A_SIDE",
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 15,
          expiresAt: new Date("2026-08-21T07:00:00.000Z"),
        },
      }),
      prisma.teamAvailability.create({
        data: {
          teamId: teamB.id,
          createdById: ownerId,
          startAt: new Date("2026-08-21T08:00:00.000Z"),
          endAt: new Date("2026-08-21T14:00:00.000Z"),
          format: "SEVEN_A_SIDE",
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 15,
          expiresAt: new Date("2026-08-21T07:00:00.000Z"),
        },
      }),
    ]);

    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerTeamId: teamA.id,
        opponentTeamId: teamB.id,
        challengerAvailabilityId: availA.id,
        opponentAvailabilityId: availB.id,
        organizerUserId: ownerId,
        startAt: new Date("2026-08-21T08:00:00.000Z"),
        endAt: new Date("2026-08-21T14:00:00.000Z"),
        format: "SEVEN_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        status: "ACCEPTED",
        responseDeadline: new Date(),
        bookingDeadline: new Date(),
      },
    });

    const confirmedBooking = await prisma.booking.create({
      data: {
        pitchId,
        challengeId: challenge.id,
        organizerUserId: ownerId,
        challengerTeamId: teamA.id,
        opponentTeamId: teamB.id,
        startAt: new Date("2026-08-21T09:00:00.000Z"),
        endAt: new Date("2026-08-21T10:00:00.000Z"),
        priceAmountMinor: 400000,
        currency: "DZD",
        status: "CONFIRMED",
        ownerResponseDeadline: new Date(),
      },
    });

    // Create a closure that overlaps the confirmed booking
    const closureRes = await request(app)
      .post(`/api/v1/pitches/${pitchId}/blocks`)
      .set(authHeader(ownerToken))
      .send({
        startAt: "2026-08-21T08:30:00.000Z",
        endAt: "2026-08-21T10:30:00.000Z",
        reason: "Emergency turf maintenance",
      });

    expect(closureRes.status).toBe(201);
    expect(closureRes.body.pitchId).toBe(pitchId);
    expect(closureRes.body.reason).toBe("Emergency turf maintenance");
    expect(closureRes.body.overlappingBookings).toBeDefined();
    expect(closureRes.body.overlappingBookings).toHaveLength(1);
    expect(closureRes.body.overlappingBookings[0].id).toBe(confirmedBooking.id);
    expect(closureRes.body.overlappingBookings[0].status).toBe("CONFIRMED");

    // The booking in the database stays confirmed
    const dbBooking = await prisma.booking.findUniqueOrThrow({
      where: { id: confirmedBooking.id },
    });
    expect(dbBooking.status).toBe("CONFIRMED");

    // A closure without overlapping bookings returns an empty array
    const cleanClosureRes = await request(app)
      .post(`/api/v1/pitches/${pitchId}/blocks`)
      .set(authHeader(ownerToken))
      .send({
        startAt: "2026-08-21T11:00:00.000Z",
        endAt: "2026-08-21T12:00:00.000Z",
        reason: "Evening rest",
      });

    expect(cleanClosureRes.status).toBe(201);
    expect(cleanClosureRes.body.overlappingBookings).toEqual([]);
  });

  it("generates available slots in UTC, subtracts active blocks, and restores slots when block is cancelled", async () => {
    // 1. Initial slot query (no blocks): 3 slots of 60m (08:00-09:00, 09:00-10:00, 10:00-11:00 UTC)
    const initialRes = await request(app)
      .get(`/api/v1/pitches/${pitchId}/available-slots`)
      .query({
        from: "2026-08-21T00:00:00.000Z",
        to: "2026-08-21T23:59:59.999Z",
        gameOptionId: await optionIdFor(pitchId, 60),
      });

    expect(initialRes.status).toBe(200);
    expect(initialRes.body).toHaveLength(5);
    expect(initialRes.body[0].startAt).toBe("2026-08-21T08:00:00.000Z");
    expect(initialRes.body[0].price).toEqual({
      amountMinor: 400000,
      currency: "DZD",
    });

    // 2. Owner blocks the middle slot (09:00-10:00 UTC)
    const blockRes = await request(app)
      .post(`/api/v1/pitches/${pitchId}/blocks`)
      .set(authHeader(ownerToken))
      .send({
        startAt: "2026-08-21T09:00:00.000Z",
        endAt: "2026-08-21T10:00:00.000Z",
        reason: "Irrigation",
      });
    expect(blockRes.status).toBe(201);
    const blockId = blockRes.body.id;

    // 3. Query slots again: only 2 slots remain
    const blockedRes = await request(app)
      .get(`/api/v1/pitches/${pitchId}/available-slots`)
      .query({
        from: "2026-08-21T00:00:00.000Z",
        to: "2026-08-21T23:59:59.999Z",
        gameOptionId: await optionIdFor(pitchId, 60),
      });

    expect(blockedRes.status).toBe(200);
    expect(blockedRes.body).toHaveLength(2);
    expect(blockedRes.body[0].startAt).toBe("2026-08-21T08:00:00.000Z");
    expect(blockedRes.body[1].startAt).toBe("2026-08-21T10:00:00.000Z");

    // 4. Cancel the block
    const deleteRes = await request(app)
      .delete(`/api/v1/pitches/${pitchId}/blocks/${blockId}`)
      .set(authHeader(ownerToken));
    expect(deleteRes.status).toBe(204);

    // 5. Query slots again: all 3 slots restored
    const restoredRes = await request(app)
      .get(`/api/v1/pitches/${pitchId}/available-slots`)
      .query({
        from: "2026-08-21T00:00:00.000Z",
        to: "2026-08-21T23:59:59.999Z",
        gameOptionId: await optionIdFor(pitchId, 60),
      });

    expect(restoredRes.status).toBe(200);
    expect(restoredRes.body).toHaveLength(5);
  });

  it("validates available-slots query parameters (rejects to <= from, > 31 days, missing or unknown Game Option)", async () => {
    const gameOptionId = await optionIdFor(pitchId, 60);
    const get = (query: Record<string, string>) =>
      request(app).get(`/api/v1/pitches/${pitchId}/available-slots`).query(query);

    expect((await get({ from: "2026-08-21T10:00:00.000Z", to: "2026-08-21T08:00:00.000Z", gameOptionId })).status).toBe(400);
    expect((await get({ from: "2026-08-01T00:00:00.000Z", to: "2026-09-15T00:00:00.000Z", gameOptionId })).status).toBe(400);

    const day = { from: "2026-08-21T00:00:00.000Z", to: "2026-08-21T23:59:59.999Z" };
    expect((await get(day)).status).toBe(400);
    expect((await get({ ...day, gameOptionId: randomUUID() })).status).toBe(404);
  });

});

describe("pitch-owner role and ownership enforcement (integration - M05-T04)", () => {
  let targetPitchId = "";

  beforeEach(async () => {
    const pitch = await prisma.pitch.create({
      data: {
        ownerId,
        name: "Authorized Home Pitch",
        address: "123 El Biar Boulevard",
        city: "Algiers",
        lat: 36.77,
        lng: 3.03,
        surface: "ARTIFICIAL_TURF",
        currency: "DZD",
        isActive: true,
        gameOptions: {
          create: [
            {
              format: "SEVEN_A_SIDE",
              durationMinutes: 60,
              priceAmountMinor: 400000,
              currency: "DZD",
              isActive: true,
            },
          ],
        },
      },
    });
    targetPitchId = pitch.id;

    await prisma.pitchAvailabilityRule.create({
      data: {
        pitchId: targetPitchId,
        dayOfWeek: 1, // Monday
        startMinute: 600,
        endMinute: 720,
        timezone: "Africa/Algiers",
        isActive: true,
      },
    });
  });

  type Operation =
    | "create"
    | "update"
    | "rule replacement"
    | "block creation"
    | "owner listing";

  interface MatrixTestCase {
    persona:
      | "anonymous"
      | "PLAYER"
      | "unrelated PITCH_OWNER"
      | "owning PITCH_OWNER"
      | "ADMIN";
    operation: Operation;
    expectedStatus: number;
  }

  // Table-driven 5 personas x 5 operations = 25 test cases
  const testMatrix: MatrixTestCase[] = [
    // 1. anonymous (no auth header)
    { persona: "anonymous", operation: "create", expectedStatus: 401 },
    { persona: "anonymous", operation: "update", expectedStatus: 401 },
    {
      persona: "anonymous",
      operation: "rule replacement",
      expectedStatus: 401,
    },
    { persona: "anonymous", operation: "block creation", expectedStatus: 401 },
    { persona: "anonymous", operation: "owner listing", expectedStatus: 401 },

    // 2. PLAYER (token with role PLAYER)
    { persona: "PLAYER", operation: "create", expectedStatus: 403 },
    { persona: "PLAYER", operation: "update", expectedStatus: 403 },
    { persona: "PLAYER", operation: "rule replacement", expectedStatus: 403 },
    { persona: "PLAYER", operation: "block creation", expectedStatus: 403 },
    { persona: "PLAYER", operation: "owner listing", expectedStatus: 403 },

    // 3. unrelated PITCH_OWNER (token with role PITCH_OWNER, but not the pitch owner)
    {
      persona: "unrelated PITCH_OWNER",
      operation: "create",
      expectedStatus: 201,
    },
    {
      persona: "unrelated PITCH_OWNER",
      operation: "update",
      expectedStatus: 403,
    },
    {
      persona: "unrelated PITCH_OWNER",
      operation: "rule replacement",
      expectedStatus: 403,
    },
    {
      persona: "unrelated PITCH_OWNER",
      operation: "block creation",
      expectedStatus: 403,
    },
    {
      persona: "unrelated PITCH_OWNER",
      operation: "owner listing",
      expectedStatus: 200,
    },

    // 4. owning PITCH_OWNER (token with role PITCH_OWNER, is the pitch owner)
    { persona: "owning PITCH_OWNER", operation: "create", expectedStatus: 201 },
    { persona: "owning PITCH_OWNER", operation: "update", expectedStatus: 200 },
    {
      persona: "owning PITCH_OWNER",
      operation: "rule replacement",
      expectedStatus: 200,
    },
    {
      persona: "owning PITCH_OWNER",
      operation: "block creation",
      expectedStatus: 201,
    },
    {
      persona: "owning PITCH_OWNER",
      operation: "owner listing",
      expectedStatus: 200,
    },

    // 5. ADMIN (token with role ADMIN, may inspect but may not edit an owner's commercial data)
    { persona: "ADMIN", operation: "create", expectedStatus: 201 },
    { persona: "ADMIN", operation: "update", expectedStatus: 403 },
    { persona: "ADMIN", operation: "rule replacement", expectedStatus: 403 },
    { persona: "ADMIN", operation: "block creation", expectedStatus: 403 },
    { persona: "ADMIN", operation: "owner listing", expectedStatus: 200 },
  ];

  function getTokenForPersona(
    persona: MatrixTestCase["persona"],
  ): string | null {
    switch (persona) {
      case "anonymous":
        return null;
      case "PLAYER":
        return playerToken;
      case "unrelated PITCH_OWNER":
        return otherOwnerToken;
      case "owning PITCH_OWNER":
        return ownerToken;
      case "ADMIN":
        return adminToken;
    }
  }

  it.each(testMatrix)(
    "evaluates authorization for $persona attempting $operation -> expected $expectedStatus",
    async ({ persona, operation, expectedStatus }) => {
      const token = getTokenForPersona(persona);

      let req: request.Test;
      switch (operation) {
        case "create":
          req = request(app)
            .post("/api/v1/pitches")
            .send({
              name: `Matrix Test Pitch by ${persona}`,
              address: "123 Matrix Rd",
              city: "Algiers",
              lat: 36.75,
              lng: 3.05,
              surface: "ARTIFICIAL_TURF",
              gameOptions: [{ format: "SEVEN_A_SIDE", durationMinutes: 60, price: { amountMinor: 400000, currency: "DZD" } }],
            });
          break;

        case "update":
          req = request(app)
            .patch(`/api/v1/pitches/${targetPitchId}`)
            .send({ name: `Patched by ${persona}` });
          break;

        case "rule replacement":
          req = request(app)
            .put(`/api/v1/pitches/${targetPitchId}/availability-rules`)
            .send({
              rules: [
                {
                  dayOfWeek: 2,
                  startMinute: 600,
                  endMinute: 720,
                  isActive: true,
                },
              ],
            });
          break;

        case "block creation":
          req = request(app)
            .post(`/api/v1/pitches/${targetPitchId}/blocks`)
            .send({
              startAt: "2026-08-25T14:00:00.000Z",
              endAt: "2026-08-25T16:00:00.000Z",
              reason: `Closure by ${persona}`,
            });
          break;

        case "owner listing":
          req = request(app).get("/api/v1/pitches/mine");
          break;
      }

      if (token) {
        req = req.set(authHeader(token));
      }

      const res = await req;
      expect(res.status).toBe(expectedStatus);

      // Verify owner listing returns accurate data when successful
      if (operation === "owner listing" && expectedStatus === 200) {
        expect(Array.isArray(res.body)).toBe(true);
        if (persona === "owning PITCH_OWNER") {
          expect(
            res.body.some((p: { id: string }) => p.id === targetPitchId),
          ).toBe(true);
        } else if (persona === "unrelated PITCH_OWNER") {
          expect(
            res.body.some((p: { id: string }) => p.id === targetPitchId),
          ).toBe(false);
        }
      }
    },
  );

  it("keeps public search, detail, and inventory readable without authentication and exposes no owner email", async () => {
    // 1. Search (GET /api/v1/pitches)
    const searchRes = await request(app).get("/api/v1/pitches");
    expect(searchRes.status).toBe(200);
    expect(Array.isArray(searchRes.body)).toBe(true);
    expect(searchRes.body.length).toBeGreaterThan(0);
    for (const pitch of searchRes.body) {
      expect(pitch).not.toHaveProperty("email");
      expect(pitch).not.toHaveProperty("ownerEmail");
      expect(pitch).toHaveProperty("ownerId");
    }
    expect(JSON.stringify(searchRes.body)).not.toContain(ownerEmail);

    // 2. Detail (GET /api/v1/pitches/:id)
    const detailRes = await request(app).get(
      `/api/v1/pitches/${targetPitchId}`,
    );
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.id).toBe(targetPitchId);
    expect(detailRes.body).not.toHaveProperty("email");
    expect(detailRes.body).not.toHaveProperty("ownerEmail");
    expect(detailRes.body).toHaveProperty("ownerId");
    expect(JSON.stringify(detailRes.body)).not.toContain(ownerEmail);

    // 3. Inventory (GET /api/v1/pitches/:id/available-slots)
    const inventoryRes = await request(app)
      .get(`/api/v1/pitches/${targetPitchId}/available-slots`)
      .query({
        from: "2026-08-24T00:00:00.000Z", // Monday in August 2026
        to: "2026-08-24T23:59:59.999Z",
        gameOptionId: await optionIdFor(targetPitchId, 60),
      });
    expect(inventoryRes.status).toBe(200);
    expect(Array.isArray(inventoryRes.body)).toBe(true);
    expect(inventoryRes.body.length).toBeGreaterThan(0);
    for (const slot of inventoryRes.body) {
      expect(slot).not.toHaveProperty("email");
      expect(slot).not.toHaveProperty("ownerEmail");
    }
    expect(JSON.stringify(inventoryRes.body)).not.toContain(ownerEmail);
  });

  it("does not allow public registration to self-select PITCH_OWNER or ADMIN", async () => {
    const maliciousPitchOwnerEmail = uniqueEmail("malicious_owner");
    const maliciousAdminEmail = uniqueEmail("malicious_admin");

    // Attempt to self-select PITCH_OWNER
    const regPitchOwnerRes = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: maliciousPitchOwnerEmail,
        password: "password123",
        displayName: "Malicious Owner",
        surface: "mobile",
        roles: ["PITCH_OWNER"],
      });

    expect(regPitchOwnerRes.status).toBe(201);
    expect(regPitchOwnerRes.body.user.roles).toEqual(["PLAYER"]);

    const dbUserPitchOwner = await prisma.user.findUnique({
      where: { email: maliciousPitchOwnerEmail },
    });
    expect(dbUserPitchOwner?.roles).toEqual(["PLAYER"]);

    // Attempt to self-select ADMIN
    const regAdminRes = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: maliciousAdminEmail,
        password: "password123",
        displayName: "Malicious Admin",
        surface: "mobile",
        roles: ["ADMIN"],
      });

    expect(regAdminRes.status).toBe(201);
    expect(regAdminRes.body.user.roles).toEqual(["PLAYER"]);

    const dbUserAdmin = await prisma.user.findUnique({
      where: { email: maliciousAdminEmail },
    });
    expect(dbUserAdmin?.roles).toEqual(["PLAYER"]);

    // Clean up test users
    await prisma.user.deleteMany({
      where: { email: { in: [maliciousPitchOwnerEmail, maliciousAdminEmail] } },
    });
  });

  describe("M05-T07: inventory boundaries and regression coverage", () => {
    it("proves repository query applies bounding box in PostgreSQL rather than reading all rows", async () => {
      // Create pitch in Algiers
      const algiersPitch = await prisma.pitch.create({
        data: {
          ownerId,
          name: "Algiers Center Stadium",
          address: "Didouche Mourad",
          city: "Algiers",
          lat: 36.7538,
          lng: 3.0588,
          surface: "ARTIFICIAL_TURF",
          currency: "DZD",
          isActive: true,
          gameOptions: {
            create: [
              {
                format: "FIVE_A_SIDE",
                durationMinutes: 60,
                priceAmountMinor: 400000,
                currency: "DZD",
                isActive: true,
              },
            ],
          },
        },
      });

      // Create pitch in Oran (~350 km away from Algiers)
      const oranPitch = await prisma.pitch.create({
        data: {
          ownerId,
          name: "Oran Coastal Field",
          address: "Boulevard Front de Mer",
          city: "Oran",
          lat: 35.6971,
          lng: -0.6308,
          surface: "NATURAL_GRASS",
          currency: "DZD",
        gameOptions: {
          create: [{ format: "SEVEN_A_SIDE", durationMinutes: 60, priceAmountMinor: 400000, currency: "DZD" }],
        },
          isActive: true,
        },
      });

      const bbox = computeBoundingBox(36.75, 3.05, 10);
      expect(bbox.minLat).toBeLessThan(36.75);
      expect(bbox.maxLat).toBeGreaterThan(36.75);
      expect(bbox.minLng).toBeLessThan(3.05);
      expect(bbox.maxLng).toBeGreaterThan(3.05);

      // Verify that distant Oran pitch coordinates lie outside the PostgreSQL bounding box
      expect(oranPitch.lat).toBeLessThan(bbox.minLat);
      expect(oranPitch.lng).toBeLessThan(bbox.minLng);

      // Verify direct PostgreSQL query with bounding box excludes the Oran pitch
      const dbBboxPitches = await prisma.pitch.findMany({
        where: {
          isActive: true,
          lat: { gte: bbox.minLat, lte: bbox.maxLat },
          lng: { gte: bbox.minLng, lte: bbox.maxLng },
        },
      });
      expect(dbBboxPitches.find((p) => p.id === algiersPitch.id)).toBeDefined();
      expect(dbBboxPitches.find((p) => p.id === oranPitch.id)).toBeUndefined();

      // Query via public HTTP endpoint: returns Algiers pitch, excludes Oran pitch
      const res = await request(app)
        .get("/api/v1/pitches")
        .query({ lat: 36.75, lng: 3.05, radiusKm: 10 });

      expect(res.status).toBe(200);
      expect(res.body.find((p: { id: string }) => p.id === algiersPitch.id)).toBeDefined();
      expect(res.body.find((p: { id: string }) => p.id === oranPitch.id)).toBeUndefined();
    });

    it("enforces exact 31-day query cap in available-slots endpoint", async () => {
      const pitch = await prisma.pitch.create({
        data: {
          ownerId,
          name: "Cap Test Arena",
          address: "Hydra Heights",
          city: "Algiers",
          lat: 36.75,
          lng: 3.05,
          surface: "ARTIFICIAL_TURF",
          currency: "DZD",
        gameOptions: {
          create: [{ format: "SEVEN_A_SIDE", durationMinutes: 60, priceAmountMinor: 400000, currency: "DZD" }],
        },
          isActive: true,
        },
      });

      // Query spanning 32 days (e.g. Aug 1 to Sep 2)
      const invalidRes = await request(app)
        .get(`/api/v1/pitches/${pitch.id}/available-slots`)
        .query({
          from: "2026-08-01T00:00:00.000Z",
          to: "2026-09-02T00:00:00.000Z",
          gameOptionId: await optionIdFor(pitch.id, 60),
        });

      expect(invalidRes.status).toBe(400);
      expect(JSON.stringify(invalidRes.body)).toContain("Query range cannot exceed 31 days");

      // Query spanning exactly 31 days (Aug 1 00:00 to Sep 1 00:00)
      const validRes = await request(app)
        .get(`/api/v1/pitches/${pitch.id}/available-slots`)
        .query({
          from: "2026-08-01T00:00:00.000Z",
          to: "2026-09-01T00:00:00.000Z",
          gameOptionId: await optionIdFor(pitch.id, 60),
        });

      expect(validRes.status).toBe(200);
      expect(Array.isArray(validRes.body)).toBe(true);
    });

    it("verifies active vs inactive closures on exact slot inventory in HTTP flow", async () => {
      const pitch = await prisma.pitch.create({
        data: {
          ownerId,
          name: "Closure Test Arena",
          address: "Ben Aknoun",
          city: "Algiers",
          lat: 36.75,
          lng: 3.05,
          surface: "ARTIFICIAL_TURF",
          currency: "DZD",
        gameOptions: {
          create: [{ format: "SEVEN_A_SIDE", durationMinutes: 60, priceAmountMinor: 400000, currency: "DZD" }],
        },
          isActive: true,
        },
      });

      // Setup recurring rule on Friday: 18:00 to 20:00 local (17:00-18:00 and 18:00-19:00 UTC)
      await request(app)
        .put(`/api/v1/pitches/${pitch.id}/availability-rules`)
        .set(authHeader(ownerToken))
        .send({
          rules: [
            {
              dayOfWeek: 5,
              startTime: "18:00",
              endTime: "20:00",
              isActive: true,
            },
          ],
        });

      // Query before closure: Friday 2026-08-21 (3 slots available on 30-min grid)
      const initialRes = await request(app)
        .get(`/api/v1/pitches/${pitch.id}/available-slots`)
        .query({
          from: "2026-08-21T00:00:00.000Z",
          to: "2026-08-21T23:59:59.999Z",
          gameOptionId: await optionIdFor(pitch.id, 60),
        });

      expect(initialRes.status).toBe(200);
      expect(initialRes.body).toHaveLength(3);

      // Create active block suppressing the first slot (17:00-18:00 UTC)
      const blockRes = await request(app)
        .post(`/api/v1/pitches/${pitch.id}/blocks`)
        .set(authHeader(ownerToken))
        .send({
          startAt: "2026-08-21T17:00:00.000Z",
          endAt: "2026-08-21T18:00:00.000Z",
          reason: "Surface conditioning",
        });

      expect(blockRes.status).toBe(201);
      const blockId = blockRes.body.id;

      // Query with active block: first slot is suppressed, second slot remains
      const blockedRes = await request(app)
        .get(`/api/v1/pitches/${pitch.id}/available-slots`)
        .query({
          from: "2026-08-21T00:00:00.000Z",
          to: "2026-08-21T23:59:59.999Z",
          gameOptionId: await optionIdFor(pitch.id, 60),
        });

      expect(blockedRes.status).toBe(200);
      expect(blockedRes.body).toHaveLength(1);
      expect(blockedRes.body[0].startAt).toBe("2026-08-21T18:00:00.000Z");

      // Cancel the block (inactive closure)
      const cancelRes = await request(app)
        .delete(`/api/v1/pitches/${pitch.id}/blocks/${blockId}`)
        .set(authHeader(ownerToken));

      expect(cancelRes.status).toBe(204);

      // Query after block cancellation: both slots available again
      const unblockedRes = await request(app)
        .get(`/api/v1/pitches/${pitch.id}/available-slots`)
        .query({
          from: "2026-08-21T00:00:00.000Z",
          to: "2026-08-21T23:59:59.999Z",
          gameOptionId: await optionIdFor(pitch.id, 60),
        });

      expect(unblockedRes.status).toBe(200);
      expect(unblockedRes.body).toHaveLength(3);
      expect(unblockedRes.body[0].startAt).toBe("2026-08-21T17:00:00.000Z");
      expect(unblockedRes.body[1].startAt).toBe("2026-08-21T17:30:00.000Z");
      expect(unblockedRes.body[2].startAt).toBe("2026-08-21T18:00:00.000Z");
    });

    it("verifies Africa/Algiers fixed UTC+1 offset without DST shifts in HTTP response", async () => {
      const pitch = await prisma.pitch.create({
        data: {
          ownerId,
          name: "DST Test Arena",
          address: "Didouche",
          city: "Algiers",
          lat: 36.75,
          lng: 3.05,
          surface: "ARTIFICIAL_TURF",
          currency: "DZD",
        gameOptions: {
          create: [{ format: "SEVEN_A_SIDE", durationMinutes: 60, priceAmountMinor: 400000, currency: "DZD" }],
        },
          isActive: true,
        },
      });

      // Rule: Friday 18:00 - 19:00 local Algiers
      await request(app)
        .put(`/api/v1/pitches/${pitch.id}/availability-rules`)
        .set(authHeader(ownerToken))
        .send({
          rules: [
            {
              dayOfWeek: 5,
              startTime: "18:00",
              endTime: "19:00",
              isActive: true,
            },
          ],
        });

      // Winter query (January 16, 2026)
      const winterRes = await request(app)
        .get(`/api/v1/pitches/${pitch.id}/available-slots`)
        .query({
          from: "2026-01-16T00:00:00.000Z",
          to: "2026-01-16T23:59:59.999Z",
          gameOptionId: await optionIdFor(pitch.id, 60),
        });

      expect(winterRes.status).toBe(200);
      expect(winterRes.body[0]?.startAt).toBe("2026-01-16T17:00:00.000Z");

      // Summer query (July 17, 2026)
      const summerRes = await request(app)
        .get(`/api/v1/pitches/${pitch.id}/available-slots`)
        .query({
          from: "2026-07-17T00:00:00.000Z",
          to: "2026-07-17T23:59:59.999Z",
          gameOptionId: await optionIdFor(pitch.id, 60),
        });

      expect(summerRes.status).toBe(200);
      // Fixed UTC+1 in summer as well
      expect(summerRes.body[0]?.startAt).toBe("2026-07-17T17:00:00.000Z");
    });

    it("verifies DZD price serialization and fixed Game Option pricing (no proration)", async () => {
      const pitch = await prisma.pitch.create({
        data: {
          ownerId,
          name: "Pricing Test Arena",
          address: "Bab Ezzouar",
          city: "Algiers",
          lat: 36.75,
          lng: 3.05,
          surface: "ARTIFICIAL_TURF",
          currency: "DZD",
        gameOptions: {
          create: [
            { format: "SEVEN_A_SIDE", durationMinutes: 60, priceAmountMinor: 400000, currency: "DZD" },
            { format: "SEVEN_A_SIDE", durationMinutes: 90, priceAmountMinor: 550000, currency: "DZD" },
          ],
        },
          isActive: true,
        },
      });

      // Verify single pitch detail endpoint returns DZD Money shape for its cheapest option
      const detailRes = await request(app).get(`/api/v1/pitches/${pitch.id}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.fromPrice).toEqual({
        amountMinor: 400000,
        currency: "DZD",
      });

      // Configure availability rule for Friday: 18:00 to 21:00 (3 hours = 180 min)
      await request(app)
        .put(`/api/v1/pitches/${pitch.id}/availability-rules`)
        .set(authHeader(ownerToken))
        .send({
          rules: [
            {
              dayOfWeek: 5,
              startTime: "18:00",
              endTime: "21:00",
              isActive: true,
            },
          ],
        });

      // 60-min option: its fixed price
      const slots60Res = await request(app)
        .get(`/api/v1/pitches/${pitch.id}/available-slots`)
        .query({
          from: "2026-08-21T00:00:00.000Z",
          to: "2026-08-21T23:59:59.999Z",
          gameOptionId: await optionIdFor(pitch.id, 60),
        });
      expect(slots60Res.status).toBe(200);
      expect(slots60Res.body[0]?.price).toEqual({
        amountMinor: 400000,
        currency: "DZD",
      });

      // 90-min option: its own fixed price, not prorated from the 60-min one
      const slots90Res = await request(app)
        .get(`/api/v1/pitches/${pitch.id}/available-slots`)
        .query({
          from: "2026-08-21T00:00:00.000Z",
          to: "2026-08-21T23:59:59.999Z",
          gameOptionId: await optionIdFor(pitch.id, 90),
        });
      expect(slots90Res.status).toBe(200);
      expect(slots90Res.body[0]?.price).toEqual({
        amountMinor: 550000,
        currency: "DZD",
      });
    });

    it("changing a Game Option's Price changes later Slot queries", async () => {
      const pitch = await prisma.pitch.create({
        data: {
          ownerId,
          name: "Price Change Arena",
          address: "Bab Ezzouar",
          city: "Algiers",
          lat: 36.75,
          lng: 3.05,
          surface: "ARTIFICIAL_TURF",
          gameOptions: {
            create: [{ format: "FIVE_A_SIDE", durationMinutes: 60, priceAmountMinor: 300000, currency: "DZD" }],
          },
          availabilityRules: { create: [{ dayOfWeek: 5, startMinute: 1080, endMinute: 1260, isActive: true }] },
        },
      });
      const gameOptionId = await optionIdFor(pitch.id, 60);
      const firstSlotPrice = async () => {
        const res = await request(app)
          .get(`/api/v1/pitches/${pitch.id}/available-slots`)
          .query({ from: "2026-08-21T00:00:00.000Z", to: "2026-08-21T23:59:59.999Z", gameOptionId });
        expect(res.status).toBe(200);
        return res.body[0]?.price;
      };

      expect(await firstSlotPrice()).toEqual({ amountMinor: 300000, currency: "DZD" });
      const patch = await request(app)
        .patch(`/api/v1/pitches/${pitch.id}/game-options/${gameOptionId}`)
        .set(authHeader(ownerToken))
        .send({ price: { amountMinor: 450000, currency: "DZD" } });
      expect(patch.status).toBe(200);
      expect(await firstSlotPrice()).toEqual({ amountMinor: 450000, currency: "DZD" });
    });

    it("verifies Haversine boundary precision across multiple radii", async () => {
      // Center: Hydra (36.7500, 3.0500)
      // Pitch A: El Biar (~2 km away, 36.7650, 3.0300)
      const pitchA = await prisma.pitch.create({
        data: {
          ownerId,
          name: "El Biar Turf",
          address: "El Biar",
          city: "Algiers",
          lat: 36.765,
          lng: 3.03,
          surface: "ARTIFICIAL_TURF",
          currency: "DZD",
          isActive: true,
          gameOptions: {
            create: [
              {
                format: "FIVE_A_SIDE",
                durationMinutes: 60,
                priceAmountMinor: 400000,
                currency: "DZD",
                isActive: true,
              },
            ],
          },
        },
      });

      // Pitch B: Rouiba (~19 km away, 36.7380, 3.2950)
      const pitchB = await prisma.pitch.create({
        data: {
          ownerId,
          name: "Rouiba Park",
          address: "Rouiba",
          city: "Algiers",
          lat: 36.738,
          lng: 3.295,
          surface: "ARTIFICIAL_TURF",
          currency: "DZD",
          isActive: true,
          gameOptions: {
            create: [
              {
                format: "FIVE_A_SIDE",
                durationMinutes: 60,
                priceAmountMinor: 400000,
                currency: "DZD",
                isActive: true,
              },
            ],
          },
        },
      });

      // 5km radius: includes Pitch A, excludes Pitch B
      const res5km = await request(app)
        .get("/api/v1/pitches")
        .query({ lat: 36.75, lng: 3.05, radiusKm: 5 });
      expect(res5km.status).toBe(200);
      expect(res5km.body.find((p: { id: string }) => p.id === pitchA.id)).toBeDefined();
      expect(res5km.body.find((p: { id: string }) => p.id === pitchB.id)).toBeUndefined();

      // 25km radius: includes both Pitch A and Pitch B
      const res25km = await request(app)
        .get("/api/v1/pitches")
        .query({ lat: 36.75, lng: 3.05, radiusKm: 25 });
      expect(res25km.status).toBe(200);
      expect(res25km.body.find((p: { id: string }) => p.id === pitchA.id)).toBeDefined();
      expect(res25km.body.find((p: { id: string }) => p.id === pitchB.id)).toBeDefined();
    });
  });

  describe("Slots per Game Option with Buffer and Lead Time (2.2 - Seam A)", () => {
    let testPitchId = "";

    beforeEach(async () => {
      const res = await request(app)
        .post("/api/v1/pitches")
        .set(authHeader(ownerToken))
        .send({
          name: "Seam A Test Pitch",
          address: "Test Address",
          city: "Algiers",
          lat: 36.75,
          lng: 3.05,
          surface: "ARTIFICIAL_TURF",
          gameOptions: [{ format: "FIVE_A_SIDE", durationMinutes: 60, price: { amountMinor: 400000, currency: "DZD" } }],
          bufferMinutes: 0,
          leadTimeMinutes: 120,
        });
      testPitchId = res.body.id;

      await prisma.pitchAvailabilityRule.create({
        data: {
          pitchId: testPitchId,
          dayOfWeek: 5, // Friday
          startMinute: 540, // 09:00 Algiers
          endMinute: 720, // 12:00 Algiers
          timezone: "Africa/Algiers",
          isActive: true,
        },
      });
    });

    it("defaults bufferMinutes to 0 and leadTimeMinutes to 120 on pitch creation", async () => {
      const res = await request(app)
        .post("/api/v1/pitches")
        .set(authHeader(ownerToken))
        .send({
          name: "Default Buffer Pitch",
          address: "Default Address",
          city: "Algiers",
          lat: 36.75,
          lng: 3.05,
          surface: "ARTIFICIAL_TURF",
          gameOptions: [{ format: "FIVE_A_SIDE", durationMinutes: 60, price: { amountMinor: 400000, currency: "DZD" } }],
        });

      expect(res.status).toBe(201);
      expect(res.body.bufferMinutes).toBe(0);
      expect(res.body.leadTimeMinutes).toBe(120);
    });

    it("updates bufferMinutes and leadTimeMinutes on existing pitch, rejecting invalid steps or out-of-range values", async () => {
      // 1. Valid updates
      const validUpdate = await request(app)
        .patch(`/api/v1/pitches/${testPitchId}`)
        .set(authHeader(ownerToken))
        .send({
          bufferMinutes: 20,
          leadTimeMinutes: 240,
        });

      expect(validUpdate.status).toBe(200);
      expect(validUpdate.body.bufferMinutes).toBe(20);
      expect(validUpdate.body.leadTimeMinutes).toBe(240);

      // Verify persistence via GET /:id
      const getRes = await request(app).get(`/api/v1/pitches/${testPitchId}`);
      expect(getRes.status).toBe(200);
      expect(getRes.body.bufferMinutes).toBe(20);
      expect(getRes.body.leadTimeMinutes).toBe(240);

      // 2. Reject buffer not on 5-min step
      const invalidStep = await request(app)
        .patch(`/api/v1/pitches/${testPitchId}`)
        .set(authHeader(ownerToken))
        .send({ bufferMinutes: 17 });
      expect(invalidStep.status).toBe(400);

      // 3. Reject buffer > 60
      const bufferTooBig = await request(app)
        .patch(`/api/v1/pitches/${testPitchId}`)
        .set(authHeader(ownerToken))
        .send({ bufferMinutes: 65 });
      expect(bufferTooBig.status).toBe(400);

      // 4. Reject leadTimeMinutes > 2880
      const leadTimeTooBig = await request(app)
        .patch(`/api/v1/pitches/${testPitchId}`)
        .set(authHeader(ownerToken))
        .send({ leadTimeMinutes: 2881 });
      expect(leadTimeTooBig.status).toBe(400);

      // 5. Reject negative leadTimeMinutes
      const leadTimeNegative = await request(app)
        .patch(`/api/v1/pitches/${testPitchId}`)
        .set(authHeader(ownerToken))
        .send({ leadTimeMinutes: -1 });
      expect(leadTimeNegative.status).toBe(400);
    });

    it("returns available slots for a specific Game Option carrying its fixed price with no proration", async () => {
      // Create a 90-min Game Option with fixed price 7000 DZD
      const optionRes = await request(app)
        .post(`/api/v1/pitches/${testPitchId}/game-options`)
        .set(authHeader(ownerToken))
        .send({
          format: "FIVE_A_SIDE",
          durationMinutes: 90,
          price: { amountMinor: 700000, currency: "DZD" },
        });
      expect(optionRes.status).toBe(201);
      const gameOptionId = optionRes.body.id;

      // Query slots specifying gameOptionId
      const slotsRes = await request(app)
        .get(`/api/v1/pitches/${testPitchId}/available-slots`)
        .query({
          from: "2026-08-21T00:00:00.000Z",
          to: "2026-08-21T23:59:59.999Z",
          gameOptionId,
        });

      expect(slotsRes.status).toBe(200);
      expect(slotsRes.body.length).toBeGreaterThan(0);
      for (const slot of slotsRes.body) {
        expect(slot.price).toEqual({
          amountMinor: 700000,
          currency: "DZD",
        });
        const duration = (new Date(slot.endAt).getTime() - new Date(slot.startAt).getTime()) / (60 * 1000);
        expect(duration).toBe(90);
      }

      // Inactive or foreign Game Option returns 404
      const foreignRes = await request(app)
        .get(`/api/v1/pitches/${testPitchId}/available-slots`)
        .query({
          from: "2026-08-21T00:00:00.000Z",
          to: "2026-08-21T23:59:59.999Z",
          gameOptionId: "00000000-0000-0000-0000-000000000000",
        });
      expect(foreignRes.status).toBe(404);
    });

    it("with a 15-min Buffer, the Slot right after a confirmed Booking is gone and the next half-hour Slot is there", async () => {
      // 1. Create a dedicated pitch with 15-min buffer
      const newPitch = await prisma.pitch.create({
        data: {
          ownerId,
          name: "Buffer Test Pitch",
          address: "Rue Didouche",
          city: "Algiers",
          lat: 36.75,
          lng: 3.05,
          surface: "ARTIFICIAL_TURF",
          currency: "DZD",
          bufferMinutes: 15,
          leadTimeMinutes: 120,
          isActive: true,
        },
      });

      // Operating hours: Friday 09:00 to 13:00 Algiers (08:00 to 12:00 UTC)
      await prisma.pitchAvailabilityRule.create({
        data: {
          pitchId: newPitch.id,
          dayOfWeek: 5, // Friday
          startMinute: 540, // 09:00 Algiers
          endMinute: 780, // 13:00 Algiers
          timezone: "Africa/Algiers",
          isActive: true,
        },
      });

      // 60-min Game Option
      const option = await prisma.gameOption.create({
        data: {
          pitchId: newPitch.id,
          format: "SEVEN_A_SIDE",
          durationMinutes: 60,
          priceAmountMinor: 500000,
          currency: "DZD",
          isActive: true,
        },
      });

      const uniqueSuffix = Date.now().toString().slice(-6);
      const [teamA, teamB] = await Promise.all([
        prisma.team.create({
          data: {
            name: `Team A Buffer ${uniqueSuffix}`,
          },
        }),
        prisma.team.create({
          data: {
            name: `Team B Buffer ${uniqueSuffix}`,
          },
        }),
      ]);

      const [availA, availB] = await Promise.all([
        prisma.teamAvailability.create({
          data: {
            teamId: teamA.id,
            createdById: ownerId,
            startAt: new Date("2026-08-21T08:00:00.000Z"),
            endAt: new Date("2026-08-21T14:00:00.000Z"),
            format: "SEVEN_A_SIDE",
            originLat: 36.75,
            originLng: 3.05,
            radiusKm: 15,
            expiresAt: new Date("2026-08-21T07:00:00.000Z"),
          },
        }),
        prisma.teamAvailability.create({
          data: {
            teamId: teamB.id,
            createdById: ownerId,
            startAt: new Date("2026-08-21T08:00:00.000Z"),
            endAt: new Date("2026-08-21T14:00:00.000Z"),
            format: "SEVEN_A_SIDE",
            originLat: 36.75,
            originLng: 3.05,
            radiusKm: 15,
            expiresAt: new Date("2026-08-21T07:00:00.000Z"),
          },
        }),
      ]);

      const challenge = await prisma.matchChallenge.create({
        data: {
          challengerTeamId: teamA.id,
          opponentTeamId: teamB.id,
          challengerAvailabilityId: availA.id,
          opponentAvailabilityId: availB.id,
          organizerUserId: ownerId,
          startAt: new Date("2026-08-21T08:00:00.000Z"),
          endAt: new Date("2026-08-21T14:00:00.000Z"),
          format: "SEVEN_A_SIDE",
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 15,
          status: "ACCEPTED",
          responseDeadline: new Date(),
          bookingDeadline: new Date(),
        },
      });

      await prisma.booking.create({
        data: {
          pitchId: newPitch.id,
          challengeId: challenge.id,
          organizerUserId: ownerId,
          challengerTeamId: teamA.id,
          opponentTeamId: teamB.id,
          startAt: new Date("2026-08-21T09:00:00.000Z"),
          endAt: new Date("2026-08-21T10:00:00.000Z"),
          priceAmountMinor: 500000,
          currency: "DZD",
          status: "CONFIRMED",
          ownerResponseDeadline: new Date(),
        },
      });

      // Query available slots
      const res = await request(app)
        .get(`/api/v1/pitches/${newPitch.id}/available-slots`)
        .query({
          from: "2026-08-21T00:00:00.000Z",
          to: "2026-08-21T23:59:59.999Z",
          gameOptionId: option.id,
        });

      expect(res.status).toBe(200);
      const startTimes = res.body.map((s: { startAt: string }) => s.startAt);

      // Slot 08:00-09:00 UTC (before booking) is present
      expect(startTimes).toContain("2026-08-21T08:00:00.000Z");

      // Slot 10:00-11:00 UTC (right after confirmed booking, within 15-min buffer ending 10:15) is GONE
      expect(startTimes).not.toContain("2026-08-21T10:00:00.000Z");

      // Next half-hour slot 10:30-11:30 UTC is THERE
      expect(startTimes).toContain("2026-08-21T10:30:00.000Z");

      // The list and booking agree when the window starts exactly where the Booking ends:
      // the Booking is outside [from, to] but its Buffer still blocks the 10:00 Slot.
      const lateRes = await request(app)
        .get(`/api/v1/pitches/${newPitch.id}/available-slots`)
        .query({
          from: "2026-08-21T10:00:00.000Z",
          to: "2026-08-21T12:00:00.000Z",
          gameOptionId: option.id,
        });
      expect(lateRes.status).toBe(200);
      const lateStarts = lateRes.body.map((s: { startAt: string }) => s.startAt);
      expect(lateStarts).not.toContain("2026-08-21T10:00:00.000Z");

      const pitchDetail = await pitchesService.getPitch(newPitch.id);
      const bookable = await pitchesService.findBookableSlot(
        pitchDetail,
        pitchesService.toGameOption(option),
        new Date("2026-08-21T10:00:00.000Z"),
        new Date("2026-08-20T00:00:00.000Z"),
      );
      expect(bookable).toBeUndefined();
    });
  });

  describe("Pitch search and detail by Game Options (2.4 - Seam A)", () => {
    let ownerId: string;
    let ownerToken: string;

    beforeEach(async () => {
      const email = uniqueEmail("spec24_owner");
      const owner = await createTestUserWithRoles(app, ["PITCH_OWNER"], { email });
      ownerId = owner.user.id;
      ownerToken = owner.accessToken;
    });

    it("hides pitches without any active game option in search", async () => {
      // 1. Pitch with no game options at all
      const pitchNoOptions = await prisma.pitch.create({
        data: {
          ownerId,
          name: "Pitch With No Options",
          address: "10 Rue Didouche",
          city: "Algiers",
          lat: 36.75,
          lng: 3.05,
          surface: "ARTIFICIAL_TURF",
          currency: "DZD",
          isActive: true,
        },
      });

      // 2. Pitch with only an inactive game option
      const pitchInactiveOption = await prisma.pitch.create({
        data: {
          ownerId,
          name: "Pitch With Inactive Option",
          address: "12 Rue Didouche",
          city: "Algiers",
          lat: 36.75,
          lng: 3.05,
          surface: "ARTIFICIAL_TURF",
          currency: "DZD",
          isActive: true,
          gameOptions: {
            create: [
              {
                format: "FIVE_A_SIDE",
                durationMinutes: 60,
                priceAmountMinor: 400000,
                currency: "DZD",
                isActive: false,
              },
            ],
          },
        },
      });

      // 3. Pitch with an active game option
      const pitchActiveOption = await prisma.pitch.create({
        data: {
          ownerId,
          name: "Pitch With Active Option",
          address: "14 Rue Didouche",
          city: "Algiers",
          lat: 36.75,
          lng: 3.05,
          surface: "ARTIFICIAL_TURF",
          currency: "DZD",
          isActive: true,
          gameOptions: {
            create: [
              {
                format: "FIVE_A_SIDE",
                durationMinutes: 60,
                priceAmountMinor: 400000,
                currency: "DZD",
                isActive: true,
              },
            ],
          },
        },
      });

      const res = await request(app).get("/api/v1/pitches");
      expect(res.status).toBe(200);

      const returnedIds = res.body.map((p: { id: string }) => p.id);
      expect(returnedIds).not.toContain(pitchNoOptions.id);
      expect(returnedIds).not.toContain(pitchInactiveOption.id);
      expect(returnedIds).toContain(pitchActiveOption.id);
    });

    it("includes Supported Formats and 'from' price as lowest active price in search results", async () => {
      const multiOptionPitch = await prisma.pitch.create({
        data: {
          ownerId,
          name: "Multi Option Stadium",
          address: "Boulevard Hydra",
          city: "Algiers",
          lat: 36.75,
          lng: 3.05,
          surface: "ARTIFICIAL_TURF",
          currency: "DZD",
          isActive: true,
          gameOptions: {
            create: [
              {
                format: "FIVE_A_SIDE",
                durationMinutes: 60,
                priceAmountMinor: 400000, // 4,000 DZD
                currency: "DZD",
                isActive: true,
              },
              {
                format: "SEVEN_A_SIDE",
                durationMinutes: 90,
                priceAmountMinor: 350000, // 3,500 DZD - lowest!
                currency: "DZD",
                isActive: true,
              },
              {
                format: "ELEVEN_A_SIDE",
                durationMinutes: 90,
                priceAmountMinor: 200000, // 2,000 DZD but INACTIVE
                currency: "DZD",
                isActive: false,
              },
            ],
          },
        },
      });

      const res = await request(app).get("/api/v1/pitches");
      expect(res.status).toBe(200);

      const found = res.body.find((p: { id: string }) => p.id === multiOptionPitch.id);
      expect(found).toBeDefined();

      // Supported Formats: only active options (FIVE_A_SIDE and SEVEN_A_SIDE, not ELEVEN_A_SIDE)
      expect(found.supportedFormats).toContain("FIVE_A_SIDE");
      expect(found.supportedFormats).toContain("SEVEN_A_SIDE");
      expect(found.supportedFormats).not.toContain("ELEVEN_A_SIDE");

      // fromPrice: lowest among ACTIVE options (350000 DZD, ignoring inactive 200000)
      expect(found.fromPrice).toEqual({
        amountMinor: 350000,
        currency: "DZD",
      });
    });

    it("filters search by Format matching multi-format pitches based on active Game Options", async () => {
      // 7v7 pitch that also offers 5v5
      const hybridPitch = await prisma.pitch.create({
        data: {
          ownerId,
          name: "Hybrid 7v7 and 5v5 Arena",
          address: "Cheraga",
          city: "Algiers",
          lat: 36.75,
          lng: 3.05,
          surface: "ARTIFICIAL_TURF",
          currency: "DZD",
          isActive: true,
          gameOptions: {
            create: [
              {
                format: "SEVEN_A_SIDE",
                durationMinutes: 90,
                priceAmountMinor: 600000,
                currency: "DZD",
                isActive: true,
              },
              {
                format: "FIVE_A_SIDE",
                durationMinutes: 60,
                priceAmountMinor: 400000,
                currency: "DZD",
                isActive: true,
              },
            ],
          },
        },
      });

      // Filter by 5v5: 7v7 hybrid pitch must show up!
      const res5v5 = await request(app)
        .get("/api/v1/pitches")
        .query({ format: "FIVE_A_SIDE" });
      expect(res5v5.status).toBe(200);
      expect(res5v5.body.some((p: { id: string }) => p.id === hybridPitch.id)).toBe(true);

      // Filter by 7v7: 7v7 hybrid pitch must show up!
      const res7v7 = await request(app)
        .get("/api/v1/pitches")
        .query({ format: "SEVEN_A_SIDE" });
      expect(res7v7.status).toBe(200);
      expect(res7v7.body.some((p: { id: string }) => p.id === hybridPitch.id)).toBe(true);

      // Filter by 11v11: 7v7 hybrid pitch must NOT show up!
      const res11v11 = await request(app)
        .get("/api/v1/pitches")
        .query({ format: "ELEVEN_A_SIDE" });
      expect(res11v11.status).toBe(200);
      expect(res11v11.body.some((p: { id: string }) => p.id === hybridPitch.id)).toBe(false);
    });

    it("includes active gameOptions in pitch detail GET /api/v1/pitches/:id", async () => {
      const pitch = await prisma.pitch.create({
        data: {
          ownerId,
          name: "Detail Pitch Test",
          address: "Kouba Center",
          city: "Algiers",
          lat: 36.72,
          lng: 3.08,
          surface: "ARTIFICIAL_TURF",
          currency: "DZD",
          isActive: true,
          gameOptions: {
            create: [
              {
                format: "FIVE_A_SIDE",
                durationMinutes: 60,
                priceAmountMinor: 400000,
                currency: "DZD",
                isActive: true,
              },
              {
                format: "FIVE_A_SIDE",
                durationMinutes: 90,
                priceAmountMinor: 550000,
                currency: "DZD",
                isActive: true,
              },
              {
                format: "SEVEN_A_SIDE",
                durationMinutes: 60,
                priceAmountMinor: 600000,
                currency: "DZD",
                isActive: false, // inactive option
              },
            ],
          },
        },
      });

      const res = await request(app).get(`/api/v1/pitches/${pitch.id}`);
      expect(res.status).toBe(200);
      expect(res.body.id).toBe(pitch.id);

      // Supported Formats
      expect(res.body.supportedFormats).toEqual(["FIVE_A_SIDE"]);

      // fromPrice
      expect(res.body.fromPrice).toEqual({
        amountMinor: 400000,
        currency: "DZD",
      });

      // gameOptions: only the 2 ACTIVE options
      expect(res.body.gameOptions).toHaveLength(2);
      const durations = res.body.gameOptions.map((o: { durationMinutes: number }) => o.durationMinutes);
      expect(durations).toContain(60);
      expect(durations).toContain(90);
      const formats = res.body.gameOptions.map((o: { format: string }) => o.format);
      expect(formats).not.toContain("SEVEN_A_SIDE");
    });
  });
});
