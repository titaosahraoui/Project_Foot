/** Who is coming to a match, and who may know (Spec 22, #322). */

import type { MatchReplyAnswer, MatchSummary, MatchTeamReplies } from "@footconnect/shared";
import { matchTeamRepliesSchema } from "@footconnect/shared";
import type { MatchStatus } from "@prisma/client";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../../app";
import { prisma } from "../../../lib/prisma";
import { authHeader, createTestSession } from "../../../test/integration-helpers";
import {
  clearMatchWorld,
  createTestMatch,
  createTestPlayers,
  createTestTeam,
  type TestTeam,
} from "../../../test/match-world";
import * as matchesService from "../matches.service";

const app = createApp();
const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000);

afterAll(clearMatchWorld);

async function fixture({ startAt = inHours(24), status = "SCHEDULED" as MatchStatus } = {}) {
  const [home, away] = await Promise.all(
    [0, 1].map(async () => createTestTeam(await createTestPlayers(5))),
  );
  const matchId = await createTestMatch(home!, away!, { startAt, status });
  return { home: home!, away: away!, matchId };
}

/** A Player in both Teams of a match, Captain of neither. */
async function sharedPlayerFixture() {
  const world = await fixture();
  const shared = world.home.playerIds[1]!;
  await prisma.teamMembership.create({ data: { teamId: world.away.id, userId: shared } });
  return { ...world, shared };
}

const leaveTeam = (team: TestTeam, userId: string) =>
  prisma.teamMembership.update({
    where: { teamId_userId: { teamId: team.id, userId } },
    data: { status: "LEFT" },
  });

async function read(actorId: string, matchId: string, team: TestTeam) {
  return request(app)
    .get(`/api/v1/matches/${matchId}/replies/${team.id}`)
    .set(authHeader(await createTestSession(actorId)));
}

async function reply(
  actorId: string,
  matchId: string,
  team: TestTeam,
  answer: MatchReplyAnswer,
  playerId = actorId,
) {
  return request(app)
    .put(`/api/v1/matches/${matchId}/replies/${team.id}/${playerId}`)
    .set(authHeader(await createTestSession(actorId)))
    .send({ answer });
}

const replyOf = (body: MatchTeamReplies, userId: string) =>
  body.players.find((player) => player.userId === userId)?.reply;

describe("replying to a match", () => {
  it("shows a Player's answer to their Team, and lets them change it", async () => {
    const { home, matchId } = await fixture();
    const [captain, player] = home.playerIds as [string, string];

    const before = await read(captain, matchId, home);
    expect(before.status).toBe(200);
    expect(matchTeamRepliesSchema.parse(before.body)).toMatchObject({
      matchId,
      teamId: home.id,
      counts: { in: 0, out: 0, noReply: 5 },
    });
    expect(replyOf(before.body, player)).toBeNull();

    const saved = await reply(player, matchId, home, "IN");
    expect(saved.status).toBe(200);
    expect(replyOf(saved.body, player)).toMatchObject({ answer: "IN", setByCaptain: false });

    await reply(player, matchId, home, "OUT");
    const after = await read(captain, matchId, home);
    expect(after.body.counts).toEqual({ in: 0, out: 1, noReply: 4 });
    expect(replyOf(after.body, player)).toMatchObject({ answer: "OUT", setByCaptain: false });
  });

  it("lets the Captain answer for a Player, who can change it", async () => {
    const { home, matchId } = await fixture();
    const player = home.playerIds[1]!;

    const set = await reply(home.captainId, matchId, home, "OUT", player);
    expect(set.status).toBe(200);
    expect(replyOf(set.body, player)).toMatchObject({ answer: "OUT", setByCaptain: true });

    const changed = await reply(player, matchId, home, "IN");
    expect(replyOf(changed.body, player)).toMatchObject({ answer: "IN", setByCaptain: false });
  });

  it("lets nobody but the Captain answer for a Player, and only for one in the Team", async () => {
    const { home, away, matchId } = await fixture();
    const [, player, teammate] = home.playerIds as [string, string, string];

    expect((await reply(player, matchId, home, "OUT", teammate)).status).toBe(403);
    expect((await reply(home.captainId, matchId, home, "OUT", away.playerIds[1]!)).status).toBe(404);
  });

  it("stops counting a Player who left the Team, and refuses their answer", async () => {
    const { home, matchId } = await fixture();
    const player = home.playerIds[1]!;
    await reply(player, matchId, home, "IN");
    await leaveTeam(home, player);

    const { body } = await read(home.captainId, matchId, home);
    expect(body.counts).toEqual({ in: 0, out: 0, noReply: 4 });
    expect(replyOf(body, player)).toBeUndefined();
    expect((await reply(player, matchId, home, "OUT")).status).toBe(403);
  });

  it.each(["CANCELLED", "NO_SHOW"] as const)("refuses an answer to a match that is %s", async (status) => {
    const { home, matchId } = await fixture({ status });
    expect((await reply(home.captainId, matchId, home, "IN")).status).toBe(409);
  });
});

