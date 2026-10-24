/**
 * Integration Test Suite for Admin Match Result Dispute Resolution (Milestone 11 - Task 06)
 *
 * Verifies:
 * 1. Admin RBAC: 401 unauthenticated, 403 for PLAYER / PITCH_OWNER
 * 2. Input validation: homeScore, awayScore (0-99), reason (1-500 chars), strict schema; 404 for unknown dispute
 * 3. Booking-outcome gate: resolution rejected with 409 STATE_CONFLICT when outcomes are pending or in conflict (NO_SHOW)
 * 4. Successful admin resolution:
 *    - Updates dispute: status=RESOLVED, resolvedById, resolvedAt, resolvedHomeScore, resolvedAwayScore, resolutionNotes
 *    - Preserves original dispute reason
 *    - Creates MatchResult with verificationMethod=ADMIN_RESOLVED, verifiedById, verifiedAt
 *    - Sets Match status to VERIFIED
 *    - Preserves all submissions, consensus windows, and disputes
 * 5. Idempotent retry: identical second request returns 200; changed second resolution conflicts with 409 STATE_CONFLICT
 * 6. Listing disputes via GET /api/v1/admin/match-result-disputes with optional status filter (OPEN / RESOLVED)
 */

import { randomUUID } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { signAccessToken } from "../../lib/jwt";
import { prisma } from "../../lib/prisma";
import { authHeader } from "../../test/integration-helpers";
import * as bookingsService from "../bookings/bookings.service";
import * as matchesService from "../matches/matches.service";

