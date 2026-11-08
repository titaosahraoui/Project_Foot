import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import {
  authHeader,
  createTestUserWithRoles,
  disconnectTestDependencies,
  registerTestUser,
} from "../../test/integration-helpers";

const app = createApp();

afterAll(disconnectTestDependencies);

const actions = [
  ["create Team", "post", "/api/v1/teams"],
  ["accept invitation", "post", "/api/v1/teams/invitations/00000000-0000-4000-8000-000000000000/accept"],
  ["publish availability", "post", "/api/v1/matchmaking/availability"],
  ["create Challenge", "post", "/api/v1/matchmaking/challenges"],
] as const;

describe("Teams, invitations and Challenges are Player-only", () => {
  it.each(["PITCH_OWNER", "ADMIN"] as const)("%s gets 403 on every competition action", async (role) => {
    const { accessToken } = await createTestUserWithRoles(app, [role]);
    for (const [, method, path] of actions) {
      const res = await request(app)[method](path).set(authHeader(accessToken)).send({});
      expect(res.status, `${role} ${path}`).toBe(403);
      expect(res.body.error?.code ?? res.body.code).toBe("FORBIDDEN");
    }
  });

  it("a Player passes the role check on the same actions", async () => {
    const { accessToken } = await registerTestUser(app);
    for (const [, method, path] of actions) {
      const res = await request(app)[method](path).set(authHeader(accessToken)).send({});
      expect(res.status, path).not.toBe(403);
    }
  });

  it("Team profile stays readable by a Pitch Owner", async () => {
    const { accessToken: player } = await registerTestUser(app);
    const created = await request(app)
      .post("/api/v1/teams")
      .set(authHeader(player))
      .send({ name: `PO Read ${Date.now()}`, city: "Algiers" });
    expect(created.status).toBe(201);
    const { accessToken: owner } = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
    const res = await request(app).get(`/api/v1/teams/${created.body.id}`).set(authHeader(owner));
    expect(res.status).toBe(200);
  });
});
