import { CITIES, citySchema, haversineKm, isInCity, type City } from "@footconnect/shared";
import { PrismaClient } from "@prisma/client";
import { Queue } from "bullmq";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { verifyPassword } from "../lib/password";
import { parseRedisConnection } from "../lib/queue";
import { getVerifiedAppearancesBatch } from "../modules/matches/matches.service";
import { calculateReliability } from "../modules/bookings/reliability";
import { checkRecommendationEligibility } from "../modules/matchmaking/recommendation-score";
import type { TournamentDrawnPayload } from "../modules/notifications/notifications.service";
import { getLeaderboard, getPlayerElos, getWaitingPromotion } from "../modules/ratings/ratings.service";
import { getTeamStrengths, strengthKey } from "../modules/teams/teams.service";
import { findScheduleProblem, haveDaysInCommon } from "../modules/tournaments/schedule";
import * as tournamentsService from "../modules/tournaments/tournaments.service";
import { rebuildPlayerRatings } from "./rebuild-player-ratings";
import {
  assertSeedAllowed,
  clearLifecycleQueue,
  resetAndSeed,
  SEED_MIN_DEADLINE_HOURS,
  type SeedSummary,
} from "./seed";
import {
  BACKGROUND_FIXTURES,
  CITY_FIXTURES,
  CORE_FIXTURES,
  SEED_PASSWORD,
  SEED_STAFF,
  STARTING_RATING,
  playerEmail,
} from "./seed-world";

// The seed empties every table, so it runs in a database of its own, cloned from the migrated
// template, instead of the worker database that other files in this worker share.
const SERVER_URL = "postgresql://test:test@localhost:54329";
const SEED_DB = "footconnect_test_seed";

const admin = new PrismaClient({ datasources: { db: { url: `${SERVER_URL}/postgres` } } });
const db = new PrismaClient({ datasources: { db: { url: `${SERVER_URL}/${SEED_DB}` } } });

/** The last are those of the finished tournament: nine, one of them a Walkover. */
const VERIFIED_MATCHES = CORE_FIXTURES.length + BACKGROUND_FIXTURES.length + CITY_FIXTURES.length + 8;

const now = new Date();
let firstRun: SeedSummary;
let secondRun: SeedSummary;

beforeAll(async () => {
  await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${SEED_DB} WITH (FORCE)`);
  await admin.$executeRawUnsafe(`CREATE DATABASE ${SEED_DB} TEMPLATE footconnect_test`);
  firstRun = await resetAndSeed(db, { now });
  // A leftover row made by hand must not survive the second run.
  await db.team.create({ data: { name: "Leftover junk" } });
  secondRun = await resetAndSeed(db, { now });
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${SEED_DB} WITH (FORCE)`);
  await admin.$disconnect();
});

describe("reset-and-seed guards", () => {
  it("only runs in development or test", () => {
    expect(() => assertSeedAllowed("development")).not.toThrow();
    expect(() => assertSeedAllowed("test")).not.toThrow();
    expect(() => assertSeedAllowed("production")).toThrow("Refusing to reset and seed");
    expect(() => assertSeedAllowed("staging")).toThrow();
    expect(() => assertSeedAllowed(undefined)).toThrow();
  });

  it("refuses before touching the database", async () => {
    await expect(resetAndSeed(db, { nodeEnv: "production" })).rejects.toThrow(
      "Refusing to reset and seed",
    );
    expect(await db.user.count()).toBe(firstRun.users);
  });

  it("empties a lifecycle queue", async () => {
    const queue = new Queue(`lifecycle-seed-test-${now.getTime()}`, {
      connection: parseRedisConnection(),
    });
    try {
      await queue.add("challenge-expiry", { stale: true }, { delay: 3_600_000 });
      expect(await queue.getJobCountByTypes("delayed")).toBe(1);
      await clearLifecycleQueue(queue);
      expect(await queue.getJobCountByTypes("delayed", "waiting", "active", "failed")).toBe(0);
    } finally {
      await queue.close();
    }
  });
});

