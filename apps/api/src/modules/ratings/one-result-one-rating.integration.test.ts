/**
 * Integration Test Suite for Idempotent Elo Application and One-Result-One-Rating Invariant (M12-T06)
 *
 * Verifies:
 * 1. End-to-end integration scenario creating two teams and a verified result through service/API boundaries.
 * 2. Concurrent invocation of unanimous verification, deadline processing, and admin replay.
 * 3. Exact database invariants:
 *    - Exactly two histories per verified match (one per team).
 *    - Exactly one update per team record.
 *    - Zero-sum Elo rating delta: (deltaHome + deltaAway === 0).
 *    - Correct W/D/L record updates.
 *    - Stable leaderboard and standings across repeated queries.
 * 4. Migration & data invariant query:
 *    - Every VERIFIED match has zero or two histories, never one.
 *    - Zero rating histories is documented and logged as a repairable pre-application state.
 *    - Exactly one rating history is detected as a fatal invariant violation.
 */

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../../lib/prisma";
import { withTransaction } from "../../lib/transaction";
import * as bookingsService from "../bookings/bookings.service";
import * as matchesService from "../matches/matches.service";
import * as ratingsService from "./ratings.service";

// Replays Elo for a Match's stored MatchResult (the removed matches.service wrapper's job).
async function applyRatings(matchId: string) {
  return withTransaction(async (tx) => {
    const match = await tx.match.findUniqueOrThrow({ where: { id: matchId }, include: { result: true } });
    const result = match.result!;
    const histories = await ratingsService.applyVerifiedResult(
      {
        matchId,
        homeTeamId: match.homeTeamId,
        awayTeamId: match.awayTeamId,
        homeScore: result.homeScore,
        awayScore: result.awayScore,
        verificationMethod: result.verificationMethod,
      },
      tx,
    );
    await tx.matchResult.update({ where: { matchId }, data: { ratingAppliedAt: new Date() } });
    return histories;
  });
}