describe("a Player in both Teams", () => {
  it("is In for one only: saying In for one makes the other Out", async () => {
    const { home, away, matchId, shared } = await sharedPlayerFixture();

    await reply(shared, matchId, home, "IN");
    expect(replyOf((await read(shared, matchId, away)).body, shared)).toMatchObject({ answer: "OUT" });

    await reply(shared, matchId, away, "IN");
    expect(replyOf((await read(shared, matchId, home)).body, shared)).toMatchObject({ answer: "OUT" });
    expect(replyOf((await read(shared, matchId, away)).body, shared)).toMatchObject({ answer: "IN" });
  });

  it("can be Out for both", async () => {
    const { home, away, matchId, shared } = await sharedPlayerFixture();
    await reply(shared, matchId, home, "OUT");
    expect(replyOf((await read(shared, matchId, away)).body, shared)).toBeNull();
    await reply(shared, matchId, away, "OUT");
    expect(replyOf((await read(shared, matchId, home)).body, shared)).toMatchObject({ answer: "OUT" });
  });

  it("isn't shown as set by a Captain when it was the other Team's who answered for them", async () => {
    const { home, away, matchId, shared } = await sharedPlayerFixture();
    await reply(home.captainId, matchId, home, "IN", shared);
    expect(replyOf((await read(away.captainId, matchId, away)).body, shared)).toMatchObject({
      answer: "OUT",
      setByCaptain: false,
    });
  });

  it("keeps the Out a Captain already set when they say In for the other Team", async () => {
    const { home, away, matchId, shared } = await sharedPlayerFixture();
    const set = await reply(away.captainId, matchId, away, "OUT", shared);
    await reply(shared, matchId, home, "IN");
    expect(replyOf((await read(shared, matchId, away)).body, shared)).toEqual(replyOf(set.body, shared));
  });

  it("isn't In for both after leaving a Team and coming back", async () => {
    const { home, away, matchId, shared } = await sharedPlayerFixture();
    await reply(shared, matchId, away, "IN");
    await leaveTeam(away, shared);
    await reply(shared, matchId, home, "IN");
    await prisma.teamMembership.update({
      where: { teamId_userId: { teamId: away.id, userId: shared } },
      data: { status: "ACTIVE" },
    });
    expect(replyOf((await read(away.captainId, matchId, away)).body, shared)).toMatchObject({ answer: "OUT" });
  });
});

describe("who may know a Team's Replies", () => {
  it("is only the Team: not the other Team, its Captain, the Pitch Owner or an Admin", async () => {
    const { home, away, matchId } = await fixture();
    const { pitchOwnerId } = await prisma.match.findUniqueOrThrow({ where: { id: matchId } });
    const [admin, stranger] = await createTestPlayers(2);
    await prisma.user.update({ where: { id: admin! }, data: { roles: ["ADMIN"] } });

    for (const userId of [away.captainId, away.playerIds[1]!, stranger!]) {
      expect((await read(userId, matchId, home)).status).toBe(403);
      expect((await reply(userId, matchId, home, "OUT", home.playerIds[1]!)).status).toBe(403);
    }
    for (const [userId, role] of [[pitchOwnerId, "PITCH_OWNER"], [admin!, "ADMIN"]] as const) {
      const response = await request(app)
        .get(`/api/v1/matches/${matchId}/replies/${home.id}`)
        .set(authHeader(await createTestSession(userId, [role])));
      expect(response.status).toBe(403);
    }
  });

  it("isn't a Captain who left for the other Team, though the match still names them", async () => {
    const { home, away, matchId } = await fixture();
    await leaveTeam(home, home.captainId);
    await prisma.teamMembership.create({ data: { teamId: away.id, userId: home.captainId } });

    expect((await read(home.captainId, matchId, home)).status).toBe(403);
    expect((await reply(home.captainId, matchId, home, "OUT", home.playerIds[1]!)).status).toBe(403);
  });
});

