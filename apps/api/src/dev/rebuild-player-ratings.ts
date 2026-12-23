import type { PrismaClient } from "@prisma/client";
import { prisma } from "../lib/prisma";
import * as matchesService from "../modules/matches/matches.service";
import * as ratingsService from "../modules/ratings/ratings.service";

/**
 * Rebuilds every Player's Elo, Division and history from the Verified Results, for results
 * verified before Players were rated, or after a rule changes. Team ratings are only read.
 * Without `confirm` it writes nothing and only counts.
 */
export async function rebuildPlayerRatings(
  { confirm }: { confirm: boolean },
  db: PrismaClient = prisma,
): Promise<{
  /** Verified Results that rate at least one Player. */
  matches: number;
  players: number;
  written: boolean;
}> {
  return db.$transaction(
    async (tx) => {
      // Before anything is read, so a result verified meanwhile waits, then builds on the new rows.
      if (confirm) await ratingsService.lockEveryPlayerRating(tx);
      const lineups = await matchesService.getVerifiedLineups(tx);
      const replay = await ratingsService.replayPlayerRatings(lineups, tx);
      if (confirm) await ratingsService.replacePlayerRatings(replay, tx);
      return { matches: replay.matches, players: replay.ratings.length, written: confirm };
    },
    { maxWait: 10_000, timeout: 60_000 },
  );
}
