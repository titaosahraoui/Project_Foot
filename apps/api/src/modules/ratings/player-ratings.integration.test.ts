/** Player Elo and Team Elo on a Verified Result (Spec 17, #238). */

import request from "supertest";
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { prisma } from "../../lib/prisma";
import { withTransaction } from "../../lib/transaction";
import { authHeader, createTestSession } from "../../test/integration-helpers";
import {
  clearMatchWorld,
  createTestMatch,
  createTestPlayers,
  createTestTeam,
  saveTestLineup,
  submitTestLineup,
  verifyTestMatch,
  type TestTeam,
} from "../../test/match-world";
import * as teamsService from "../teams/teams.service";
import * as ratingsService from "./ratings.service";

const DAY_MS = 86_400_000;
const PLACED = { elo: 1000, ratedMatches: 4, division: 4 };
const ESTABLISHED = { elo: 1000, matchesPlayed: 10, division: 4 };

const placedTeam = async (elo = 1000, rating: Parameters<typeof createTestTeam>[1] = ESTABLISHED) =>
  createTestTeam(await createTestPlayers(5, { ...PLACED, elo }), rating);

/** A match both Captains submitted a Lineup for, unless told otherwise. */
async function matchWithLineups(home: TestTeam, away: TestTeam, lineups: TestTeam[] = [home, away]) {
  const matchId = await createTestMatch(home, away);
  for (const team of lineups) await submitTestLineup(matchId, team);
  return matchId;
}

const teamRating = (team: TestTeam) => prisma.teamRating.findUniqueOrThrow({ where: { teamId: team.id } });
const teamHistory = (matchId: string, team: TestTeam) =>
  prisma.ratingHistory.findUniqueOrThrow({ where: { matchId_teamId: { matchId, teamId: team.id } } });
const playerRatings = (userIds: string[]) =>
  prisma.playerRating.findMany({ where: { userId: { in: userIds } }, orderBy: { userId: "asc" } });
const playerHistory = (matchId: string) => prisma.playerRatingHistory.findMany({ where: { matchId } });

afterAll(clearMatchWorld);

describe("a Verified Result", () => {
  it("moves both Teams and all ten Players", async () => {
    const [home, away] = [await placedTeam(), await placedTeam()];
    const matchId = await matchWithLineups(home, away);

    await verifyTestMatch(matchId, [1, 0]);

    expect((await teamRating(home)).rating).toBe(1016);
    expect((await teamRating(away)).rating).toBe(984);
    expect((await playerRatings(home.playerIds)).map((r) => [r.rating, r.matchesPlayed, r.division])).toEqual(
      Array(5).fill([1016, 5, 4]),
    );
    // 984 is within 25 points of Division 4's limit, so nobody goes down.
    expect((await playerRatings(away.playerIds)).map((r) => [r.rating, r.matchesPlayed, r.division])).toEqual(
      Array(5).fill([984, 5, 4]),
    );

    const history = await playerHistory(matchId);
    expect(history).toHaveLength(10);
    const captain = history.find((h) => h.userId === away.captainId)!;
    expect(captain).toMatchObject({
      teamId: away.id,
      ratingBefore: 1000,
      kFactor: 32,
      ratingChange: -16,
      ratingAfter: 984,
      matchNumber: 5,
    });
    expect([captain.expectedScore.toNumber(), captain.actualScore.toNumber()]).toEqual([0.5, 0]);
  });

  it("starts a new Team at its Lineup's average Player Elo", async () => {
    const strong = await placedTeam(1250, { elo: 1000, matchesPlayed: 0 });
    const established = await placedTeam();
    const matchId = await matchWithLineups(strong, established);

    await verifyTestMatch(matchId, [1, 0]);

    expect(await teamHistory(matchId, strong)).toMatchObject({ ratingBefore: 1250, ratingChange: 6, ratingAfter: 1256 });
    expect(await teamHistory(matchId, established)).toMatchObject({ ratingBefore: 1000, ratingChange: -6, ratingAfter: 994 });
    expect(await teamRating(strong)).toMatchObject({ rating: 1256, matchesPlayed: 1, wins: 1, division: 6 });
    expect(await teamRating(established)).toMatchObject({ rating: 994, matchesPlayed: 11, division: 4 });
  });

  it("starts a new Team without a Lineup at 1000", async () => {
    const [home, away] = [await placedTeam(1250, { elo: 1000, matchesPlayed: 0 }), await placedTeam()];
    const matchId = await matchWithLineups(home, away, [away]);

    await verifyTestMatch(matchId, [1, 0]);

    expect(await teamHistory(matchId, home)).toMatchObject({ ratingBefore: 1000, ratingAfter: 1016 });
    // The Team's Elo stands in for its missing Lineup, and its own Players aren't rated.
    expect((await playerHistory(matchId)).map((h) => [h.teamId, h.ratingChange])).toEqual(
      Array(5).fill([away.id, -16]),
    );
    expect((await playerRatings(home.playerIds)).map((r) => r.rating)).toEqual(Array(5).fill(1250));
  });

  it("moves only the Teams when neither has a Lineup", async () => {
    const [home, away] = [
      await createTestTeam(await createTestPlayers(5), ESTABLISHED),
      await createTestTeam(await createTestPlayers(5), ESTABLISHED),
    ];
    const matchId = await matchWithLineups(home, away, []);

    await verifyTestMatch(matchId, [2, 0]);

    expect([(await teamRating(home)).rating, (await teamRating(away)).rating]).toEqual([1016, 984]);
    expect(await playerHistory(matchId)).toHaveLength(0);
    expect(await playerRatings([...home.playerIds, ...away.playerIds])).toHaveLength(0);
  });

  it("doesn't rate a Player named in both Lineups", async () => {
    const [home, away] = [await placedTeam(), await placedTeam()];
    const [both] = await createTestPlayers(1);
    const matchId = await createTestMatch(home, away);
    await submitTestLineup(matchId, home, [...home.playerIds.slice(0, 4), both!]);
    await submitTestLineup(matchId, away, [...away.playerIds.slice(0, 4), both!]);

    await verifyTestMatch(matchId, [1, 0]);

    expect(await playerHistory(matchId)).toHaveLength(8);
    expect(await playerRatings([both!])).toHaveLength(0);
  });

  it("gives a Player a Division after the fourth rated match", async () => {
    const [home, away] = [await createTestTeam(await createTestPlayers(5)), await placedTeam()];
    const divisions = [];
    for (let i = 0; i < 4; i++) {
      await verifyTestMatch(await matchWithLineups(home, away), [1, 1]);
      const [captain] = await playerRatings([home.captainId]);
      divisions.push([captain!.matchesPlayed, captain!.division === null]);
    }
    expect(divisions).toEqual([[1, true], [2, true], [3, true], [4, false]]);
  });
});

