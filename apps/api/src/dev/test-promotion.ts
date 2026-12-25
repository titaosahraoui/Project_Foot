import { DIVISION_CUSHION, DIVISIONS, PLACEMENT_MATCHES, type DivisionLevel } from "@footconnect/shared";
import { prisma } from "../lib/prisma";
import * as ratingsService from "../modules/ratings/ratings.service";
import { createTestMatch, submitTestLineup, verifyTestMatch, type TestTeam } from "../test/match-world";

/**
 * Test Promotions (Spec 18, #264): puts a Player's Elo just short of a Division's line, then plays
 * and verifies real matches, so the app, the match page and the notifications see the real thing.
 * It rewrites that Player's rating, so it's only for a local world.
 */

const SILVER = 3;
const GOLD = 4;
const PLATINUM = 5;
const DIAMOND = 6;
const LINEUP_SIZE = 5;

interface Step {
  /** The Player's Elo when the match starts. */
  elo: number;
  result: "WIN" | "LOSS";
}

interface PromotionCase {
  description: string;
  /** The Division the Player has last seen. Null to end Placement with this match. */
  from: DivisionLevel | null;
  steps: Step[];
  /** The Division the Player must hold at the end. */
  to: DivisionLevel;
}

const lineOf = (level: DivisionLevel) => DIVISIONS.find((division) => division.level === level)!.from!;
/** A win from here reaches the Division. */
const upTo = (level: DivisionLevel): Step => ({ elo: lineOf(level) - 5, result: "WIN" });
/** The lowest Elo that keeps the Division, so any loss drops it. */
const downFrom = (level: DivisionLevel): Step => ({ elo: lineOf(level) - DIVISION_CUSHION, result: "LOSS" });

export const PROMOTION_CASES = {
  up: { description: "one Division up, Silver to Gold", from: SILVER, steps: [upTo(GOLD)], to: GOLD },
  "up-two": {
    description: "two Divisions up over two matches, Silver to Platinum",
    from: SILVER,
    steps: [upTo(GOLD), upTo(PLATINUM)],
    to: PLATINUM,
  },
  first: { description: "a first Division, Gold", from: null, steps: [{ elo: 1000, result: "WIN" }], to: GOLD },
  diamond: { description: "Platinum to Diamond", from: PLATINUM, steps: [upTo(DIAMOND)], to: DIAMOND },
  drop: { description: "a drop, Gold to Silver", from: GOLD, steps: [downFrom(GOLD)], to: SILVER },
  "up-and-down": {
    description: "Silver to Gold and back to Silver",
    from: SILVER,
    steps: [upTo(GOLD), downFrom(GOLD)],
    to: SILVER,
  },
} satisfies Record<string, PromotionCase>;
export type PromotionCaseName = keyof typeof PROMOTION_CASES;

const lineupWith = (userId: string, team: TestTeam) =>
  [userId, ...team.playerIds.filter((id) => id !== userId)].slice(0, LINEUP_SIZE);

/** The Player's Team, and the strongest Team with none of its Players, so a win is worth the most. */
async function findTeams(userId: string): Promise<{ home: TestTeam; away: TestTeam }> {
  const teams = await prisma.team.findMany({
    where: { status: "ACTIVE" },
    orderBy: [{ rating: { rating: "desc" } }, { id: "asc" }],
    select: {
      id: true,
      members: {
        where: { status: "ACTIVE" },
        orderBy: [{ joinedAt: "asc" }, { userId: "asc" }],
        select: { userId: true, role: true },
      },
    },
  });
  const sides = teams.flatMap(({ id, members }): TestTeam[] => {
    const captainId = members.find((member) => member.role === "CAPTAIN")?.userId;
    if (!captainId || members.length < LINEUP_SIZE) return [];
    return [{ id, captainId, playerIds: members.map((member) => member.userId) }];
  });
  const home = sides.find((team) => team.playerIds.includes(userId));
  if (!home) throw new Error(`The Player needs an active Team of at least ${LINEUP_SIZE}.`);
  const away = sides.find((team) => !team.playerIds.some((id) => home.playerIds.includes(id)));
  if (!away) throw new Error(`There is no other Team of at least ${LINEUP_SIZE} to play.`);
  return { home, away };
}

export async function playTestPromotion(email: string, caseName: PromotionCaseName) {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) throw new Error(`No account uses ${email}. Nothing was changed.`);
  const userId = user.id;
  const { from, steps, to }: PromotionCase = PROMOTION_CASES[caseName];
  const { home, away } = await findTeams(userId);

  const play = async (score: [home: number, away: number]) => {
    const matchId = await createTestMatch(home, away);
    await submitTestLineup(matchId, home, lineupWith(userId, home));
    await submitTestLineup(matchId, away, away.playerIds.slice(0, LINEUP_SIZE));
    await verifyTestMatch(matchId, score);
    return matchId;
  };
  const ratedMatches = async () => (await ratingsService.getWaitingPromotion(userId)).matchNumber;

  // Real matches first, for a Player without enough of them.
  const needed = from === null ? PLACEMENT_MATCHES - 1 : PLACEMENT_MATCHES;
  while ((await ratedMatches()) < needed) await play([1, 1]);

  if (from === null) {
    // Back to the end of Placement: later matches no longer count as rated for this Player.
    await prisma.$transaction([
      prisma.playerRatingHistory.deleteMany({ where: { userId, matchNumber: { gt: needed } } }),
      prisma.playerRating.update({
        where: { userId },
        data: { matchesPlayed: needed, seenMatches: needed, division: null },
      }),
    ]);
  } else {
    const matchNumber = await ratedMatches();
    const { elo } = steps[0]!;
    await prisma.$transaction([
      prisma.playerRating.update({ where: { userId }, data: { division: from, seenMatches: matchNumber } }),
      // The Elo and Division last seen, which the Promotion counts from.
      prisma.playerRatingHistory.updateMany({
        where: { userId, matchNumber },
        data: { ratingAfter: elo, divisionAfter: from },
      }),
    ]);
  }

  const matchIds: string[] = [];
  for (const { elo, result } of steps) {
    await prisma.playerRating.update({ where: { userId }, data: { rating: elo } });
    matchIds.push(await play(result === "WIN" ? [3, 1] : [1, 3]));
  }

  const { division } = (await ratingsService.getPlayerRatingSummaries([userId])).get(userId)!;
  if (division !== to) {
    throw new Error(
      `The Player ended in Division ${division}, not ${to}: the Teams' Elo are too far apart. ` +
        "Start again from a fresh world: pnpm local-world --fresh",
    );
  }
  return { userId, matchIds, waiting: await ratingsService.getWaitingPromotion(userId) };
}