describe("development world", () => {
  it("rebuilds the same world on every run, with no leftovers", async () => {
    expect(secondRun).toEqual(firstRun);
    expect(await db.team.count({ where: { name: "Leftover junk" } })).toBe(0);
    expect(secondRun).toMatchObject({ users: 71, teams: 14, pitches: 6, tournaments: 6 });
  });

  it("gives every account exactly one Role and the shared password", async () => {
    const users = await db.user.findMany();
    expect(users.every((u) => u.roles.length === 1)).toBe(true);
    expect(users.every((u) => !u.mustChangePassword)).toBe(true);
    const byRole = (role: string) => users.filter((u) => u.roles[0] === role).length;
    expect({ admins: byRole("ADMIN"), owners: byRole("PITCH_OWNER"), players: byRole("PLAYER") }).toEqual({
      admins: 1,
      owners: 4,
      players: 66,
    });

    for (const email of [SEED_STAFF.admin.email, SEED_STAFF.owner.email, playerEmail("a", 0), playerEmail("b", 5), playerEmail("h", 4)]) {
      const user = users.find((u) => u.email === email);
      expect(user, email).toBeDefined();
      expect(await verifyPassword(user!.passwordHash, SEED_PASSWORD)).toBe(true);
    }
  });

  it("puts five Players in every Team and a sixth in Casbah United, one of them the Captain, with a saved lineup", async () => {
    const teams = await db.team.findMany({
      include: { members: true, lineups: { include: { slots: true } } },
    });
    for (const team of teams) {
      expect(team.members, team.name).toHaveLength(team.name === "Casbah United" ? 6 : 5);
      expect(team.members.filter((m) => m.role === "CAPTAIN")).toHaveLength(1);
      expect(team.lineups).toHaveLength(1);
      expect(team.lineups[0]!.slots.map((s) => s.sortOrder).sort()).toEqual([0, 1, 2, 3, 4]);
    }
  });

  it("configures the core owner's three Pitches differently", async () => {
    const owner = await db.user.findUniqueOrThrow({ where: { email: SEED_STAFF.owner.email } });
    const pitches = await db.pitch.findMany({
      where: { ownerId: owner.id },
      include: { gameOptions: true, blocks: true, availabilityRules: true },
    });
    expect(pitches).toHaveLength(3);
    expect(new Set(pitches.map((p) => p.surface)).size).toBe(3);
    expect(new Set(pitches.map((p) => p.bufferMinutes)).size).toBe(3);
    expect(pitches.every((p) => p.availabilityRules.length >= 7)).toBe(true);
    const options = pitches.flatMap((p) => p.gameOptions);
    expect(new Set(options.map((o) => o.format))).toEqual(
      new Set(["FIVE_A_SIDE", "SEVEN_A_SIDE", "ELEVEN_A_SIDE"]),
    );
    expect(options.filter((o) => !o.isActive)).toHaveLength(1);
    const blocks = pitches.flatMap((p) => p.blocks);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]!.startAt.getTime()).toBeGreaterThan(now.getTime());
  });

  it("derives every rating from its rating history and every record from verified results", async () => {
    const teams = await db.team.findMany({
      include: {
        rating: true,
        ratingHistories: { orderBy: { createdAt: "asc" } },
        homeMatches: { where: { status: "VERIFIED" }, include: { result: true } },
        awayMatches: { where: { status: "VERIFIED" }, include: { result: true } },
      },
    });
    expect(teams.every((t) => t.rating)).toBe(true);

    for (const team of teams) {
      const rating = team.rating!;
      const changes = team.ratingHistories.reduce((sum, h) => sum + h.ratingChange, 0);
      // A Team's first result starts from its Lineup's average Player Elo.
      const startingElo = team.ratingHistories[0]?.ratingBefore ?? STARTING_RATING;
      expect(rating.rating, team.name).toBe(startingElo + changes);
      expect(rating.division === null, team.name).toBe(rating.matchesPlayed === 0);

      // The history is a chain: each entry starts where the previous one ended.
      let expectedBefore = startingElo;
      for (const h of team.ratingHistories) {
        expect(h.ratingBefore).toBe(expectedBefore);
        expect(h.ratingAfter).toBe(h.ratingBefore + h.ratingChange);
        expectedBefore = h.ratingAfter;
      }

      const outcomes = [
        ...team.homeMatches.map((m) => Math.sign(m.result!.homeScore - m.result!.awayScore)),
        ...team.awayMatches.map((m) => Math.sign(m.result!.awayScore - m.result!.homeScore)),
      ];
      expect({
        wins: rating.wins,
        draws: rating.draws,
        losses: rating.losses,
        matchesPlayed: rating.matchesPlayed,
      }).toEqual({
        wins: outcomes.filter((o) => o === 1).length,
        draws: outcomes.filter((o) => o === 0).length,
        losses: outcomes.filter((o) => o === -1).length,
        matchesPlayed: outcomes.length,
      });
      expect(team.ratingHistories).toHaveLength(outcomes.length);
    }

    expect(await db.match.count({ where: { status: "VERIFIED" } })).toBe(VERIFIED_MATCHES);
    const newTeam = teams.find((t) => t.name === "Bir Mourad Rais FC")!;
    expect(newTeam.rating!.matchesPlayed).toBe(0);
  });

  it("gives the two core Teams eight verified matches against each other only", async () => {
    const [a, b] = await Promise.all(
      ["Atlas Hydra FC", "Casbah United"].map((name) =>
        db.team.findFirstOrThrow({ where: { name }, include: { rating: true } }),
      ),
    );
    expect(a!.rating).toMatchObject({ matchesPlayed: 8, wins: 3, draws: 3, losses: 2 });
    expect(b!.rating).toMatchObject({ matchesPlayed: 8, wins: 2, draws: 3, losses: 3 });
    expect(a!.rating!.rating + b!.rating!.rating).toBe(2 * STARTING_RATING);
    const derbies = await db.match.count({
      where: {
        status: "VERIFIED",
        OR: [
          { homeTeamId: a!.id, awayTeamId: b!.id },
          { homeTeamId: b!.id, awayTeamId: a!.id },
        ],
      },
    });
    expect(derbies).toBe(8);
  });

  it("gives each Atlas Hydra FC Player eight verified Appearances", async () => {
    const team = await db.team.findFirstOrThrow({
      where: { name: "Atlas Hydra FC" },
      include: { members: true },
    });
    const userIds = team.members.map(member => member.userId);
    const appearances = await getVerifiedAppearancesBatch(userIds, db);
    expect(userIds).toHaveLength(5);
    expect(userIds.map(userId => appearances.get(userId))).toEqual([8, 8, 8, 8, 8]);
  });

  describe("Player Elo", () => {
    const playerIdsOf = async (teamName: string) =>
      (await db.teamMembership.findMany({ where: { team: { name: teamName } } })).map((m) => m.userId);
    const ratingOf = (email: string) =>
      db.playerRating.findFirst({ where: { user: { email } } });

    it("is what a rebuild from the verified matches gives", async () => {
      const read = async () => ({
        ratings: await db.playerRating.findMany({
          orderBy: { userId: "asc" },
          omit: { createdAt: true, updatedAt: true },
        }),
        histories: await db.playerRatingHistory.findMany({
          orderBy: [{ userId: "asc" }, { matchNumber: "asc" }],
          omit: { id: true },
        }),
      });
      const seeded = await read();
      expect(seeded.histories).toHaveLength(VERIFIED_MATCHES * 10);

      await rebuildPlayerRatings({ confirm: true }, db);
      expect(await read()).toEqual(seeded);
    });

    it("is highest in Bab El Oued FC, of the Teams with Players of their own", async () => {
      const best = await playerIdsOf("Bab El Oued FC");
      const ratings = await db.playerRating.findMany();
      const elos = (inTeam: boolean) =>
        ratings.filter((r) => best.includes(r.userId) === inTeam).map((r) => r.rating);
      expect(elos(true)).toHaveLength(5);
      expect(Math.min(...elos(true))).toBeGreaterThan(Math.max(...elos(false)));
    });

    it("leaves everything seen, with a Division before and after every match past Placement", async () => {
      const ratings = await db.playerRating.findMany();
      expect(ratings.length).toBeGreaterThan(0);
      for (const { userId, matchesPlayed, seenMatches } of ratings) {
        expect(seenMatches).toBe(matchesPlayed);
        expect((await getWaitingPromotion(userId, db)).promotion).toBeNull();
      }
      for (const h of await db.playerRatingHistory.findMany()) {
        expect([h.divisionBefore !== null, h.divisionAfter !== null]).toEqual([
          h.matchNumber > 4,
          h.matchNumber >= 4,
        ]);
      }
    });

    it("leaves one Player of Casbah United in Placement", async () => {
      expect(await ratingOf(playerEmail("b", 5))).toMatchObject({ matchesPlayed: 2, division: null });
      const replaced = await ratingOf(playerEmail("b", 4));
      expect(replaced!.matchesPlayed).toBe(6);
      expect(replaced!.division).not.toBeNull();
    });
  });

  it("has a new Team of strong Players, open the same evening as Atlas Hydra FC", async () => {
    const team = await db.team.findFirstOrThrow({
      where: { name: "Algiers Select" },
      include: { rating: true, members: { include: { user: true } }, availabilities: true },
    });
    expect(team.rating).toMatchObject({ matchesPlayed: 0, division: null });
    expect(team.members.find((m) => m.role === "CAPTAIN")!.user.email).toBe(playerEmail("f", 1));

    // Its Strength for 5-a-side: five members, so the average of all of them.
    const elos = [...(await getPlayerElos(team.members.map((m) => m.userId), db)).values()];
    expect(elos).toHaveLength(5);
    expect(elos.reduce((sum, player) => sum + player.elo, 0) / 5).toBeGreaterThan(1050);

    const atlas = await db.teamAvailability.findMany({
      where: { status: "OPEN", team: { name: "Atlas Hydra FC" } },
    });
    const window = team.availabilities.find((a) => a.status === "OPEN")!;
    expect(atlas.map((a) => a.startAt)).toContainEqual(window.startAt);
  });

  describe("cities", () => {
    const OTHER_CITIES: City[] = ["BLIDA", "ORAN"];
    const openWindows = (city: City) =>
      db.teamAvailability.findMany({ where: { status: "OPEN", city }, include: { team: true } });

    /** The Teams a window finds, by the same rule as the recommendations. */
    async function opponentsOf(window: Awaited<ReturnType<typeof openWindows>>[number]): Promise<string[]> {
      const windows = await db.teamAvailability.findMany({ where: { status: "OPEN" }, include: { team: true } });
      const strengths = await getTeamStrengths(windows, db);
      const side = (w: (typeof windows)[number]) => ({
        team: { id: w.teamId, isActive: true, hasActiveCaptain: true, strength: strengths.get(strengthKey(w.teamId, w.format))! },
        availability: { ...w, origin: { lat: w.originLat, lng: w.originLng } },
      });
      return windows
        .filter((w) => checkRecommendationEligibility(side(window), side(w)).eligible)
        .map((w) => w.team.name)
        .sort();
    }

    it.each(OTHER_CITIES)("has two Teams in %s whose open windows find each other and nobody else", async (city) => {
      const windows = await openWindows(city);
      expect(windows).toHaveLength(2);
      const [first, second] = windows as [(typeof windows)[number], (typeof windows)[number]];
      expect([first.team.city, second.team.city]).toEqual([city, city]);
      expect(await opponentsOf(first)).toEqual([second.team.name]);
      expect(await opponentsOf(second)).toEqual([first.team.name]);
    });

    it("lets Atlas Hydra FC find both Oran Teams by moving its window to Oran", async () => {
      const [window] = (await openWindows("ALGIERS")).filter((w) => w.team.name === "Atlas Hydra FC");
      const { centre, startingRadiusKm } = CITIES.ORAN;
      const moved = { ...window!, originLat: centre.lat, originLng: centre.lng, radiusKm: startingRadiusKm };
      expect(await opponentsOf(moved)).toEqual((await openWindows("ORAN")).map((w) => w.team.name).sort());
    });

    it.each(OTHER_CITIES)("has a Pitch in %s with an owner of its own, that every Team can book", async (city) => {
      const pitches = await db.pitch.findMany({
        where: { city: CITIES[city].name, isActive: true },
        include: { owner: { include: { pitches: true } }, gameOptions: true },
      });
      expect(pitches).toHaveLength(1);
      expect(isInCity(pitches[0]!, city)).toBe(true);
      expect(pitches[0]!.owner.pitches).toHaveLength(1);
      expect(pitches[0]!.gameOptions.some((o) => o.isActive && o.format === "FIVE_A_SIDE")).toBe(true);
    });

    it("ranks only a city's own Teams on its Leaderboard", async () => {
      const ranked: Partial<Record<City, string[]>> = {};
      for (const city of citySchema.options) {
        const { items } = await getLeaderboard({ area: city, page: 1, pageSize: 50 }, db);
        ranked[city] = items.map((item) => item.team.name);
      }
      expect(ranked.ALGIERS).toHaveLength(8);
      expect(ranked.ORAN!.sort()).toEqual(["Akid Lotfi Stars", "Sidi El Houari FC"]);
      expect(ranked.BLIDA!.sort()).toEqual(["Bab Essebt FC", "Ouled Yaich United"]);
    });

    it("leaves the Algiers Players without cities, so the app still asks them", async () => {
      const members = await db.teamMembership.findMany({ include: { user: true, team: true } });
      for (const { user, team } of members) {
        expect(user.cities, user.email).toEqual(team.city === "ALGIERS" ? [] : [team.city]);
        expect(isInCity({ lat: user.lat!, lng: user.lng! }, team.city), user.email).toBe(true);
      }
    });

    it("plays every match and challenge in the home Team's city", async () => {
      const bookings = await db.booking.findMany({ include: { pitch: true, challenge: true, challengerTeam: true } });
      for (const { pitch, challenge, challengerTeam } of bookings) {
        expect(isInCity(pitch, challengerTeam!.city)).toBe(true);
        if (!challenge) continue; // a tournament match
        expect(challenge.city).toBe(challengerTeam!.city);
        const agreed = { lat: challenge.originLat, lng: challenge.originLng };
        expect(haversineKm(pitch, agreed)).toBeLessThanOrEqual(challenge.radiusKm);
      }
    });
  });

  it("gives the core owner three months of Direct Bookings and lost requests for Insights", async () => {
    const owner = await db.user.findUniqueOrThrow({ where: { email: SEED_STAFF.owner.email } });
    const pitches = await db.pitch.findMany({ where: { ownerId: owner.id } });
    const directBookings = await db.directBooking.findMany({ orderBy: { startAt: "asc" } });
    expect(new Set(directBookings.map((b) => b.pitchId))).toEqual(new Set(pitches.map((p) => p.id)));

    const daysAgo = (date: Date) => (now.getTime() - date.getTime()) / 86_400_000;
    expect(daysAgo(directBookings[0]!.startAt)).toBeGreaterThan(88);
    expect(directBookings.every((b) => b.endAt < now)).toBe(true);
    const states = new Set(directBookings.map((b) => `${b.status} ${b.paymentStatus}`));
    expect([...states]).toEqual(
      expect.arrayContaining(["BOOKED PAID_AT_VENUE", "BOOKED UNPAID", "BOOKED WAIVED", "DID_NOT_COME WAIVED"]),
    );
    const startingAt = (hour: number) => directBookings.filter((b) => b.startAt.getUTCHours() + 1 === hour).length;
    expect(startingAt(18)).toBeGreaterThan(3 * startingAt(9));

    // None is on a Booking's time, or closer to one than the Buffer.
    const bookings = await db.booking.findMany({ where: { status: "CONFIRMED" } });
    for (const { id, bufferMinutes } of pitches) {
      const times = [...directBookings, ...bookings]
        .filter((b) => b.pitchId === id)
        .sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
      for (const [i, next] of times.slice(1).entries()) {
        expect(next.startAt.getTime() - times[i]!.endAt.getTime()).toBeGreaterThanOrEqual(bufferMinutes * 60_000);
      }
    }

    const lost = await db.booking.groupBy({
      by: ["status"],
      where: { pitch: { ownerId: owner.id }, status: { in: ["EXPIRED", "DECLINED"] } },
      _count: true,
    });
    expect(Object.fromEntries(lost.map((l) => [l.status, l._count]))).toEqual({ EXPIRED: 4, DECLINED: 2 });
  });

  it("matches reliability counters to the seeded booking outcomes", async () => {
    const teams = await db.team.findMany({ include: { reliability: true, teamOutcomes: true } });
    for (const team of teams) {
      const calc = calculateReliability(team.teamOutcomes);
      expect(team.reliability, team.name).toMatchObject({
        completed: calc.completed,
        lateCancellations: calc.lateCancellations,
        noShows: calc.noShows,
        resolvedCount: calc.resolvedCount,
        earnedQuarterPoints: calc.earnedQuarterPoints,
        percentage: calc.percentage,
      });
    }
    const blemished = (field: "noShows" | "lateCancellations") =>
      teams.filter((t) => t.reliability![field] > 0).map((t) => t.name);
    expect(blemished("noShows")).toEqual(["Ben Aknoun Tigers"]);
    expect(blemished("lateCancellations")).toEqual(["El Biar Sporting"]);
  });

  it("leaves one live example of each stage of the loop on the core owner's Pitches", async () => {
    const owner = await db.user.findUniqueOrThrow({ where: { email: SEED_STAFF.owner.email } });
    const minDeadline = now.getTime() + SEED_MIN_DEADLINE_HOURS * 3_600_000;
    const coreTeamIds = (
      await db.team.findMany({ where: { name: { in: ["Atlas Hydra FC", "Casbah United"] } } })
    ).map((t) => t.id);

    // 1. Open availability
    const open = await db.teamAvailability.findMany({ where: { status: "OPEN" } });
    expect(open.some((a) => coreTeamIds.includes(a.teamId))).toBe(true);
    expect(open.every((a) => a.expiresAt.getTime() >= minDeadline)).toBe(true);

    // 2. Challenge awaiting an answer
    const pending = await db.matchChallenge.findMany({ where: { status: "PENDING" } });
    expect(pending).toHaveLength(1);
    expect(coreTeamIds).toContain(pending[0]!.opponentTeamId);
    expect(pending[0]!.responseDeadline.getTime()).toBeGreaterThanOrEqual(minDeadline);

    // 3. Accepted challenge awaiting a Booking
    const unbooked = await db.matchChallenge.findMany({
      where: { status: "ACCEPTED", bookings: { none: {} } },
    });
    expect(unbooked).toHaveLength(1);
    expect(coreTeamIds).toContain(unbooked[0]!.challengerTeamId);
    expect(unbooked[0]!.bookingDeadline!.getTime()).toBeGreaterThanOrEqual(minDeadline);

    // 4. Booking awaiting the owner
    const requests = await db.booking.findMany({
      where: { status: "PENDING_OWNER_CONFIRMATION" },
      include: { pitch: true },
    });
    expect(requests).toHaveLength(1);
    expect(requests[0]!.pitch.ownerId).toBe(owner.id);
    expect(requests[0]!.ownerResponseDeadline.getTime()).toBeGreaterThanOrEqual(minDeadline);

    // 5. Confirmed match tomorrow between the core Teams. Only Casbah United has set its Lineup.
    const scheduled = await db.match.findMany({
      where: { status: "SCHEDULED", startAt: { gt: now } },
      include: { lineupSnapshots: { include: { players: true } } },
    });
    const derby = scheduled.find(
      (m) => coreTeamIds.includes(m.homeTeamId) && coreTeamIds.includes(m.awayTeamId),
    );
    expect(derby).toBeDefined();
    expect(derby!.pitchOwnerId).toBe(owner.id);
    expect(derby!.lineupSnapshots).toMatchObject([{ teamId: derby!.awayTeamId }]);
    expect(derby!.lineupSnapshots[0]!.players).toHaveLength(5);

    // 6. Played match awaiting scores: only the owner has submitted
    const awaiting = await db.match.findMany({
      where: { status: "AWAITING_RESULTS", booking: { tournamentMatchId: null } },
      include: { resultSubmissions: true },
    });
    expect(awaiting).toHaveLength(1);
    expect(awaiting[0]!.endAt.getTime()).toBeLessThanOrEqual(now.getTime());
    expect(awaiting[0]!.pitchOwnerId).toBe(owner.id);
    expect(awaiting[0]!.resultSubmissions.map((s) => s.role)).toEqual(["PITCH_OWNER"]);

    // 7. Disputed result waiting for the Admin
    const disputed = await db.match.findMany({
      where: { status: "DISPUTED" },
      include: { resultSubmissions: true, resultDisputes: true },
    });
    expect(disputed).toHaveLength(1);
    expect(disputed[0]!.resultSubmissions).toHaveLength(3);
    expect(disputed[0]!.resultDisputes).toMatchObject([{ status: "OPEN" }]);
  });

  it("has Replies for both coming matches, and one from a Player in a saved Lineup who is Out", async () => {
    const repliesTo = async (homeCaptain: string) =>
      db.matchReply.findMany({
        where: { match: { status: "SCHEDULED", homeCaptain: { email: homeCaptain } } },
        include: { user: { select: { email: true } } },
      });
    const [derby, tonight] = await Promise.all([
      repliesTo("captain.a@footconnect.local"),
      repliesTo("captain.c@footconnect.local"),
    ]);

    for (const replies of [derby, tonight]) {
      expect(new Set(replies.map((reply) => reply.answer))).toEqual(new Set(["IN", "OUT"]));
      expect(replies.length).toBeLessThan(10); // some Players haven't answered
    }
    expect(derby.some((reply) => reply.setById !== reply.userId)).toBe(true);

    // Atlas Hydra FC plays its saved Lineup, without this Player.
    const out = derby.find((reply) => reply.user.email === "player.a5@footconnect.local")!;
    expect(out.answer).toBe("OUT");
    expect(await db.teamLineupSlot.count({ where: { userId: out.userId, lineup: { teamId: out.teamId } } })).toBe(1);
  });

  describe("tournaments", () => {
    const tournamentNamed = async (name: string) => {
      const { id } = await db.tournament.findFirstOrThrow({ where: { name, host: { email: SEED_STAFF.owner.email } } });
      const record = await tournamentsService.requireTournament(id, db);
      const tournament = await tournamentsService.toTournament(record, record.hostId);
      const played = await db.match.findMany({
        where: { booking: { tournamentMatch: { tournamentId: id } } },
        include: { homeTeam: true, awayTeam: true },
      });
      return { tournament, played };
    };

    it("has one open for entries, that both core Teams can still ask to enter", async () => {
      const { id, status, closesAt, matches } = (await tournamentNamed("Casbah Night Cup")).tournament;
      expect([status, matches.length]).toEqual(["OPEN", 15]);
      expect(new Date(closesAt).getTime()).toBeGreaterThan(now.getTime() + SEED_MIN_DEADLINE_HOURS * 3_600_000);
      const entries = await db.tournamentEntry.findMany({ where: { tournamentId: id }, include: { team: true } });
      expect(entries.filter((entry) => entry.state === "ASKED")).toHaveLength(2);
      expect(entries.map((entry) => entry.team.name)).not.toEqual(
        expect.arrayContaining([expect.stringMatching(/Atlas Hydra FC|Casbah United/)]),
      );
    });

    it("has one in its groups: scores to dispute, one missing, and matches to come", async () => {
      const { tournament, played } = await tournamentNamed("Hydra Arena Cup");
      const { status, matches, winner } = tournament;
      expect([status, winner]).toEqual(["DRAWN", null]);
      const teamsIn = (state: string) =>
        played.filter((match) => match.status === state).flatMap((match) => [match.homeTeam.name, match.awayTeam.name]);
      expect(played.filter((match) => match.status === "SCHEDULED" && match.startAt > now)).toHaveLength(8);
      expect(teamsIn("CONSENSUS_PENDING")).toHaveLength(6);
      expect(teamsIn("CONSENSUS_PENDING")).toContain("Atlas Hydra FC");
      expect(teamsIn("AWAITING_RESULTS")).toEqual(["Bab El Oued FC", "Casbah United"]);
      // Until the Host changes something, nothing about it is wrong.
      expect(findScheduleProblem(matches.map((m) => ({ ...m, startAt: new Date(m.startAt), endAt: new Date(m.endAt) })))).toBeNull();
    });

    it("has one finished, with a Walkover, a shootout and a winner", async () => {
      const { tournament, played } = await tournamentNamed("Indoor Five Trophy");
      const { status, matches, winner, groups } = tournament;
      expect([status, winner?.name]).toEqual(["DRAWN", "Bab El Oued FC"]);
      expect(matches).toHaveLength(9);
      expect(matches.every((match) => match.score)).toBe(true);
      expect(matches.filter((match) => match.score!.walkover)).toHaveLength(1);
      expect(played.map((match) => match.status).sort()).toEqual(["NO_SHOW", ...Array<string>(8).fill("VERIFIED")]);
      expect(matches.filter((match) => match.score!.shootout)).toHaveLength(1);
      expect(groups.map(({ standings }) => standings.map((row) => row.points))).toEqual([[6, 3, 0], [4, 3, 1]]);
    });

    it("has three that Players host: a proposal, an offer and one open for entries", async () => {
      const byPlayers = await db.tournament.findMany({
        where: { hostTeamId: { not: null } },
        include: { host: true, hostTeam: { include: { members: true } }, pitchOwner: true, matches: true, entries: true },
        orderBy: { name: "asc" },
      });
      expect(byPlayers.map(({ name, status, matches }) => [name, status, matches.length])).toEqual([
        ["Casbah Derby Cup", "OFFERED", 15],
        ["El Biar Five Cup", "OPEN", 15],
        ["Kouba Stars Cup", "PROPOSED", 0],
      ]);
      for (const { host, hostTeam, pitchOwner } of byPlayers) {
        expect(pitchOwner.email).toBe(SEED_STAFF.owner.email);
        expect(hostTeam!.members.find((member) => member.role === "CAPTAIN")?.userId).toBe(host.id);
        expect(await db.ratingHistory.count({ where: { teamId: hostTeam!.id } })).toBeGreaterThan(0);
      }
      // One at a time for each Player, and the Captain of Atlas Hydra FC can still propose one.
      expect(new Set(byPlayers.map(({ host }) => host.email))).toEqual(
        new Set(["captain.b@footconnect.local", "captain.c@footconnect.local", "captain.e@footconnect.local"]),
      );
      const [offered, open, proposed] = byPlayers;
      for (const { respondBy } of [offered!, proposed!]) {
        expect(respondBy!.getTime()).toBeGreaterThanOrEqual(now.getTime() + SEED_MIN_DEADLINE_HOURS * 3_600_000);
      }
      const firstMatch = Math.min(...offered!.matches.map((match) => match.startAt.getTime()));
      expect(firstMatch).toBeGreaterThan(offered!.respondBy!.getTime() + 48 * 3_600_000);
      expect([open!.priceAmountMinor, open!.pricePaymentStatus]).toEqual([9_000_000, "UNPAID"]);
      expect(open!.entries.map(({ state }) => state).sort()).toEqual(["ACCEPTED", "ACCEPTED", "ASKED"]);
    });

    it("never needs a Team in two places at once, nor in two tournaments with days in common", async () => {
      const matches = await db.match.findMany({
        where: { status: { not: "CANCELLED" } },
        orderBy: { startAt: "asc" },
      });
      for (const { id } of await db.team.findMany()) {
        const own = matches.filter((match) => match.homeTeamId === id || match.awayTeamId === id);
        for (const [i, next] of own.slice(1).entries()) {
          expect(next.startAt.getTime()).toBeGreaterThanOrEqual(own[i]!.endAt.getTime());
        }
      }
      const tournaments = await db.tournament.findMany({
        where: { matches: { some: {} } },
        include: { matches: true },
      });
      for (const [i, one] of tournaments.entries()) {
        for (const other of tournaments.slice(i + 1)) expect(haveDaysInCommon(one.matches, other.matches)).toBe(false);
      }
    });
  });

  it("adds notifications for the in-flight states only, some unread", async () => {
    const notifications = await db.notification.findMany();
    expect(new Set(notifications.map((n) => n.type))).toEqual(
      new Set([
        "CHALLENGE_RECEIVED",
        "CHALLENGE_ACCEPTED",
        "BOOKING_REQUESTED",
        "BOOKING_CONFIRMED",
        "SCORE_REQUESTED",
        "RESULT_DISPUTED",
        "SCORE_ENTERED",
      ]),
    );
    expect(notifications.some((n) => n.readAt)).toBe(true);
    expect(notifications.some((n) => !n.readAt)).toBe(true);
    const owner = await db.user.findUniqueOrThrow({ where: { email: SEED_STAFF.owner.email } });
    expect(notifications.filter((n) => n.recipientUserId === owner.id && !n.readAt)).toHaveLength(1);
  });

  it("leaves the worker what to tell about the tournaments", async () => {
    const events = await db.notificationOutbox.findMany();
    const names = new Map((await db.tournament.findMany()).map(({ id, name }) => [id, name]));
    const nameOf = ({ payload }: (typeof events)[number]) => names.get((payload as { tournamentId: string }).tournamentId);
    expect(events.map((event) => `${event.eventType}: ${nameOf(event)}`).sort()).toEqual([
      "tournament.drawn: Hydra Arena Cup",
      "tournament.offered: Casbah Derby Cup",
      "tournament.opened: Casbah Night Cup",
      "tournament.opened: El Biar Five Cup",
      "tournament.proposed: Kouba Stars Cup",
    ]);
    const { teams } = events.find(({ eventType }) => eventType === "tournament.drawn")!.payload as unknown as TournamentDrawnPayload;
    expect(teams.map((team) => team.matches.length)).toEqual(Array(8).fill(3));
  });
});
