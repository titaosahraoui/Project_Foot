/** Promotions, what the Player has seen of them, and their notifications (Spec 18, #264). */

import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { waitingPromotionSchema, type WaitingPromotion } from "@footconnect/shared";
import { createApp } from "../../app";
import { prisma } from "../../lib/prisma";
import { authHeader, createTestSession } from "../../test/integration-helpers";
import {
  clearMatchWorld,
  createTestMatch,
  createTestPlayers,
  createTestTeam,
  submitTestLineup,
  verifyTestMatch,
  type TestTeam,
} from "../../test/match-world";
import { processOutbox } from "../notifications/notifications.service";

const [SILVER, GOLD, PLATINUM] = [3, 4, 5];
const WIN = [1, 0] as const;
const DRAW = [1, 1] as const;
const LOSS = [0, 1] as const;
type Score = readonly [number, number];

const app = createApp();
let player: string;
let home: TestTeam;
let away: TestTeam;

const setElo = (userIds: string[], rating: number) =>
  prisma.playerRating.updateMany({ where: { userId: { in: userIds } }, data: { rating } });

/** Puts all ten Players on `elo`, then plays: a win is +16 once placed, a loss -16. */
async function playAt(elo: number, score: Score): Promise<string> {
  await setElo([...home.playerIds, ...away.playerIds], elo);
  const matchId = await createTestMatch(home, away);
  await submitTestLineup(matchId, home);
  await submitTestLineup(matchId, away);
  await verifyTestMatch(matchId, [...score]);
  return matchId;
}

async function setUp(ratedMatches: number, division: number | null): Promise<void> {
  const rating = { elo: 1000, ratedMatches, division };
  // Not their first result: a new Team starts from its Lineup's average, and shows it.
  const established = { elo: 1000, matchesPlayed: 10, division: GOLD };
  home = await createTestTeam(await createTestPlayers(5, rating), established);
  away = await createTestTeam(await createTestPlayers(5, rating), established);
  player = home.playerIds[1]!; // not the Captain
}

const get = async (path: string, viewerId = player) =>
  request(app).get(`/api/v1${path}`).set(authHeader(await createTestSession(viewerId)));
const post = async (path: string, body: object, viewerId = player) =>
  request(app).post(`/api/v1${path}`).set(authHeader(await createTestSession(viewerId))).send(body);

async function waiting(viewerId = player): Promise<WaitingPromotion> {
  const response = await get("/ratings/me/promotion", viewerId);
  expect(response.status).toBe(200);
  return waitingPromotionSchema.strict().parse(response.body);
}
const markSeen = (matchNumber: number) => post("/ratings/me/seen", { matchNumber });
/** What the app does when it opens with nothing left to show. */
const seeEverything = async () => markSeen((await waiting()).matchNumber);

/** A Player who has seen themselves in a Division, at the given Elo, on their fifth match. */
async function startIn(division: number, elo: number): Promise<void> {
  await setUp(4, division);
  await playAt(elo, DRAW);
  await seeEverything();
  expect(await waiting()).toEqual({ matchNumber: 5, seenMatches: 5, promotion: null });
}

afterAll(clearMatchWorld);

