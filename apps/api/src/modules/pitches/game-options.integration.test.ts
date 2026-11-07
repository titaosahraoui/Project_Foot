import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { prisma } from "../../lib/prisma";
import {
  authHeader,
  createTestUserWithRoles,
  disconnectTestDependencies,
  registerTestUser,
  uniqueEmail,
} from "../../test/integration-helpers";

const app = createApp();
const password = "password123";
const ownerEmail = uniqueEmail("game_option_owner");
const otherOwnerEmail = uniqueEmail("game_option_other_owner");
const playerEmail = uniqueEmail("game_option_player");
const adminEmail = uniqueEmail("game_option_admin");

let ownerToken = "";
let otherOwnerToken = "";
let playerToken = "";
let adminToken = "";
let ownerId = "";
let otherOwnerId = "";

const fiveAsideHour = { format: "FIVE_A_SIDE", durationMinutes: 60, price: { amountMinor: 400000, currency: "DZD" } };

beforeAll(async () => {
  const ownerRes = await createTestUserWithRoles(app, ["PITCH_OWNER"], { email: ownerEmail, password, displayName: "Owner" });
  ownerToken = ownerRes.accessToken;
  ownerId = ownerRes.user.id;

  const otherOwnerRes = await createTestUserWithRoles(app, ["PITCH_OWNER"], { email: otherOwnerEmail, password, displayName: "Other" });
  otherOwnerToken = otherOwnerRes.accessToken;
  otherOwnerId = otherOwnerRes.user.id;

  playerToken = (
    await registerTestUser(app, { email: playerEmail, password, displayName: "Player" })
  ).accessToken;
  adminToken = (
    await createTestUserWithRoles(app, ["ADMIN"], { email: adminEmail, password, displayName: "Admin" })
  ).accessToken;
});

beforeEach(async () => {
  await prisma.gameOption.deleteMany({
    where: { pitch: { ownerId: { in: [ownerId, otherOwnerId] } } },
  });
  await prisma.pitch.deleteMany({
    where: { ownerId: { in: [ownerId, otherOwnerId] } },
  });
});

afterAll(async () => {
  await prisma.gameOption.deleteMany({
    where: { pitch: { ownerId: { in: [ownerId, otherOwnerId] } } },
  });
  await prisma.pitch.deleteMany({
    where: { ownerId: { in: [ownerId, otherOwnerId] } },
  });
  await prisma.user.deleteMany({
    where: { email: { in: [ownerEmail, otherOwnerEmail, playerEmail, adminEmail] } },
  });
  await disconnectTestDependencies();
});