describe("rating a match once", () => {
  it("changes nothing on a retry", async () => {
    const [home, away] = [await placedTeam(), await placedTeam()];
    const matchId = await matchWithLineups(home, away);
    const players = [...home.playerIds, ...away.playerIds];
    await verifyTestMatch(matchId, [3, 1]);
    const first = [await teamRating(home), await teamRating(away), await playerRatings(players)];

    await verifyTestMatch(matchId, [3, 1]);
    // Straight at the service too, as a replay that lost the "rating applied" mark would.
    const histories = await ratingsService.applyVerifiedResult({
      matchId,
      homeTeamId: home.id,
      awayTeamId: away.id,
      homeScore: 3,
      awayScore: 1,
      verificationMethod: "UNANIMOUS",
      homePlayerIds: home.playerIds,
      awayPlayerIds: away.playerIds,
    });

    expect(histories).toHaveLength(2);
    expect([await teamRating(home), await teamRating(away), await playerRatings(players)]).toEqual(first);
    expect(await playerHistory(matchId)).toHaveLength(10);
  });

  it("rolls Teams and Players back together", async () => {
    const [home, away] = [await placedTeam(), await placedTeam()];
    const matchId = await matchWithLineups(home, away);

    await expect(
      withTransaction(async (tx) => {
        await ratingsService.applyVerifiedResult(
          {
            matchId,
            homeTeamId: home.id,
            awayTeamId: away.id,
            homeScore: 1,
            awayScore: 0,
            verificationMethod: "UNANIMOUS",
            homePlayerIds: home.playerIds,
            awayPlayerIds: away.playerIds,
          },
          tx,
        );
        expect(await tx.playerRatingHistory.count({ where: { matchId } })).toBe(10);
        throw new Error("fails after the ratings are written");
      }),
    ).rejects.toThrow("fails after the ratings are written");

    expect((await teamRating(home)).rating).toBe(1000);
    expect((await playerRatings(home.playerIds)).map((r) => [r.rating, r.matchesPlayed])).toEqual(
      Array(5).fill([1000, 4]),
    );
    expect(await playerHistory(matchId)).toHaveLength(0);
  });

  it("counts both of two results verified at once that share a Player", async () => {
    for (let round = 0; round < 5; round++) {
      // New to rating, so both results also try to create the shared Player's row.
      const [shared] = await createTestPlayers(1);
      const withShared = async () =>
        createTestTeam([...(await createTestPlayers(4, PLACED)), shared!], ESTABLISHED);
      const [teamA, teamB] = [await withShared(), await withShared()];
      const matchIds = [
        await matchWithLineups(teamA, await placedTeam()),
        await matchWithLineups(await placedTeam(), teamB),
      ];

      await Promise.all([verifyTestMatch(matchIds[0]!, [1, 0]), verifyTestMatch(matchIds[1]!, [0, 1])]);

      const history = await prisma.playerRatingHistory.findMany({
        where: { userId: shared },
        orderBy: { matchNumber: "asc" },
      });
      expect(history.map((h) => h.matchNumber)).toEqual([1, 2]);
      expect(history[1]!.ratingBefore).toBe(history[0]!.ratingAfter);
      expect(history[1]!.createdAt.getTime()).toBeGreaterThanOrEqual(history[0]!.createdAt.getTime());
      const [rating] = await playerRatings([shared!]);
      expect(rating).toMatchObject({ rating: history[1]!.ratingAfter, matchesPlayed: 2 });
    }
  });
});