describe("a waiting Promotion", () => {
  it("is one Division up, with the match that did it", async () => {
    await startIn(SILVER, 950);
    const matchId = await playAt(990, WIN);
    const [homeTeam, awayTeam] = await Promise.all(
      [home, away].map((team) =>
        prisma.team.findUniqueOrThrow({
          where: { id: team.id },
          select: { id: true, name: true, logoUrl: true },
        }),
      ),
    );

    expect(await waiting()).toEqual({
      matchNumber: 6,
      seenMatches: 5,
      promotion: {
        kind: "PROMOTION",
        divisionFrom: SILVER,
        divisionTo: GOLD,
        eloFrom: 950,
        eloTo: 1006,
        match: { id: matchId, homeTeam, awayTeam, homeScore: 1, awayScore: 0 },
      },
    });
  });

  it("is one Promotion for two Divisions up over two matches", async () => {
    await startIn(SILVER, 950);
    await playAt(990, WIN);
    const second = await playAt(1090, WIN);

    expect((await waiting()).promotion).toMatchObject({
      divisionFrom: SILVER,
      divisionTo: PLATINUM,
      eloFrom: 950,
      eloTo: 1106,
      match: { id: second },
    });
  });

  it("is nothing after going up and back down", async () => {
    await startIn(SILVER, 950);
    await playAt(990, WIN);
    await playAt(975, LOSS);

    expect(await waiting()).toEqual({ matchNumber: 7, seenMatches: 5, promotion: null });
  });

  it("is nothing after going down and back up", async () => {
    await startIn(GOLD, 1000);
    await playAt(975, LOSS);
    await playAt(990, WIN);

    expect(await waiting()).toEqual({ matchNumber: 7, seenMatches: 5, promotion: null });
  });

  it("is the full Promotion again once the drop was seen", async () => {
    await startIn(GOLD, 1000);
    await playAt(975, LOSS);
    expect((await waiting()).promotion).toBeNull();
    await seeEverything();
    const back = await playAt(990, WIN);

    expect((await waiting()).promotion).toMatchObject({
      kind: "PROMOTION",
      divisionFrom: SILVER,
      divisionTo: GOLD,
      eloFrom: 959,
      match: { id: back },
    });
  });

  it("shows the latest match that lifted the Player to the Division they hold, not a later one", async () => {
    await startIn(SILVER, 950);
    const toGold = await playAt(990, WIN);
    await playAt(1090, WIN); // Platinum
    await playAt(1075, LOSS); // back to Gold

    expect((await waiting()).promotion).toMatchObject({ divisionTo: GOLD, match: { id: toGold } });
  });

  it("gives the Elo now when it has fallen inside the cushion", async () => {
    await startIn(SILVER, 950);
    const toGold = await playAt(990, WIN);
    await playAt(996, LOSS);

    expect((await waiting()).promotion).toMatchObject({
      divisionTo: GOLD,
      eloFrom: 950,
      eloTo: 980,
      match: { id: toGold },
    });
  });

  it("is nothing when the match last seen has no Division, or no row", async () => {
    await startIn(SILVER, 950);
    await playAt(990, WIN);
    const lastSeen = { userId: player, matchNumber: 5 };

    await prisma.playerRatingHistory.updateMany({ where: lastSeen, data: { divisionAfter: null } });
    expect((await waiting()).promotion).toBeNull();
    await prisma.playerRatingHistory.deleteMany({ where: lastSeen });
    expect((await waiting()).promotion).toBeNull();
  });
});

describe("a waiting first Division", () => {
  it("is the match that ended Placement, with no Elo before it", async () => {
    await setUp(3, null);
    const matchId = await playAt(1000, WIN);

    expect(await waiting()).toMatchObject({
      matchNumber: 4,
      seenMatches: 0,
      promotion: {
        kind: "FIRST_DIVISION",
        divisionFrom: null,
        divisionTo: GOLD,
        eloFrom: null,
        eloTo: 1032,
        match: { id: matchId },
      },
    });
  });

  it("starts in the Division held now, when it rose since", async () => {
    await setUp(3, null);
    await playAt(1000, WIN);
    const rise = await playAt(1090, WIN);

    expect((await waiting()).promotion).toMatchObject({
      kind: "FIRST_DIVISION",
      divisionTo: PLATINUM,
      eloFrom: null,
      eloTo: 1106,
      match: { id: rise },
    });
  });

  it("starts in the Division held now, when it fell since", async () => {
    await setUp(3, null);
    const placed = await playAt(1000, WIN);
    await playAt(975, LOSS);

    expect((await waiting()).promotion).toMatchObject({
      kind: "FIRST_DIVISION",
      divisionTo: SILVER,
      match: { id: placed },
    });
  });

  it("never comes with the Elo that Placement hides", async () => {
    await setUp(1, null);
    const matchId = await playAt(1437, DRAW);
    await playAt(1437, WIN);
    const responses = [
      await get("/ratings/me/promotion"),
      await markSeen(3),
      await get(`/matches/${matchId}`),
    ];
    await processOutbox(500);

    expect(responses[0]!.body).toEqual({ matchNumber: 3, seenMatches: 0, promotion: null });
    expect(responses[2]!.body.viewerPlayerRating).toEqual({
      matchNumber: 2,
      change: null,
      after: null,
      divisionBefore: null,
      divisionAfter: null,
    });
    for (const { text } of responses) expect(text).not.toMatch(/\b(1437|1469)\b/);
    expect(await prisma.notification.count({ where: { recipientUserId: player } })).toBe(0);
  });
});

