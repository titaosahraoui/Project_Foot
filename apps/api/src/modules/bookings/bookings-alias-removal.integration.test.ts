import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { prisma } from "../../lib/prisma";
import {
  authHeader,
  disconnectTestDependencies,
  registerTestUser,
} from "../../test/integration-helpers";

const app = createApp();

describe("bookings route alias removal (integration)", () => {
  let playerToken = "";
  let playerEmail = "";

  beforeAll(async () => {
    const player = await registerTestUser(app);
    playerToken = player.accessToken;
    playerEmail = player.user.email;
  });

  afterAll(async () => {
    if (playerEmail) {
      await prisma.user.deleteMany({ where: { email: playerEmail } });
    }
    await disconnectTestDependencies();
  });

  const removedAliases = [
    ["GET", "/api/v1/bookings/action-queues"],
    ["GET", "/api/v1/bookings/outcomes/00000000-0000-4000-8000-000000000000"],
    ["POST", "/api/v1/bookings/outcomes/00000000-0000-4000-8000-000000000000/accept"],
    ["POST", "/api/v1/bookings/outcomes/00000000-0000-4000-8000-000000000000/dispute"],
  ] as const;

  it.each(removedAliases)("%s %s returns 404", async (method, path) => {
    const req = method === "GET" ? request(app).get(path) : request(app).post(path).send({});
    const res = await req.set(authHeader(playerToken));

    expect(res.status).toBe(404);
  });

  it("canonical action-queue path remains routed", async () => {
    const res = await request(app)
      .get("/api/v1/bookings/action-queue")
      .set(authHeader(playerToken));

    expect(res.status).toBe(200);
  });
});
