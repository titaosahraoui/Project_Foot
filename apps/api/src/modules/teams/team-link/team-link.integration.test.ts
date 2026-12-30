import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../../app";
import { prisma } from "../../../lib/prisma";
import {
  authHeader,
  createTestUserWithRoles,
  disconnectTestDependencies,
  drainOutbox,
  registerTestUser,
} from "../../../test/integration-helpers";

const DAY = 24 * 3_600_000;
const NOT_WORKING = "This code doesn't work any more. Check it, or ask the Captain for a new one.";

type Account = Awaited<ReturnType<typeof registerTestUser>>;

describe("Team links (integration, #330)", { timeout: 60_000 }, () => {
  const app = createApp();
  afterAll(disconnectTestDependencies);

  const player = (displayName = "Yacine B.") => registerTestUser(app, { displayName });

  async function newTeam(name = "Atlas Hydra FC") {
    const captain = await player("Amine K.");
    const { body } = await request(app)
      .post("/api/v1/teams")
      .set(authHeader(captain.accessToken))
      .send({ name })
      .expect(201);
    return { id: body.id as string, captain };
  }

  const as = (account: Account) => {
    const send = (method: "get" | "post" | "delete", path: string, body?: object) =>
      request(app)[method](`/api/v1/teams${path}`).set(authHeader(account.accessToken)).send(body);
    return {
      readLink: (teamId: string) => send("get", `/${teamId}/link`),
      createLink: (teamId: string) => send("post", `/${teamId}/link`),
      resetLink: (teamId: string) => send("post", `/${teamId}/link/reset`),
      lookUp: (code: string) => send("post", "/links/lookup", { code }),
      archive: (teamId: string) => send("post", `/${teamId}/archive`),
      join: (code: string) => send("post", "/links/join", { code }),
      invite: (teamId: string, playerCode: string | null) =>
        send("post", `/${teamId}/invitations`, { playerCode }),
      invitations: () => send("get", "/invitations"),
      accept: (invitationId: string) => send("post", `/invitations/${invitationId}/accept`),
      remove: (teamId: string, userId: string) => send("delete", `/${teamId}/members/${userId}`),
    };
  };

  const playersOf = async ({ id, captain }: { id: string; captain: Account }) => {
    const { body } = await request(app)
      .get(`/api/v1/teams/${id}`)
      .set(authHeader(captain.accessToken));
    return body.members.map((member: { userId: string }) => member.userId).sort();
  };

  /** What the account was told about its Teams, oldest first. */
  async function messagesTo(account: Account) {
    await drainOutbox();
    const { body } = await request(app)
      .get("/api/v1/notifications")
      .set(authHeader(account.accessToken))
      .expect(200);
    return body.items
      .filter(({ type }: { type: string }) => type.startsWith("TEAM_"))
      .map(({ type, body: text, resourceType, resourceId }: Record<string, string>) => ({
        type,
        text,
        resourceType,
        resourceId,
      }))
      .reverse();
  }

  async function newLink() {
    const team = await newTeam();
    const { body } = await as(team.captain).createLink(team.id).expect(200);
    return { ...team, code: body.code as string };
  }

  // ---- the Captain's link ----

  it("gives a Team one link that lasts 7 days, until the Captain resets it", async () => {
    const { id, captain } = await newTeam();
    expect((await as(captain).readLink(id).expect(200)).body).toBeNull();

    const [{ body: first }, { body: again }] = await Promise.all([
      as(captain).createLink(id).expect(200),
      as(captain).createLink(id).expect(200),
    ]);
    expect(first.code).toMatch(/^[34679ACDEFGHJKMNPQRTVWXY]{8}$/);
    expect(new Date(first.expiresAt).getTime() / DAY).toBeCloseTo(Date.now() / DAY + 7, 2);
    expect(again).toEqual(first);
    expect((await as(captain).readLink(id)).body).toEqual(first);

    const { body: second } = await as(captain).resetLink(id).expect(200);
    expect(second.code).not.toBe(first.code);
    expect((await as(captain).readLink(id)).body).toEqual(second);
  });

  it("replaces a link that has expired", async () => {
    const { id, captain, code } = await newLink();
    await prisma.teamLink.update({ where: { teamId: id }, data: { expiresAt: new Date() } });
    expect((await as(captain).readLink(id).expect(200)).body).toBeNull();
    expect((await as(captain).createLink(id).expect(200)).body.code).not.toBe(code);
  });

  it("is only for the Captain", async () => {
    const { id } = await newLink();
    const stranger = await player();
    await as(stranger).readLink(id).expect(403);
    await as(stranger).createLink(id).expect(403);
    await as(stranger).resetLink(id).expect(403);
  });

  // ---- looking up a code ----

  it("shows the Team to any Player with the code, however they type it", async () => {
    const { id, code } = await newLink();
    const typed = ` ${code.slice(0, 4)}-${code.slice(4)} `.toLowerCase();
    const { body } = await as(await player()).lookUp(typed).expect(200);
    expect(body).toEqual({
      id,
      name: "Atlas Hydra FC",
      logoUrl: null,
      city: "ALGIERS",
      division: null,
      memberCount: 1,
      captainName: "Amine K.",
      isMember: false,
    });
    await as(await createTestUserWithRoles(app, ["PITCH_OWNER"])).lookUp(code).expect(403);
  });

  it("tells someone already in the Team", async () => {
    const { captain, code } = await newLink();
    expect((await as(captain).lookUp(code).expect(200)).body.isMember).toBe(true);
  });

  it("answers the same for an expired, reset, wrong or archived Team's code", async () => {
    const [expired, reset, archived] = [await newLink(), await newLink(), await newLink()];
    await prisma.teamLink.update({ where: { teamId: expired.id }, data: { expiresAt: new Date() } });
    await as(reset.captain).resetLink(reset.id).expect(200);
    await as(archived.captain).archive(archived.id).expect(200);

    const stranger = await player();
    for (const code of [expired.code, reset.code, archived.code, "33333333"]) {
      const { body } = await as(stranger).lookUp(code).expect(404);
      expect(body).toMatchObject({ code: "NOT_FOUND", message: NOT_WORKING });
    }
  });

  // ---- joining ----

  it("joins the Team as a member, once, and tells the Captain once", async () => {
    const team = await newLink();
    const yacine = await player("Yacine B.");
    const joins = await Promise.all([1, 2, 3].map(() => as(yacine).join(team.code)));
    expect(joins.map(({ status }) => status)).toEqual([200, 200, 200]);
    expect(joins[0]!.body).toMatchObject({ id: team.id, memberCount: 2 });
    expect(joins[0]!.body.members[1]).toMatchObject({ userId: yacine.user.id, teamRole: "MEMBER" });

    expect(await playersOf(team)).toEqual([team.captain.user.id, yacine.user.id].sort());
    expect(await messagesTo(team.captain)).toEqual([
      {
        type: "TEAM_PLAYER_JOINED",
        text: "Yacine B. joined Atlas Hydra FC",
        resourceType: "team",
        resourceId: team.id,
      },
    ]);
  });

  it("leaves a Captain who uses their own link the Captain", async () => {
    const { captain, code } = await newLink();
    const { body } = await as(captain).join(code).expect(200);
    expect(body.members).toMatchObject([{ userId: captain.user.id, teamRole: "CAPTAIN" }]);
    expect(await messagesTo(captain)).toEqual([]);
  });

  it("lets a Player who left return, and tells the Captain again", async () => {
    const team = await newLink();
    const yacine = await player();
    await as(yacine).join(team.code).expect(200);
    await as(yacine).remove(team.id, yacine.user.id).expect(204); // leaves by themselves
    expect(await playersOf(team)).toEqual([team.captain.user.id]);

    await as(yacine).join(team.code).expect(200);
    expect(await playersOf(team)).toHaveLength(2);
    expect(await messagesTo(team.captain)).toHaveLength(2);
  });

  it("refuses to join with a code that doesn't work", async () => {
    const team = await newLink();
    await as(team.captain).resetLink(team.id).expect(200);
    const { body } = await as(await player()).join(team.code).expect(404);
    expect(body.message).toBe(NOT_WORKING);
    expect(await playersOf(team)).toHaveLength(1);
  });

  it("lets nobody in while the Team is being archived, by link or by invitation", async () => {
    const team = await newLink();
    const [byLink, invited] = [await player(), await player()];
    await as(team.captain).invite(team.id, invited.user.playerCode).expect(201);
    const [invitation] = (await as(invited).invitations()).body;

    // Archived in a transaction that is still open when both have found the Team active.
    const joining = await prisma.$transaction(async (tx) => {
      await tx.team.update({ where: { id: team.id }, data: { status: "ARCHIVED" } });
      const both = [as(byLink).join(team.code), as(invited).accept(invitation.id)].map((r) => r.then((res) => res));
      await new Promise((resolve) => setTimeout(resolve, 500));
      return { both };
    });
    const [joined, accepted] = await Promise.all(joining.both);
    expect(joined!.status).toBe(404);
    expect(joined!.body.message).toBe(NOT_WORKING);
    expect(accepted!.status).toBe(409);
    expect(await playersOf(team)).toEqual([team.captain.user.id]);
  });

  it("never lets a deleted account in", async () => {
    const team = await newLink();
    const leaving = await player();
    const { joining } = await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: leaving.user.id }, data: { deletedAt: new Date() } });
      const joining = as(leaving).join(team.code).then((res) => res);
      await new Promise((resolve) => setTimeout(resolve, 500));
      return { joining };
    });
    expect((await joining).status).toBe(401);
    expect(await playersOf(team)).toEqual([team.captain.user.id]);
  });

  // ---- removing ----

  it("resets the link when the Captain removes a Player, so they can't walk back in", async () => {
    const team = await newLink();
    const removed = await player();
    await as(removed).join(team.code).expect(200);
    // Whichever comes first, they end up out.
    await Promise.all([
      as(team.captain).remove(team.id, removed.user.id).expect(204),
      as(removed).join(team.code).then((res) => res),
    ]);
    await as(removed).join(team.code).expect(404);
    expect(await playersOf(team)).toEqual([team.captain.user.id]);

    const { body: link } = await as(team.captain).readLink(team.id).expect(200);
    expect(link.code).not.toBe(team.code);
    await as(await player()).join(link.code).expect(200);
  });

  it("keeps the link when a Player leaves, and makes none for a Team without one", async () => {
    const team = await newLink();
    const leaving = await player();
    await as(leaving).join(team.code).expect(200);
    await as(leaving).remove(team.id, leaving.user.id).expect(204);
    expect((await as(team.captain).readLink(team.id)).body.code).toBe(team.code);

    await as(leaving).join(team.code).expect(200);
    await prisma.teamLink.delete({ where: { teamId: team.id } });
    await as(team.captain).remove(team.id, leaving.user.id).expect(204);
    expect((await as(team.captain).readLink(team.id)).body).toBeNull();
  });

  // ---- personal invitations ----

  it("tells an invited Player once, however often the Captain taps", async () => {
    const team = await newTeam();
    const invited = await player();
    const invite = () => as(team.captain).invite(team.id, invited.user.playerCode).expect(201);
    await Promise.all([invite(), invite()]);
    await invite();

    const [invitation] = (await as(invited).invitations()).body;
    const message = {
      type: "TEAM_INVITATION",
      text: "Atlas Hydra FC invited you",
      resourceType: "invitation",
      resourceId: invitation.id,
    };
    expect(await messagesTo(invited)).toEqual([message]);

    // Declined, then invited again: that is a new invitation.
    await request(app)
      .post(`/api/v1/teams/invitations/${invitation.id}/decline`)
      .set(authHeader(invited.accessToken))
      .expect(204);
    await invite();
    expect(await messagesTo(invited)).toEqual([message, message]);
  });

  it("accepts a waiting invitation to that Team when its Player joins by link", async () => {
    const team = await newLink();
    const invited = await player();
    await as(team.captain).invite(team.id, invited.user.playerCode).expect(201);
    const [invitation] = (await as(invited).invitations()).body;

    await as(invited).join(team.code).expect(200);
    expect((await as(invited).invitations()).body).toEqual([]);
    await as(invited).accept(invitation.id).expect(409);
    expect(await messagesTo(team.captain)).toHaveLength(1);
  });

  it("tells the Captain when a Player accepts, once for two taps", async () => {
    const team = await newTeam();
    const invited = await player("Yacine B.");
    await as(team.captain).invite(team.id, invited.user.playerCode).expect(201);
    const [invitation] = (await as(invited).invitations()).body;

    const taps = await Promise.all([1, 2].map(() => as(invited).accept(invitation.id)));
    expect(taps.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await messagesTo(team.captain)).toMatchObject([{ text: "Yacine B. joined Atlas Hydra FC" }]);
  });

  // ---- the limit ----

  it("refuses a Player's codes after 10 in a minute, found or not, and nobody else's", async () => {
    const { code } = await newLink();
    const [busy, other] = [await player(), await player()];
    for (let i = 0; i < 4; i++) {
      await as(busy).lookUp(code).expect(200);
      await as(busy).lookUp("33333333").expect(404);
    }
    await as(busy).lookUp("too short").expect(400);
    await as(busy).join("33333333").expect(404);
    expect((await as(busy).lookUp(code).expect(429)).body.code).toBe("RATE_LIMITED");
    await as(busy).join(code).expect(429);
    await as(other).join(code).expect(200);
  });
});