async function createPitch(token: string): Promise<string> {
  const res = await request(app)
    .post("/api/v1/pitches")
    .set(authHeader(token))
    .send({
      name: "Game Option Pitch",
      address: "1 Test Street",
      city: "Algiers",
      lat: 36.75,
      lng: 3.05,
      surface: "ARTIFICIAL_TURF",
      // The required first option is one no test below reuses.
      gameOptions: [{ format: "ELEVEN_A_SIDE", durationMinutes: 180, price: { amountMinor: 900000, currency: "DZD" } }],
    });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

function optionsUrl(pitchId: string, optionId?: string): string {
  return `/api/v1/pitches/${pitchId}/game-options${optionId ? `/${optionId}` : ""}`;
}

describe("Game Options lifecycle (integration - 2.1)", () => {
  it("lets the owner create and list options with DZD prices", async () => {
    const pitchId = await createPitch(ownerToken);

    const created = await request(app)
      .post(optionsUrl(pitchId))
      .set(authHeader(ownerToken))
      .send(fiveAsideHour);
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      pitchId,
      format: "FIVE_A_SIDE",
      durationMinutes: 60,
      price: { amountMinor: 400000, currency: "DZD" },
      isActive: true,
    });

    const listed = await request(app).get(optionsUrl(pitchId)).set(authHeader(ownerToken));
    expect(listed.status).toBe(200);
    const ids = listed.body.map((o: { id: string }) => o.id);
    expect(ids).toHaveLength(2); // the first option given at creation, then this one
    expect(ids).toContain(created.body.id);
  });

  it("allows the same Format at another Duration, and another Format at the same Duration", async () => {
    const pitchId = await createPitch(ownerToken);
    const url = optionsUrl(pitchId);

    expect((await request(app).post(url).set(authHeader(ownerToken)).send(fiveAsideHour)).status).toBe(201);
    expect(
      (await request(app).post(url).set(authHeader(ownerToken)).send({ ...fiveAsideHour, durationMinutes: 90 })).status,
    ).toBe(201);
    expect(
      (await request(app).post(url).set(authHeader(ownerToken)).send({ ...fiveAsideHour, format: "SEVEN_A_SIDE" }))
        .status,
    ).toBe(201);
  });

  it("refuses a second active option with the same Format and Duration (409)", async () => {
    const pitchId = await createPitch(ownerToken);
    const url = optionsUrl(pitchId);
    await request(app).post(url).set(authHeader(ownerToken)).send(fiveAsideHour);

    const duplicate = await request(app)
      .post(url)
      .set(authHeader(ownerToken))
      .send({ ...fiveAsideHour, price: { amountMinor: 500000, currency: "DZD" } });
    expect(duplicate.status).toBe(409);
  });

  it("changes only the price and active flag; Format and Duration are rejected", async () => {
    const pitchId = await createPitch(ownerToken);
    const created = await request(app).post(optionsUrl(pitchId)).set(authHeader(ownerToken)).send(fiveAsideHour);
    const optionId = created.body.id as string;

    const priced = await request(app)
      .patch(optionsUrl(pitchId, optionId))
      .set(authHeader(ownerToken))
      .send({ price: { amountMinor: 450000, currency: "DZD" } });
    expect(priced.status).toBe(200);
    expect(priced.body.price.amountMinor).toBe(450000);
    expect(priced.body).toMatchObject({ format: "FIVE_A_SIDE", durationMinutes: 60 });

    for (const forbidden of [{ format: "SEVEN_A_SIDE", isActive: true }, { durationMinutes: 90, isActive: true }]) {
      const res = await request(app).patch(optionsUrl(pitchId, optionId)).set(authHeader(ownerToken)).send(forbidden);
      expect(res.status).toBe(400);
    }
    const emptyPatch = await request(app).patch(optionsUrl(pitchId, optionId)).set(authHeader(ownerToken)).send({});
    expect(emptyPatch.status).toBe(400);
  });

  it("deactivates and reactivates an option without deleting it, and blocks a clashing reactivation", async () => {
    const pitchId = await createPitch(ownerToken);
    const url = optionsUrl(pitchId);
    const first = await request(app).post(url).set(authHeader(ownerToken)).send(fiveAsideHour);
    const firstId = first.body.id as string;

    const deactivated = await request(app)
      .patch(optionsUrl(pitchId, firstId))
      .set(authHeader(ownerToken))
      .send({ isActive: false });
    expect(deactivated.status).toBe(200);
    expect(deactivated.body.isActive).toBe(false);

    // The same Format and Duration can be offered again once the old option is inactive.
    const replacement = await request(app).post(url).set(authHeader(ownerToken)).send(fiveAsideHour);
    expect(replacement.status).toBe(201);

    // Reactivating the old one would create a second active option for the same Format and Duration.
    const clash = await request(app)
      .patch(optionsUrl(pitchId, firstId))
      .set(authHeader(ownerToken))
      .send({ isActive: true });
    expect(clash.status).toBe(409);

    // Once the replacement is off, the original can come back.
    await request(app)
      .patch(optionsUrl(pitchId, replacement.body.id))
      .set(authHeader(ownerToken))
      .send({ isActive: false });
    const reactivated = await request(app)
      .patch(optionsUrl(pitchId, firstId))
      .set(authHeader(ownerToken))
      .send({ isActive: true });
    expect(reactivated.status).toBe(200);
    expect(reactivated.body.isActive).toBe(true);

    // History is kept: both rows still exist.
    expect(await prisma.gameOption.count({ where: { pitchId } })).toBe(3); // first at creation, plus these two
  });

  it("never hard-deletes an option", async () => {
    const pitchId = await createPitch(ownerToken);
    const created = await request(app).post(optionsUrl(pitchId)).set(authHeader(ownerToken)).send(fiveAsideHour);

    const res = await request(app).delete(optionsUrl(pitchId, created.body.id)).set(authHeader(ownerToken));
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await prisma.gameOption.findUnique({ where: { id: created.body.id } })).not.toBeNull();
  });

  it("validates Duration (30-minute steps, 30 to 180) and Format on create", async () => {
    const pitchId = await createPitch(ownerToken);
    const url = optionsUrl(pitchId);

    for (const durationMinutes of [0, 15, 45, 210]) {
      const res = await request(app)
        .post(url)
        .set(authHeader(ownerToken))
        .send({ ...fiveAsideHour, durationMinutes });
      expect(res.status, `duration ${durationMinutes}`).toBe(400);
    }
    const badFormat = await request(app)
      .post(url)
      .set(authHeader(ownerToken))
      .send({ ...fiveAsideHour, format: "NINE_A_SIDE" });
    expect(badFormat.status).toBe(400);
  });
});