describe("the Lineups a result is rated with", () => {
  it("keeps the saved Lineup first when the worker was down at kick-off", async () => {
    const [home, away] = [await placedTeam(), await placedTeam()];
    const matchId = await matchWithLineups(home, away, [home]);
    await saveTestLineup(away, new Date(Date.now() - DAY_MS));

    await verifyTestMatch(matchId, [1, 0]);

    const kept = await prisma.matchLineupSnapshot.findFirstOrThrow({ where: { matchId, teamId: away.id } });
    expect(kept.source).toBe("SAVED_LINEUP");
    expect(await playerHistory(matchId)).toHaveLength(10);
  });

  it("rates nobody from a saved Lineup changed after kick-off", async () => {
    const [home, away] = [await placedTeam(), await placedTeam()];
    const matchId = await matchWithLineups(home, away, [home]);
    await saveTestLineup(away, new Date());

    await verifyTestMatch(matchId, [1, 0]);

    expect((await playerHistory(matchId)).every((h) => h.teamId === home.id)).toBe(true);
  });

  it("uses only the current version of a Lineup the Captain replaced", async () => {
    const [home, away] = [await placedTeam(), await placedTeam()];
    const matchId = await matchWithLineups(home, away);
    const [substitute] = await createTestPlayers(1, PLACED);
    await prisma.matchLineupSnapshot.updateMany({
      where: { matchId, teamId: home.id },
      data: { isCurrent: false, replacedAt: new Date() },
    });
    const replacement = [...home.playerIds.slice(0, 4), substitute!];
    await prisma.matchLineupSnapshot.create({
      data: {
        matchId,
        teamId: home.id,
        formationCode: "1-2-1",
        submittedById: home.captainId,
        version: 2,
        players: {
          create: replacement.map((userId, i) => ({ userId, displayName: "Player", positionCode: `P${i}`, sortOrder: i })),
        },
      },
    });

    await verifyTestMatch(matchId, [1, 0]);

    const rated = (await playerHistory(matchId)).filter((h) => h.teamId === home.id).map((h) => h.userId);
    expect(rated.sort()).toEqual([...replacement].sort());
  });
});

