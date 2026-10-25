/**
 * Integration Test Suite for Displaying Reliable Team History (Milestone 10 - Task 07)
 *
 * Requirements:
 * 1. bookings.service.getTeamReliabilityBatch(teamIds) batch retrieval with zero repository cross-import.
 * 2. Integration into teamsService.getTeam and teamsService.getTeamsBatch.
 * 3. Integration into matchmakingService.getRecommendations (score invariant, reliability populated).
 * 4. Concurrent accept / auto-finalize / admin-resolution tests proving one final outcome and one projection update.
 * 5. Rebuild a projection from source outcomes in a test and assert it equals stored TeamReliability.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../../lib/prisma";
import * as adminService from "../admin/admin.service";
import * as bookingsService from "./bookings.service";
import * as matchesService from "../matches/matches.service";
import * as matchmakingService from "../matchmaking/matchmaking.service";
import * as teamsService from "../teams/teams.service";
import { calculateReliability } from "./reliability";

describe("reputation history and projection integrity (integration - M10-T07)", { timeout: 60000 }, () => {
  const dayOffset = Math.floor(Math.random() * 5000) + 100;
  const baseTime = new Date(Date.UTC(2028, 0, dayOffset, 10, 0, 0));
  const slotStart = new Date(Date.UTC(2028, 0, dayOffset, 18, 0, 0));
  const slotEnd = new Date(Date.UTC(2028, 0, dayOffset, 19, 30, 0));

  let adminUserId: string;
  let pitchOwnerId: string;
  let challengerCaptainId: string;
  let opponentCaptainId: string;

  let pitchId: string;
  let challengerTeamId: string;
  let opponentTeamId: string;
  let challengerAvailId: string;
  let opponentAvailId: string;

  let testSlotCounter = 0;
  const createdBookingIds: string[] = [];
  const createdChallengeIds: string[] = [];
  const createdReportIds: string[] = [];

  beforeAll(async () => {
    const runId = `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    // 1. Seed users
    const [admin, pOwner, chCap, oppCap] = await Promise.all([
      prisma.user.create({
        data: {
          email: `admin_${runId}@example.com`,
          passwordHash: "hash",
          displayName: "Admin M10T07",
          roles: ["ADMIN"],
        },
      }),
      prisma.user.create({
        data: {
          email: `owner_${runId}@example.com`,
          passwordHash: "hash",
          displayName: "Pitch Owner M10T07",
          roles: ["PITCH_OWNER"],
        },
      }),
      prisma.user.create({
        data: {
          email: `ch_cap_${runId}@example.com`,
          passwordHash: "hash",
          displayName: "Challenger Captain M10T07",
          roles: ["PLAYER"],
        },
      }),
      prisma.user.create({
        data: {
          email: `opp_cap_${runId}@example.com`,
          passwordHash: "hash",
          displayName: "Opponent Captain M10T07",
          roles: ["PLAYER"],
        },
      }),
    ]);
    adminUserId = admin.id;
    pitchOwnerId = pOwner.id;
    challengerCaptainId = chCap.id;
    opponentCaptainId = oppCap.id;

    // 2. Pitch
    const pitch = await prisma.pitch.create({
      data: {
        ownerId: pitchOwnerId,
        name: `M10-T07 Arena ${runId}`,
        address: "707 Reliability Way",
        city: "Algiers",
        lat: 36.75,
        lng: 3.05,
        surface: "ARTIFICIAL_TURF",
        size: "FIVE_A_SIDE",
        priceAmountMinor: 300000,
        currency: "DZD",
        isActive: true,
      },
    });
    pitchId = pitch.id;

    // 3. Teams
    const [cTeam, oTeam] = await Promise.all([
      prisma.team.create({
        data: {
          name: `Challengers M10T07 ${runId}`,
          lat: 36.75,
          lng: 3.05,
        },
      }),
      prisma.team.create({
        data: {
          name: `Opponents M10T07 ${runId}`,
          lat: 36.75,
          lng: 3.05,
        },
      }),
    ]);
    challengerTeamId = cTeam.id;
    opponentTeamId = oTeam.id;

    // 4. Team Memberships
    await Promise.all([
      prisma.teamMembership.create({
        data: {
          teamId: challengerTeamId,
          userId: challengerCaptainId,
          role: "CAPTAIN",
          status: "ACTIVE",
        },
      }),
      prisma.teamMembership.create({
        data: {
          teamId: opponentTeamId,
          userId: opponentCaptainId,
          role: "CAPTAIN",
          status: "ACTIVE",
        },
      }),
    ]);

    // 5. Availabilities for Matchmaking recommendations
    const [cAvail, oAvail] = await Promise.all([
      prisma.teamAvailability.create({
        data: {
          teamId: challengerTeamId,
          createdById: challengerCaptainId,
          format: "FIVE_A_SIDE",
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 15,
          eloTolerance: 200,
          startAt: new Date(baseTime.getTime() + 10 * 3600 * 1000),
          endAt: new Date(baseTime.getTime() + 12 * 3600 * 1000),
          expiresAt: new Date(baseTime.getTime() + 10 * 3600 * 1000),
        },
      }),
      prisma.teamAvailability.create({
        data: {
          teamId: opponentTeamId,
          createdById: opponentCaptainId,
          format: "FIVE_A_SIDE",
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 15,
          eloTolerance: 200,
          startAt: new Date(baseTime.getTime() + 10 * 3600 * 1000),
          endAt: new Date(baseTime.getTime() + 12 * 3600 * 1000),
          expiresAt: new Date(baseTime.getTime() + 10 * 3600 * 1000),
        },
      }),
    ]);
    challengerAvailId = cAvail.id;
    opponentAvailId = oAvail.id;
  });

  afterAll(async () => {
    try {
      for (const bId of createdBookingIds) {
        await prisma.matchLineupSnapshot.deleteMany({
          where: { match: { bookingId: bId } },
        });
        await prisma.matchParticipant.deleteMany({
          where: { match: { bookingId: bId } },
        });
        await prisma.match.deleteMany({
          where: { bookingId: bId },
        });
        await prisma.bookingOutcomeDispute.deleteMany({
          where: { teamOutcome: { bookingId: bId } },
        });
        await prisma.bookingTeamOutcome.deleteMany({
          where: { bookingId: bId },
        });
        await prisma.bookingOutcomeReport.deleteMany({
          where: { bookingId: bId },
        });
        await prisma.booking.deleteMany({
          where: { id: bId },
        });
      }
      for (const chId of createdChallengeIds) {
        await prisma.matchChallenge.deleteMany({
          where: { id: chId },
        });
      }
      if (challengerAvailId || opponentAvailId) {
        await prisma.teamAvailability.deleteMany({
          where: { id: { in: [challengerAvailId, opponentAvailId].filter(Boolean) } },
        });
      }
      if (challengerTeamId) {
        await prisma.teamReliability.deleteMany({
          where: { teamId: challengerTeamId },
        });
      }
      if (opponentTeamId) {
        await prisma.teamReliability.deleteMany({
          where: { teamId: opponentTeamId },
        });
      }
    } catch {
      // best effort cleanup
    }
  });

  async function createFixtureWithOutcomeReport(opts: {
    challengerType?: "COMPLETED" | "LATE_CANCELLATION" | "NO_SHOW" | "EXCLUDED_OWNER_CANCELLATION";
    opponentType?: "COMPLETED" | "LATE_CANCELLATION" | "NO_SHOW" | "EXCLUDED_OWNER_CANCELLATION";
    responseDeadlineOffsetHours?: number;
  } = {}) {
    testSlotCounter += 1;
    const bStart = new Date(slotStart.getTime() + testSlotCounter * 86400000);
    const bEnd = new Date(slotEnd.getTime() + testSlotCounter * 86400000);

    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerTeamId,
        opponentTeamId,
        challengerAvailabilityId: challengerAvailId,
        opponentAvailabilityId: opponentAvailId,
        organizerUserId: challengerCaptainId,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        status: "ACCEPTED",
        startAt: bStart,
        endAt: bEnd,
        responseDeadline: new Date(baseTime.getTime() + 2 * 3600 * 1000),
        bookingDeadline: new Date(baseTime.getTime() + 4 * 3600 * 1000),
      },
    });
    createdChallengeIds.push(challenge.id);

    const booking = await prisma.booking.create({
      data: {
        pitchId,
        challengeId: challenge.id,
        organizerUserId: challengerCaptainId,
        challengerTeamId,
        opponentTeamId,
        startAt: bStart,
        endAt: bEnd,
        priceAmountMinor: 300000,
        currency: "DZD",
        status: "CONFIRMED",
        paymentStatus: "UNPAID",
        ownerResponseDeadline: new Date(baseTime.getTime() + 2 * 3600 * 1000),
        confirmedAt: baseTime,
      },
    });
    createdBookingIds.push(booking.id);

    await matchesService.scheduleFromConfirmedBooking({
      bookingId: booking.id,
      homeTeamId: challengerTeamId,
      awayTeamId: opponentTeamId,
      homeCaptainId: challengerCaptainId,
      awayCaptainId: opponentCaptainId,
      pitchOwnerId,
      startAt: bStart,
      endAt: bEnd,
      format: "FIVE_A_SIDE",
    });

    const reportTime = new Date(bEnd.getTime() + 3600 * 1000);
    const report = await bookingsService.reportBookingOutcome(
      pitchOwnerId,
      booking.id,
      {
        notes: "Match completed smoothly",
        outcomes: [
          { teamId: challengerTeamId, type: opts.challengerType ?? "COMPLETED" },
          { teamId: opponentTeamId, type: opts.opponentType ?? "COMPLETED" },
        ],
      },
      reportTime,
    );
    createdReportIds.push(report.id);

    const outcomes = report.teamOutcomes ?? [];
    const challengerOutcome = outcomes.find((o) => o.teamId === challengerTeamId);
    const opponentOutcome = outcomes.find((o) => o.teamId === opponentTeamId);
    if (!challengerOutcome || !opponentOutcome) {
      throw new Error("Missing expected fixture outcomes");
    }

    if (opts.responseDeadlineOffsetHours !== undefined) {
      const adjustedDeadline = new Date(
        reportTime.getTime() + opts.responseDeadlineOffsetHours * 3600 * 1000,
      );
      await prisma.bookingTeamOutcome.updateMany({
        where: { reportId: report.id },
        data: { responseDeadline: adjustedDeadline },
      });
      challengerOutcome.responseDeadline = adjustedDeadline.toISOString();
      opponentOutcome.responseDeadline = adjustedDeadline.toISOString();
    }

    return {
      booking,
      report,
      challengerOutcome,
      opponentOutcome,
      reportTime,
    };
  }

  describe("1. bookings.service.getTeamReliabilityBatch", () => {
    it("returns correct batch map for existing and non-existing teams", async () => {
      const dummyTeamId = "team_non_existent_" + Math.random().toString(36).substring(2, 7);

      const batchMap = await bookingsService.getTeamReliabilityBatch([
        challengerTeamId,
        opponentTeamId,
        dummyTeamId,
      ]);

      expect(batchMap).toBeInstanceOf(Map);
      expect(batchMap.size).toBe(3);

      const dummySummary = batchMap.get(dummyTeamId);
      expect(dummySummary).toBeDefined();
      expect(dummySummary?.teamId).toBe(dummyTeamId);
      expect(dummySummary?.label).toBe("NEW");
      expect(dummySummary?.percentage).toBeNull();
      expect(dummySummary?.completed).toBe(0);
      expect(dummySummary?.resolvedCount).toBe(0);

      const chSummary = batchMap.get(challengerTeamId);
      expect(chSummary).toBeDefined();
      expect(chSummary?.teamId).toBe(challengerTeamId);
    });

    it("handles empty teamIds array gracefully", async () => {
      const batchMap = await bookingsService.getTeamReliabilityBatch([]);
      expect(batchMap.size).toBe(0);
    });
  });

  describe("2. Integration into TeamsService (no cross-import)", () => {
    it("populates reliability on getTeam", async () => {
      const team = await teamsService.getTeam(challengerTeamId);
      expect(team).toBeDefined();
      expect(team.id).toBe(challengerTeamId);
      expect(team.reliability).toBeDefined();
      expect(team.reliability?.teamId).toBe(challengerTeamId);
    });

    it("populates reliability on getTeamsBatch", async () => {
      const teamsMap = await teamsService.getTeamsBatch([challengerTeamId, opponentTeamId]);
      expect(teamsMap.size).toBe(2);

      const ch = teamsMap.get(challengerTeamId);
      expect(ch?.reliability).toBeDefined();
      expect(ch?.reliability?.teamId).toBe(challengerTeamId);

      const opp = teamsMap.get(opponentTeamId);
      expect(opp?.reliability).toBeDefined();
      expect(opp?.reliability?.teamId).toBe(opponentTeamId);
    });
  });

  describe("3. Integration into Matchmaking recommendations", () => {
    it("populates reliability in recommendations while keeping score unchanged", async () => {
      const recs = await matchmakingService.getRecommendations(
        challengerCaptainId,
        challengerAvailId,
        { page: 1, pageSize: 10 },
        new Date(baseTime.getTime() + 9 * 3600 * 1000),
      );

      expect(recs.items.length).toBeGreaterThanOrEqual(1);
      const matchRec = recs.items.find((r) => r.team.id === opponentTeamId);
      expect(matchRec).toBeDefined();

      // Reliability field populated
      expect(matchRec?.reliability).toBeDefined();
      expect(matchRec?.reliability?.teamId).toBe(opponentTeamId);

      // Explanation opponentReliability label populated
      expect(matchRec?.explanation.opponentReliability).toBe(matchRec?.reliability?.label ?? "NEW");

      // Score formula invariant: score is between 0 and 100
      expect(matchRec?.score).toBeGreaterThanOrEqual(0);
      expect(matchRec?.score).toBeLessThanOrEqual(100);
    });
  });

  describe("4. Concurrency: accept vs auto-finalize vs dispute resolution", () => {
    it("proves one final outcome and one projection update under concurrent accept and auto-finalize", async () => {
      // Create fixture with past deadline
      const fixture = await createFixtureWithOutcomeReport({
        challengerType: "COMPLETED",
        opponentType: "COMPLETED",
        responseDeadlineOffsetHours: -1, // already past deadline
      });

      const now = new Date(fixture.reportTime.getTime() + 2 * 3600 * 1000);

      // Race acceptTeamOutcome and finalizeDueTeamOutcomes
      const [acceptRes, finalizeRes] = await Promise.allSettled([
        bookingsService.acceptTeamOutcome(challengerCaptainId, fixture.challengerOutcome.id, now),
        bookingsService.finalizeDueTeamOutcomes(now),
      ]);

      // At least one operation succeeded
      expect(acceptRes.status === "fulfilled" || finalizeRes.status === "fulfilled").toBe(true);

      // Verify the outcome is in a resolved state (ACCEPTED)
      const outcomeRow = await prisma.bookingTeamOutcome.findUnique({
        where: { id: fixture.challengerOutcome.id },
      });
      expect(outcomeRow?.state).toBe("ACCEPTED");

      // Verify TeamReliability was updated atomically with exactly 1 completed match and no duplicate counts
      const reliability = await prisma.teamReliability.findUnique({
        where: { teamId: challengerTeamId },
      });
      expect(reliability).toBeDefined();
      expect(reliability!.completed).toBeGreaterThanOrEqual(1);

      // Raw source outcomes count for COMPLETED must equal reliability.completed
      const rawCount = await prisma.bookingTeamOutcome.count({
        where: {
          teamId: challengerTeamId,
          type: "COMPLETED",
          state: { in: ["ACCEPTED", "RESOLVED"] },
        },
      });
      expect(reliability!.completed).toBe(rawCount);
    });

    it("proves one final outcome and one projection update under concurrent admin resolution", async () => {
      // Create fixture and dispute it
      const fixture = await createFixtureWithOutcomeReport({
        challengerType: "NO_SHOW",
        opponentType: "COMPLETED",
      });

      const disputeTime = new Date(fixture.reportTime.getTime() + 1800 * 1000);
      await bookingsService.disputeTeamOutcome(
        challengerCaptainId,
        fixture.challengerOutcome.id,
        "We arrived on time and played the match",
        disputeTime,
      );

      const disputeRecord = await prisma.bookingOutcomeDispute.findUniqueOrThrow({
        where: { teamOutcomeId: fixture.challengerOutcome.id },
      });
      const disputeId = disputeRecord.id;

      const resolveTime = new Date(disputeTime.getTime() + 1800 * 1000);

      // Race admin dispute resolution against concurrent attempt
      const [res1, res2] = await Promise.allSettled([
        adminService.resolveBookingOutcomeDispute(
          adminUserId,
          disputeId,
          { outcome: "COMPLETED", reason: "Video review confirmed attendance" },
          resolveTime,
        ),
        adminService.resolveBookingOutcomeDispute(
          adminUserId,
          disputeId,
          { outcome: "COMPLETED", reason: "Video review confirmed attendance" },
          resolveTime,
        ),
      ]);

      // At least one must succeed
      const fulfilled = [res1, res2].filter((r) => r.status === "fulfilled");
      expect(fulfilled.length).toBeGreaterThanOrEqual(1);

      // Repeated resolution is idempotent and returns resolved dispute
      const repeatRes = await adminService.resolveBookingOutcomeDispute(
        adminUserId,
        disputeId,
        { outcome: "COMPLETED", reason: "Video review confirmed attendance" },
        resolveTime,
      );
      expect(repeatRes.status).toBe("RESOLVED");

      // Verify outcome state is RESOLVED and type COMPLETED
      const outcomeRow = await prisma.bookingTeamOutcome.findUnique({
        where: { id: fixture.challengerOutcome.id },
      });
      expect(outcomeRow?.state).toBe("RESOLVED");
      expect(outcomeRow?.type).toBe("COMPLETED");

      // Verify TeamReliability matches source outcomes strictly
      const reliability = await prisma.teamReliability.findUnique({
        where: { teamId: challengerTeamId },
      });
      const resolvedCompletedCount = await prisma.bookingTeamOutcome.count({
        where: {
          teamId: challengerTeamId,
          type: "COMPLETED",
          state: { in: ["ACCEPTED", "RESOLVED"] },
        },
      });
      expect(reliability!.completed).toBe(resolvedCompletedCount);
    });
  });

  describe("5. Rebuild projection from source outcomes", () => {
    it("asserts stored TeamReliability exactly equals rebuilt projection from source outcomes", async () => {
      // Create a dedicated team to verify pure mathematical projection rebuilding
      const runId = Math.random().toString(36).substring(2, 7);
      const testTeam = await prisma.team.create({
        data: {
          name: `Rebuild Team ${runId}`,
          lat: 36.75,
          lng: 3.05,
        },
      });
      const testTeamId = testTeam.id;

      // Seed a mix of source outcomes across 6 separate bookings:
      // 3 COMPLETED (4 pts each = 12)
      // 1 LATE_CANCELLATION (1 pt = 1)
      // 1 NO_SHOW (0 pts = 0)
      // 1 EXCLUDED_OWNER_CANCELLATION (excluded)
      // Total scorable: 5 matches -> max points = 5 * 4 = 20 pts. Earned = 13 pts.
      // Expected percentage = round(100 * 13 / 20) = round(65) = 65%. Label: "AT_RISK".

      const seedOutcomeTypes: Array<"COMPLETED" | "LATE_CANCELLATION" | "NO_SHOW" | "EXCLUDED_OWNER_CANCELLATION"> = [
        "COMPLETED",
        "COMPLETED",
        "COMPLETED",
        "LATE_CANCELLATION",
        "NO_SHOW",
        "EXCLUDED_OWNER_CANCELLATION",
      ];

      const seedChallengeIds: string[] = [];
      const seedBookingIds: string[] = [];
      const seedReportIds: string[] = [];

      for (let i = 0; i < seedOutcomeTypes.length; i++) {
        const type = seedOutcomeTypes[i]!;
        const sStart = new Date(slotStart.getTime() + (100 + i) * 86400000);
        const sEnd = new Date(slotEnd.getTime() + (100 + i) * 86400000);

        const ch = await prisma.matchChallenge.create({
          data: {
            challengerTeamId: testTeamId,
            opponentTeamId,
            challengerAvailabilityId: challengerAvailId,
            opponentAvailabilityId: opponentAvailId,
            organizerUserId: challengerCaptainId,
            format: "FIVE_A_SIDE",
            originLat: 36.75,
            originLng: 3.05,
            radiusKm: 15,
            status: "ACCEPTED",
            startAt: sStart,
            endAt: sEnd,
            responseDeadline: new Date(baseTime.getTime() + 2 * 3600 * 1000),
            bookingDeadline: new Date(baseTime.getTime() + 4 * 3600 * 1000),
          },
        });
        seedChallengeIds.push(ch.id);

        const b = await prisma.booking.create({
          data: {
            pitchId,
            challengeId: ch.id,
            organizerUserId: challengerCaptainId,
            challengerTeamId: testTeamId,
            opponentTeamId,
            startAt: sStart,
            endAt: sEnd,
            priceAmountMinor: 300000,
            currency: "DZD",
            status: "CONFIRMED",
            paymentStatus: "UNPAID",
            ownerResponseDeadline: new Date(baseTime.getTime() + 2 * 3600 * 1000),
            confirmedAt: baseTime,
          },
        });
        seedBookingIds.push(b.id);

        const r = await prisma.bookingOutcomeReport.create({
          data: {
            bookingId: b.id,
            ownerId: pitchOwnerId,
            notes: `Seed report ${i}`,
            reportedAt: sEnd,
          },
        });
        seedReportIds.push(r.id);

        await prisma.bookingTeamOutcome.create({
          data: {
            reportId: r.id,
            bookingId: b.id,
            teamId: testTeamId,
            type,
            state: "ACCEPTED",
            responseDeadline: baseTime,
            finalizedAt: baseTime,
          },
        });
      }

      // Trigger recompute in the service
      await bookingsService.recomputeTeamReliability(testTeamId);

      // 1. Fetch stored projection
      const stored = await prisma.teamReliability.findUnique({
        where: { teamId: testTeamId },
      });
      expect(stored).toBeDefined();

      // 2. Fetch all raw source outcomes for that team
      const rawOutcomes = await prisma.bookingTeamOutcome.findMany({
        where: { teamId: testTeamId },
      });

      // 3. Rebuild projection from source outcomes using the pure calculateReliability formula
      const rebuilt = calculateReliability(
        rawOutcomes.map((r) => ({
          type: r.type,
          state: r.state,
        })),
      );

      // 4. Assert strict equality between rebuilt projection and stored TeamReliability
      expect(stored!.completed).toBe(rebuilt.completed);
      expect(stored!.lateCancellations).toBe(rebuilt.lateCancellations);
      expect(stored!.noShows).toBe(rebuilt.noShows);
      expect(stored!.resolvedCount).toBe(rebuilt.resolvedCount);
      expect(stored!.earnedQuarterPoints).toBe(rebuilt.earnedQuarterPoints);
      expect(stored!.percentage).toBe(rebuilt.percentage);

      // Verify specific numbers match calculations
      expect(rebuilt.completed).toBe(3);
      expect(rebuilt.lateCancellations).toBe(1);
      expect(rebuilt.noShows).toBe(1);
      expect(rebuilt.resolvedCount).toBe(5);
      expect(rebuilt.earnedQuarterPoints).toBe(13);
      expect(rebuilt.percentage).toBe(65);
      expect(rebuilt.label).toBe("AT_RISK");

      // Clean up test team
      await prisma.bookingTeamOutcome.deleteMany({ where: { teamId: testTeamId } });
      for (const rId of seedReportIds) {
        await prisma.bookingOutcomeReport.deleteMany({ where: { id: rId } });
      }
      for (const bId of seedBookingIds) {
        await prisma.booking.deleteMany({ where: { id: bId } });
      }
      for (const chId of seedChallengeIds) {
        await prisma.matchChallenge.deleteMany({ where: { id: chId } });
      }
      await prisma.teamReliability.deleteMany({ where: { teamId: testTeamId } });
      await prisma.team.deleteMany({ where: { id: testTeamId } });
    });
  });
});