describe("one-result-one-rating invariant & idempotent Elo application (integration - M12-T06)", { timeout: 60000 }, () => {
  const runId = randomUUID().slice(0, 8);
  const dayOffset = Math.floor(Math.random() * 4000) + 200;
  const baseTime = new Date(Date.UTC(2028, 5, dayOffset, 14, 0, 0));

  let pitchOwnerId: string;
  let homeCaptainId: string;
  let awayCaptainId: string;

  let pitchId: string;
  let homeTeamId: string;
  let awayTeamId: string;

  const createdMatchIds: string[] = [];
  const createdBookingIds: string[] = [];
  const createdChallengeIds: string[] = [];
  const createdAvailIds: string[] = [];
  const createdTeamIds: string[] = [];
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    // 1. Create Users
    const [owner, homeCap, awayCap] = await Promise.all([
      prisma.user.create({
        data: {
          email: `owner-${runId}@example.test`,
          passwordHash: "hash-test",
          displayName: `Pitch Owner ${runId}`,
          roles: ["PITCH_OWNER"],
          lat: 36.75,
          lng: 3.05,
        },
      }),
      prisma.user.create({
        data: {
          email: `home-cap-${runId}@example.test`,
          passwordHash: "hash-test",
          displayName: `Home Captain ${runId}`,
          roles: ["PLAYER"],
          lat: 36.75,
          lng: 3.05,
        },
      }),
      prisma.user.create({
        data: {
          email: `away-cap-${runId}@example.test`,
          passwordHash: "hash-test",
          displayName: `Away Captain ${runId}`,
          roles: ["PLAYER"],
          lat: 36.75,
          lng: 3.05,
        },
      }),
    ]);

    pitchOwnerId = owner.id;
    homeCaptainId = homeCap.id;
    awayCaptainId = awayCap.id;
    createdUserIds.push(owner.id, homeCap.id, awayCap.id);

    // 2. Create Pitch (Algiers)
    const pitch = await prisma.pitch.create({
      data: {
        ownerId: pitchOwnerId,
        name: `M12 Arena ${runId}`,
        city: "Algiers",
        address: "123 Hydra Boulevard, Algiers",
        surface: "ARTIFICIAL_TURF",
        currency: "DZD",
        lat: 36.7525,
        lng: 3.042,
        isActive: true,
      },
    });
    pitchId = pitch.id;

    // 3. Create Teams (Algiers)
    const [hTeam, aTeam] = await Promise.all([
      prisma.team.create({
        data: {
          name: `Home Lions FC ${runId}`,
          lat: 36.75,
          lng: 3.05,
          status: "ACTIVE",
          members: {
            create: [
              {
                userId: homeCaptainId,
                role: "CAPTAIN",
                status: "ACTIVE",
              },
            ],
          },
        },
      }),
      prisma.team.create({
        data: {
          name: `Away Eagles FC ${runId}`,
          lat: 36.75,
          lng: 3.05,
          status: "ACTIVE",
          members: {
            create: [
              {
                userId: awayCaptainId,
                role: "CAPTAIN",
                status: "ACTIVE",
              },
            ],
          },
        },
      }),
    ]);

    homeTeamId = hTeam.id;
    awayTeamId = aTeam.id;
    createdTeamIds.push(hTeam.id, aTeam.id);

    // 4. Two Teams that have played before, so this isn't a first result: Home 1400, Away 1350
    await Promise.all([
      prisma.teamRating.upsert({
        where: { teamId: homeTeamId },
        create: {
          teamId: homeTeamId,
          rating: 1400,
          matchesPlayed: 10,
          wins: 0,
          draws: 0,
          losses: 0,
        },
        update: {
          rating: 1400,
          matchesPlayed: 10,
          wins: 0,
          draws: 0,
          losses: 0,
        },
      }),
      prisma.teamRating.upsert({
        where: { teamId: awayTeamId },
        create: {
          teamId: awayTeamId,
          rating: 1350,
          matchesPlayed: 10,
          wins: 0,
          draws: 0,
          losses: 0,
        },
        update: {
          rating: 1350,
          matchesPlayed: 10,
          wins: 0,
          draws: 0,
          losses: 0,
        },
      }),
    ]);
  });

  afterAll(async () => {
    try {
      if (createdMatchIds.length > 0) {
        await prisma.ratingHistory.deleteMany({
          where: { matchId: { in: createdMatchIds } },
        });
        await prisma.matchResultSubmission.deleteMany({
          where: { matchId: { in: createdMatchIds } },
        });
        await prisma.matchResultDispute.deleteMany({
          where: { matchId: { in: createdMatchIds } },
        });
        await prisma.matchConsensusWindow.deleteMany({
          where: { matchId: { in: createdMatchIds } },
        });
        await prisma.matchResult.deleteMany({
          where: { matchId: { in: createdMatchIds } },
        });
        await prisma.matchParticipant.deleteMany({
          where: { matchId: { in: createdMatchIds } },
        });
        await prisma.matchLineupSnapshot.deleteMany({
          where: { matchId: { in: createdMatchIds } },
        });
        await prisma.match.deleteMany({
          where: { id: { in: createdMatchIds } },
        });
      }

      if (createdBookingIds.length > 0) {
        await prisma.bookingOutcomeDispute.deleteMany({
          where: { teamOutcome: { bookingId: { in: createdBookingIds } } },
        });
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

      if (createdChallengeIds.length > 0) {
        await prisma.matchChallenge.deleteMany({
          where: { id: { in: createdChallengeIds } },
        });
      }

      if (createdAvailIds.length > 0) {
        await prisma.teamAvailability.deleteMany({
          where: { id: { in: createdAvailIds } },
        });
      }

      if (createdTeamIds.length > 0) {
        await prisma.ratingHistory.deleteMany({
          where: {
            OR: [
              { teamId: { in: createdTeamIds } },
              { opponentTeamId: { in: createdTeamIds } },
            ],
          },
        });
        await prisma.teamRating.deleteMany({
          where: { teamId: { in: createdTeamIds } },
        });
        await prisma.teamMembership.deleteMany({
          where: { teamId: { in: createdTeamIds } },
        });
        await prisma.team.deleteMany({
          where: { id: { in: createdTeamIds } },
        });
      }

      if (pitchId) {
        await prisma.pitch.deleteMany({
          where: { id: pitchId },
        });
      }

      if (createdUserIds.length > 0) {
        await prisma.user.deleteMany({
          where: { id: { in: createdUserIds } },
        });
      }
    } catch {
      // Best-effort cleanup
    }
  });

  async function createFixtureMatch(opts: {
    start: Date;
    end: Date;
  }): Promise<{ matchId: string; bookingId: string }> {
    const hAvail = await prisma.teamAvailability.create({
      data: {
        teamId: homeTeamId,
        createdById: homeCaptainId,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        eloTolerance: 300,
        startAt: opts.start,
        endAt: opts.end,
        expiresAt: opts.start,
        status: "MATCHED",
      },
    });
    createdAvailIds.push(hAvail.id);

    const aAvail = await prisma.teamAvailability.create({
      data: {
        teamId: awayTeamId,
        createdById: awayCaptainId,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        eloTolerance: 300,
        startAt: opts.start,
        endAt: opts.end,
        expiresAt: opts.start,
        status: "MATCHED",
      },
    });
    createdAvailIds.push(aAvail.id);

    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerTeamId: homeTeamId,
        opponentTeamId: awayTeamId,
        challengerAvailabilityId: hAvail.id,
        opponentAvailabilityId: aAvail.id,
        organizerUserId: homeCaptainId,
        format: "FIVE_A_SIDE",
        startAt: opts.start,
        endAt: opts.end,
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        status: "ACCEPTED",
        responseDeadline: new Date(opts.start.getTime() - 3600000),
        bookingDeadline: new Date(opts.start.getTime() - 1800000),
      },
    });
    createdChallengeIds.push(challenge.id);

    const booking = await prisma.booking.create({
      data: {
        pitchId,
        challengeId: challenge.id,
        organizerUserId: homeCaptainId,
        challengerTeamId: homeTeamId,
        opponentTeamId: awayTeamId,
        startAt: opts.start,
        endAt: opts.end,
        priceAmountMinor: 400000,
        currency: "DZD",
        status: "CONFIRMED",
        paymentStatus: "UNPAID",
        ownerResponseDeadline: new Date(opts.start.getTime() - 1800000),
        confirmedAt: new Date(opts.start.getTime() - 3600000),
      },
    });
    createdBookingIds.push(booking.id);

    const matchSummary = await matchesService.scheduleFromConfirmedBooking({
      bookingId: booking.id,
      homeTeamId,
      awayTeamId,
      homeCaptainId,
      awayCaptainId,
      pitchOwnerId,
      startAt: opts.start,
      endAt: opts.end,
      format: "FIVE_A_SIDE",
    });
    createdMatchIds.push(matchSummary.id);

    // Create booking outcome report so that assertBookingOutcomesPermitVerification permits verification
    const outcomeReportTime = new Date(opts.end.getTime() + 1800000);
    const report = await bookingsService.reportBookingOutcome(
      pitchOwnerId,
      booking.id,
      {
        notes: "Match completed normally",
        outcomes: [
          { teamId: homeTeamId, type: "COMPLETED" },
          { teamId: awayTeamId, type: "COMPLETED" },
        ],
      },
      outcomeReportTime,
    );

    const outcomes = report.teamOutcomes ?? [];
    const homeOutcome = outcomes.find((o) => o.teamId === homeTeamId);
    const awayOutcome = outcomes.find((o) => o.teamId === awayTeamId);
    if (homeOutcome && awayOutcome) {
      await bookingsService.acceptTeamOutcome(homeCaptainId, homeOutcome.id);
      await bookingsService.acceptTeamOutcome(awayCaptainId, awayOutcome.id);
    }

    return { matchId: matchSummary.id, bookingId: booking.id };
  }

  // ---------------------------------------------------------------------------
  // 1. Invariant Query Tests
  // ---------------------------------------------------------------------------

  describe("1. Data Invariant Query (zero or two histories, never one)", () => {
    it("recognizes 0 histories as a valid, repairable pre-application state and exposes it in logs", async () => {
      const matchStart = new Date(baseTime.getTime() + 3600000);
      const matchEnd = new Date(baseTime.getTime() + 7200000);
      const { matchId } = await createFixtureMatch({ start: matchStart, end: matchEnd });

      // Mark match as VERIFIED without creating rating histories (simulating pre-application state)
      await prisma.match.update({
        where: { id: matchId },
        data: { status: "VERIFIED" },
      });

      const invariantResult = await ratingsService.verifyMatchRatingHistoryInvariants(matchId);

      expect(invariantResult.valid).toBe(true);
      expect(invariantResult.violations).toHaveLength(0);
      expect(invariantResult.repairablePreApplicationMatches).toEqual(
        expect.arrayContaining([{ matchId }]),
      );

      // Revert status for clean test isolation
      await prisma.match.update({
        where: { id: matchId },
        data: { status: "SCHEDULED" },
      });
    });

    it("detects 1 history as a fatal invariant violation", async () => {
      const matchStart = new Date(baseTime.getTime() + 14400000);
      const matchEnd = new Date(baseTime.getTime() + 18000000);
      const { matchId } = await createFixtureMatch({ start: matchStart, end: matchEnd });

      // Put match in VERIFIED with exactly ONE history
      await prisma.match.update({
        where: { id: matchId },
        data: { status: "VERIFIED" },
      });

      const orphanHistory = await prisma.ratingHistory.create({
        data: {
          matchId,
          teamId: homeTeamId,
          opponentTeamId: awayTeamId,
          ratingBefore: 1400,
          expectedScore: 0.75,
          actualScore: 1.0,
          ratingChange: 8,
          ratingAfter: 1408,
        },
      });

      const invariantResult = await ratingsService.verifyMatchRatingHistoryInvariants(matchId);

      expect(invariantResult.valid).toBe(false);
      expect(invariantResult.violations).toHaveLength(1);
      expect(invariantResult.violations[0]).toMatchObject({
        matchId,
        historyCount: 1,
        teamIds: [homeTeamId],
      });

      // Cleanup corrupted history and reset match
      await prisma.ratingHistory.delete({ where: { id: orphanHistory.id } });
      await prisma.match.update({
        where: { id: matchId },
        data: { status: "SCHEDULED" },
      });
    });
  });

  // ---------------------------------------------------------------------------
  // 2. End-to-End Concurrency & Idempotency Scenario
  // ---------------------------------------------------------------------------

  describe("2. End-to-End Concurrency: Unanimous Verification, Deadline Processing, Admin Replay", () => {
    it("ensures exactly two histories, one update per team, zero-sum delta, correct W/D/L, and stable leaderboard under concurrent execution", async () => {
      const matchStart = new Date(baseTime.getTime() + 25000000);
      const matchEnd = new Date(baseTime.getTime() + 28600000);
      const submissionTime = new Date(matchEnd.getTime() + 3600000);
      const deadlinePassedTime = new Date(matchEnd.getTime() + 50 * 3600 * 1000);

      const { matchId } = await createFixtureMatch({ start: matchStart, end: matchEnd });

      // Pre-condition: check initial team ratings
      const initialRatingHome = await prisma.teamRating.findUniqueOrThrow({ where: { teamId: homeTeamId } });
      const initialRatingAway = await prisma.teamRating.findUniqueOrThrow({ where: { teamId: awayTeamId } });

      expect(initialRatingHome.rating).toBe(1400);
      expect(initialRatingHome.matchesPlayed).toBe(10);
      expect(initialRatingAway.rating).toBe(1350);
      expect(initialRatingAway.matchesPlayed).toBe(10);

      // Home captain and away captain submit matching score: Home 3 - Away 1
      await matchesService.submitResult(
        homeCaptainId,
        matchId,
        { homeScore: 3, awayScore: 1 },
        `sub-home-${runId}`,
        submissionTime,
      );
      await matchesService.submitResult(
        awayCaptainId,
        matchId,
        { homeScore: 3, awayScore: 1 },
        `sub-away-${runId}`,
        submissionTime,
      );

      // Match is now awaiting pitch owner submission or deadline processing
      const matchBeforeUnanimous = await prisma.match.findUniqueOrThrow({
        where: { id: matchId },
        include: { resultSubmissions: true },
      });
      expect(matchBeforeUnanimous.resultSubmissions).toHaveLength(2);

      // Concurrently invoke:
      // 1. Pitch owner submits matching score (unanimous verification triggered)
      // 2. Background deadline processing runs for deadlinePassedTime
      // 3. Admin replay #1
      // 4. Admin replay #2
      // 5. Direct ratingsService application
      const concurrentOperations = [
        matchesService.submitResult(
          pitchOwnerId,
          matchId,
          { homeScore: 3, awayScore: 1 },
          `sub-owner-${runId}`,
          submissionTime,
        ),
        matchesService.processResultDeadlines(deadlinePassedTime),
        applyRatings(matchId),
        applyRatings(matchId),
        ratingsService.applyVerifiedResult({
          matchId,
          homeTeamId,
          awayTeamId,
          homeScore: 3,
          awayScore: 1,
          verificationMethod: "UNANIMOUS",
        }),
      ];

      const results = await Promise.allSettled(concurrentOperations);

      // Verify that at least the unanimous submission succeeded
      const submissionResult = results[0];
      expect(submissionResult).toBeDefined();
      expect(submissionResult?.status).toBe("fulfilled");

      // Verify any fulfilled admin replays returned the correct history entries
      for (const res of results) {
        if (res.status === "fulfilled" && Array.isArray(res.value)) {
          expect(res.value.length).toBe(2);
        }
      }

      // -----------------------------------------------------------------------
      // Invariant Assertions
      // -----------------------------------------------------------------------

      // Invariant 1: Exactly two histories in rating_histories
      const histories = await prisma.ratingHistory.findMany({
        where: { matchId },
        orderBy: { teamId: "asc" },
      });
      expect(histories).toHaveLength(2);

      const homeHistory = histories.find((h) => h.teamId === homeTeamId);
      const awayHistory = histories.find((h) => h.teamId === awayTeamId);
      expect(homeHistory).toBeDefined();
      expect(awayHistory).toBeDefined();

      expect(homeHistory?.opponentTeamId).toBe(awayTeamId);
      expect(awayHistory?.opponentTeamId).toBe(homeTeamId);

      // Invariant 2: One update per team
      const updatedRatingHome = await prisma.teamRating.findUniqueOrThrow({ where: { teamId: homeTeamId } });
      const updatedRatingAway = await prisma.teamRating.findUniqueOrThrow({ where: { teamId: awayTeamId } });

      expect(updatedRatingHome.matchesPlayed).toBe(initialRatingHome.matchesPlayed + 1);
      expect(updatedRatingAway.matchesPlayed).toBe(initialRatingAway.matchesPlayed + 1);

      expect(updatedRatingHome.rating).toBe(homeHistory?.ratingAfter);
      expect(updatedRatingAway.rating).toBe(awayHistory?.ratingAfter);

      expect(homeHistory?.ratingBefore).toBe(initialRatingHome.rating);
      expect(awayHistory?.ratingBefore).toBe(initialRatingAway.rating);

      // Invariant 3: Zero-sum delta
      expect(homeHistory!.ratingChange + awayHistory!.ratingChange).toBe(0);
      expect(updatedRatingHome.rating - initialRatingHome.rating).toBe(homeHistory!.ratingChange);
      expect(updatedRatingAway.rating - initialRatingAway.rating).toBe(awayHistory!.ratingChange);

      // Invariant 4: Correct W/D/L (Home won 3-1)
      expect(updatedRatingHome.wins).toBe(initialRatingHome.wins + 1);
      expect(updatedRatingHome.draws).toBe(initialRatingHome.draws);
      expect(updatedRatingHome.losses).toBe(initialRatingHome.losses);

      expect(updatedRatingAway.wins).toBe(initialRatingAway.wins);
      expect(updatedRatingAway.draws).toBe(initialRatingAway.draws);
      expect(updatedRatingAway.losses).toBe(initialRatingAway.losses + 1);

      // Invariant 5: Data Invariant Query Check
      const invariantCheck = await ratingsService.verifyMatchRatingHistoryInvariants(matchId);
      expect(invariantCheck.valid).toBe(true);
      expect(invariantCheck.violations).toHaveLength(0);
      expect(invariantCheck.repairablePreApplicationMatches).toHaveLength(0);

      // Invariant 6: Stable Leaderboard
      const leaderboard1 = await ratingsService.getLeaderboard({ area: "algiers", page: 1, pageSize: 100 });
      const leaderboard2 = await ratingsService.getLeaderboard({ area: "algiers", page: 1, pageSize: 100 });

      const toComparable = (items: typeof leaderboard1.items) =>
        items.map((i) => ({
          rank: i.rank,
          teamId: i.team.id,
          teamName: i.team.name,
          rating: i.rating,
          matchesPlayed: i.matchesPlayed,
          wins: i.wins,
          draws: i.draws,
          losses: i.losses,
          reliabilityLabel: i.reliability?.label ?? null,
        }));

      expect(toComparable(leaderboard1.items)).toEqual(toComparable(leaderboard2.items));

      const homeEntry = leaderboard1.items.find((item) => item.team.id === homeTeamId);
      const awayEntry = leaderboard1.items.find((item) => item.team.id === awayTeamId);

      expect(homeEntry).toBeDefined();
      expect(awayEntry).toBeDefined();
      expect(homeEntry?.rating).toBe(updatedRatingHome.rating);
      expect(awayEntry?.rating).toBe(updatedRatingAway.rating);
      expect(homeEntry!.rank).toBeLessThan(awayEntry!.rank);
    });

    it("handles subsequent admin replays idempotently without double-applying rating deltas", async () => {
      const matchStart = new Date(baseTime.getTime() + 35000000);
      const matchEnd = new Date(baseTime.getTime() + 38600000);
      const submissionTime = new Date(matchEnd.getTime() + 3600000);

      const { matchId } = await createFixtureMatch({ start: matchStart, end: matchEnd });

      // Captains and pitch owner submit draw: 2 - 2 (unanimous verification)
      await matchesService.submitResult(
        homeCaptainId,
        matchId,
        { homeScore: 2, awayScore: 2 },
        `draw-home-${runId}`,
        submissionTime,
      );
      await matchesService.submitResult(
        awayCaptainId,
        matchId,
        { homeScore: 2, awayScore: 2 },
        `draw-away-${runId}`,
        submissionTime,
      );
      await matchesService.submitResult(
        pitchOwnerId,
        matchId,
        { homeScore: 2, awayScore: 2 },
        `draw-owner-${runId}`,
        submissionTime,
      );

      const ratingHomeAfterFirst = await prisma.teamRating.findUniqueOrThrow({ where: { teamId: homeTeamId } });
      const ratingAwayAfterFirst = await prisma.teamRating.findUniqueOrThrow({ where: { teamId: awayTeamId } });

      // Run 5 concurrent admin replays
      const replays = await Promise.all([
        applyRatings(matchId),
        applyRatings(matchId),
        applyRatings(matchId),
        ratingsService.applyVerifiedResult({
          matchId,
          homeTeamId,
          awayTeamId,
          homeScore: 2,
          awayScore: 2,
          verificationMethod: "UNANIMOUS",
        }),
        ratingsService.applyVerifiedResult({
          matchId,
          homeTeamId,
          awayTeamId,
          homeScore: 2,
          awayScore: 2,
          verificationMethod: "UNANIMOUS",
        }),
      ]);

      // All replays returned exactly 2 histories
      for (const replay of replays) {
        expect(replay).toHaveLength(2);
      }

      // Team stats remained completely identical
      const ratingHomeAfterReplays = await prisma.teamRating.findUniqueOrThrow({ where: { teamId: homeTeamId } });
      const ratingAwayAfterReplays = await prisma.teamRating.findUniqueOrThrow({ where: { teamId: awayTeamId } });

      expect(ratingHomeAfterReplays).toEqual(ratingHomeAfterFirst);
      expect(ratingAwayAfterReplays).toEqual(ratingAwayAfterFirst);

      // Exactly two histories total in database
      const histories = await prisma.ratingHistory.findMany({ where: { matchId } });
      expect(histories).toHaveLength(2);
      expect(histories[0]!.ratingChange + histories[1]!.ratingChange).toBe(0);

      // Invariant check passes cleanly
      const invariantCheck = await ratingsService.verifyMatchRatingHistoryInvariants(matchId);
      expect(invariantCheck.valid).toBe(true);
      expect(invariantCheck.violations).toHaveLength(0);
    });

    it("safely repairs a match in pre-application state (VERIFIED with 0 histories)", async () => {
      const matchStart = new Date(baseTime.getTime() + 45000000);
      const matchEnd = new Date(baseTime.getTime() + 48600000);
      const { matchId } = await createFixtureMatch({ start: matchStart, end: matchEnd });

      // Create match result directly and mark VERIFIED without calling applyVerifiedResult
      await prisma.matchResult.create({
        data: {
          matchId,
          homeScore: 1,
          awayScore: 0,
          verificationMethod: "UNANIMOUS",
          verifiedAt: new Date(),
        },
      });
      await prisma.match.update({
        where: { id: matchId },
        data: { status: "VERIFIED" },
      });

      // Verify invariant identifies repairable state
      const preCheck = await ratingsService.verifyMatchRatingHistoryInvariants(matchId);
      expect(preCheck.valid).toBe(true);
      expect(preCheck.repairablePreApplicationMatches).toEqual([{ matchId }]);
      expect(preCheck.violations).toHaveLength(0);

      // Repair the match by invoking admin replay
      const histories = await applyRatings(matchId);
      expect(histories).toHaveLength(2);

      // Post-repair check: invariant is fully satisfied with 2 histories
      const postCheck = await ratingsService.verifyMatchRatingHistoryInvariants(matchId);
      expect(postCheck.valid).toBe(true);
      expect(postCheck.repairablePreApplicationMatches).toHaveLength(0);
      expect(postCheck.violations).toHaveLength(0);
    });
  });
});
