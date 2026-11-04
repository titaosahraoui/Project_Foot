/**
 * Integration Test Suite for Immutable Rating History (Milestone 12 - Task 02)
 *
 * Verifies:
 * 1. Precision persistence: expectedScore and actualScore Decimal columns preserve 4-digit precision.
 * 2. Composite unique constraint: @@unique([matchId, teamId]) prevents duplicate history per team per match.
 * 3. Querying & Indexing: find by team (ordered desc), find by matchId, and counts.
 */

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../../lib/prisma";
import * as matchesService from "../matches/matches.service";
import * as repo from "./ratings.repository";

describe("rating history persistence and constraints (integration - M12-T02)", { timeout: 60000 }, () => {
  const runId = randomUUID().slice(0, 8);

  let pitchOwnerId: string;
  let homeCaptainId: string;
  let awayCaptainId: string;
  let homeTeamId: string;
  let awayTeamId: string;
  let pitchId: string;

  let match1Id: string;
  let match2Id: string;

  async function createMatchFixture(dayOffset: number): Promise<string> {
    const start = new Date(Date.UTC(2026, 10, dayOffset, 18, 0, 0));
    const end = new Date(Date.UTC(2026, 10, dayOffset, 19, 30, 0));

    const hAvail = await prisma.teamAvailability.create({
      data: {
        teamId: homeTeamId,
        createdById: homeCaptainId,
        startAt: start,
        endAt: end,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        eloTolerance: 150,
        expiresAt: start,
        status: "MATCHED",
      },
    });

    const aAvail = await prisma.teamAvailability.create({
      data: {
        teamId: awayTeamId,
        createdById: awayCaptainId,
        startAt: start,
        endAt: end,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        eloTolerance: 150,
        expiresAt: start,
        status: "MATCHED",
      },
    });

    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerTeamId: homeTeamId,
        opponentTeamId: awayTeamId,
        challengerAvailabilityId: hAvail.id,
        opponentAvailabilityId: aAvail.id,
        organizerUserId: homeCaptainId,
        format: "FIVE_A_SIDE",
        startAt: start,
        endAt: end,
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        responseDeadline: new Date(Date.now() + 86400000),
        bookingDeadline: new Date(Date.now() + 86400000),
        status: "ACCEPTED",
      },
    });

    const booking = await prisma.booking.create({
      data: {
        pitchId,
        challengeId: challenge.id,
        organizerUserId: homeCaptainId,
        challengerTeamId: homeTeamId,
        opponentTeamId: awayTeamId,
        startAt: start,
        endAt: end,
        priceAmountMinor: 400000,
        currency: "DZD",
        status: "CONFIRMED",
        paymentStatus: "UNPAID",
        ownerResponseDeadline: new Date(Date.now() + 86400000),
        confirmedAt: new Date(),
      },
    });

    const scheduledMatch = await matchesService.scheduleFromConfirmedBooking({
      bookingId: booking.id,
      homeTeamId,
      awayTeamId,
      pitchOwnerId,
      startAt: start,
      endAt: end,
      format: "FIVE_A_SIDE",
    });

    await prisma.match.update({
      where: { id: scheduledMatch.id },
      data: { status: "VERIFIED" },
    });

    return scheduledMatch.id;
  }

  beforeAll(async () => {
    // 1. Create pitch owner & pitch
    const owner = await prisma.user.create({
      data: {
        email: `owner-${runId}@test.local`,
        passwordHash: "hash",
        displayName: "Facility Owner",
        roles: ["PITCH_OWNER"],
      },
    });
    pitchOwnerId = owner.id;

    const pitch = await prisma.pitch.create({
      data: {
        ownerId: pitchOwnerId,
        name: `Camp Nou ${runId}`,
        city: "Algiers",
        address: "Hydra, Algiers",
        surface: "ARTIFICIAL_TURF",
        size: "FIVE_A_SIDE",
        priceAmountMinor: 400000,
        currency: "DZD",
        lat: 36.75,
        lng: 3.05,
      },
    });
    pitchId = pitch.id;

    // 2. Create home captain & home team
    const homeCap = await prisma.user.create({
      data: {
        email: `homecap-${runId}@test.local`,
        passwordHash: "hash",
        displayName: "Home Cap",
        roles: ["PLAYER"],
      },
    });
    homeCaptainId = homeCap.id;

    const homeTeam = await prisma.team.create({
      data: {
        name: `Red Devils ${runId}`,
        status: "ACTIVE",
        lat: 36.75,
        lng: 3.05,
      },
    });
    homeTeamId = homeTeam.id;

    await prisma.teamMembership.create({
      data: {
        teamId: homeTeamId,
        userId: homeCaptainId,
        role: "CAPTAIN",
      },
    });

    await prisma.teamRating.create({
      data: {
        teamId: homeTeamId,
        rating: 1200,
      },
    });

    // 3. Create away captain & away team
    const awayCap = await prisma.user.create({
      data: {
        email: `awaycap-${runId}@test.local`,
        passwordHash: "hash",
        displayName: "Away Cap",
        roles: ["PLAYER"],
      },
    });
    awayCaptainId = awayCap.id;

    const awayTeam = await prisma.team.create({
      data: {
        name: `Blue Lions ${runId}`,
        status: "ACTIVE",
        lat: 36.75,
        lng: 3.05,
      },
    });
    awayTeamId = awayTeam.id;

    await prisma.teamMembership.create({
      data: {
        teamId: awayTeamId,
        userId: awayCaptainId,
        role: "CAPTAIN",
      },
    });

    await prisma.teamRating.create({
      data: {
        teamId: awayTeamId,
        rating: 1150,
      },
    });

    // 4. Create Match 1 and Match 2
    match1Id = await createMatchFixture(1);
    match2Id = await createMatchFixture(2);
  });

  afterAll(async () => {
    const matchIds = [match1Id, match2Id].filter(Boolean);
    if (matchIds.length > 0) {
      await prisma.ratingHistory.deleteMany({
        where: { matchId: { in: matchIds } },
      });
      await prisma.matchParticipant.deleteMany({
        where: { matchId: { in: matchIds } },
      });
      await prisma.match.deleteMany({
        where: { id: { in: matchIds } },
      });
    }
    await prisma.booking.deleteMany({
      where: { pitchId },
    });
    await prisma.matchChallenge.deleteMany({
      where: { organizerUserId: homeCaptainId },
    });
    await prisma.teamAvailability.deleteMany({
      where: { teamId: { in: [homeTeamId, awayTeamId] } },
    });
    await prisma.teamRating.deleteMany({
      where: { teamId: { in: [homeTeamId, awayTeamId] } },
    });
    await prisma.teamMembership.deleteMany({
      where: { teamId: { in: [homeTeamId, awayTeamId] } },
    });
    await prisma.team.deleteMany({
      where: { id: { in: [homeTeamId, awayTeamId] } },
    });
    await prisma.pitch.deleteMany({
      where: { id: pitchId },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [pitchOwnerId, homeCaptainId, awayCaptainId] } },
    });
  });

  describe("1. Persistence precision of Decimal fields", () => {
    it("persists expectedScore and actualScore with exact 4-digit decimal precision", async () => {
      const created = await repo.createRatingHistory({
        teamId: homeTeamId,
        opponentTeamId: awayTeamId,
        matchId: match1Id,
        ratingBefore: 1200,
        expectedScore: 0.9091,
        actualScore: 1.0,
        ratingChange: 3,
        ratingAfter: 1203,
      });

      expect(created.id).toBeDefined();
      expect(created.teamId).toBe(homeTeamId);
      expect(created.opponentTeamId).toBe(awayTeamId);
      expect(created.matchId).toBe(match1Id);
      expect(created.ratingBefore).toBe(1200);
      expect(created.ratingChange).toBe(3);
      expect(created.ratingAfter).toBe(1203);

      // Verify Decimal precision on read from database
      const fetched = await repo.findRatingHistoryByMatchAndTeam(match1Id, homeTeamId);
      expect(fetched).not.toBeNull();
      expect(fetched!.teamId).toBe(homeTeamId);

      // Number conversion preserves 4 decimal places
      expect(Number(fetched!.expectedScore)).toBeCloseTo(0.9091, 4);
      expect(Number(fetched!.actualScore)).toBeCloseTo(1.0, 4);

      // Opponent relation populated
      expect(fetched!.opponentTeam.name).toContain("Blue Lions");
    });

    it("persists fractional underdog values accurately (e.g. 0.0909 and 0.5000)", async () => {
      await repo.createRatingHistory({
        teamId: awayTeamId,
        opponentTeamId: homeTeamId,
        matchId: match1Id,
        ratingBefore: 1150,
        expectedScore: 0.0909,
        actualScore: 0.5,
        ratingChange: 13,
        ratingAfter: 1163,
      });

      const fetchedAway = await repo.findRatingHistoryByMatchAndTeam(match1Id, awayTeamId);
      expect(fetchedAway).not.toBeNull();
      expect(Number(fetchedAway!.expectedScore)).toBeCloseTo(0.0909, 4);
      expect(Number(fetchedAway!.actualScore)).toBeCloseTo(0.5, 4);
      expect(fetchedAway!.ratingChange).toBe(13);
      expect(fetchedAway!.ratingAfter).toBe(1163);
    });
  });

  describe("2. Unique constraint on (matchId, teamId)", () => {
    it("rejects duplicate rating history for the same team in the same match", async () => {
      // Attempt to create another entry for homeTeam in match1
      await expect(
        repo.createRatingHistory({
          teamId: homeTeamId,
          opponentTeamId: awayTeamId,
          matchId: match1Id,
          ratingBefore: 1203,
          expectedScore: 0.5,
          actualScore: 0.5,
          ratingChange: 0,
          ratingAfter: 1203,
        }),
      ).rejects.toThrow();
    });

    it("allows entries for the same team across different matches", async () => {
      // Create entry for homeTeam in match2
      const created = await repo.createRatingHistory({
        teamId: homeTeamId,
        opponentTeamId: awayTeamId,
        matchId: match2Id,
        ratingBefore: 1203,
        expectedScore: 0.5714,
        actualScore: 0.0,
        ratingChange: -18,
        ratingAfter: 1185,
      });

      expect(created.id).toBeDefined();
      expect(created.matchId).toBe(match2Id);
      expect(created.teamId).toBe(homeTeamId);
      expect(Number(created.expectedScore)).toBeCloseTo(0.5714, 4);
    });
  });

  describe("3. Querying and counts", () => {
    it("finds all history entries for a given match", async () => {
      const match1Histories = await repo.findRatingHistoriesByMatchId(match1Id);
      expect(match1Histories).toHaveLength(2); // home and away

      const teamIds = match1Histories.map((h) => h.teamId);
      expect(teamIds).toContain(homeTeamId);
      expect(teamIds).toContain(awayTeamId);
    });

    it("queries team histories newest first with count for pagination", async () => {
      const count = await repo.countRatingHistoriesByTeamId(homeTeamId);
      expect(count).toBe(2); // match1 and match2

      const histories = await repo.findRatingHistoriesByTeamId(homeTeamId, { take: 10 });
      expect(histories).toHaveLength(2);
      expect(histories[0]!.createdAt.getTime()).toBeGreaterThanOrEqual(
        histories[1]!.createdAt.getTime(),
      );
    });
  });
});