describe("marking matches as seen", () => {
  beforeEach(() => startIn(SILVER, 950));

  it("clears the Promotion, and a repeat changes nothing", async () => {
    await playAt(990, WIN);
    for (let call = 0; call < 2; call++) {
      const response = await markSeen(6);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ matchNumber: 6, seenMatches: 6 });
    }
    expect((await waiting()).promotion).toBeNull();
  });

  it("never hides a newer Promotion with a late call", async () => {
    const { matchNumber } = await waiting();
    const newer = await playAt(990, WIN);

    expect((await markSeen(matchNumber)).body).toEqual({ matchNumber: 6, seenMatches: 5 });
    expect((await waiting()).promotion).toMatchObject({ match: { id: newer } });
  });

  it("never goes down, and never past the matches played", async () => {
    expect((await markSeen(2)).body.seenMatches).toBe(5);
    expect((await markSeen(99)).body.seenMatches).toBe(5);
  });

  it("refuses what isn't a match number", async () => {
    for (const matchNumber of [0, -1, 1.5, "6", 3_000_000_000, undefined]) {
      expect((await post("/ratings/me/seen", { matchNumber })).status).toBe(400);
    }
  });

  it("is only for signed-in Players, each for their own", async () => {
    await playAt(990, WIN);
    await post("/ratings/me/seen", { matchNumber: 6 }, home.captainId);
    expect((await waiting()).seenMatches).toBe(5);

    expect((await request(app).get("/api/v1/ratings/me/promotion")).status).toBe(401);
    expect((await request(app).post("/api/v1/ratings/me/seen").send({ matchNumber: 1 })).status).toBe(401);
    const owner = await prisma.user.findFirstOrThrow({ where: { roles: { equals: ["PITCH_OWNER"] } } });
    const asOwner = authHeader(await createTestSession(owner.id, ["PITCH_OWNER"]));
    expect((await request(app).get("/api/v1/ratings/me/promotion").set(asOwner)).status).toBe(403);
    expect(
      (await request(app).post("/api/v1/ratings/me/seen").set(asOwner).send({ matchNumber: 1 })).status,
    ).toBe(403);
  });

  it("answers a Player never rated with nothing to see", async () => {
    const [unrated] = await createTestPlayers(1);
    const nothing = { matchNumber: 0, seenMatches: 0 };
    expect(await waiting(unrated)).toEqual({ ...nothing, promotion: null });
    expect((await post("/ratings/me/seen", { matchNumber: 1 }, unrated)).body).toEqual(nothing);
  });
});

describe("the Division before and after, on the match page", () => {
  const ownRating = async (matchId: string) => (await get(`/matches/${matchId}`)).body.viewerPlayerRating;

  it("is there for a Promotion, a drop and a first Division", async () => {
    await setUp(3, null);
    const first = await playAt(1000, WIN);
    const drop = await playAt(975, LOSS);
    const up = await playAt(990, WIN);

    expect(await ownRating(first)).toMatchObject({ matchNumber: 4, divisionBefore: null, divisionAfter: GOLD });
    expect(await ownRating(drop)).toMatchObject({ divisionBefore: GOLD, divisionAfter: SILVER });
    expect(await ownRating(up)).toMatchObject({ divisionBefore: SILVER, divisionAfter: GOLD });
  });
});

