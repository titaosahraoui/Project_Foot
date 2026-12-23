import { randomUUID } from "node:crypto";
import type { MatchFormat } from "@prisma/client";
import { paginatedRecommendationsSchema, type PaginatedRecommendations } from "@footconnect/shared";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { prisma } from "../../lib/prisma";
import type { RepositoryContext } from "../../lib/transaction";
import {
  authHeader,
  createTestSession,
  disconnectTestDependencies,
  setTeamStrength,
} from "../../test/integration-helpers";
import {
  clearMatchWorld,
  createTestPlayers,
  createTestTeam,
  saveTestLineup,
  type TestTeam,
} from "../../test/match-world";
import { getRecommendations } from "./matchmaking.service";

const app = createApp();

const HOUR_MS = 3_600_000;
const HYDRA = { lat: 36.7441, lng: 3.0422 };

/** Each test plays on an evening of its own, so it only sees its own Teams. */
let evening = Date.now() + 9_000 * 24 * HOUR_MS;
const nextEvening = () => new Date((evening += 24 * HOUR_MS));

afterAll(async () => {
  await clearMatchWorld();
  await disconnectTestDependencies();
});

/** A Team of `count` Players with the same Player Elo. */
async function teamOf(elo: number, count = 5): Promise<TestTeam> {
  return createTestTeam(await createTestPlayers(count, { elo, ratedMatches: 10 }));
}

async function openWindow(
  team: TestTeam,
  startAt: Date,
  { format = "FIVE_A_SIDE", range = 150 }: { format?: MatchFormat; range?: number } = {},
): Promise<string> {
  const { id } = await prisma.teamAvailability.create({
    data: {
      teamId: team.id,
      createdById: team.captainId,
      startAt,
      endAt: new Date(startAt.getTime() + 2 * HOUR_MS),
      format,
      originLat: HYDRA.lat,
      originLng: HYDRA.lng,
      radiusKm: 10,
      eloTolerance: range,
      expiresAt: startAt,
    },
  });
  return id;
}

async function recommendationsFor(team: TestTeam, windowId: string): Promise<PaginatedRecommendations> {
  const res = await request(app)
    .get(`/api/v1/matchmaking/availability/${windowId}/recommendations`)
    .set(authHeader(await createTestSession(team.captainId)));
  expect(res.status).toBe(200);
  return res.body;
}

async function sendChallenge(team: TestTeam, windowId: string, opponentWindowId: string) {
  return request(app)
    .post("/api/v1/matchmaking/challenges")
    .set(authHeader(await createTestSession(team.captainId)))
    .set("Idempotency-Key", randomUUID())
    .send({ challengerAvailabilityId: windowId, opponentAvailabilityId: opponentWindowId });
}

const teamIds = (list: PaginatedRecommendations) => list.items.map((item) => item.team.id);

