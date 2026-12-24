import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Prisma } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../../lib/prisma";
import { disconnectTestDependencies } from "../../test/integration-helpers";

const sql = readFileSync(
  resolve(
    __dirname,
    "../../../prisma/migrations/20261223120000_player_ratings_and_divisions/migration.sql",
  ),
  "utf8",
);

class Rollback extends Error {}

/** Runs `work` in a transaction that is always rolled back. */
async function rolledBack(
  work: (tx: Prisma.TransactionClient) => Promise<void>,
): Promise<void> {
  await prisma
    .$transaction(async (tx) => {
      await work(tx);
      throw new Rollback();
    })
    .catch((error) => {
      if (!(error instanceof Rollback)) throw error;
    });
}

/**
 * A Player, their Team and a match it played. The match's other references are made up. The
 * Player isn't its Captain, so deleting their account leaves the match in place.
 */
async function createPlayedMatch(tx: Prisma.TransactionClient) {
  const user = await tx.user.create({
    data: {
      email: `rated-${randomUUID()}@test.local`,
      passwordHash: "hash",
      displayName: "Rated Player",
    },
  });
  const team = await tx.team.create({ data: { name: "Rated Team" } });
  await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica"); // skips FK checks
  const match = await tx.match.create({
    data: {
      bookingId: randomUUID(),
      homeTeamId: team.id,
      awayTeamId: randomUUID(),
      homeCaptainId: randomUUID(),
      awayCaptainId: randomUUID(),
      pitchOwnerId: randomUUID(),
      startAt: "2026-12-01T18:00:00Z",
      endAt: "2026-12-01T19:00:00Z",
      format: "FIVE_A_SIDE",
    },
  });
  await tx.$executeRawUnsafe("SET LOCAL session_replication_role = origin");
  return { user, team, match };
}

const firstRatedMatch = (ids: {
  userId: string;
  teamId: string;
  matchId: string;
}) => ({
  ...ids,
  ratingBefore: 1000,
  expectedScore: 0.5,
  actualScore: 1,
  kFactor: 64,
  ratingChange: 32,
  ratingAfter: 1032,
  matchNumber: 1,
});

afterAll(disconnectTestDependencies);

describe("Player ratings and Divisions migration (integration - 17.1)", () => {
  it("starts a Player at 1000 with no rated match and no Division", () =>
    rolledBack(async (tx) => {
      const { user } = await createPlayedMatch(tx);
      expect(
        await tx.playerRating.create({ data: { userId: user.id } }),
      ).toMatchObject({ rating: 1000, matchesPlayed: 0, division: null });
    }));

  it("refuses a second history row for the same match and Player", async () => {
    await expect(
      rolledBack(async (tx) => {
        const { user, team, match } = await createPlayedMatch(tx);
        const row = firstRatedMatch({
          userId: user.id,
          teamId: team.id,
          matchId: match.id,
        });
        await tx.playerRatingHistory.create({ data: row });
        await tx.playerRatingHistory.create({ data: row });
      }),
    ).rejects.toMatchObject({
      code: "P2002",
      meta: { target: ["matchId", "userId"] },
    });
  });

  it("deletes a Player's rating and history with their account", () =>
    rolledBack(async (tx) => {
      const { user, team, match } = await createPlayedMatch(tx);
      await tx.playerRating.create({ data: { userId: user.id } });
      await tx.playerRatingHistory.create({
        data: firstRatedMatch({
          userId: user.id,
          teamId: team.id,
          matchId: match.id,
        }),
      });

      await tx.$executeRaw`DELETE FROM "users" WHERE "id" = ${user.id}`;

      const where = { userId: user.id };
      expect(await tx.playerRating.count({ where })).toBe(0);
      expect(await tx.playerRatingHistory.count({ where })).toBe(0);
      expect(await tx.match.count({ where: { id: match.id } })).toBe(1);
    }));

  it("treats a match Lineup as the Captain's unless it says otherwise", () =>
    rolledBack(async (tx) => {
      const { user, team, match } = await createPlayedMatch(tx);
      const lineup = {
        matchId: match.id,
        teamId: team.id,
        formationCode: "1-2-1",
        submittedById: user.id,
      };
      expect(
        await tx.matchLineupSnapshot.create({ data: lineup }),
      ).toMatchObject({ source: "CAPTAIN" });
      expect(
        await tx.matchLineupSnapshot.create({
          data: {
            ...lineup,
            version: 2,
            isCurrent: false,
            source: "SAVED_LINEUP",
          },
        }),
      ).toMatchObject({ source: "SAVED_LINEUP" });
    }));

  it("gives every Team with a Verified Result the Division of its current Elo", () =>
    rolledBack(async (tx) => {
      const divisionByElo: [rating: number, division: number][] = [
        [0, 1],
        [650, 1],
        [799, 1],
        [800, 2],
        [899, 2],
        [900, 3],
        [999, 3],
        [1000, 4],
        [1099, 4],
        [1100, 5],
        [1199, 5],
        [1200, 6],
        [1500, 6],
      ];
      const createTeam = (rating: number, matchesPlayed: number) =>
        tx.team.create({
          data: {
            name: `Team at ${rating}`,
            rating: { create: { rating, matchesPlayed } },
          },
        });
      const ranked = [];
      for (const [rating] of divisionByElo) {
        ranked.push(await createTeam(rating, 1));
      }
      const unranked = await createTeam(1000, 0);

      await tx.$executeRawUnsafe(sql.slice(sql.indexOf('UPDATE "team_ratings"')));

      const divisionOf = async (teamId: string) =>
        (await tx.teamRating.findUniqueOrThrow({ where: { teamId } })).division;
      for (const [index, [rating, division]] of divisionByElo.entries()) {
        expect([rating, await divisionOf(ranked[index]!.id)]).toEqual([
          rating,
          division,
        ]);
      }
      expect(await divisionOf(unranked.id)).toBeNull();
    }));
});
