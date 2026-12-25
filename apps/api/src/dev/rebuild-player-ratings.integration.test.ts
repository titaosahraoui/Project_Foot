/** Player ratings rebuilt from Verified Results (Spec 17, #238). */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../lib/prisma";
import {
  clearMatchWorld,
  createTestMatch,
  createTestPlayers,
  createTestTeam,
  submitTestLineup,
  verifyTestMatch,
  type TestTeam,
} from "../test/match-world";
import { getWaitingPromotion } from "../modules/ratings/ratings.service";
import { rebuildPlayerRatings } from "./rebuild-player-ratings";

const DAY_MS = 86_400_000;

let players: string[];
let teams: TestTeam[];
let before: { matches: number; players: number };

/** Every Player's rating and history, without ids and row times that a rebuild makes new. */
async function playerRows() {
  const where = { userId: { in: players } };
  const ratings = await prisma.playerRating.findMany({
    where,
    orderBy: { userId: "asc" },
    select: { userId: true, rating: true, matchesPlayed: true, division: true },
  });
  const histories = await prisma.playerRatingHistory.findMany({
    where,
    orderBy: [{ userId: "asc" }, { matchNumber: "asc" }],
    omit: { id: true },
  });
  return { ratings, histories };
}

const teamRows = () =>
  Promise.all([
    prisma.teamRating.findMany({ orderBy: { teamId: "asc" } }),
    prisma.ratingHistory.findMany({ orderBy: { id: "asc" } }),
  ]);

beforeAll(async () => {
  // Other files may have left Verified Results in this worker's database.
  before = await rebuildPlayerRatings({ confirm: false });

  players = await createTestPlayers(14);
  const [a, b, c] = (teams = [
    await createTestTeam(players.slice(0, 5)),
    await createTestTeam(players.slice(5, 10)),
    // Its first Player also plays for the first Team.
    await createTestTeam([players[0]!, ...players.slice(10, 14)]),
  ]) as [TestTeam, TestTeam, TestTeam];

  const play = async (
    home: TestTeam,
    away: TestTeam,
    score: [number, number],
    { lineups = [home, away], verifiedAt }: { lineups?: TestTeam[]; verifiedAt?: Date } = {},
  ) => {
    const matchId = await createTestMatch(home, away);
    for (const team of lineups) await submitTestLineup(matchId, team);
    await verifyTestMatch(matchId, score, verifiedAt);
  };
  await play(a, b, [3, 1]);
  await play(b, a, [0, 2]);
  await play(c, b, [1, 1]);
  await play(a, b, [4, 0]);
  // The worker verifies late with the deadline as its time, so this looks like the oldest.
  await play(b, a, [5, 0], { verifiedAt: new Date(Date.now() - 2 * DAY_MS) });
  // Only one Lineup: the other Team's Elo at the time stands in.
  await play(a, c, [0, 1], { lineups: [a] });
  await play(c, a, [2, 3]);
  // No Lineup at all: nobody is rated.
  await play(b, c, [1, 0], { lineups: [] });
}, 60_000);

afterAll(clearMatchWorld);

describe("rebuilding Player ratings", () => {
  it("only counts without confirm", async () => {
    const live = await playerRows();
    expect(live.ratings).toHaveLength(14);
    await prisma.playerRating.updateMany({ where: { userId: players[1] }, data: { rating: 1 } });
    try {
      expect(await rebuildPlayerRatings({ confirm: false })).toEqual({
        matches: before.matches + 7,
        players: before.players + 14,
        written: false,
      });
      const row = await prisma.playerRating.findUniqueOrThrow({ where: { userId: players[1] } });
      expect(row.rating).toBe(1);
    } finally {
      const { rating } = live.ratings.find((r) => r.userId === players[1])!;
      await prisma.playerRating.updateMany({ where: { userId: players[1] }, data: { rating } });
    }
  });

  it("gives the same numbers as live play, and leaves Teams alone", async () => {
    const live = await playerRows();
    const liveTeams = await teamRows();
    await prisma.playerRatingHistory.deleteMany({ where: { userId: { in: players } } });
    await prisma.playerRating.deleteMany({ where: { userId: { in: players } } });

    expect(await rebuildPlayerRatings({ confirm: true })).toMatchObject({ written: true });

    expect(await playerRows()).toEqual(live);
    expect(await teamRows()).toEqual(liveTeams);
  });

  it("leaves nothing waiting, and notifies nobody", async () => {
    await prisma.playerRating.updateMany({ where: { userId: { in: players } }, data: { seenMatches: 0 } });
    const events = await prisma.notificationOutbox.count();

    await rebuildPlayerRatings({ confirm: true });

    for (const player of players) {
      const { matchNumber, seenMatches, promotion } = await getWaitingPromotion(player);
      expect(seenMatches).toBe(matchNumber);
      expect(promotion).toBeNull();
    }
    expect(await prisma.notificationOutbox.count()).toBe(events);
  });

  it("gives the same rows when it runs again, and drops ratings no result supports", async () => {
    const live = await playerRows();
    const [unrated] = await createTestPlayers(1);
    await prisma.playerRating.create({ data: { userId: unrated!, rating: 1500, matchesPlayed: 9 } });

    await rebuildPlayerRatings({ confirm: true });

    expect(await playerRows()).toEqual(live);
    expect(await prisma.playerRating.count({ where: { userId: unrated } })).toBe(0);
  });

  it("loses no result verified while it runs", async () => {
    const [a, b] = teams as [TestTeam, TestTeam];
    const matchId = await createTestMatch(a, b);
    await submitTestLineup(matchId, a);
    await submitTestLineup(matchId, b);

    // The rebuild starts after the result is written, and before it is committed.
    let rebuilding: Promise<unknown> | undefined;
    await verifyTestMatch(matchId, [2, 1], undefined, async () => {
      rebuilding = rebuildPlayerRatings({ confirm: true });
      await new Promise((resolve) => setTimeout(resolve, 300));
    });
    await rebuilding;

    expect(await prisma.playerRatingHistory.count({ where: { matchId } })).toBe(10);
    const live = await playerRows();
    await rebuildPlayerRatings({ confirm: true });
    expect(await playerRows()).toEqual(live);
  });
});
