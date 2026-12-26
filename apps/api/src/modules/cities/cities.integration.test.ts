import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { env } from "../../config/env";
import { prisma } from "../../lib/prisma";
import { authHeader, disconnectTestDependencies, registerTestUser } from "../../test/integration-helpers";

const app = createApp();
const openCities = env.OPEN_CITIES;
let userId = "";
let token = "";
const teamIds: string[] = [];

beforeAll(async () => {
  const player = await registerTestUser(app);
  userId = player.user.id;
  token = player.accessToken;
});

afterEach(() => {
  env.OPEN_CITIES = openCities;
});

afterAll(async () => {
  await prisma.team.deleteMany({ where: { id: { in: teamIds } } });
  await prisma.user.deleteMany({ where: { id: userId } });
  await disconnectTestDependencies();
});

async function createTeam(body: object) {
  const response = await request(app).post("/api/v1/teams").set(authHeader(token)).send(body);
  if (response.body.id) teamIds.push(response.body.id);
  return response;
}

describe("open cities (integration)", () => {
  it("tells a signed-in Player which cities are open", async () => {
    const pilot = await request(app).get("/api/v1/cities").set(authHeader(token));
    expect(pilot.status).toBe(200);
    expect(pilot.body).toEqual({ openCities: ["ALGIERS"] });

    env.OPEN_CITIES = ["ALGIERS", "ORAN"];
    const later = await request(app).get("/api/v1/cities").set(authHeader(token));
    expect(later.body).toEqual({ openCities: ["ALGIERS", "ORAN"] });
  });

  it("needs a session", async () => {
    expect((await request(app).get("/api/v1/cities")).status).toBe(401);
  });
});

describe("a Team's home city (integration)", () => {
  it("is the one it was created with", async () => {
    env.OPEN_CITIES = ["ALGIERS", "ORAN"];
    const created = await createTeam({ name: "Oran Stars", city: "ORAN" });
    expect(created.status).toBe(201);
    expect(created.body.city).toBe("ORAN");

    const read = await request(app).get(`/api/v1/teams/${created.body.id}`).set(authHeader(token));
    expect(read.body.city).toBe("ORAN");
  });

  it("is Algiers when the app sends none", async () => {
    const created = await createTeam({ name: "Old App FC" });
    expect(created.status).toBe(201);
    expect(created.body.city).toBe("ALGIERS");
  });

  it("can't be one that isn't open", async () => {
    const refused = await createTeam({ name: "Blida Stars", city: "BLIDA" });
    expect(refused.status).toBe(422);
    expect(refused.body.message).toBe("Blida isn't open yet.");
    expect(await prisma.team.count({ where: { name: "Blida Stars" } })).toBe(0);
  });
});
