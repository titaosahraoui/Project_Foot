/** The migration that ships Promotions (Spec 18, #264): nobody gets one because it shipped. */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, expect, it } from "vitest";
import { prisma } from "../../lib/prisma";
import {
  clearMatchWorld,
  createTestMatch,
  createTestPlayers,
  createTestTeam,
  submitTestLineup,
  verifyTestMatch,
} from "../../test/match-world";
import { getWaitingPromotion } from "./ratings.service";

const sql = readFileSync(
  resolve(__dirname, "../../../prisma/migrations/20261225120000_player_promotions/migration.sql"),
  "utf8",
);
const [markSeen, copyDivision] = sql
  .slice(sql.indexOf('UPDATE "player_ratings"'))
  .split(";")
  .map((statement) => statement.trim());

class Rollback extends Error {}

afterAll(clearMatchWorld);

it("marks every result so far as seen, and keeps the current Division on each latest match", async () => {
  const placed = await createTestTeam(await createTestPlayers(5, { elo: 990, ratedMatches: 4, division: 3 }));
  const inPlacement = await createTestTeam(await createTestPlayers(5));
  const players = [...placed.playerIds, ...inPlacement.playerIds];
  for (let i = 0; i < 2; i++) {
    const matchId = await createTestMatch(placed, inPlacement);
    await submitTestLineup(matchId, placed);
    await submitTestLineup(matchId, inPlacement);
    await verifyTestMatch(matchId, [1, 0]);
  }
  const events = await prisma.notificationOutbox.count();

  await prisma
    .$transaction(async (tx) => {
      // The rows as the released API left them.
      await tx.playerRating.updateMany({ data: { seenMatches: 0 } });
      await tx.playerRatingHistory.updateMany({ data: { divisionBefore: null, divisionAfter: null } });

      await tx.$executeRawUnsafe(markSeen!);
      await tx.$executeRawUnsafe(copyDivision!);

      for (const userId of players) {
        const isPlaced = placed.playerIds.includes(userId);
        const matchesPlayed = isPlaced ? 6 : 2;
        expect(await getWaitingPromotion(userId, tx)).toEqual({
          matchNumber: matchesPlayed,
          seenMatches: matchesPlayed,
          promotion: null,
        });
        const histories = await tx.playerRatingHistory.findMany({
          where: { userId },
          orderBy: { matchNumber: "asc" },
        });
        expect(histories.map((h) => [h.divisionBefore, h.divisionAfter])).toEqual([
          [null, null],
          [null, isPlaced ? 4 : null],
        ]);
      }
      expect(await tx.notificationOutbox.count()).toBe(events);
      throw new Rollback();
    }, { timeout: 20_000 })
    .catch((error) => {
      if (!(error instanceof Rollback)) throw error;
    });
});