describe("Game Options permissions (integration - 2.1)", () => {
  it("requires authentication", async () => {
    const pitchId = await createPitch(ownerToken);
    expect((await request(app).get(optionsUrl(pitchId))).status).toBe(401);
    expect((await request(app).post(optionsUrl(pitchId)).send(fiveAsideHour)).status).toBe(401);
  });

  it("refuses players and admins, who are not Pitch Owners", async () => {
    const pitchId = await createPitch(ownerToken);
    const created = await request(app).post(optionsUrl(pitchId)).set(authHeader(ownerToken)).send(fiveAsideHour);

    for (const token of [playerToken, adminToken]) {
      expect((await request(app).get(optionsUrl(pitchId)).set(authHeader(token))).status).toBe(403);
      expect((await request(app).post(optionsUrl(pitchId)).set(authHeader(token)).send(fiveAsideHour)).status).toBe(
        403,
      );
      expect(
        (
          await request(app)
            .patch(optionsUrl(pitchId, created.body.id))
            .set(authHeader(token))
            .send({ isActive: false })
        ).status,
      ).toBe(403);
    }
  });

  it("refuses another Pitch Owner's pitch", async () => {
    const pitchId = await createPitch(ownerToken);
    const created = await request(app).post(optionsUrl(pitchId)).set(authHeader(ownerToken)).send(fiveAsideHour);

    expect((await request(app).get(optionsUrl(pitchId)).set(authHeader(otherOwnerToken))).status).toBe(403);
    expect(
      (await request(app).post(optionsUrl(pitchId)).set(authHeader(otherOwnerToken)).send(fiveAsideHour)).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .patch(optionsUrl(pitchId, created.body.id))
          .set(authHeader(otherOwnerToken))
          .send({ isActive: false })
      ).status,
    ).toBe(403);
  });

  it("returns 404 for an unknown pitch, and for an option that belongs to another pitch", async () => {
    const pitchId = await createPitch(ownerToken);
    const otherPitchId = await createPitch(ownerToken);
    const created = await request(app).post(optionsUrl(otherPitchId)).set(authHeader(ownerToken)).send(fiveAsideHour);

    expect((await request(app).get(optionsUrl(randomUUID())).set(authHeader(ownerToken))).status).toBe(404);
    expect(
      (
        await request(app)
          .patch(optionsUrl(pitchId, created.body.id))
          .set(authHeader(ownerToken))
          .send({ isActive: false })
      ).status,
    ).toBe(404);
  });
});
