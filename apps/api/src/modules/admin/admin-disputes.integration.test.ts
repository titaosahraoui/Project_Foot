/**
 * Integration Test Suite for Admin Outcome Dispute Resolution (Milestone 10 - Task 05)
 *
 * Verifies:
 *   1. Non-admin denial (401 unauthenticated, 403 for PLAYER / PITCH_OWNER)
 *   2. Audit fields stored: resolverId, selected outcome, reason, resolvedAt;
 *      preserves original owner report and captain dispute reason
 *   3. Changed outcome (NO_SHOW -> COMPLETED) reflected in TeamReliability
 *   4. Excluded owner cancellation resolution excludes from resolvedCount
 *   5. One projection update: recomputes only the affected team's reliability
 *   6. Repeated identical resolution is idempotent (200); changed resolution yields 409
 *   7. Dispute queue listing via GET /api/v1/admin/booking-outcome-disputes
 */

import { randomUUID } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { prisma } from "../../lib/prisma";
import * as bookingsService from "../bookings/bookings.service";
import * as matchesService from "../matches/matches.service";
import {
  authHeader,
  createTestUserWithRoles,
  disconnectTestDependencies,
  registerTestUser,
} from "../../test/integration-helpers";

describe("admin booking outcome disputes (integration - M10-T05)", { timeout: 60000 }, () => {
  let app: Express;

  const baseTime = new Date("2026-11-28T10:00:00.000Z");
  const slotStart = new Date("2026-11-28T18:00:00.000Z");
  const slotEnd = new Date("2026-11-28T19:30:00.000Z");

  let adminUser: { id: string };
  let adminToken: string;

  let _playerUser: { id: string };
  let playerToken: string;

  let ownerUser: { id: string };
  let ownerToken: string;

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
    app = createApp();

    // 1. Admin user
    const adminAuth = await createTestUserWithRoles(app, ["ADMIN"]);
    adminUser = adminAuth.user;
    adminToken = adminAuth.accessToken;

    // 2. Regular player user (non-admin)
    const playerAuth = await registerTestUser(app);
    _playerUser = playerAuth.user;
    playerToken = playerAuth.accessToken;

    // 3. Pitch owner user (non-admin)
    const ownerAuth = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
    ownerUser = ownerAuth.user;
    ownerToken = ownerAuth.accessToken;

    // 4. Captains for teams
    const cCaptain = await registerTestUser(app);
    challengerCaptainId = cCaptain.user.id;

    const oCaptain = await registerTestUser(app);
    opponentCaptainId = oCaptain.user.id;

    // 5. Pitch
    const pitch = await prisma.pitch.create({
      data: {
        name: `Admin Test Pitch ${randomUUID().slice(0, 8)}`,
        address: "789 Dispute Blvd",
        city: "Oran",
        surface: "ARTIFICIAL_TURF",
        size: "FIVE_A_SIDE",
        priceAmountMinor: 300000,
        currency: "DZD",
        ownerId: ownerUser.id,
        lat: 35.69,
        lng: -0.63,
      },
    });
    pitchId = pitch.id;

    // 6. Teams
    const cTeam = await prisma.team.create({
      data: {
        name: `Admin Challenger ${randomUUID().slice(0, 8)}`,
        lat: 35.69,
        lng: -0.63,
      },
    });
    challengerTeamId = cTeam.id;

    const oTeam = await prisma.team.create({
      data: {
        name: `Admin Opponent ${randomUUID().slice(0, 8)}`,
        lat: 35.69,
        lng: -0.63,
      },
    });
    opponentTeamId = oTeam.id;

    // 7. Team Memberships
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

    // 8. Availabilities
    const [cAvail, oAvail] = await Promise.all([
      prisma.teamAvailability.create({
        data: {
          teamId: challengerTeamId,
          createdById: challengerCaptainId,
          format: "FIVE_A_SIDE",
          originLat: 35.69,
          originLng: -0.63,
          radiusKm: 10,
          eloTolerance: 150,
          startAt: slotStart,
          endAt: slotEnd,
          expiresAt: slotStart,
        },
      }),
      prisma.teamAvailability.create({
        data: {
          teamId: opponentTeamId,
          createdById: opponentCaptainId,
          format: "FIVE_A_SIDE",
          originLat: 35.69,
          originLng: -0.63,
          radiusKm: 10,
          eloTolerance: 150,
          startAt: slotStart,
          endAt: slotEnd,
          expiresAt: slotStart,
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
    await disconnectTestDependencies();
  });

  async function createDisputedFixture(opts: {
    challengerType?: "COMPLETED" | "LATE_CANCELLATION" | "NO_SHOW" | "EXCLUDED_OWNER_CANCELLATION";
    opponentType?: "COMPLETED" | "LATE_CANCELLATION" | "NO_SHOW" | "EXCLUDED_OWNER_CANCELLATION";
    disputingTeam: "challenger" | "opponent";
    disputeReason: string;
    customChallengerTeamId?: string;
    customOpponentTeamId?: string;
    customChallengerAvailId?: string;
    customOpponentAvailId?: string;
  }) {
    const cTeamId = opts.customChallengerTeamId ?? challengerTeamId;
    const oTeamId = opts.customOpponentTeamId ?? opponentTeamId;
    const cAvailId = opts.customChallengerAvailId ?? challengerAvailId;
    const oAvailId = opts.customOpponentAvailId ?? opponentAvailId;

    testSlotCounter += 1;
    const bStart = new Date(slotStart.getTime() + testSlotCounter * 86400000);
    const bEnd = new Date(slotEnd.getTime() + testSlotCounter * 86400000);

    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerTeamId: cTeamId,
        opponentTeamId: oTeamId,
        challengerAvailabilityId: cAvailId,
        opponentAvailabilityId: oAvailId,
        organizerUserId: challengerCaptainId,
        format: "FIVE_A_SIDE",
        originLat: 35.69,
        originLng: -0.63,
        radiusKm: 10,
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
        challengerTeamId: cTeamId,
        opponentTeamId: oTeamId,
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
      homeTeamId: cTeamId,
      awayTeamId: oTeamId,
      homeCaptainId: challengerCaptainId,
      awayCaptainId: opponentCaptainId,
      pitchOwnerId: ownerUser.id,
      startAt: bStart,
      endAt: bEnd,
      format: "FIVE_A_SIDE",
    });

    const reportTime = new Date(bEnd.getTime() + 3600 * 1000);
    const report = await bookingsService.reportBookingOutcome(
      ownerUser.id,
      booking.id,
      {
        notes: "Initial owner outcome report",
        outcomes: [
          { teamId: cTeamId, type: opts.challengerType ?? "COMPLETED" },
          { teamId: oTeamId, type: opts.opponentType ?? "NO_SHOW" },
        ],
      },
      reportTime,
    );
    createdReportIds.push(report.id);

    const outcomes = report.teamOutcomes ?? [];
    const challengerOutcome = outcomes.find((o) => o.teamId === cTeamId);
    const opponentOutcome = outcomes.find((o) => o.teamId === oTeamId);
    if (!challengerOutcome || !opponentOutcome) {
      throw new Error("Missing expected fixture outcomes");
    }

    const disputeTime = new Date(reportTime.getTime() + 3600 * 1000);
    const isChallenger = opts.disputingTeam === "challenger";
    const captainId = isChallenger ? challengerCaptainId : opponentCaptainId;
    const outcomeToDispute = isChallenger ? challengerOutcome : opponentOutcome;

    const disputedOutcome = await bookingsService.disputeTeamOutcome(
      captainId,
      outcomeToDispute.id,
      opts.disputeReason,
      disputeTime,
    );

    const dispute = await prisma.bookingOutcomeDispute.findUniqueOrThrow({
      where: { teamOutcomeId: outcomeToDispute.id },
    });

    return {
      booking,
      report,
      challengerOutcome,
      opponentOutcome,
      disputedOutcome,
      dispute,
      disputeTime,
    };
  }

  describe("1. non-admin denial", () => {
    it("rejects unauthenticated requests with 401", async () => {
      const getRes = await request(app).get("/api/v1/admin/booking-outcome-disputes");
      expect(getRes.status).toBe(401);

      const postRes = await request(app)
        .post(`/api/v1/admin/booking-outcome-disputes/${randomUUID()}/resolve`)
        .send({ outcome: "COMPLETED", reason: "Valid reason" });
      expect(postRes.status).toBe(401);
    });

    it("rejects PLAYER role with 403 FORBIDDEN", async () => {
      const getRes = await request(app)
        .get("/api/v1/admin/booking-outcome-disputes")
        .set(authHeader(playerToken));
      expect(getRes.status).toBe(403);

      const postRes = await request(app)
        .post(`/api/v1/admin/booking-outcome-disputes/${randomUUID()}/resolve`)
        .set(authHeader(playerToken))
        .send({ outcome: "COMPLETED", reason: "Valid reason" });
      expect(postRes.status).toBe(403);
    });

    it("rejects PITCH_OWNER role with 403 FORBIDDEN", async () => {
      const getRes = await request(app)
        .get("/api/v1/admin/booking-outcome-disputes")
        .set(authHeader(ownerToken));
      expect(getRes.status).toBe(403);

      const postRes = await request(app)
        .post(`/api/v1/admin/booking-outcome-disputes/${randomUUID()}/resolve`)
        .set(authHeader(ownerToken))
        .send({ outcome: "COMPLETED", reason: "Valid reason" });
      expect(postRes.status).toBe(403);
    });
  });

  describe("2. audit fields and evidence preservation", () => {
    it("stores resolverId, selected outcome, reason, and resolvedAt while preserving owner report and captain dispute", async () => {
      const fixture = await createDisputedFixture({
        opponentType: "NO_SHOW",
        disputingTeam: "opponent",
        disputeReason: "Captain evidence: We were on pitch at 18:00.",
      });

      const resolvePayload = {
        outcome: "COMPLETED" as const,
        reason: "Admin verified pitch security footage confirming opponent presence.",
      };

      const res = await request(app)
        .post(`/api/v1/admin/booking-outcome-disputes/${fixture.dispute.id}/resolve`)
        .set(authHeader(adminToken))
        .send(resolvePayload);

      expect(res.status).toBe(200);

      // Verify response body audit fields
      expect(res.body.id).toBe(fixture.dispute.id);
      expect(res.body.status).toBe("RESOLVED");
      expect(res.body.resolvedById).toBe(adminUser.id);
      expect(res.body.resolutionNotes).toBe(resolvePayload.reason);
      expect(res.body.resolvedAt).not.toBeNull();
      expect(res.body.teamOutcome.type).toBe("COMPLETED");
      expect(res.body.teamOutcome.state).toBe("RESOLVED");
      expect(res.body.teamOutcome.finalizedAt).toBe(res.body.resolvedAt);

      // Verify DB row for BookingOutcomeDispute
      const dbDispute = await prisma.bookingOutcomeDispute.findUniqueOrThrow({
        where: { id: fixture.dispute.id },
      });
      expect(dbDispute.status).toBe("RESOLVED");
      expect(dbDispute.resolvedById).toBe(adminUser.id);
      expect(dbDispute.resolutionNotes).toBe(resolvePayload.reason);
      expect(dbDispute.resolvedAt).not.toBeNull();
      // Original captain dispute reason preserved!
      expect(dbDispute.reason).toBe("Captain evidence: We were on pitch at 18:00.");
      expect(dbDispute.captainId).toBe(opponentCaptainId);

      // Verify DB row for BookingOutcomeReport is preserved
      const dbReport = await prisma.bookingOutcomeReport.findUniqueOrThrow({
        where: { id: fixture.report.id },
      });
      expect(dbReport.ownerId).toBe(ownerUser.id);
      expect(dbReport.notes).toBe("Initial owner outcome report");
    });
  });

  describe("3. changed outcome reflection", () => {
    it("transitions outcome to COMPLETED and reflects 4 quarter-points in TeamReliability", async () => {
      const fixture = await createDisputedFixture({
        opponentType: "NO_SHOW",
        disputingTeam: "opponent",
        disputeReason: "Referee arrived late, we played full game.",
      });

      const res = await request(app)
        .post(`/api/v1/admin/booking-outcome-disputes/${fixture.dispute.id}/resolve`)
        .set(authHeader(adminToken))
        .send({
          outcome: "COMPLETED",
          reason: "Confirmed with referee and pitch owner that match was completed.",
        });

      expect(res.status).toBe(200);

      // Verify TeamReliability for opponent team was recomputed
      const opponentRel = await prisma.teamReliability.findUniqueOrThrow({
        where: { teamId: opponentTeamId },
      });
      expect(opponentRel.completed).toBeGreaterThanOrEqual(1);
      expect(opponentRel.noShows).toBe(0);
      expect(opponentRel.resolvedCount).toBeGreaterThanOrEqual(1);
      expect(opponentRel.earnedQuarterPoints).toBeGreaterThanOrEqual(4);
    });
  });

  describe("4. excluded owner cancellation resolution", () => {
    it("handles EXCLUDED_OWNER_CANCELLATION without incrementing resolvedCount or penalizing team", async () => {
      const isolatedTeam = await prisma.team.create({
        data: {
          name: `Isolated Opponent ${randomUUID().slice(0, 8)}`,
          lat: 35.69,
          lng: -0.63,
        },
      });
      await prisma.teamMembership.create({
        data: {
          teamId: isolatedTeam.id,
          userId: opponentCaptainId,
          role: "CAPTAIN",
          status: "ACTIVE",
        },
      });
      const isolatedAvail = await prisma.teamAvailability.create({
        data: {
          teamId: isolatedTeam.id,
          createdById: opponentCaptainId,
          format: "FIVE_A_SIDE",
          originLat: 35.69,
          originLng: -0.63,
          radiusKm: 10,
          eloTolerance: 150,
          startAt: slotStart,
          endAt: slotEnd,
          expiresAt: slotStart,
        },
      });

      const fixture = await createDisputedFixture({
        opponentType: "NO_SHOW",
        disputingTeam: "opponent",
        disputeReason: "Pitch lights malfunctioned.",
        customOpponentTeamId: isolatedTeam.id,
        customOpponentAvailId: isolatedAvail.id,
      });

      const res = await request(app)
        .post(`/api/v1/admin/booking-outcome-disputes/${fixture.dispute.id}/resolve`)
        .set(authHeader(adminToken))
        .send({
          outcome: "EXCLUDED_OWNER_CANCELLATION",
          reason: "Pitch lights failed; owner acknowledged pitch fault.",
        });

      expect(res.status).toBe(200);
      expect(res.body.teamOutcome.type).toBe("EXCLUDED_OWNER_CANCELLATION");
      expect(res.body.teamOutcome.state).toBe("RESOLVED");

      // Verify reliability projection: excluded owner cancellations do NOT count toward resolvedCount
      const rel = await prisma.teamReliability.findUnique({
        where: { teamId: isolatedTeam.id },
      });
      // When only an excluded owner cancellation exists, resolvedCount is 0, earnedQuarterPoints 0
      expect(rel?.resolvedCount).toBe(0);
      expect(rel?.earnedQuarterPoints).toBe(0);
      expect(rel?.completed).toBe(0);
      expect(rel?.noShows).toBe(0);

      // Clean up isolated team reliability
      await prisma.teamReliability.deleteMany({
        where: { teamId: isolatedTeam.id },
      });
    });
  });

  describe("5. one projection update", () => {
    it("recomputes only the affected team's reliability, leaving opponent projection untouched", async () => {
      const fixture = await createDisputedFixture({
        challengerType: "COMPLETED",
        opponentType: "NO_SHOW",
        disputingTeam: "challenger",
        disputeReason: "We dispute our outcome record.",
      });

      // Seed an initial dummy reliability for opponent team
      const initialOpponentRel = await prisma.teamReliability.upsert({
        where: { teamId: opponentTeamId },
        create: {
          teamId: opponentTeamId,
          completed: 2,
          lateCancellations: 0,
          noShows: 0,
          resolvedCount: 2,
          earnedQuarterPoints: 8,
          percentage: 100,
        },
        update: {
          completed: 2,
          lateCancellations: 0,
          noShows: 0,
          resolvedCount: 2,
          earnedQuarterPoints: 8,
          percentage: 100,
        },
      });

      // Admin resolves challenger's dispute
      const res = await request(app)
        .post(`/api/v1/admin/booking-outcome-disputes/${fixture.dispute.id}/resolve`)
        .set(authHeader(adminToken))
        .send({
          outcome: "COMPLETED",
          reason: "Challenger team played as scheduled.",
        });

      expect(res.status).toBe(200);

      // Verify challenger reliability was recomputed
      const challengerRel = await prisma.teamReliability.findUnique({
        where: { teamId: challengerTeamId },
      });
      expect(challengerRel).not.toBeNull();

      // Verify opponent reliability was UNTOUCHED (unchanged from initialOpponentRel)
      const afterOpponentRel = await prisma.teamReliability.findUniqueOrThrow({
        where: { teamId: opponentTeamId },
      });
      expect(afterOpponentRel.completed).toBe(initialOpponentRel.completed);
      expect(afterOpponentRel.resolvedCount).toBe(initialOpponentRel.resolvedCount);
      expect(afterOpponentRel.earnedQuarterPoints).toBe(initialOpponentRel.earnedQuarterPoints);
    });
  });

  describe("6. repeated identical resolution & conflict rejection", () => {
    it("returns current result on duplicate identical resolution, and rejects changed resolution with 409 STATE_CONFLICT", async () => {
      const fixture = await createDisputedFixture({
        opponentType: "NO_SHOW",
        disputingTeam: "opponent",
        disputeReason: "We were delayed by traffic.",
      });

      const initialPayload = {
        outcome: "LATE_CANCELLATION" as const,
        reason: "Admin deemed late arrival equivalent to late cancellation.",
      };

      // 1. Initial resolution
      const firstRes = await request(app)
        .post(`/api/v1/admin/booking-outcome-disputes/${fixture.dispute.id}/resolve`)
        .set(authHeader(adminToken))
        .send(initialPayload);
      expect(firstRes.status).toBe(200);

      // 2. Duplicate identical resolution (same outcome and reason)
      const duplicateRes = await request(app)
        .post(`/api/v1/admin/booking-outcome-disputes/${fixture.dispute.id}/resolve`)
        .set(authHeader(adminToken))
        .send(initialPayload);
      expect(duplicateRes.status).toBe(200);
      expect(duplicateRes.body.status).toBe("RESOLVED");
      expect(duplicateRes.body.teamOutcome.type).toBe("LATE_CANCELLATION");

      // 3. Changed outcome -> 409 STATE_CONFLICT
      const changedOutcomeRes = await request(app)
        .post(`/api/v1/admin/booking-outcome-disputes/${fixture.dispute.id}/resolve`)
        .set(authHeader(adminToken))
        .send({
          outcome: "COMPLETED",
          reason: initialPayload.reason,
        });
      expect(changedOutcomeRes.status).toBe(409);
      expect(changedOutcomeRes.body.code).toBe("STATE_CONFLICT");

      // 4. Changed reason -> 409 STATE_CONFLICT
      const changedReasonRes = await request(app)
        .post(`/api/v1/admin/booking-outcome-disputes/${fixture.dispute.id}/resolve`)
        .set(authHeader(adminToken))
        .send({
          outcome: initialPayload.outcome,
          reason: "A completely different resolution justification",
        });
      expect(changedReasonRes.status).toBe(409);
      expect(changedReasonRes.body.code).toBe("STATE_CONFLICT");
    });
  });

  describe("7. dispute queue listing", () => {
    it("returns list of booking outcome disputes for ADMIN", async () => {
      const res = await request(app)
        .get("/api/v1/admin/booking-outcome-disputes")
        .set(authHeader(adminToken));

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThanOrEqual(1);

      const first = res.body[0];
      expect(first).toHaveProperty("id");
      expect(first).toHaveProperty("teamOutcomeId");
      expect(first).toHaveProperty("captainId");
      expect(first).toHaveProperty("reason");
      expect(first).toHaveProperty("status");
      expect(first).toHaveProperty("teamOutcome");
      expect(first.teamOutcome).toHaveProperty("booking");
    });
  });
});