describe("Opponents by Strength", () => {
  it("offers a new Team of strong Players a strong opponent, not a weak one", async () => {
    const startAt = nextEvening();
    const [strong, weak, close] = await Promise.all([teamOf(1250), teamOf(1000), teamOf(1200)]);
    const window = await openWindow(strong, startAt);
    await openWindow(weak, startAt);
    await openWindow(close, startAt);

    expect(teamIds(await recommendationsFor(strong, window))).toEqual([close.id]);
  });

  it("accepts a gap of 150 and refuses 151, in the list and when sending", async () => {
    const startAt = nextEvening();
    const [mine, inside, outside] = await Promise.all([teamOf(1000), teamOf(1000, 1), teamOf(1000, 3)]);
    await setTeamStrength(inside.id, "FIVE_A_SIDE", 1150);
    await setTeamStrength(outside.id, "FIVE_A_SIDE", 1151);
    const window = await openWindow(mine, startAt);
    const insideWindow = await openWindow(inside, startAt);
    const outsideWindow = await openWindow(outside, startAt);

    expect(teamIds(await recommendationsFor(mine, window))).toEqual([inside.id]);

    const refused = await sendChallenge(mine, window, outsideWindow);
    expect(refused.status).toBe(422);
    expect(refused.body.message).toContain("STRENGTH_DIFF_EXCEEDS_TOLERANCE");
    expect((await sendChallenge(mine, window, insideWindow)).status).toBe(201);
  });

  it("stops offering weak opponents to a low-Elo Team once strong Players join", async () => {
    const startAt = nextEvening();
    const [joined, weak] = await Promise.all([teamOf(1000), teamOf(1000)]);
    const window = await openWindow(joined, startAt);
    const weakWindow = await openWindow(weak, startAt);
    expect(teamIds(await recommendationsFor(joined, window))).toEqual([weak.id]);

    const strongPlayers = await createTestPlayers(5, { elo: 1250, ratedMatches: 10 });
    await prisma.teamMembership.createMany({
      data: strongPlayers.map((userId) => ({ teamId: joined.id, userId, role: "MEMBER" as const })),
    });

    expect(teamIds(await recommendationsFor(joined, window))).toEqual([]);
    // Sending from an old list is refused too, and the Team's own Elo hasn't moved.
    expect((await sendChallenge(joined, window, weakWindow)).status).toBe(422);
    expect(await prisma.teamRating.findUniqueOrThrow({ where: { teamId: joined.id } })).toMatchObject({
      rating: 1000,
    });
  });

  it("ignores a saved Lineup that leaves strong Players out", async () => {
    const startAt = nextEvening();
    const strong = await createTestPlayers(5, { elo: 1250, ratedMatches: 10 });
    const others = await createTestPlayers(5, { elo: 1000, ratedMatches: 10 });
    const team = await createTestTeam([...strong, ...others]);
    const weak = await teamOf(1000);
    const window = await openWindow(team, startAt);
    await openWindow(weak, startAt);
    await saveTestLineup(team, new Date(), { playerIds: others });

    expect(await recommendationsFor(team, window)).toMatchObject({ yourStrength: 1250, items: [] });
  });

  it("doesn't count a Player who left the Team", async () => {
    const startAt = nextEvening();
    const [team, weak] = await Promise.all([teamOf(1000, 6), teamOf(1000)]);
    const leaver = team.playerIds[5]!;
    await prisma.playerRating.update({ where: { userId: leaver }, data: { rating: 2000 } });
    const window = await openWindow(team, startAt);
    await openWindow(weak, startAt);
    expect(await recommendationsFor(team, window)).toMatchObject({ yourStrength: 1200, items: [] });

    await prisma.teamMembership.update({
      where: { teamId_userId: { teamId: team.id, userId: leaver } },
      data: { status: "LEFT" },
    });
    const after = await recommendationsFor(team, window);
    expect(after.yourStrength).toBe(1000);
    expect(teamIds(after)).toEqual([weak.id]);
  });

  it("explains the Strength gap and keeps the Team Elo gap beside it", async () => {
    const startAt = nextEvening();
    const [mine, theirs] = await Promise.all([
      createTestPlayers(5, { elo: 1000, ratedMatches: 10 }).then((ids) =>
        createTestTeam(ids, { elo: 1300, matchesPlayed: 4 }),
      ),
      createTestPlayers(5, { elo: 1075, ratedMatches: 10 }).then((ids) =>
        createTestTeam(ids, { elo: 900, matchesPlayed: 4 }),
      ),
    ]);
    const window = await openWindow(mine, startAt);
    await openWindow(theirs, startAt);

    const list = await recommendationsFor(mine, window);
    expect(paginatedRecommendationsSchema.parse(list)).toEqual(list);
    expect(list.yourStrength).toBe(1000);
    expect(list.items).toHaveLength(1);
    expect(list.items[0]).toMatchObject({
      team: { elo: 900, strength: 1075 },
      teamSummary: { elo: 900, strength: 1075 },
      eloDifference: 400,
      // 100 × (0.65 × 0.5 + 0.35 × 1) = 67.5
      score: 68,
      explanation: { eloDifference: 400, strengthDifference: 75, strengthScore: 0.5, eloScore: 0.5 },
    });
  });

  it("uses the Strength of the window's own Format", async () => {
    const startAt = nextEvening();
    const [team, level] = await Promise.all([teamOf(1200), teamOf(1000)]);
    const window = await openWindow(team, startAt, { format: "ELEVEN_A_SIDE" });
    await openWindow(level, startAt, { format: "ELEVEN_A_SIDE" });

    // (5 × 1200 + 6 × 1000) / 11 = 1090.9
    const list = await recommendationsFor(team, window);
    expect(list.yourStrength).toBe(1091);
    expect(teamIds(list)).toEqual([level.id]);
  });

  it("sends your Strength with no opponents, and null once the window is closed", async () => {
    const team = await teamOf(1250);
    const window = await openWindow(team, nextEvening());
    expect(await recommendationsFor(team, window)).toMatchObject({ total: 0, yourStrength: 1250 });

    await prisma.teamAvailability.update({ where: { id: window }, data: { status: "CANCELLED" } });
    expect(await recommendationsFor(team, window)).toMatchObject({ total: 0, yourStrength: null });
  });

  it("reads Strength in as many queries for six candidates as for one", async () => {
    const startAt = nextEvening();
    const team = await teamOf(1000);
    const window = await openWindow(team, startAt);
    // Counts what runs on the client it is given, as the Strength reads do.
    let operations = 0;
    const counting = prisma.$extends({
      query: {
        $allOperations({ args, query }) {
          operations++;
          return query(args);
        },
      },
    }) as unknown as RepositoryContext;
    const countFor = async (candidates: number) => {
      operations = 0;
      const { total } = await getRecommendations(team.captainId, window, undefined, undefined, counting);
      expect(total).toBe(candidates);
      return operations;
    };

    await openWindow(await teamOf(1000), startAt);
    const forOne = await countFor(1);
    for (const rival of await Promise.all(Array.from({ length: 5 }, () => teamOf(1000)))) {
      await openWindow(rival, startAt);
    }
    expect(await countFor(6)).toBe(forOne);
  });
});