describe("the match summary", () => {
  /** What the match page and the Player's list of matches say about Replies. They always agree. */
  async function viewerReplies(userId: string, matchId: string) {
    const get = async (path: string) =>
      (await request(app).get(`/api/v1/matches/${path}`).set(authHeader(await createTestSession(userId)))).body;
    const detail: MatchSummary = await get(matchId);
    const listed = (await get("mine")).items.find((match: MatchSummary) => match.id === matchId);
    expect(detail.id).toBe(matchId);
    expect(listed.viewerReplies).toEqual(detail.viewerReplies);
    return detail.viewerReplies;
  }

  it("carries the viewer's own Reply and their Team's counts, never the other Team's", async () => {
    const { home, away, matchId } = await fixture();
    const [, player, teammate] = home.playerIds as [string, string, string];
    await reply(player, matchId, home, "IN");
    await reply(teammate, matchId, home, "OUT");

    const counts = { in: 1, out: 1, noReply: 3 };
    expect(await viewerReplies(player, matchId)).toEqual([
      { teamId: home.id, reply: expect.objectContaining({ answer: "IN" }), counts },
    ]);
    expect(await viewerReplies(home.captainId, matchId)).toEqual([{ teamId: home.id, reply: null, counts }]);
    expect(await viewerReplies(away.captainId, matchId)).toEqual([
      { teamId: away.id, reply: null, counts: { in: 0, out: 0, noReply: 5 } },
    ]);
  });

  it("has an entry for each Team of a Player in both", async () => {
    const { home, away, matchId, shared } = await sharedPlayerFixture();
    await reply(shared, matchId, away, "IN");
    expect(await viewerReplies(shared, matchId)).toMatchObject([
      { teamId: home.id, reply: { answer: "OUT" } },
      { teamId: away.id, reply: { answer: "IN" } },
    ]);
  });

  it("has nothing for a Captain who left the Team, or for the Pitch Owner", async () => {
    const { home, matchId } = await fixture();
    await leaveTeam(home, home.captainId);
    expect(await viewerReplies(home.captainId, matchId)).toBeUndefined();

    const { pitchOwnerId } = await prisma.match.findUniqueOrThrow({ where: { id: matchId } });
    const token = await createTestSession(pitchOwnerId, ["PITCH_OWNER"]);
    for (const path of [matchId, "owner"]) {
      const { body } = await request(app).get(`/api/v1/matches/${path}`).set(authHeader(token)).expect(200);
      expect(JSON.stringify(body)).not.toContain("viewerReplies");
    }
  });
});

describe("from kick-off", () => {
  it("refuses an answer, and still shows the ones given", async () => {
    const { home, matchId } = await fixture();
    const player = home.playerIds[1]!;
    await reply(player, matchId, home, "IN");
    await prisma.match.update({ where: { id: matchId }, data: { startAt: new Date() } });

    expect((await reply(player, matchId, home, "OUT")).status).toBe(409);
    expect((await reply(home.captainId, matchId, home, "OUT", player)).status).toBe(409);
    expect(replyOf((await read(player, matchId, home)).body, player)).toMatchObject({ answer: "IN" });
  });

  it("refuses an answer sent just before that waited for the kick-off job", async () => {
    const startAt = new Date(Date.now() + 1_500);
    const { home, matchId } = await fixture({ startAt });
    const player = home.playerIds[1]!;
    const token = await createTestSession(player);

    // The job holds the match across kick-off while the answer arrives.
    const answering = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM matches WHERE id = ${matchId} FOR UPDATE`;
      const sent = request(app)
        .put(`/api/v1/matches/${matchId}/replies/${home.id}/${player}`)
        .set(authHeader(token))
        .send({ answer: "OUT" })
        .then((response) => response.status);
      await new Promise((resolve) => setTimeout(resolve, startAt.getTime() - Date.now() + 100));
      await matchesService.keepLineupsAtKickOff(matchId, new Date(), tx);
      return { sent };
    });

    expect(await answering.sent).toBe(409);
    expect(replyOf((await read(player, matchId, home)).body, player)).toBeNull();
  });
});
