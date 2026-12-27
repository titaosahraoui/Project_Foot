import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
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
type Account = Awaited<ReturnType<typeof registerTestUser>>;

async function newCaptain(): Promise<{ account: Account; teamId: string }> {
  const account = await registerTestUser(app);
  const team = await request(app)
    .post("/api/v1/teams")
    .set(authHeader(account.accessToken))
    .send({ name: "Code Team" })
    .expect(201);
  return { account, teamId: team.body.id };
}

describe("Player codes and invitations by code (integration - 20.3)", () => {
  let captain: Awaited<ReturnType<typeof newCaptain>>;
  const invite = (body: object, from = captain) =>
    request(app)
      .post(`/api/v1/teams/${from.teamId}/invitations`)
      .set(authHeader(from.account.accessToken))
      .send(body);

  beforeAll(async () => {
    captain = await newCaptain();
  });
  afterAll(disconnectTestDependencies);

  it("gives a new Player a code, and staff none", async () => {
    const profile = async (account: Account) =>
      (await request(app).get("/api/v1/users/me").set(authHeader(account.accessToken)).expect(200)).body;
    expect((await profile(captain.account)).playerCode).toMatch(/^[34679ACDEFGHJKMNPQRTVWXY]{6}$/);
    expect((await profile(await createTestUserWithRoles(app, ["PITCH_OWNER"]))).playerCode).toBeNull();
  });

  it("invites by code, typed in any case, with or without the dash", async () => {
    const styles = [
      (code: string) => code,
      (code: string) => `${code.slice(0, 3)}-${code.slice(3)}`.toLowerCase(),
    ];
    for (const typed of styles) {
      const player = await registerTestUser(app);
      await invite({ playerCode: typed(player.user.playerCode!) }).expect(201);
      const waiting = await request(app)
        .get("/api/v1/teams/invitations")
        .set(authHeader(player.accessToken));
      expect(waiting.body.map((i: { team: { id: string } }) => i.team.id)).toEqual([captain.teamId]);
    }
  });

  it("says when a code or an email finds nobody", async () => {
    const stranger = await registerTestUser(app);
    await prisma.user.delete({ where: { id: stranger.user.id } });

    const byCode = await invite({ playerCode: stranger.user.playerCode }).expect(404);
    expect(byCode.body.message).toBe("No Player has that code. Check it with them.");
    const byEmail = await invite({ email: uniqueEmail("nobody") }).expect(404);
    expect(byEmail.body.message).toBe("No Player has that email address. Check it with them.");
    await invite({ playerCode: "nope" }).expect(400);
  });

  it("refuses a Captain's lookups after 10 in a minute, by email or code, and nobody else's", async () => {
    const [busy, other] = await Promise.all([newCaptain(), newCaptain()]);
    for (let i = 0; i < 5; i++) {
      await invite({ email: uniqueEmail("nobody") }, busy).expect(404);
      await invite({ playerCode: busy.account.user.playerCode }, busy).expect(409);
    }
    const over = await invite({ playerCode: other.account.user.playerCode }, busy).expect(429);
    expect(over.body.code).toBe("RATE_LIMITED");
    await invite({ playerCode: busy.account.user.playerCode }, other).expect(201);
  });
});