describe("admin match result disputes (integration - M11-T06)", { timeout: 120000 }, () => {
  let app: Express;
  const runId = randomUUID().slice(0, 8);
  const password = "password123";

  let adminUserId: string;
  let adminToken: string;

  let playerUserId: string;
  let playerToken: string;

  let pitchOwnerId: string;
  let pitchOwnerToken: string;

  let homeCaptainId: string;
  let awayCaptainId: string;
  let _homeCaptainToken: string;

  let homeTeamId: string;
  let awayTeamId: string;
  let pitchId: string;

  let dayCounter = 1;

  async function createTestMatchWithDispute(options: {
    bookingOutcomes?: "COMPLETED" | "NO_SHOW" | "PENDING" | "NONE";
    initialDisputeReason?: string;
  } = {}) {
    const outcomeType = options.bookingOutcomes ?? "COMPLETED";
    const disputeReason =
      options.initialDisputeReason ??
      "Home captain claims 3-2 victory, but owner reported 1-1";

    const day = dayCounter++;
    const start = new Date(Date.UTC(2026, 11, day, 18, 0, 0, 0));
    const end = new Date(Date.UTC(2026, 11, day, 19, 30, 0, 0));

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
      data: { status: "DISPUTED" },
    });

    // Create submissions to verify they are preserved
    const homeSub = await prisma.matchResultSubmission.create({
      data: {
        matchId: scheduledMatch.id,
        submitterUserId: homeCaptainId,
        role: "HOME_CAPTAIN",
        homeScore: 3,
        awayScore: 2,
      },
    });

    const awaySub = await prisma.matchResultSubmission.create({
      data: {
        matchId: scheduledMatch.id,
        submitterUserId: awayCaptainId,
        role: "AWAY_CAPTAIN",
        homeScore: 1,
        awayScore: 1,
      },
    });

    // Create a consensus window to verify it is preserved
    const consensusWindow = await prisma.matchConsensusWindow.create({
      data: {
        matchId: scheduledMatch.id,
        proposedHomeScore: 3,
        proposedAwayScore: 2,
        opensAt: start,
        closesAt: end,
        status: "DISPUTED",
      },
    });

    // Handle booking outcomes
    if (outcomeType !== "NONE") {
      const typeForHome = outcomeType === "PENDING" ? "COMPLETED" : outcomeType;
      const typeForAway = outcomeType === "PENDING" ? "COMPLETED" : outcomeType;

      const reportTime = new Date(end.getTime() + 1000);
      const report = await bookingsService.reportBookingOutcome(
        pitchOwnerId,
        booking.id,
        {
          outcomes: [
            { teamId: homeTeamId, type: typeForHome },
            { teamId: awayTeamId, type: typeForAway },
          ],
        },
        reportTime,
      );

      if (outcomeType !== "PENDING") {
        const homeOutcome = report.teamOutcomes?.find((o) => o.teamId === homeTeamId);
        const awayOutcome = report.teamOutcomes?.find((o) => o.teamId === awayTeamId);
        if (homeOutcome && awayOutcome) {
          await Promise.all([
            bookingsService.acceptTeamOutcome(
              homeCaptainId,
              homeOutcome.id,
              new Date(reportTime.getTime() + 2000),
            ),
            bookingsService.acceptTeamOutcome(
              awayCaptainId,
              awayOutcome.id,
              new Date(reportTime.getTime() + 2000),
            ),
          ]);
        }
      }
    }

    // Create dispute
    const dispute = await prisma.matchResultDispute.create({
      data: {
        matchId: scheduledMatch.id,
        openedById: homeCaptainId,
        reason: disputeReason,
        status: "OPEN",
      },
    });

    return {
      match: scheduledMatch,
      booking,
      dispute,
      submissions: [homeSub, awaySub],
      consensusWindow,
    };
  }

  beforeAll(async () => {
    app = createApp();

    const [admin, player, pOwner, hCap, aCap] = await Promise.all([
      prisma.user.create({
        data: {
          email: `admin_m11t06_${runId}@example.com`,
          passwordHash: password,
          displayName: "M11-T06 Admin",
          roles: ["ADMIN"],
        },
      }),
      prisma.user.create({
        data: {
          email: `player_m11t06_${runId}@example.com`,
          passwordHash: password,
          displayName: "M11-T06 Regular Player",
          roles: ["PLAYER"],
        },
      }),
      prisma.user.create({
        data: {
          email: `owner_m11t06_${runId}@example.com`,
          passwordHash: password,
          displayName: "M11-T06 Pitch Owner",
          roles: ["PITCH_OWNER"],
        },
      }),
      prisma.user.create({
        data: {
          email: `home_m11t06_${runId}@example.com`,
          passwordHash: password,
          displayName: "M11-T06 Home Captain",
          roles: ["PLAYER"],
        },
      }),
      prisma.user.create({
        data: {
          email: `away_m11t06_${runId}@example.com`,
          passwordHash: password,
          displayName: "M11-T06 Away Captain",
          roles: ["PLAYER"],
        },
      }),
    ]);

    adminUserId = admin.id;
    playerUserId = player.id;
    pitchOwnerId = pOwner.id;
    homeCaptainId = hCap.id;
    awayCaptainId = aCap.id;

    adminToken = signAccessToken({ userId: adminUserId, roles: ["ADMIN"] });
    playerToken = signAccessToken({ userId: playerUserId, roles: ["PLAYER"] });
    pitchOwnerToken = signAccessToken({ userId: pitchOwnerId, roles: ["PITCH_OWNER"] });
    _homeCaptainToken = signAccessToken({ userId: homeCaptainId, roles: ["PLAYER"] });

    const [hTeam, aTeam] = await Promise.all([
      prisma.team.create({
        data: {
          name: `M11-T06 Home FC ${runId}`,
          members: {
            create: [{ userId: homeCaptainId, role: "CAPTAIN", status: "ACTIVE" }],
          },
          rating: {
            create: { rating: 1200 },
          },
        },
      }),
      prisma.team.create({
        data: {
          name: `M11-T06 Away FC ${runId}`,
          members: {
            create: [{ userId: awayCaptainId, role: "CAPTAIN", status: "ACTIVE" }],
          },
          rating: {
            create: { rating: 1150 },
          },
        },
      }),
    ]);
    homeTeamId = hTeam.id;
    awayTeamId = aTeam.id;

    const pitch = await prisma.pitch.create({
      data: {
        ownerId: pitchOwnerId,
        name: `M11-T06 Pitch ${runId}`,
        surface: "ARTIFICIAL_TURF",
        size: "FIVE_A_SIDE",
        priceAmountMinor: 400000,
        currency: "DZD",
        city: "Algiers",
        address: "123 Stadium Road",
        lat: 36.75,
        lng: 3.05,
      },
    });
    pitchId = pitch.id;
  });

  afterAll(async () => {
    try {
      const allMatches = await prisma.match.findMany({
        where: { homeTeamId, awayTeamId },
        select: { id: true, bookingId: true },
      });
      const matchIds = allMatches.map((m) => m.id);
      const bookingIds = allMatches.map((m) => m.bookingId);

      await prisma.matchResult.deleteMany({ where: { matchId: { in: matchIds } } });
      await prisma.matchResultSubmission.deleteMany({ where: { matchId: { in: matchIds } } });
      await prisma.matchResultDispute.deleteMany({ where: { matchId: { in: matchIds } } });
      await prisma.matchConsensusWindow.deleteMany({ where: { matchId: { in: matchIds } } });
      await prisma.matchParticipant.deleteMany({ where: { matchId: { in: matchIds } } });
      await prisma.match.deleteMany({ where: { id: { in: matchIds } } });

      await prisma.bookingOutcomeDispute.deleteMany({ where: { teamOutcome: { bookingId: { in: bookingIds } } } });
      await prisma.bookingTeamOutcome.deleteMany({ where: { bookingId: { in: bookingIds } } });
      await prisma.bookingOutcomeReport.deleteMany({ where: { bookingId: { in: bookingIds } } });
      await prisma.booking.deleteMany({ where: { id: { in: bookingIds } } });

      await prisma.matchChallenge.deleteMany({ where: { challengerTeamId: homeTeamId, opponentTeamId: awayTeamId } });
      await prisma.teamAvailability.deleteMany({ where: { teamId: { in: [homeTeamId, awayTeamId] } } });
      await prisma.pitch.deleteMany({ where: { id: pitchId } });
      await prisma.teamRating.deleteMany({ where: { teamId: { in: [homeTeamId, awayTeamId] } } });
      await prisma.teamMembership.deleteMany({ where: { teamId: { in: [homeTeamId, awayTeamId] } } });
      await prisma.team.deleteMany({ where: { id: { in: [homeTeamId, awayTeamId] } } });
      await prisma.user.deleteMany({
        where: {
          id: { in: [adminUserId, playerUserId, pitchOwnerId, homeCaptainId, awayCaptainId].filter(Boolean) },
        },
      });
    } catch {
      // Best-effort cleanup
    }
  });

  describe("1. Admin RBAC", () => {
    it("rejects unauthenticated requests with 401", async () => {
      const getRes = await request(app).get("/api/v1/admin/match-result-disputes");
      expect(getRes.status).toBe(401);

      const postRes = await request(app)
        .post(`/api/v1/admin/match-result-disputes/${randomUUID()}/resolve`)
        .send({ homeScore: 3, awayScore: 2, reason: "Admin resolution" });
      expect(postRes.status).toBe(401);
    });

    it("rejects non-admin (PLAYER) with 403", async () => {
      const getRes = await request(app)
        .get("/api/v1/admin/match-result-disputes")
        .set(authHeader(playerToken));
      expect(getRes.status).toBe(403);

      const postRes = await request(app)
        .post(`/api/v1/admin/match-result-disputes/${randomUUID()}/resolve`)
        .set(authHeader(playerToken))
        .send({ homeScore: 3, awayScore: 2, reason: "Admin resolution" });
      expect(postRes.status).toBe(403);
    });

    it("rejects non-admin (PITCH_OWNER) with 403", async () => {
      const getRes = await request(app)
        .get("/api/v1/admin/match-result-disputes")
        .set(authHeader(pitchOwnerToken));
      expect(getRes.status).toBe(403);

      const postRes = await request(app)
        .post(`/api/v1/admin/match-result-disputes/${randomUUID()}/resolve`)
        .set(authHeader(pitchOwnerToken))
        .send({ homeScore: 3, awayScore: 2, reason: "Admin resolution" });
      expect(postRes.status).toBe(403);
    });
  });

  describe("2. Input validation and 404", () => {
    it("rejects invalid scores and reason (empty, >500)", async () => {
      const fakeId = randomUUID();

      // Negative score
      const resNeg = await request(app)
        .post(`/api/v1/admin/match-result-disputes/${fakeId}/resolve`)
        .set(authHeader(adminToken))
        .send({ homeScore: -1, awayScore: 2, reason: "Valid reason" });
      expect(resNeg.status).toBe(400);

      // Score > 99
      const resLarge = await request(app)
        .post(`/api/v1/admin/match-result-disputes/${fakeId}/resolve`)
        .set(authHeader(adminToken))
        .send({ homeScore: 100, awayScore: 2, reason: "Valid reason" });
      expect(resLarge.status).toBe(400);

      // Empty reason
      const resEmpty = await request(app)
        .post(`/api/v1/admin/match-result-disputes/${fakeId}/resolve`)
        .set(authHeader(adminToken))
        .send({ homeScore: 3, awayScore: 2, reason: "   " });
      expect(resEmpty.status).toBe(400);

      // Reason > 500 characters
      const resLong = await request(app)
        .post(`/api/v1/admin/match-result-disputes/${fakeId}/resolve`)
        .set(authHeader(adminToken))
        .send({ homeScore: 3, awayScore: 2, reason: "A".repeat(501) });
      expect(resLong.status).toBe(400);
    });

    it("returns 404 if dispute does not exist", async () => {
      const fakeId = randomUUID();
      const res = await request(app)
        .post(`/api/v1/admin/match-result-disputes/${fakeId}/resolve`)
        .set(authHeader(adminToken))
        .send({ homeScore: 3, awayScore: 2, reason: "Valid reason for non-existent dispute" });
      expect(res.status).toBe(404);
    });
  });

  describe("3. Booking-outcome gate rejection", () => {
    it("rejects resolution with 409 STATE_CONFLICT when booking outcomes are pending", async () => {
      const { match, dispute } = await createTestMatchWithDispute({
        bookingOutcomes: "PENDING",
      });

      const res = await request(app)
        .post(`/api/v1/admin/match-result-disputes/${dispute.id}/resolve`)
        .set(authHeader(adminToken))
        .send({
          homeScore: 3,
          awayScore: 2,
          reason: "Attempting resolution while outcomes are pending",
        });

      expect(res.status).toBe(409);
      expect(res.body.code).toBe("STATE_CONFLICT");

      // Verify DB state unchanged
      const disputeInDb = await prisma.matchResultDispute.findUnique({
        where: { id: dispute.id },
      });
      expect(disputeInDb?.status).toBe("OPEN");
      expect(disputeInDb?.resolvedAt).toBeNull();

      const matchInDb = await prisma.match.findUnique({
        where: { id: match.id },
        include: { result: true },
      });
      expect(matchInDb?.status).toBe("DISPUTED");
      expect(matchInDb?.result).toBeNull();
    });

    it("rejects resolution with 409 STATE_CONFLICT when booking outcome indicates NO_SHOW", async () => {
      const { match, dispute } = await createTestMatchWithDispute({
        bookingOutcomes: "NO_SHOW",
      });

      const res = await request(app)
        .post(`/api/v1/admin/match-result-disputes/${dispute.id}/resolve`)
        .set(authHeader(adminToken))
        .send({
          homeScore: 3,
          awayScore: 0,
          reason: "Attempting resolution while booking outcome is NO_SHOW",
        });

      expect(res.status).toBe(409);
      expect(res.body.code).toBe("STATE_CONFLICT");

      // Verify DB state unchanged
      const disputeInDb = await prisma.matchResultDispute.findUnique({
        where: { id: dispute.id },
      });
      expect(disputeInDb?.status).toBe("OPEN");

      const matchInDb = await prisma.match.findUnique({
        where: { id: match.id },
        include: { result: true },
      });
      expect(matchInDb?.status).toBe("DISPUTED");
      expect(matchInDb?.result).toBeNull();
    });
  });

  describe("4. Successful admin resolution & verification", () => {
    it("resolves dispute, creates ADMIN_RESOLVED MatchResult, sets Match VERIFIED, and preserves submissions/windows/disputes", async () => {
      const initialDisputeReason = "Captain claims 3-2 victory, but owner reported 1-1";
      const { match, dispute, submissions, consensusWindow } = await createTestMatchWithDispute({
        bookingOutcomes: "COMPLETED",
        initialDisputeReason,
      });

      const resolutionReason = "Admin verified pitch camera footage and timestamps; final score is 3-2.";
      const res = await request(app)
        .post(`/api/v1/admin/match-result-disputes/${dispute.id}/resolve`)
        .set(authHeader(adminToken))
        .send({
          homeScore: 3,
          awayScore: 2,
          reason: resolutionReason,
        });

      expect(res.status).toBe(200);
      expect(res.body.id).toBe(dispute.id);
      expect(res.body.status).toBe("RESOLVED");
      expect(res.body.resolvedHomeScore).toBe(3);
      expect(res.body.resolvedAwayScore).toBe(2);
      expect(res.body.resolvedById).toBe(adminUserId);
      expect(res.body.resolutionNotes).toBe(resolutionReason);
      expect(res.body.reason).toBe(initialDisputeReason); // Preserves original dispute reason!
      expect(res.body.resolvedAt).not.toBeNull();

      // Verify database state
      const disputeInDb = await prisma.matchResultDispute.findUnique({
        where: { id: dispute.id },
      });
      expect(disputeInDb?.status).toBe("RESOLVED");
      expect(disputeInDb?.resolvedHomeScore).toBe(3);
      expect(disputeInDb?.resolvedAwayScore).toBe(2);
      expect(disputeInDb?.resolvedById).toBe(adminUserId);
      expect(disputeInDb?.resolutionNotes).toBe(resolutionReason);
      expect(disputeInDb?.reason).toBe(initialDisputeReason);
      expect(disputeInDb?.resolvedAt).not.toBeNull();

      // Verify Match is VERIFIED
      const matchInDb = await prisma.match.findUnique({
        where: { id: match.id },
        include: {
          result: true,
          resultSubmissions: true,
          consensusWindow: true,
          resultDisputes: true,
        },
      });
      expect(matchInDb?.status).toBe("VERIFIED");

      // Verify MatchResult
      expect(matchInDb?.result).not.toBeNull();
      expect(matchInDb?.result?.homeScore).toBe(3);
      expect(matchInDb?.result?.awayScore).toBe(2);
      expect(matchInDb?.result?.verificationMethod).toBe("ADMIN_RESOLVED");
      expect(matchInDb?.result?.verifiedById).toBe(adminUserId);
      expect(matchInDb?.result?.verifiedAt).not.toBeNull();

      // Verify all submissions are PRESERVED
      expect(matchInDb?.resultSubmissions.length).toBe(submissions.length);
      const subRoles = matchInDb?.resultSubmissions.map((s) => s.role).sort();
      expect(subRoles).toEqual(["AWAY_CAPTAIN", "HOME_CAPTAIN"]);

      // Verify consensus window is PRESERVED
      expect(matchInDb?.consensusWindow?.id).toBe(consensusWindow.id);

      // Verify dispute row is PRESERVED
      expect(matchInDb?.resultDisputes.length).toBeGreaterThanOrEqual(1);
      expect(matchInDb?.resultDisputes.some((d) => d.id === dispute.id)).toBe(true);
    });
  });

  describe("5. Idempotent retry and conflict on second resolution", () => {
    it("returns 200 on identical retry, and 409 STATE_CONFLICT on changed second resolution", async () => {
      const { dispute } = await createTestMatchWithDispute({
        bookingOutcomes: "COMPLETED",
      });

      const initialPayload = {
        homeScore: 2,
        awayScore: 1,
        reason: "Score confirmed via match sheet and captain agreement",
      };

      // 1. Initial resolution -> 200 OK
      const firstRes = await request(app)
        .post(`/api/v1/admin/match-result-disputes/${dispute.id}/resolve`)
        .set(authHeader(adminToken))
        .send(initialPayload);
      expect(firstRes.status).toBe(200);
      expect(firstRes.body.status).toBe("RESOLVED");
      expect(firstRes.body.resolvedHomeScore).toBe(2);
      expect(firstRes.body.resolvedAwayScore).toBe(1);

      // 2. Identical retry -> 200 OK (idempotent)
      const retryRes = await request(app)
        .post(`/api/v1/admin/match-result-disputes/${dispute.id}/resolve`)
        .set(authHeader(adminToken))
        .send(initialPayload);
      expect(retryRes.status).toBe(200);
      expect(retryRes.body.id).toBe(dispute.id);
      expect(retryRes.body.status).toBe("RESOLVED");
      expect(retryRes.body.resolvedHomeScore).toBe(2);
      expect(retryRes.body.resolvedAwayScore).toBe(1);

      // 3. Changed score -> 409 STATE_CONFLICT
      const conflictScoreRes = await request(app)
        .post(`/api/v1/admin/match-result-disputes/${dispute.id}/resolve`)
        .set(authHeader(adminToken))
        .send({
          homeScore: 3,
          awayScore: 1,
          reason: initialPayload.reason,
        });
      expect(conflictScoreRes.status).toBe(409);
      expect(conflictScoreRes.body.code).toBe("STATE_CONFLICT");

      // 4. Changed reason -> 409 STATE_CONFLICT
      const conflictReasonRes = await request(app)
        .post(`/api/v1/admin/match-result-disputes/${dispute.id}/resolve`)
        .set(authHeader(adminToken))
        .send({
          homeScore: initialPayload.homeScore,
          awayScore: initialPayload.awayScore,
          reason: "Different reason than before",
        });
      expect(conflictReasonRes.status).toBe(409);
      expect(conflictReasonRes.body.code).toBe("STATE_CONFLICT");

      // Verify DB still holds original resolution
      const disputeInDb = await prisma.matchResultDispute.findUnique({
        where: { id: dispute.id },
      });
      expect(disputeInDb?.resolvedHomeScore).toBe(2);
      expect(disputeInDb?.resolvedAwayScore).toBe(1);
      expect(disputeInDb?.resolutionNotes).toBe(initialPayload.reason);
    });
  });

  describe("6. Dispute queue listing via GET /api/v1/admin/match-result-disputes", () => {
    it("returns all disputes, and filters by status (OPEN / RESOLVED)", async () => {
      // Create one OPEN dispute
      const { dispute: openDispute } = await createTestMatchWithDispute({
        bookingOutcomes: "COMPLETED",
        initialDisputeReason: "Open dispute waiting for admin queue review",
      });

      // Create another match and resolve its dispute
      const { dispute: toResolveDispute } = await createTestMatchWithDispute({
        bookingOutcomes: "COMPLETED",
        initialDisputeReason: "Dispute to be resolved for filter test",
      });

      await request(app)
        .post(`/api/v1/admin/match-result-disputes/${toResolveDispute.id}/resolve`)
        .set(authHeader(adminToken))
        .send({
          homeScore: 1,
          awayScore: 0,
          reason: "Dispute resolved by admin for filter test",
        });

      // GET all disputes
      const allRes = await request(app)
        .get("/api/v1/admin/match-result-disputes")
        .set(authHeader(adminToken));
      expect(allRes.status).toBe(200);
      expect(Array.isArray(allRes.body)).toBe(true);
      const allIds = allRes.body.map((d: any) => d.id);
      expect(allIds).toContain(openDispute.id);
      expect(allIds).toContain(toResolveDispute.id);

      // GET OPEN disputes
      const openRes = await request(app)
        .get("/api/v1/admin/match-result-disputes?status=OPEN")
        .set(authHeader(adminToken));
      expect(openRes.status).toBe(200);
      const openList = openRes.body;
      expect(openList.every((d: any) => d.status === "OPEN")).toBe(true);
      expect(openList.some((d: any) => d.id === openDispute.id)).toBe(true);
      expect(openList.some((d: any) => d.id === toResolveDispute.id)).toBe(false);

      // GET RESOLVED disputes
      const resolvedRes = await request(app)
        .get("/api/v1/admin/match-result-disputes?status=RESOLVED")
        .set(authHeader(adminToken));
      expect(resolvedRes.status).toBe(200);
      const resolvedList = resolvedRes.body;
      expect(resolvedList.every((d: any) => d.status === "RESOLVED")).toBe(true);
      expect(resolvedList.some((d: any) => d.id === toResolveDispute.id)).toBe(true);
      expect(resolvedList.some((d: any) => d.id === openDispute.id)).toBe(false);
    });
  });
});