describe("what the API sends about a Player", () => {
  const app = createApp();
  const get = async (path: string, viewerId: string) =>
    request(app).get(`/api/v1${path}`).set(authHeader(await createTestSession(viewerId)));

  it("hides Elo and Division during Placement, in every response", async () => {
    // Division 6 is stored here only to prove that Placement hides it.
    const players = await createTestPlayers(5, { elo: 1437, ratedMatches: 2, division: 6 });
    const team = await createTestTeam(players, ESTABLISHED);
    const matchId = await matchWithLineups(team, await placedTeam());
    await verifyTestMatch(matchId, [0, 0]);
    const hidden = (await playerRatings([players[0]!]))[0]!.rating;
    expect(hidden).toBeGreaterThan(1300);

    const own = await get(`/ratings/players/${players[0]}`, players[0]!);
    expect(own.status).toBe(200);
    expect(own.body).toEqual({ userId: players[0], elo: null, division: null, ratedMatches: 3 });

    const teamDetail = await get(`/teams/${team.id}`, players[0]!);
    expect(teamDetail.body.members[0].playerRating).toMatchObject({ elo: null, division: null, ratedMatches: 3 });

    const responses = [
      own,
      teamDetail,
      await get("/teams/mine", players[0]!),
      await get(`/matches/${matchId}`, players[0]!),
      await get(`/matches/${matchId}/lineups`, players[0]!),
      await get(`/ratings/teams/${team.id}`, players[0]!),
      await get(`/ratings/teams/${team.id}/history`, players[0]!),
    ];
    for (const response of responses) {
      expect(response.status).toBe(200);
      expect(response.text).not.toMatch(new RegExp(`\\b(1437|${hidden}|${hidden - 1437})\\b`));
    }
  });

  it("sends both after four rated matches, on the card and on their own", async () => {
    const team = await placedTeam(1130);
    const expected = { elo: 1130, division: 4, ratedMatches: 4 };

    const own = await get(`/ratings/players/${team.captainId}`, team.captainId);
    expect(own.body).toEqual({ userId: team.captainId, ...expected });
    const cards = (await get(`/teams/${team.id}`, team.captainId)).body.members;
    // The members come in no particular order.
    expect(cards).toHaveLength(5);
    for (const card of cards) expect(card.playerRating).toEqual({ userId: card.userId, ...expected });
  });

  it("sends a new Player as unrated", async () => {
    const [userId] = await createTestPlayers(1);
    const { body } = await get(`/ratings/players/${userId}`, userId!);
    expect(body).toEqual({ userId, elo: null, division: null, ratedMatches: 0 });
  });

  it("refuses unknown users, accounts that aren't Players, and signed-out callers", async () => {
    const [viewer] = await createTestPlayers(1);
    const owner = await prisma.user.findFirstOrThrow({ where: { roles: { equals: ["PITCH_OWNER"] } } });

    expect((await get(`/ratings/players/${randomUUID()}`, viewer!)).status).toBe(404);
    expect((await get(`/ratings/players/${owner.id}`, viewer!)).status).toBe(404);
    expect((await get("/ratings/players/not-an-id", viewer!)).status).toBe(400);
    expect((await request(app).get(`/api/v1/ratings/players/${viewer}`)).status).toBe(401);
  });

  it("reads the Players of many Teams at once", async () => {
    const teams = [await placedTeam(1100), await placedTeam(1200)];
    const batch = await teamsService.getTeamsBatch(teams.map((team) => team.id));
    expect(teams.map((team) => batch.get(team.id)!.members.map((m) => m.playerRating?.elo))).toEqual([
      Array(5).fill(1100),
      Array(5).fill(1200),
    ]);
  });

  it("sends a Team's Division everywhere its Elo is, null while Unranked", async () => {
    const ranked = await placedTeam(1000, { elo: 1150, matchesPlayed: 3, division: 5 });
    const unranked = await createTestTeam(await createTestPlayers(1));

    for (const [team, division] of [[ranked, 5], [unranked, null]] as const) {
      expect((await get(`/teams/${team.id}`, team.captainId)).body.competitive.division).toBe(division);
      expect((await get("/teams/mine", team.captainId)).body[0].competitive.division).toBe(division);
      expect((await get(`/ratings/teams/${team.id}`, team.captainId)).body.division).toBe(division);
    }
    const { body } = await get("/ratings/leaderboard?pageSize=100", ranked.captainId);
    expect(body.items.find((row: any) => row.team.id === ranked.id).division).toBe(5);
  });
});

describe("a Player's own change on the match page", () => {
  const app = createApp();
  const ownChange = async (matchId: string, userId: string) => {
    const response = await request(app)
      .get(`/api/v1/matches/${matchId}`)
      .set(authHeader(await createTestSession(userId)));
    expect(response.status).toBe(200);
    return response.body.viewerPlayerRating;
  };

  it.each([
    [0, { matchNumber: 1, change: null, after: null, divisionBefore: null, divisionAfter: null }],
    [2, { matchNumber: 3, change: null, after: null, divisionBefore: null, divisionAfter: null }],
    // The change would give away the Elo before it, which was hidden.
    [3, { matchNumber: 4, change: null, after: 1032, divisionBefore: null, divisionAfter: 4 }],
    // No Division before it, because this Player was set up without one.
    [4, { matchNumber: 5, change: 16, after: 1016, divisionBefore: null, divisionAfter: 4 }],
  ])("after %i rated matches", async (ratedMatches, expected) => {
    const players = await createTestPlayers(5, { elo: 1000, ratedMatches });
    const team = await createTestTeam(players, ESTABLISHED);
    const matchId = await matchWithLineups(team, await placedTeam());
    await verifyTestMatch(matchId, [1, 0]);

    expect(await ownChange(matchId, players[1]!)).toEqual(expected);
  });

  it("is null when the viewer wasn't rated, and absent before a Verified Result", async () => {
    const [home, away] = [await placedTeam(), await placedTeam()];
    const matchId = await matchWithLineups(home, away, [away]);
    expect(await ownChange(matchId, away.captainId)).toBeUndefined();

    await verifyTestMatch(matchId, [1, 0]);
    expect(await ownChange(matchId, home.captainId)).toBeNull();
  });
});