describe("the notifications", () => {
  const types = ["PROMOTION", "FIRST_DIVISION"];
  const received = (userIds: string[]) =>
    prisma.notification.findMany({ where: { recipientUserId: { in: userIds }, type: { in: types } } });
  const names = async () => {
    const teams = await prisma.team.findMany({ where: { id: { in: [home.id, away.id] } } });
    return [home, away].map((team) => teams.find(({ id }) => id === team.id)!.name);
  };

  it("tells every promoted Player, with that match's own Elo, and opens the match", async () => {
    await startIn(SILVER, 950);
    const matchId = await playAt(990, WIN);
    await playAt(1090, DRAW); // delivered later: the text still belongs to the first match
    await processOutbox(500);
    await processOutbox(500);

    const [homeName, awayName] = await names();
    const promoted = await received([...home.playerIds, ...away.playerIds]);
    expect(promoted.filter((n) => n.resourceId === matchId).map((n) => n.recipientUserId).sort()).toEqual(
      [...home.playerIds].sort(),
    );
    expect(promoted.find((n) => n.recipientUserId === player && n.resourceId === matchId)).toMatchObject({
      type: "PROMOTION",
      title: "Promoted to Gold",
      body: `${homeName} 1, ${awayName} 0. Your Elo is 1006, up 16.`,
      resourceType: "match",
    });
  });

  it("tells a Player their first Division without the change, which would reveal the hidden Elo", async () => {
    await setUp(3, null);
    const matchId = await playAt(1000, WIN);
    await processOutbox(500);

    const [homeName, awayName] = await names();
    const [notification, ...others] = await received([player]);
    expect(others).toEqual([]);
    expect(notification).toMatchObject({
      type: "FIRST_DIVISION",
      title: "You start in Gold",
      body: `${homeName} 1, ${awayName} 0. Your Elo is 1032.`,
      resourceId: matchId,
    });
    const event = await prisma.notificationOutbox.findUniqueOrThrow({
      where: { eventKey: `player:promoted:${matchId}` },
    });
    expect(JSON.stringify(event.payload)).not.toContain('"change":32');
  });

  it("sends none for a drop or an ordinary result", async () => {
    await startIn(GOLD, 1000);
    const matchIds = [await playAt(1050, DRAW), await playAt(975, LOSS)];
    await processOutbox(500);

    expect(await received([player])).toEqual([]);
    const keys = matchIds.map((id) => `player:promoted:${id}`);
    expect(await prisma.notificationOutbox.count({ where: { eventKey: { in: keys } } })).toBe(0);
  });

  it("sends no second one on a retry, before or after delivery", async () => {
    await startIn(SILVER, 950);
    const matchId = await playAt(990, WIN);
    await verifyTestMatch(matchId, [1, 0]);
    await processOutbox(500);
    await verifyTestMatch(matchId, [1, 0]);
    const eventKey = `player:promoted:${matchId}`;
    // As if the worker stopped after sending and before marking the event.
    await prisma.notificationOutbox.update({ where: { eventKey }, data: { processedAt: null } });
    await processOutbox(500);

    expect(await received([player])).toHaveLength(1);
  });

  it("sends one when two results at once share the Player", async () => {
    for (let round = 0; round < 3; round++) {
      await startIn(SILVER, 950);
      const matchIds = [await createTestMatch(home, away), await createTestMatch(home, away)];
      await setElo([...home.playerIds, ...away.playerIds], 990);
      for (const matchId of matchIds) {
        await submitTestLineup(matchId, home);
        await submitTestLineup(matchId, away);
      }
      await Promise.all(matchIds.map((matchId) => verifyTestMatch(matchId, [1, 0])));
      await processOutbox(500);

      expect(await received([player])).toHaveLength(1);
      const { promotion } = await waiting();
      expect(promotion).toMatchObject({ divisionFrom: SILVER, divisionTo: GOLD });
    }
  });

  it("calls the Captains' number Team Elo", async () => {
    await startIn(GOLD, 1000);
    const matchId = await playAt(1000, WIN);
    await processOutbox(500);
    const note = await prisma.notification.findFirstOrThrow({
      where: { recipientUserId: home.captainId, type: "ELO_APPLIED", resourceId: matchId },
    });
    expect(note.title).toBe("Team Elo updated");
    expect(note.body).toMatch(/^Match verified! Team Elo change: \+\d+ points\.$/);
  });
});

describe("a Player who left the Team", () => {
  it("can view the match that rated them, and do nothing else", async () => {
    await startIn(SILVER, 950);
    const rated = await playAt(990, WIN);
    const unrated = await createTestMatch(home, away);
    await prisma.teamMembership.deleteMany({ where: { teamId: home.id, userId: player } });

    const detail = await get(`/matches/${rated}`);
    expect(detail.status).toBe(200);
    expect(detail.body.viewerPlayerRating).toMatchObject({ divisionBefore: SILVER, divisionAfter: GOLD });
    expect(detail.body.viewerActions).toMatchObject({ role: "HOME_PLAYER", allowedActions: [] });
    // The match page reads these two as well.
    expect((await get(`/matches/${rated}/results`)).status).toBe(200);
    const lineups = await get(`/matches/${rated}/lineups`);
    expect(lineups.status).toBe(200);
    expect(lineups.body.homeTeam.history).toBeUndefined();

    const score = { homeScore: 5, awayScore: 0 };
    expect((await post(`/matches/${rated}/results`, score)).status).toBe(403);
    expect((await post(`/matches/${rated}/results/dispute`, { reason: "The score is wrong" })).status).toBe(403);
    // A match of the same Team that didn't rate them stays closed.
    expect((await get(`/matches/${unrated}`)).status).toBe(403);
  });

  it("still sees the match from the Team it rated them for, after joining the opponent", async () => {
    await startIn(SILVER, 950);
    const matchId = await playAt(990, WIN);
    await prisma.teamMembership.deleteMany({ where: { teamId: home.id, userId: player } });
    await prisma.teamMembership.create({ data: { teamId: away.id, userId: player } });

    const detail = await get(`/matches/${matchId}`);
    expect(detail.body.viewerActions).toMatchObject({ role: "HOME_PLAYER", allowedActions: [] });
  });

  it("is let in by the rating alone: someone never rated still gets a 403", async () => {
    await startIn(SILVER, 950);
    const matchId = await playAt(990, WIN);
    const [stranger] = await createTestPlayers(1);
    for (const path of ["", "/results", "/lineups"]) {
      expect((await get(`/matches/${matchId}${path}`, stranger)).status).toBe(403);
    }
  });
});
