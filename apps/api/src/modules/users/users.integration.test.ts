import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { env } from "../../config/env";
import { prisma } from "../../lib/prisma";
import {
  authHeader,
  disconnectTestDependencies,
  registerTestUser,
} from "../../test/integration-helpers";

const app = createApp();
let userId = "";
let accessToken = "";

beforeAll(async () => {
  const registered = await registerTestUser(app, {
    displayName: "Profile Player",
  });
  userId = registered.user.id;
  accessToken = registered.accessToken;
});

const openCities = env.OPEN_CITIES;
afterEach(() => {
  env.OPEN_CITIES = openCities;
});

afterAll(async () => {
  if (userId) await prisma.user.deleteMany({ where: { id: userId } });
  await disconnectTestDependencies();
});

describe("player profile API (integration)", () => {
  it.each(["get", "patch"] as const)(
    "rejects unauthenticated %s access",
    async (method) => {
      const response = await request(app)[method]("/api/v1/users/me").send({});

      expect(response.status).toBe(401);
      expect(response.body.code).toBe("UNAUTHENTICATED");
    },
  );

  const patchMe = (body: object) =>
    request(app).patch("/api/v1/users/me").set(authHeader(accessToken)).send(body);

  it("starts a Player with no cities, then saves and returns the ones they choose, in order", async () => {
    env.OPEN_CITIES = ["ALGIERS", "ORAN"];
    const before = await request(app).get("/api/v1/users/me").set(authHeader(accessToken));
    expect(before.body.cities).toEqual([]);

    const saved = await patchMe({ cities: ["ORAN", "ALGIERS"] });
    expect(saved.status).toBe(200);
    expect(saved.body.cities).toEqual(["ORAN", "ALGIERS"]);

    // Today's app edits the profile without sending cities.
    const edited = await patchMe({ bio: "Left foot." });
    expect(edited.status).toBe(200);
    expect(edited.body.cities).toEqual(["ORAN", "ALGIERS"]);
  });

  it("refuses a city that isn't open and saves nothing", async () => {
    await patchMe({ cities: ["ALGIERS"], bio: "Before" });

    const refused = await patchMe({ cities: ["ALGIERS", "ORAN"], bio: "After" });

    expect(refused.status).toBe(422);
    expect(refused.body.message).toBe("Oran isn't open yet.");
    const profile = await request(app).get("/api/v1/users/me").set(authHeader(accessToken));
    expect(profile.body).toMatchObject({ cities: ["ALGIERS"], bio: "Before" });
  });

  it("returns a safe canonical profile", async () => {
    const response = await request(app)
      .get("/api/v1/users/me")
      .set(authHeader(accessToken));

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      id: userId,
      displayName: "Profile Player",
      position: null,
      lat: null,
      lng: null,
    });
    expect(response.body).not.toHaveProperty("passwordHash");
    expect(response.body).not.toHaveProperty("refreshSessions");
  });

  it("updates canonical profile fields, trims displayName and rounds the position it saves", async () => {
    const response = await request(app)
      .patch("/api/v1/users/me")
      .set(authHeader(accessToken))
      .send({
        displayName: "  Amina Keeper  ",
        position: "GK",
        skillLevel: "ADVANCED",
        bio: "Available for evening matches.",
        avatarUrl: "https://example.com/amina.png",
        lat: 36.7538,
        lng: 3.0588,
      });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      displayName: "Amina Keeper",
      position: "GK",
      skillLevel: "ADVANCED",
      bio: "Available for evening matches.",
      avatarUrl: "https://example.com/amina.png",
      lat: 36.75,
      lng: 3.06,
    });
    const row = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect([row.lat, row.lng]).toEqual([36.75, 3.06]);
  });

  it("clears nullable profile fields explicitly", async () => {
    const response = await request(app)
      .patch("/api/v1/users/me")
      .set(authHeader(accessToken))
      .send({
        position: null,
        skillLevel: null,
        bio: null,
        avatarUrl: null,
        lat: null,
        lng: null,
      });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      position: null,
      skillLevel: null,
      bio: null,
      avatarUrl: null,
      lat: null,
      lng: null,
    });
  });

  it("rejects a non-canonical position", async () => {
    const response = await request(app)
      .patch("/api/v1/users/me")
      .set(authHeader(accessToken))
      .send({ position: "ST" });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VALIDATION_ERROR");
  });

  it("rejects a partial coordinate update", async () => {
    const response = await request(app)
      .patch("/api/v1/users/me")
      .set(authHeader(accessToken))
      .send({ lat: 36.75 });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VALIDATION_ERROR");
  });

  it("rejects non-canonical positions at the database boundary", async () => {
    await expect(
      prisma.$executeRaw`UPDATE "users" SET "position" = 'ST' WHERE "id" = ${userId}`,
    ).rejects.toThrow();
  });
});
