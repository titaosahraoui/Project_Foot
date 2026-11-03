/**
 * Integration tests for Atomic and Idempotent Elo Application (Milestone 12 - Task 03).
 *
 * Verifies:
 * - ratings.service.applyVerifiedResult(input, tx)
 * - matches.service.applyMatchResultRatings(matchId, tx)
 * - Every verification method: UNANIMOUS, MAJORITY, CAPTAINS_AGREED, ADMIN_RESOLVED
 * - Zero-sum delta: homeDelta + awayDelta === 0
 * - Draw: equal scores yield actual 0.5 and increment draws
 * - Upset: lower-rated team win yields higher rating jump
 * - Retry: calling apply twice returns existing histories unchanged
 * - Concurrent replay: parallel apply attempts run atomically and idempotently
 * - Rollback: aborted transaction rolls back team ratings, history rows, and match marker
 * - Guardrails: cancelled, unverified, and no-show matches throw 409 and never change ratings
 */

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../../lib/prisma";
import { HttpError } from "../../middleware/error-handler";
import * as matchesService from "../matches/matches.service";
import * as ratingsService from "./ratings.service";

describe("applyVerifiedResult atomically and idempotently (integration - M12-T03)", () => {
  const runId = randomUUID().slice(0, 8);

  let homeCaptainId: string;
  let awayCaptainId: string;
  let pitchOwnerId: string;
  let organizerUserId: string;

  let pitchId: string;

  // Track created fixtures for cleanup
  const createdMatchIds: string[] = [];
  const createdTeamIds: string[] = [];
  const createdBookingIds: string[] = [];
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    // 1. Create test users
    const homeCap = await prisma.user.create({
      data: {
        email: `home-cap-${runId}@test.local`,
        passwordHash: "hash",
        displayName: "Home Captain",
        roles: ["PLAYER"],
      },
    });
    homeCaptainId = homeCap.id;
    createdUserIds.push(homeCap.id);

    const awayCap = await prisma.user.create({
      data: {
        email: `away-cap-${runId}@test.local`,
        passwordHash: "hash",
        displayName: "Away Captain",
        roles: ["PLAYER"],
      },
    });
    awayCaptainId = awayCap.id;
    createdUserIds.push(awayCap.id);

    const owner = await prisma.user.create({
      data: {
        email: `owner-${runId}@test.local`,
        passwordHash: "hash",
        displayName: "Pitch Owner",
        roles: ["PITCH_OWNER"],
      },
    });
    pitchOwnerId = owner.id;
    createdUserIds.push(owner.id);

    organizerUserId = homeCaptainId;

    // 2. Create pitch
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
  });

  afterAll(async () => {
    if (createdMatchIds.length > 0) {
      await prisma.ratingHistory.deleteMany({
        where: { matchId: { in: createdMatchIds } },
      });
      await prisma.matchResult.deleteMany({
        where: { matchId: { in: createdMatchIds } },
      });
      await prisma.matchParticipant.deleteMany({
        where: { matchId: { in: createdMatchIds } },
      });
      await prisma.match.deleteMany({
        where: { id: { in: createdMatchIds } },
      });
    }

    if (createdBookingIds.length > 0) {
      await prisma.bookingTeamOutcome.deleteMany({
        where: { bookingId: { in: createdBookingIds } },
      });
      await prisma.bookingOutcomeReport.deleteMany({
        where: { bookingId: { in: createdBookingIds } },
      });
      await prisma.booking.deleteMany({
        where: { id: { in: createdBookingIds } },
      });
    }

    if (createdTeamIds.length > 0) {
      await prisma.teamRating.deleteMany({
        where: { teamId: { in: createdTeamIds } },
      });
      await prisma.teamMembership.deleteMany({
        where: { teamId: { in: createdTeamIds } },
      });
      await prisma.matchChallenge.deleteMany({
        where: {
          OR: [
            { challengerTeamId: { in: createdTeamIds } },
            { opponentTeamId: { in: createdTeamIds } },
          ],
        },
      });
      await prisma.teamAvailability.deleteMany({
        where: { teamId: { in: createdTeamIds } },
      });
      await prisma.team.deleteMany({
        where: { id: { in: createdTeamIds } },
      });
    }

    if (pitchId) {
      await prisma.pitch.deleteMany({ where: { id: pitchId } });
    }

    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
  });

  // Helper to create two teams with given initial ratings
  async function createTeamPair(homeRating: number, awayRating: number) {
    const pairSuffix = randomUUID().slice(0, 6);
    const homeTeam = await prisma.team.create({
      data: {
        name: `Home ${pairSuffix}`,
        status: "ACTIVE",
        lat: 36.75,
        lng: 3.05,
      },
    });
    createdTeamIds.push(homeTeam.id);

    await prisma.teamMembership.create({
      data: {
        teamId: homeTeam.id,
        userId: homeCaptainId,
        role: "CAPTAIN",
      },
    });

    await prisma.teamRating.create({
      data: {
        teamId: homeTeam.id,
        rating: homeRating,
        matchesPlayed: 0,
        wins: 0,
        draws: 0,
        losses: 0,
      },
    });

    const awayTeam = await prisma.team.create({
      data: {
        name: `Away ${pairSuffix}`,
        status: "ACTIVE",
        lat: 36.75,
        lng: 3.05,
      },
    });
    createdTeamIds.push(awayTeam.id);

    await prisma.teamMembership.create({
      data: {
        teamId: awayTeam.id,
        userId: awayCaptainId,
        role: "CAPTAIN",
      },
    });

    await prisma.teamRating.create({
      data: {
        teamId: awayTeam.id,
        rating: awayRating,
        matchesPlayed: 0,
        wins: 0,
        draws: 0,
        losses: 0,
      },
    });

    return { homeTeam, awayTeam };
  }

  let fixtureCounter = 1;

  // Helper to create a verified match fixture with completed booking outcomes
  async function createVerifiedMatchFixture(params: {
    homeTeamId: string;
    awayTeamId: string;
    homeScore: number;
    awayScore: number;
    verificationMethod:
      | "UNANIMOUS"
      | "MAJORITY"
      | "CAPTAINS_AGREED"
      | "ADMIN_RESOLVED";
    matchStatus?: "VERIFIED" | "SCHEDULED" | "CANCELLED";
    bookingOutcomeType?: "COMPLETED" | "NO_SHOW";
  }) {
    const dayOffset = ++fixtureCounter;
    const startAt = new Date(Date.UTC(2026, 8, dayOffset, 18, 0, 0));
    const endAt = new Date(Date.UTC(2026, 8, dayOffset, 19, 30, 0));

    const hAvail = await prisma.teamAvailability.create({
      data: {
        teamId: params.homeTeamId,
        createdById: homeCaptainId,
        startAt,
        endAt,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        eloTolerance: 150,
        expiresAt: startAt,
        status: "MATCHED",
      },
    });

    const aAvail = await prisma.teamAvailability.create({
      data: {
        teamId: params.awayTeamId,
        createdById: awayCaptainId,
        startAt,
        endAt,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        eloTolerance: 150,
        expiresAt: startAt,
        status: "MATCHED",
      },
    });

    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerTeamId: params.homeTeamId,
        opponentTeamId: params.awayTeamId,
        challengerAvailabilityId: hAvail.id,
        opponentAvailabilityId: aAvail.id,
        status: "ACCEPTED",
        format: "FIVE_A_SIDE",
        organizerUserId,
        startAt,
        endAt,
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        responseDeadline: new Date(Date.now() + 86400000),
        bookingDeadline: new Date(Date.now() + 86400000),
      },
    });

    const booking = await prisma.booking.create({
      data: {
        pitchId,
        startAt,
        endAt,
        status: "CONFIRMED",
        organizerUserId,
        challengerTeamId: params.homeTeamId,
        opponentTeamId: params.awayTeamId,
        priceAmountMinor: 400000,
        currency: "DZD",
        paymentStatus: "UNPAID",
        ownerResponseDeadline: new Date(Date.now() + 86400000),
        confirmedAt: new Date(),
        challengeId: challenge.id,
      },
    });
    createdBookingIds.push(booking.id);

    // Create completed (or no_show) outcome report
    const outcomeType = params.bookingOutcomeType ?? "COMPLETED";
    await prisma.bookingOutcomeReport.create({
      data: {
        bookingId: booking.id,
        ownerId: pitchOwnerId,
        reportedAt: new Date(),
        teamOutcomes: {
          create: [
            {
              bookingId: booking.id,
              teamId: params.homeTeamId,
              type: outcomeType,
              state: "RESOLVED",
              responseDeadline: new Date(Date.now() + 86400000),
            },
            {
              bookingId: booking.id,
              teamId: params.awayTeamId,
              type: outcomeType,
              state: "RESOLVED",
              responseDeadline: new Date(Date.now() + 86400000),
            },
          ],
        },
      },
    });

    const match = await prisma.match.create({
      data: {
        bookingId: booking.id,
        homeTeamId: params.homeTeamId,
        awayTeamId: params.awayTeamId,
        homeCaptainId,
        awayCaptainId,
        pitchOwnerId,
        startAt,
        endAt,
        format: "FIVE_A_SIDE",
        status: params.matchStatus ?? "VERIFIED",
        participants: {
          create: [
            {
              teamId: params.homeTeamId,
              captainId: homeCaptainId,
              role: "HOME",
            },
            {
              teamId: params.awayTeamId,
              captainId: awayCaptainId,
              role: "AWAY",
            },
          ],
        },
      },
    });
    createdMatchIds.push(match.id);

    // Create MatchResult record if verified
    if (params.matchStatus !== "SCHEDULED") {
      await prisma.matchResult.create({
        data: {
          matchId: match.id,
          homeScore: params.homeScore,
          awayScore: params.awayScore,
          verificationMethod: params.verificationMethod,
          verifiedAt: new Date(),
          verifiedById:
            params.verificationMethod === "ADMIN_RESOLVED" ? pitchOwnerId : null,
        },
      });
    }

    return { match, booking };
  }

  // -------------------------------------------------------------------------
  // 1. Verification Methods & Zero-Sum Delta
  // -------------------------------------------------------------------------
  describe("Verification Methods & Zero-Sum Delta", () => {
    it("applies ratings for UNANIMOUS verification with home win and zero-sum delta", async () => {
      const { homeTeam, awayTeam } = await createTeamPair(1200, 1150);
      const { match } = await createVerifiedMatchFixture({
        homeTeamId: homeTeam.id,
        awayTeamId: awayTeam.id,
        homeScore: 3,
        awayScore: 1,
        verificationMethod: "UNANIMOUS",
      });

      const histories = await matchesService.applyMatchResultRatings(match.id);
      expect(histories).toHaveLength(2);

      const homeRating = await prisma.teamRating.findUnique({
        where: { teamId: homeTeam.id },
      });
      const awayRating = await prisma.teamRating.findUnique({
        where: { teamId: awayTeam.id },
      });

      expect(homeRating?.matchesPlayed).toBe(1);
      expect(homeRating?.wins).toBe(1);
      expect(homeRating?.losses).toBe(0);
      expect(homeRating?.draws).toBe(0);

      expect(awayRating?.matchesPlayed).toBe(1);
      expect(awayRating?.wins).toBe(0);
      expect(awayRating?.losses).toBe(1);
      expect(awayRating?.draws).toBe(0);

      // Verify zero-sum delta
      const homeDelta = homeRating!.rating - 1200;
      const awayDelta = awayRating!.rating - 1150;
      expect(homeDelta + awayDelta).toBe(0);
      expect(homeDelta).toBeGreaterThan(0);

      // Verify MatchResult marked ratingAppliedAt
      const updatedResult = await prisma.matchResult.findUnique({
        where: { matchId: match.id },
      });
      expect(updatedResult?.ratingAppliedAt).not.toBeNull();
    });

    it("applies ratings for MAJORITY verification with away win and zero-sum delta", async () => {
      const { homeTeam, awayTeam } = await createTeamPair(1100, 1100);
      const { match } = await createVerifiedMatchFixture({
        homeTeamId: homeTeam.id,
        awayTeamId: awayTeam.id,
        homeScore: 0,
        awayScore: 2,
        verificationMethod: "MAJORITY",
      });

      const histories = await matchesService.applyMatchResultRatings(match.id);
      expect(histories).toHaveLength(2);

      const homeRating = await prisma.teamRating.findUnique({
        where: { teamId: homeTeam.id },
      });
      const awayRating = await prisma.teamRating.findUnique({
        where: { teamId: awayTeam.id },
      });

      expect(homeRating?.wins).toBe(0);
      expect(homeRating?.losses).toBe(1);
      expect(awayRating?.wins).toBe(1);
      expect(awayRating?.losses).toBe(0);

      const homeDelta = homeRating!.rating - 1100;
      const awayDelta = awayRating!.rating - 1100;
      expect(homeDelta + awayDelta).toBe(0);
      expect(awayDelta).toBe(16); // equal rating k=32 win -> +16
    });

    it("applies ratings for CAPTAINS_AGREED verification with a draw (0.5 actual score)", async () => {
      const { homeTeam, awayTeam } = await createTeamPair(1200, 1200);
      const { match } = await createVerifiedMatchFixture({
        homeTeamId: homeTeam.id,
        awayTeamId: awayTeam.id,
        homeScore: 1,
        awayScore: 1,
        verificationMethod: "CAPTAINS_AGREED",
      });

      const histories = await matchesService.applyMatchResultRatings(match.id);
      expect(histories).toHaveLength(2);

      const homeRating = await prisma.teamRating.findUnique({
        where: { teamId: homeTeam.id },
      });
      const awayRating = await prisma.teamRating.findUnique({
        where: { teamId: awayTeam.id },
      });

      expect(homeRating?.matchesPlayed).toBe(1);
      expect(homeRating?.draws).toBe(1);
      expect(homeRating?.wins).toBe(0);
      expect(homeRating?.losses).toBe(0);

      expect(awayRating?.matchesPlayed).toBe(1);
      expect(awayRating?.draws).toBe(1);
      expect(awayRating?.wins).toBe(0);
      expect(awayRating?.losses).toBe(0);

      // Equal ratings draw -> 0 delta for both
      expect(homeRating?.rating).toBe(1200);
      expect(awayRating?.rating).toBe(1200);

      const homeHist = histories.find((h) => h.teamId === homeTeam.id);
      expect(Number(homeHist?.actualScore)).toBe(0.5);
      expect(homeHist?.ratingChange).toBe(0);
    });

    it("applies ratings for ADMIN_RESOLVED verification with an upset win", async () => {
      // Underdog (1000) beats Favorite (1300)
      const { homeTeam, awayTeam } = await createTeamPair(1000, 1300);
      const { match } = await createVerifiedMatchFixture({
        homeTeamId: homeTeam.id,
        awayTeamId: awayTeam.id,
        homeScore: 2,
        awayScore: 1,
        verificationMethod: "ADMIN_RESOLVED",
      });

      const histories = await matchesService.applyMatchResultRatings(match.id);
      expect(histories).toHaveLength(2);

      const homeRating = await prisma.teamRating.findUnique({
        where: { teamId: homeTeam.id },
      });
      const awayRating = await prisma.teamRating.findUnique({
        where: { teamId: awayTeam.id },
      });

      // Upset should produce large rating delta (> 25 with K=32)
      const homeDelta = homeRating!.rating - 1000;
      const awayDelta = awayRating!.rating - 1300;
      expect(homeDelta + awayDelta).toBe(0);
      expect(homeDelta).toBeGreaterThanOrEqual(27);
      expect(awayDelta).toBeLessThanOrEqual(-27);
    });
  });

  // -------------------------------------------------------------------------
  // 2. Retry & Idempotency
  // -------------------------------------------------------------------------
  describe("Retry & Idempotency", () => {
    it("returns existing histories unchanged on retry without updating ratings further", async () => {
      const { homeTeam, awayTeam } = await createTeamPair(1150, 1150);
      const { match } = await createVerifiedMatchFixture({
        homeTeamId: homeTeam.id,
        awayTeamId: awayTeam.id,
        homeScore: 2,
        awayScore: 0,
        verificationMethod: "UNANIMOUS",
      });

      // First application
      const firstHistories = await matchesService.applyMatchResultRatings(match.id);
      expect(firstHistories).toHaveLength(2);

      const homeAfterFirst = await prisma.teamRating.findUnique({
        where: { teamId: homeTeam.id },
      });
      const awayAfterFirst = await prisma.teamRating.findUnique({
        where: { teamId: awayTeam.id },
      });

      // Second application (retry)
      const secondHistories = await matchesService.applyMatchResultRatings(match.id);
      expect(secondHistories).toHaveLength(2);
      expect(secondHistories.map((h) => h.id).sort()).toEqual(
        firstHistories.map((h) => h.id).sort(),
      );

      const homeAfterSecond = await prisma.teamRating.findUnique({
        where: { teamId: homeTeam.id },
      });
      const awayAfterSecond = await prisma.teamRating.findUnique({
        where: { teamId: awayTeam.id },
      });

      expect(homeAfterSecond?.rating).toBe(homeAfterFirst?.rating);
      expect(homeAfterSecond?.matchesPlayed).toBe(homeAfterFirst?.matchesPlayed);
      expect(awayAfterSecond?.rating).toBe(awayAfterFirst?.rating);
      expect(awayAfterSecond?.matchesPlayed).toBe(awayAfterFirst?.matchesPlayed);

      // Verify total histories for this match in database is exactly 2
      const totalHistories = await prisma.ratingHistory.count({
        where: { matchId: match.id },
      });
      expect(totalHistories).toBe(2);
    });
  });

  // -------------------------------------------------------------------------
  // 3. Concurrent Replay
  // -------------------------------------------------------------------------
  describe("Concurrent Replay", () => {
    it("handles parallel concurrent apply calls atomically with exactly one rating change", async () => {
      const { homeTeam, awayTeam } = await createTeamPair(1200, 1200);
      const { match } = await createVerifiedMatchFixture({
        homeTeamId: homeTeam.id,
        awayTeamId: awayTeam.id,
        homeScore: 3,
        awayScore: 0,
        verificationMethod: "UNANIMOUS",
      });

      // Launch 3 concurrent applications of the same match
      const results = await Promise.all([
        matchesService.applyMatchResultRatings(match.id),
        matchesService.applyMatchResultRatings(match.id),
        matchesService.applyMatchResultRatings(match.id),
      ]);

      for (const res of results) {
        expect(res).toHaveLength(2);
      }

      // Assert exactly 2 histories in DB
      const dbHistories = await prisma.ratingHistory.findMany({
        where: { matchId: match.id },
      });
      expect(dbHistories).toHaveLength(2);

      // Assert team records were incremented exactly ONCE
      const homeRating = await prisma.teamRating.findUnique({
        where: { teamId: homeTeam.id },
      });
      const awayRating = await prisma.teamRating.findUnique({
        where: { teamId: awayTeam.id },
      });

      expect(homeRating?.matchesPlayed).toBe(1);
      expect(homeRating?.wins).toBe(1);
      expect(homeRating?.rating).toBe(1216);

      expect(awayRating?.matchesPlayed).toBe(1);
      expect(awayRating?.losses).toBe(1);
      expect(awayRating?.rating).toBe(1184);
    });
  });

  // -------------------------------------------------------------------------
  // 4. Atomic Rollback
  // -------------------------------------------------------------------------
  describe("Atomic Rollback", () => {
    it("rolls back team ratings, history rows, and match marker if transaction aborts", async () => {
      const { homeTeam, awayTeam } = await createTeamPair(1200, 1200);
      const { match } = await createVerifiedMatchFixture({
        homeTeamId: homeTeam.id,
        awayTeamId: awayTeam.id,
        homeScore: 1,
        awayScore: 0,
        verificationMethod: "UNANIMOUS",
      });

      // Execute inside an intentional transaction that throws after calling ratingsService
      await expect(
        prisma.$transaction(async (tx) => {
          await ratingsService.applyVerifiedResult(
            {
              matchId: match.id,
              homeTeamId: homeTeam.id,
              awayTeamId: awayTeam.id,
              homeScore: 1,
              awayScore: 0,
              verificationMethod: "UNANIMOUS",
            },
            tx,
          );
          // Simulate downstream failure
          throw new Error("Simulated failure to force transaction rollback");
        }),
      ).rejects.toThrow("Simulated failure to force transaction rollback");

      // Verify database state: ratings must remain pre-match values
      const homeRating = await prisma.teamRating.findUnique({
        where: { teamId: homeTeam.id },
      });
      const awayRating = await prisma.teamRating.findUnique({
        where: { teamId: awayTeam.id },
      });

      expect(homeRating?.rating).toBe(1200);
      expect(homeRating?.matchesPlayed).toBe(0);
      expect(awayRating?.rating).toBe(1200);
      expect(awayRating?.matchesPlayed).toBe(0);

      // Verify no histories exist
      const histories = await prisma.ratingHistory.findMany({
        where: { matchId: match.id },
      });
      expect(histories).toHaveLength(0);

      // Verify MatchResult ratingAppliedAt is still null
      const result = await prisma.matchResult.findUnique({
        where: { matchId: match.id },
      });
      expect(result?.ratingAppliedAt).toBeNull();
    });
  });

  // -------------------------------------------------------------------------
  // 5. Guardrails (409 Conflict)
  // -------------------------------------------------------------------------
  describe("Guardrails (Cancelled, Unverified, No-Show)", () => {
    it("returns 409 and never changes ratings for CANCELLED match", async () => {
      const { homeTeam, awayTeam } = await createTeamPair(1200, 1200);
      const { match } = await createVerifiedMatchFixture({
        homeTeamId: homeTeam.id,
        awayTeamId: awayTeam.id,
        homeScore: 2,
        awayScore: 1,
        verificationMethod: "UNANIMOUS",
        matchStatus: "CANCELLED",
      });

      await expect(
        matchesService.applyMatchResultRatings(match.id),
      ).rejects.toThrowError(
        expect.objectContaining({
          status: 409,
          code: "STATE_CONFLICT",
        }),
      );

      const homeRating = await prisma.teamRating.findUnique({
        where: { teamId: homeTeam.id },
      });
      expect(homeRating?.rating).toBe(1200);
      expect(homeRating?.matchesPlayed).toBe(0);
    });

    it("returns 409 and never changes ratings for unverified (SCHEDULED) match", async () => {
      const { homeTeam, awayTeam } = await createTeamPair(1200, 1200);
      const { match } = await createVerifiedMatchFixture({
        homeTeamId: homeTeam.id,
        awayTeamId: awayTeam.id,
        homeScore: 2,
        awayScore: 1,
        verificationMethod: "UNANIMOUS",
        matchStatus: "SCHEDULED",
      });

      await expect(
        matchesService.applyMatchResultRatings(match.id),
      ).rejects.toThrowError(
        expect.objectContaining({
          status: 409,
          code: "STATE_CONFLICT",
        }),
      );

      const homeRating = await prisma.teamRating.findUnique({
        where: { teamId: homeTeam.id },
      });
      expect(homeRating?.rating).toBe(1200);
      expect(homeRating?.matchesPlayed).toBe(0);
    });

    it("returns 409 and never changes ratings for NO_SHOW booking outcome", async () => {
      const { homeTeam, awayTeam } = await createTeamPair(1200, 1200);
      const { match } = await createVerifiedMatchFixture({
        homeTeamId: homeTeam.id,
        awayTeamId: awayTeam.id,
        homeScore: 3,
        awayScore: 0,
        verificationMethod: "UNANIMOUS",
        bookingOutcomeType: "NO_SHOW",
      });

      await expect(
        matchesService.applyMatchResultRatings(match.id),
      ).rejects.toThrowError(
        expect.objectContaining({
          status: 409,
          code: "STATE_CONFLICT",
        }),
      );

      const homeRating = await prisma.teamRating.findUnique({
        where: { teamId: homeTeam.id },
      });
      expect(homeRating?.rating).toBe(1200);
      expect(homeRating?.matchesPlayed).toBe(0);
    });
  });
});
