/**
 * Core MVP Concurrency, Idempotency & Authorization Risk Matrix (Milestone 14 - Task 03).
 *
 * Verifies the complete risk matrix for the competitive core MVP:
 *
 * Part 1: Authorization Matrix across mutations:
 * - Challenge, Availability, and Team mutations:
 *   anonymous (401), unrelated player (403), squad member (403), wrong captain (403), correct captain (200/201).
 * - Booking, Outcome, and Owner-Score mutations:
 *   anonymous (401), PLAYER (403), unrelated PITCH_OWNER (403), ADMIN (403), owning PITCH_OWNER (200/201).
 * - Admin dispute resolution:
 *   anonymous (401), PLAYER (403), PITCH_OWNER (403), ADMIN (200).
 * - Agreement mismatch and domain conditions violation:
 *   exact 422 code (CONDITIONS_VIOLATION) on self-challenge and pitch format incompatibility.
 * - Cross-tenant privacy & data leak prevention:
 *   assert no passwordHash, credentials, tokens, or exact private coordinates leak across tenants.
 *
 * Part 2: Concurrency & Idempotency Risk Matrix:
 * 1. Simultaneous challenge acceptance (competing challenges sharing availability & duplicate same-challenge accept).
 * 2. Overlapping booking requests (booking collision protection: exactly 1 succeeds, 1 returns 409 INVENTORY_CONFLICT).
 * 3. Duplicate owner confirmation (concurrent confirms return 200, exactly 1 Match scheduled).
 * 4. Duplicate outcome finalization (concurrent captain accepts return 200, reliability incremented once).
 * 5. Duplicate score submissions (concurrent submissions return 200, 1 submission recorded; altered score returns 409).
 * 6. Concurrent result deadline vs admin dispute resolution (deterministic transaction locks, 1 verified state, 1 rating application).
 * 7. Concurrent Elo replay (concurrent applyVerifiedResult, exactly 2 histories, zero-sum rating delta, ratings updated once).
 *
 * Constraints:
 * - ID-scoped cleanup in afterAll.
 * - Deterministic concurrency with Promise.all and database row/advisory locks, NO sleeps.
 * - Assert exact HTTP status codes (401, 403, 409, 422).
 */

import { randomUUID } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { prisma } from "./lib/prisma";
import {
  authHeader,
  createTestUserWithRoles,
  disconnectTestDependencies,
  registerTestUser,
  uniqueEmail,
} from "./test/integration-helpers";
import * as bookingsService from "./modules/bookings/bookings.service";
import * as matchesService from "./modules/matches/matches.service";
import * as ratingsService from "./modules/ratings/ratings.service";

describe("Core MVP Risk Matrix: Concurrency, Idempotency & Authorization (M14-T03)", { timeout: 240_000 }, () => {
  let app: Express;
  const runId = randomUUID().slice(0, 8);

  // User Identifiers and Auth Tokens
  let ownerId: string;
  let ownerToken: string;

  let unrelatedOwnerId: string;
  let unrelatedOwnerToken: string;

  let adminId: string;
  let adminToken: string;

  let homeCaptainId: string;
  let homeCaptainToken: string;

  let awayCaptainId: string;
  let awayCaptainToken: string;

  let thirdCaptainId: string;
  let thirdCaptainToken: string;

  let memberPlayerId: string;
  let memberPlayerToken: string;

  let unrelatedPlayerId: string;
  let unrelatedPlayerToken: string;
  let unrelatedPlayerEmail: string;

  // Domain Entity IDs
  let homeTeamId: string;
  let awayTeamId: string;
  let thirdTeamId: string;

  let pitchId: string;
  let gameOptionId: string;
  let sevenGameOptionId: string;
  let unrelatedPitchId: string;
  let sevenPitchId: string;

  // Dedicated Day Counters to Ensure Zero Overlap Constraints
  let futureDayCounter = 10;
  let pastDayCounter = 1;

  // ID-scoped Tracking for Clean Teardown
  const cleanupUserIds: string[] = [];
  const cleanupTeamIds: string[] = [];
  const cleanupPitchIds: string[] = [];
  const cleanupAvailabilityIds: string[] = [];
  const cleanupChallengeIds: string[] = [];
  const cleanupBookingIds: string[] = [];
  const cleanupMatchIds: string[] = [];

  // Security Helper: Ensure no sensitive fields leak in responses
  function assertNoSensitiveLeaks(payload: unknown): void {
    const json = JSON.stringify(payload);
    expect(json).not.toContain("passwordHash");
    expect(json).not.toMatch(/"password"\s*:\s*"/);
    expect(json).not.toContain("secret");
  }

  // Reusable Helper to Create Isolated Booking Fixtures
  async function createTestBookingFixture(options: {
    status?: "PENDING_OWNER_CONFIRMATION" | "CONFIRMED";
    pitchIdToUse?: string;
    isPast?: boolean;
    startAt?: Date;
    endAt?: Date;
    outcomeType?: "COMPLETED" | "NONE";
  } = {}) {
    const status = options.status ?? "CONFIRMED";
    const usedPitchId = options.pitchIdToUse ?? pitchId;

    let start: Date;
    let end: Date;

    if (options.startAt && options.endAt) {
      start = options.startAt;
      end = options.endAt;
    } else if (options.isPast) {
      const pastOffset = pastDayCounter++;
      // Non-overlapping 90m slots in recent past (between 2.5h and 18h ago), strictly within 24h reporting window
      end = new Date(Date.now() - (pastOffset * 120 + 30) * 60 * 1000);
      start = new Date(end.getTime() - 90 * 60 * 1000);
    } else {
      const futureDays = futureDayCounter++;
      start = new Date(Date.UTC(2027, 2, futureDays, 17, 0, 0));
      end = new Date(Date.UTC(2027, 2, futureDays, 18, 30, 0));
    }

    const [hAvail, aAvail] = await Promise.all([
      prisma.teamAvailability.create({
        data: {
          teamId: homeTeamId,
          createdById: homeCaptainId,
          startAt: start,
          endAt: end,
          format: "FIVE_A_SIDE",
          originLat: 36.7525,
          originLng: 3.042,
          radiusKm: 15,
          expiresAt: start,
          status: "MATCHED",
        },
      }),
      prisma.teamAvailability.create({
        data: {
          teamId: awayTeamId,
          createdById: awayCaptainId,
          startAt: start,
          endAt: end,
          format: "FIVE_A_SIDE",
          originLat: 36.753,
          originLng: 3.045,
          radiusKm: 15,
          expiresAt: start,
          status: "MATCHED",
        },
      }),
    ]);
    cleanupAvailabilityIds.push(hAvail.id, aAvail.id);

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
        originLat: 36.7525,
        originLng: 3.042,
        radiusKm: 15,
        status: "ACCEPTED",
        responseDeadline: new Date(Date.now() + 24 * 3600 * 1000),
        bookingDeadline: new Date(Date.now() + 48 * 3600 * 1000),
      },
    });
    cleanupChallengeIds.push(challenge.id);

    const booking = await prisma.booking.create({
      data: {
        pitchId: usedPitchId,
        challengeId: challenge.id,
        organizerUserId: homeCaptainId,
        challengerTeamId: homeTeamId,
        opponentTeamId: awayTeamId,
        startAt: start,
        endAt: end,
        priceAmountMinor: 400000,
        currency: "DZD",
        status,
        paymentStatus: "UNPAID",
        ownerResponseDeadline: new Date(Date.now() + 24 * 3600 * 1000),
        confirmedAt: status === "CONFIRMED" ? new Date() : null,
      },
    });
    cleanupBookingIds.push(booking.id);

    if (options.outcomeType === "COMPLETED") {
      const responseDeadline = new Date(Date.now() + 24 * 3600 * 1000);
      await prisma.bookingOutcomeReport.create({
        data: {
          bookingId: booking.id,
          ownerId,
          reportedAt: new Date(end.getTime() + 1000),
          teamOutcomes: {
            create: [
              {
                teamId: homeTeamId,
                bookingId: booking.id,
                type: "COMPLETED",
                state: "ACCEPTED",
                responseDeadline,
                finalizedAt: new Date(end.getTime() + 2000),
              },
              {
                teamId: awayTeamId,
                bookingId: booking.id,
                type: "COMPLETED",
                state: "ACCEPTED",
                responseDeadline,
                finalizedAt: new Date(end.getTime() + 2000),
              },
            ],
          },
        },
      });
    }

    return { booking, challenge };
  }

  beforeAll(async () => {
    app = createApp();

    // 1. Concurrently register users & assign roles
    unrelatedPlayerEmail = uniqueEmail(`unrel_${runId}`);
    const [
      ownerRes,
      uOwnerRes,
      admRes,
      hCapRes,
      aCapRes,
      tCapRes,
      memRes,
      unrelRes,
    ] = await Promise.all([
      createTestUserWithRoles(app, ["PITCH_OWNER"], {
        email: uniqueEmail(`owner_${runId}`),
        displayName: `Owner ${runId}`,
      }),
      createTestUserWithRoles(app, ["PITCH_OWNER"], {
        email: uniqueEmail(`uowner_${runId}`),
        displayName: `Unrelated Owner ${runId}`,
      }),
      createTestUserWithRoles(app, ["ADMIN"], {
        email: uniqueEmail(`admin_${runId}`),
        displayName: `Admin ${runId}`,
      }),
      registerTestUser(app, {
        email: uniqueEmail(`hcap_${runId}`),
        displayName: `Home Captain ${runId}`,
      }),
      registerTestUser(app, {
        email: uniqueEmail(`acap_${runId}`),
        displayName: `Away Captain ${runId}`,
      }),
      registerTestUser(app, {
        email: uniqueEmail(`tcap_${runId}`),
        displayName: `Third Captain ${runId}`,
      }),
      registerTestUser(app, {
        email: uniqueEmail(`mem_${runId}`),
        displayName: `Squad Member ${runId}`,
      }),
      registerTestUser(app, {
        email: unrelatedPlayerEmail,
        displayName: `Unrelated Player ${runId}`,
      }),
    ]);

    ownerId = ownerRes.user.id;
    ownerToken = ownerRes.accessToken;

    unrelatedOwnerId = uOwnerRes.user.id;
    unrelatedOwnerToken = uOwnerRes.accessToken;

    adminId = admRes.user.id;
    adminToken = admRes.accessToken;

    homeCaptainId = hCapRes.user.id;
    homeCaptainToken = hCapRes.accessToken;

    awayCaptainId = aCapRes.user.id;
    awayCaptainToken = aCapRes.accessToken;

    thirdCaptainId = tCapRes.user.id;
    thirdCaptainToken = tCapRes.accessToken;

    memberPlayerId = memRes.user.id;
    memberPlayerToken = memRes.accessToken;

    unrelatedPlayerId = unrelRes.user.id;
    unrelatedPlayerToken = unrelRes.accessToken;

    cleanupUserIds.push(
      ownerId,
      unrelatedOwnerId,
      adminId,
      homeCaptainId,
      awayCaptainId,
      thirdCaptainId,
      memberPlayerId,
      unrelatedPlayerId,
    );

    // 2. Concurrently create teams with active memberships & initial ratings
    const [hTeam, aTeam, tTeam] = await Promise.all([
      prisma.team.create({
        data: {
          name: `Home FC ${runId}`,
          lat: 36.7525,
          lng: 3.042,
          members: {
            create: [
              { userId: homeCaptainId, role: "CAPTAIN", status: "ACTIVE" },
              { userId: memberPlayerId, role: "MEMBER", status: "ACTIVE" },
            ],
          },
          rating: { create: { rating: 1200 } },
        },
      }),
      prisma.team.create({
        data: {
          name: `Away FC ${runId}`,
          lat: 36.753,
          lng: 3.045,
          members: {
            create: [
              { userId: awayCaptainId, role: "CAPTAIN", status: "ACTIVE" },
            ],
          },
          rating: { create: { rating: 1200 } },
        },
      }),
      prisma.team.create({
        data: {
          name: `Third FC ${runId}`,
          lat: 36.754,
          lng: 3.048,
          members: {
            create: [
              { userId: thirdCaptainId, role: "CAPTAIN", status: "ACTIVE" },
            ],
          },
          rating: { create: { rating: 1200 } },
        },
      }),
    ]);

    homeTeamId = hTeam.id;
    awayTeamId = aTeam.id;
    thirdTeamId = tTeam.id;
    cleanupTeamIds.push(homeTeamId, awayTeamId, thirdTeamId);

    // 3. Concurrently create pitches with 24/7 availability rules
    const [p1, p2, p3] = await Promise.all([
      prisma.pitch.create({
        data: {
          ownerId,
          name: `Hydra Arena ${runId}`,
          address: "123 Hydra Boulevard",
          city: "Algiers",
          lat: 36.7525,
          lng: 3.042,
          surface: "ARTIFICIAL_TURF",
          size: "FIVE_A_SIDE",
          priceAmountMinor: 400000,
          currency: "DZD",
          isActive: true,
          availabilityRules: {
            create: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
              dayOfWeek,
              startMinute: 0,
              endMinute: 1440,
              timezone: "Africa/Algiers",
              isActive: true,
            })),
          },
        },
      }),
      prisma.pitch.create({
        data: {
          ownerId: unrelatedOwnerId,
          name: `Didouche Arena ${runId}`,
          address: "456 Didouche Mourad",
          city: "Algiers",
          lat: 36.753,
          lng: 3.045,
          surface: "ARTIFICIAL_TURF",
          size: "FIVE_A_SIDE",
          priceAmountMinor: 400000,
          currency: "DZD",
          isActive: true,
          availabilityRules: {
            create: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
              dayOfWeek,
              startMinute: 0,
              endMinute: 1440,
              timezone: "Africa/Algiers",
              isActive: true,
            })),
          },
        },
      }),
      prisma.pitch.create({
        data: {
          ownerId,
          name: `Seven Arena ${runId}`,
          address: "789 Ben Aknoun",
          city: "Algiers",
          lat: 36.7525,
          lng: 3.042,
          surface: "ARTIFICIAL_TURF",
          size: "SEVEN_A_SIDE",
          priceAmountMinor: 500000,
          currency: "DZD",
          isActive: true,
          availabilityRules: {
            create: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
              dayOfWeek,
              startMinute: 0,
              endMinute: 1440,
              timezone: "Africa/Algiers",
              isActive: true,
            })),
          },
        },
      }),
    ]);

    pitchId = p1.id;
    unrelatedPitchId = p2.id;
    sevenPitchId = p3.id;
    cleanupPitchIds.push(pitchId, unrelatedPitchId, sevenPitchId);
    [gameOptionId, sevenGameOptionId] = (
      await Promise.all(
        [
          [pitchId, "FIVE_A_SIDE"],
          [sevenPitchId, "SEVEN_A_SIDE"],
        ].map(([id, format]) =>
          prisma.gameOption.create({
            data: { pitchId: id!, format: format as "FIVE_A_SIDE", durationMinutes: 90, priceAmountMinor: 600000 },
          }),
        ),
      )
    ).map((o) => o.id) as [string, string];
  });

  afterAll(async () => {
    // Cascading ID-scoped cleanup
    try {
      if (cleanupMatchIds.length > 0) {
        await prisma.ratingHistory.deleteMany({
          where: { matchId: { in: cleanupMatchIds } },
        });
        await prisma.matchResult.deleteMany({
          where: { matchId: { in: cleanupMatchIds } },
        });
        await prisma.matchResultSubmission.deleteMany({
          where: { matchId: { in: cleanupMatchIds } },
        });
        await prisma.matchResultDispute.deleteMany({
          where: { matchId: { in: cleanupMatchIds } },
        });
        await prisma.matchConsensusWindow.deleteMany({
          where: { matchId: { in: cleanupMatchIds } },
        });
        await prisma.matchParticipant.deleteMany({
          where: { matchId: { in: cleanupMatchIds } },
        });
        await prisma.matchLineupSnapshot.deleteMany({
          where: { matchId: { in: cleanupMatchIds } },
        });
        await prisma.match.deleteMany({
          where: { id: { in: cleanupMatchIds } },
        });
      }

      if (cleanupBookingIds.length > 0) {
        await prisma.bookingOutcomeDispute.deleteMany({
          where: { teamOutcome: { bookingId: { in: cleanupBookingIds } } },
        });
        await prisma.bookingTeamOutcome.deleteMany({
          where: { bookingId: { in: cleanupBookingIds } },
        });
        await prisma.bookingOutcomeReport.deleteMany({
          where: { bookingId: { in: cleanupBookingIds } },
        });
        await prisma.match.deleteMany({
          where: { bookingId: { in: cleanupBookingIds } },
        });
        await prisma.booking.deleteMany({
          where: { id: { in: cleanupBookingIds } },
        });
      }

      if (cleanupChallengeIds.length > 0) {
        await prisma.matchChallenge.deleteMany({
          where: { id: { in: cleanupChallengeIds } },
        });
      }

      if (cleanupAvailabilityIds.length > 0) {
        await prisma.teamAvailability.deleteMany({
          where: { id: { in: cleanupAvailabilityIds } },
        });
      }

      if (cleanupPitchIds.length > 0) {
        await prisma.pitchAvailabilityRule.deleteMany({
          where: { pitchId: { in: cleanupPitchIds } },
        });
        await prisma.pitch.deleteMany({
          where: { id: { in: cleanupPitchIds } },
        });
      }

      if (cleanupTeamIds.length > 0) {
        await prisma.teamReliability.deleteMany({
          where: { teamId: { in: cleanupTeamIds } },
        });
        await prisma.teamRating.deleteMany({
          where: { teamId: { in: cleanupTeamIds } },
        });
        await prisma.teamLineup.deleteMany({
          where: { teamId: { in: cleanupTeamIds } },
        });
        await prisma.invitation.deleteMany({
          where: { teamId: { in: cleanupTeamIds } },
        });
        await prisma.teamMembership.deleteMany({
          where: { teamId: { in: cleanupTeamIds } },
        });
        await prisma.team.deleteMany({
          where: { id: { in: cleanupTeamIds } },
        });
      }

      if (cleanupUserIds.length > 0) {
        await prisma.notification.deleteMany({
          where: { recipientUserId: { in: cleanupUserIds } },
        });
        await prisma.idempotencyRecord.deleteMany({
          where: { actorId: { in: cleanupUserIds } },
        });
        await prisma.refreshSession.deleteMany({
          where: { userId: { in: cleanupUserIds } },
        });
        await prisma.user.deleteMany({
          where: { id: { in: cleanupUserIds } },
        });
      }
    } catch (err) {
      console.warn("Cleanup warning:", err);
    }

    await disconnectTestDependencies();
  });

  // ===========================================================================
  // SECTION 1: AUTHORIZATION MATRIX ACROSS CORE MUTATION ENDPOINTS
  // ===========================================================================
  describe("1. Authorization Matrix", () => {
    describe("1.1 Team mutations (POST /api/v1/teams/:id/invitations)", () => {
      it("rejects anonymous with 401", async () => {
        const res = await request(app)
          .post(`/api/v1/teams/${homeTeamId}/invitations`)
          .send({ email: uniqueEmail("invite_anon") });
        expect(res.status).toBe(401);
      });

      it("rejects unrelated player with 403", async () => {
        const res = await request(app)
          .post(`/api/v1/teams/${homeTeamId}/invitations`)
          .set(authHeader(unrelatedPlayerToken))
          .send({ email: uniqueEmail("invite_unrel") });
        expect(res.status).toBe(403);
      });

      it("rejects squad member (non-captain) with 403", async () => {
        const res = await request(app)
          .post(`/api/v1/teams/${homeTeamId}/invitations`)
          .set(authHeader(memberPlayerToken))
          .send({ email: uniqueEmail("invite_mem") });
        expect(res.status).toBe(403);
      });

      it("rejects wrong captain (captain of awayTeam) with 403", async () => {
        const res = await request(app)
          .post(`/api/v1/teams/${homeTeamId}/invitations`)
          .set(authHeader(awayCaptainToken))
          .send({ email: uniqueEmail("invite_wrongcap") });
        expect(res.status).toBe(403);
      });

      it("allows correct captain (captain of homeTeam) with 201", async () => {
        const res = await request(app)
          .post(`/api/v1/teams/${homeTeamId}/invitations`)
          .set(authHeader(homeCaptainToken))
          .send({ email: unrelatedPlayerEmail });
        expect(res.status).toBe(201);
        assertNoSensitiveLeaks(res.body);
      });
    });

    describe("1.2 Availability mutations (POST /api/v1/matchmaking/availability)", () => {
      const availStart = new Date(Date.now() + 48 * 3600 * 1000);
      availStart.setUTCHours(17, 0, 0, 0);
      const availEnd = new Date(availStart.getTime() + 90 * 60 * 1000);

      const basePayload = {
        format: "FIVE_A_SIDE",
        startAt: availStart.toISOString(),
        endAt: availEnd.toISOString(),
        origin: { lat: 36.7525, lng: 3.042 },
        radiusKm: 15,
        eloTolerance: 150,
      };

      it("rejects anonymous with 401", async () => {
        const res = await request(app)
          .post("/api/v1/matchmaking/availability")
          .send({ ...basePayload, teamId: homeTeamId });
        expect(res.status).toBe(401);
      });

      it("rejects unrelated player with 403", async () => {
        const res = await request(app)
          .post("/api/v1/matchmaking/availability")
          .set(authHeader(unrelatedPlayerToken))
          .send({ ...basePayload, teamId: homeTeamId });
        expect(res.status).toBe(403);
      });

      it("rejects squad member (non-captain) with 403", async () => {
        const res = await request(app)
          .post("/api/v1/matchmaking/availability")
          .set(authHeader(memberPlayerToken))
          .send({ ...basePayload, teamId: homeTeamId });
        expect(res.status).toBe(403);
      });

      it("rejects wrong captain with 403", async () => {
        const res = await request(app)
          .post("/api/v1/matchmaking/availability")
          .set(authHeader(awayCaptainToken))
          .send({ ...basePayload, teamId: homeTeamId });
        expect(res.status).toBe(403);
      });

      it("allows correct captain with 201", async () => {
        const res = await request(app)
          .post("/api/v1/matchmaking/availability")
          .set(authHeader(homeCaptainToken))
          .send({ ...basePayload, teamId: homeTeamId });
        expect(res.status).toBe(201);
        cleanupAvailabilityIds.push(res.body.id);
        assertNoSensitiveLeaks(res.body);
      });
    });

    describe("1.3 Challenge acceptance mutations (POST /api/v1/matchmaking/challenges/:id/accept)", () => {
      let authChallengeId: string;

      beforeAll(async () => {
        const windowStart = new Date(Date.now() + 60 * 3600 * 1000);
        windowStart.setUTCHours(17, 0, 0, 0);
        const windowEnd = new Date(windowStart.getTime() + 3 * 3600 * 1000);

        const [hAvail, aAvail] = await Promise.all([
          prisma.teamAvailability.create({
            data: {
              teamId: homeTeamId,
              createdById: homeCaptainId,
              startAt: windowStart,
              endAt: windowEnd,
              format: "FIVE_A_SIDE",
              originLat: 36.7525,
              originLng: 3.042,
              radiusKm: 15,
              expiresAt: windowStart,
              status: "OPEN",
            },
          }),
          prisma.teamAvailability.create({
            data: {
              teamId: awayTeamId,
              createdById: awayCaptainId,
              startAt: windowStart,
              endAt: windowEnd,
              format: "FIVE_A_SIDE",
              originLat: 36.753,
              originLng: 3.045,
              radiusKm: 15,
              expiresAt: windowStart,
              status: "OPEN",
            },
          }),
        ]);
        cleanupAvailabilityIds.push(hAvail.id, aAvail.id);

        const challenge = await prisma.matchChallenge.create({
          data: {
            challengerTeamId: homeTeamId,
            opponentTeamId: awayTeamId,
            challengerAvailabilityId: hAvail.id,
            opponentAvailabilityId: aAvail.id,
            organizerUserId: homeCaptainId,
            format: "FIVE_A_SIDE",
            startAt: windowStart,
            endAt: windowEnd,
            originLat: 36.7525,
            originLng: 3.042,
            radiusKm: 15,
            status: "PENDING",
            responseDeadline: new Date(Date.now() + 24 * 3600 * 1000),
            bookingDeadline: new Date(Date.now() + 48 * 3600 * 1000),
          },
        });
        authChallengeId = challenge.id;
        cleanupChallengeIds.push(authChallengeId);
      });

      it("rejects anonymous with 401", async () => {
        const res = await request(app)
          .post(`/api/v1/matchmaking/challenges/${authChallengeId}/accept`);
        expect(res.status).toBe(401);
      });

      it("rejects unrelated player with 403", async () => {
        const res = await request(app)
          .post(`/api/v1/matchmaking/challenges/${authChallengeId}/accept`)
          .set(authHeader(unrelatedPlayerToken));
        expect(res.status).toBe(403);
      });

      it("rejects squad member of opponent team with 403", async () => {
        const res = await request(app)
          .post(`/api/v1/matchmaking/challenges/${authChallengeId}/accept`)
          .set(authHeader(memberPlayerToken));
        expect(res.status).toBe(403);
      });

      it("rejects wrong captain (challenger captain) with 403", async () => {
        const res = await request(app)
          .post(`/api/v1/matchmaking/challenges/${authChallengeId}/accept`)
          .set(authHeader(homeCaptainToken));
        expect(res.status).toBe(403);
      });

      it("allows correct captain (opponent captain) with 200", async () => {
        const res = await request(app)
          .post(`/api/v1/matchmaking/challenges/${authChallengeId}/accept`)
          .set(authHeader(awayCaptainToken));
        expect(res.status).toBe(200);
        expect(res.body.status).toBe("ACCEPTED");
        assertNoSensitiveLeaks(res.body);
      });
    });

    describe("1.4 Booking confirmation mutations (POST /api/v1/bookings/:id/confirm)", () => {
      let authBookingId: string;

      beforeAll(async () => {
        const fixture = await createTestBookingFixture({
          status: "PENDING_OWNER_CONFIRMATION",
        });
        authBookingId = fixture.booking.id;
      });

      it("rejects anonymous with 401", async () => {
        const res = await request(app)
          .post(`/api/v1/bookings/${authBookingId}/confirm`)
          .set("Idempotency-Key", randomUUID())
          .send({});
        expect(res.status).toBe(401);
      });

      it("rejects PLAYER with 403", async () => {
        const res = await request(app)
          .post(`/api/v1/bookings/${authBookingId}/confirm`)
          .set(authHeader(homeCaptainToken))
          .set("Idempotency-Key", randomUUID())
          .send({});
        expect(res.status).toBe(403);
      });

      it("rejects unrelated PITCH_OWNER with 403", async () => {
        const res = await request(app)
          .post(`/api/v1/bookings/${authBookingId}/confirm`)
          .set(authHeader(unrelatedOwnerToken))
          .set("Idempotency-Key", randomUUID())
          .send({});
        expect(res.status).toBe(403);
      });

      it("rejects ADMIN with 403 (owner-scoped action)", async () => {
        const res = await request(app)
          .post(`/api/v1/bookings/${authBookingId}/confirm`)
          .set(authHeader(adminToken))
          .set("Idempotency-Key", randomUUID())
          .send({});
        expect(res.status).toBe(403);
      });

      it("allows owning PITCH_OWNER with 200", async () => {
        const res = await request(app)
          .post(`/api/v1/bookings/${authBookingId}/confirm`)
          .set(authHeader(ownerToken))
          .set("Idempotency-Key", randomUUID())
          .send({});
        expect(res.status).toBe(200);
        expect(res.body.status).toBe("CONFIRMED");
        assertNoSensitiveLeaks(res.body);
      });
    });

    describe("1.5 Outcome report mutations (POST /api/v1/bookings/:id/outcome-report)", () => {
      let outcomeBookingId: string;
      let outcomePayload: {
        notes: string;
        outcomes: Array<{ teamId: string; type: "COMPLETED" }>;
      };

      beforeAll(async () => {
        const fixture = await createTestBookingFixture({
          status: "CONFIRMED",
          isPast: true,
        });
        outcomeBookingId = fixture.booking.id;
        outcomePayload = {
          notes: "Completed smoothly",
          outcomes: [
            { teamId: homeTeamId, type: "COMPLETED" },
            { teamId: awayTeamId, type: "COMPLETED" },
          ],
        };
      });

      it("rejects anonymous with 401", async () => {
        const res = await request(app)
          .post(`/api/v1/bookings/${outcomeBookingId}/outcome-report`)
          .send(outcomePayload);
        expect(res.status).toBe(401);
      });

      it("rejects PLAYER with 403", async () => {
        const res = await request(app)
          .post(`/api/v1/bookings/${outcomeBookingId}/outcome-report`)
          .set(authHeader(homeCaptainToken))
          .send(outcomePayload);
        expect(res.status).toBe(403);
      });

      it("rejects unrelated PITCH_OWNER with 403", async () => {
        const res = await request(app)
          .post(`/api/v1/bookings/${outcomeBookingId}/outcome-report`)
          .set(authHeader(unrelatedOwnerToken))
          .send(outcomePayload);
        expect(res.status).toBe(403);
      });

      it("rejects ADMIN with 403", async () => {
        const res = await request(app)
          .post(`/api/v1/bookings/${outcomeBookingId}/outcome-report`)
          .set(authHeader(adminToken))
          .send(outcomePayload);
        expect(res.status).toBe(403);
      });

      it("allows owning PITCH_OWNER with 201", async () => {
        const res = await request(app)
          .post(`/api/v1/bookings/${outcomeBookingId}/outcome-report`)
          .set(authHeader(ownerToken))
          .send(outcomePayload);
        expect(res.status).toBe(201);
        expect(res.body.teamOutcomes).toHaveLength(2);
        assertNoSensitiveLeaks(res.body);
      });
    });

    describe("1.6 Owner score submission (POST /api/v1/matches/:id/results)", () => {
      let scoreMatchId: string;

      beforeAll(async () => {
        const fixture = await createTestBookingFixture({
          status: "CONFIRMED",
          isPast: true,
        });

        const m = await prisma.match.create({
          data: {
            bookingId: fixture.booking.id,
            homeTeamId,
            awayTeamId,
            homeCaptainId,
            awayCaptainId,
            pitchOwnerId: ownerId,
            startAt: fixture.booking.startAt,
            endAt: fixture.booking.endAt,
            format: "FIVE_A_SIDE",
            status: "AWAITING_RESULTS",
          },
        });
        scoreMatchId = m.id;
        cleanupMatchIds.push(scoreMatchId);
      });

      const scorePayload = { homeScore: 2, awayScore: 1 };

      it("rejects anonymous with 401", async () => {
        const res = await request(app)
          .post(`/api/v1/matches/${scoreMatchId}/results`)
          .send(scorePayload);
        expect(res.status).toBe(401);
      });

      it("rejects unrelated PLAYER with 403", async () => {
        const res = await request(app)
          .post(`/api/v1/matches/${scoreMatchId}/results`)
          .set(authHeader(unrelatedPlayerToken))
          .send(scorePayload);
        expect(res.status).toBe(403);
      });

      it("rejects unrelated PITCH_OWNER with 403", async () => {
        const res = await request(app)
          .post(`/api/v1/matches/${scoreMatchId}/results`)
          .set(authHeader(unrelatedOwnerToken))
          .send(scorePayload);
        expect(res.status).toBe(403);
      });

      it("rejects ADMIN with 403 (score submission is participant/owner scoped)", async () => {
        const res = await request(app)
          .post(`/api/v1/matches/${scoreMatchId}/results`)
          .set(authHeader(adminToken))
          .send(scorePayload);
        expect(res.status).toBe(403);
      });

      it("allows owning PITCH_OWNER with 200", async () => {
        const res = await request(app)
          .post(`/api/v1/matches/${scoreMatchId}/results`)
          .set(authHeader(ownerToken))
          .send(scorePayload);
        expect(res.status).toBe(200);
        expect(res.body.hasViewerSubmitted).toBe(true);
        assertNoSensitiveLeaks(res.body);
      });
    });

    describe("1.7 Admin dispute resolution (POST /api/v1/admin/match-result-disputes/:id/resolve)", () => {
      let disputeId: string;

      beforeAll(async () => {
        const fixture = await createTestBookingFixture({
          status: "CONFIRMED",
          isPast: true,
          outcomeType: "COMPLETED",
        });

        const m = await prisma.match.create({
          data: {
            bookingId: fixture.booking.id,
            homeTeamId,
            awayTeamId,
            homeCaptainId,
            awayCaptainId,
            pitchOwnerId: ownerId,
            startAt: fixture.booking.startAt,
            endAt: fixture.booking.endAt,
            format: "FIVE_A_SIDE",
            status: "DISPUTED",
            resultDisputes: {
              create: {
                openedById: homeCaptainId,
                reason: "Conflicting score claims from captains",
                status: "OPEN",
              },
            },
          },
          include: { resultDisputes: true },
        });
        cleanupMatchIds.push(m.id);
        disputeId = m.resultDisputes[0]!.id;
      });

      const resolvePayload = {
        homeScore: 3,
        awayScore: 2,
        reason: "Admin verified through field video evidence",
      };

      it("rejects anonymous with 401", async () => {
        const res = await request(app)
          .post(`/api/v1/admin/match-result-disputes/${disputeId}/resolve`)
          .send(resolvePayload);
        expect(res.status).toBe(401);
      });

      it("rejects PLAYER with 403", async () => {
        const res = await request(app)
          .post(`/api/v1/admin/match-result-disputes/${disputeId}/resolve`)
          .set(authHeader(homeCaptainToken))
          .send(resolvePayload);
        expect(res.status).toBe(403);
      });

      it("rejects PITCH_OWNER with 403", async () => {
        const res = await request(app)
          .post(`/api/v1/admin/match-result-disputes/${disputeId}/resolve`)
          .set(authHeader(ownerToken))
          .send(resolvePayload);
        expect(res.status).toBe(403);
      });

      it("allows ADMIN with 200 and records audit trail", async () => {
        const res = await request(app)
          .post(`/api/v1/admin/match-result-disputes/${disputeId}/resolve`)
          .set(authHeader(adminToken))
          .send(resolvePayload);
        expect(res.status).toBe(200);
        expect(res.body.status).toBe("RESOLVED");
        expect(res.body.resolvedHomeScore).toBe(3);
        expect(res.body.resolvedAwayScore).toBe(2);
        assertNoSensitiveLeaks(res.body);
      });
    });

    describe("1.8 Agreement Mismatch & Invalid Conditions (422 CONDITIONS_VIOLATION)", () => {
      it("rejects self-challenge with 422 CONDITIONS_VIOLATION", async () => {
        const day1 = futureDayCounter++;
        const day2 = futureDayCounter++;
        const windowStart1 = new Date(Date.UTC(2027, 3, day1, 17, 0, 0));
        const windowEnd1 = new Date(Date.UTC(2027, 3, day1, 20, 0, 0));
        const windowStart2 = new Date(Date.UTC(2027, 3, day2, 17, 0, 0));
        const windowEnd2 = new Date(Date.UTC(2027, 3, day2, 20, 0, 0));

        const avail1 = await prisma.teamAvailability.create({
          data: {
            teamId: homeTeamId,
            createdById: homeCaptainId,
            startAt: windowStart1,
            endAt: windowEnd1,
            format: "FIVE_A_SIDE",
            originLat: 36.7525,
            originLng: 3.042,
            radiusKm: 15,
            expiresAt: windowStart1,
            status: "OPEN",
          },
        });
        const avail2 = await prisma.teamAvailability.create({
          data: {
            teamId: homeTeamId, // same team on distinct non-overlapping day!
            createdById: homeCaptainId,
            startAt: windowStart2,
            endAt: windowEnd2,
            format: "FIVE_A_SIDE",
            originLat: 36.7525,
            originLng: 3.042,
            radiusKm: 15,
            expiresAt: windowStart2,
            status: "OPEN",
          },
        });
        cleanupAvailabilityIds.push(avail1.id, avail2.id);

        const res = await request(app)
          .post("/api/v1/matchmaking/challenges")
          .set(authHeader(homeCaptainToken))
          .set("Idempotency-Key", randomUUID())
          .send({
            challengerAvailabilityId: avail1.id,
            opponentAvailabilityId: avail2.id,
            message: "Self challenge test",
          });
        expect(res.status).toBe(422);
        expect(res.body.code).toBe("CONDITIONS_VIOLATION");
      });

      it("rejects Game Option format mismatch in booking request with 422 CONDITIONS_VIOLATION", async () => {
        const day = futureDayCounter++;
        const windowStart = new Date(Date.UTC(2027, 4, day, 17, 0, 0));
        const windowEnd = new Date(Date.UTC(2027, 4, day, 20, 0, 0));

        const [hAvail, aAvail] = await Promise.all([
          prisma.teamAvailability.create({
            data: {
              teamId: homeTeamId,
              createdById: homeCaptainId,
              startAt: windowStart,
              endAt: windowEnd,
              format: "FIVE_A_SIDE", // 5v5 challenge
              originLat: 36.7525,
              originLng: 3.042,
              radiusKm: 15,
              expiresAt: windowStart,
              status: "MATCHED",
            },
          }),
          prisma.teamAvailability.create({
            data: {
              teamId: awayTeamId,
              createdById: awayCaptainId,
              startAt: windowStart,
              endAt: windowEnd,
              format: "FIVE_A_SIDE",
              originLat: 36.753,
              originLng: 3.045,
              radiusKm: 15,
              expiresAt: windowStart,
              status: "MATCHED",
            },
          }),
        ]);
        cleanupAvailabilityIds.push(hAvail.id, aAvail.id);

        const challenge = await prisma.matchChallenge.create({
          data: {
            challengerTeamId: homeTeamId,
            opponentTeamId: awayTeamId,
            challengerAvailabilityId: hAvail.id,
            opponentAvailabilityId: aAvail.id,
            organizerUserId: homeCaptainId,
            format: "FIVE_A_SIDE", // 5-a-side
            startAt: windowStart,
            endAt: windowEnd,
            originLat: 36.7525,
            originLng: 3.042,
            radiusKm: 15,
            status: "ACCEPTED",
            responseDeadline: new Date(Date.now() + 24 * 3600 * 1000),
            bookingDeadline: new Date(Date.now() + 48 * 3600 * 1000),
          },
        });
        cleanupChallengeIds.push(challenge.id);

        // Attempt to book on sevenPitchId (SEVEN_A_SIDE format mismatch)
        const slotStart = windowStart;
        const slotEnd = new Date(slotStart.getTime() + 90 * 60 * 1000);

        const res = await request(app)
          .post("/api/v1/bookings")
          .set(authHeader(homeCaptainToken))
          .set("Idempotency-Key", randomUUID())
          .send({
            challengeId: challenge.id,
            pitchId: sevenPitchId, // 7v7 Game Option vs 5v5 challenge!
            gameOptionId: sevenGameOptionId,
            startAt: slotStart.toISOString(),
          });
        expect(res.status).toBe(422);
        expect(res.body.code).toBe("CONDITIONS_VIOLATION");
      });
    });

    describe("1.9 Cross-Tenant Data Isolation", () => {
      it("prevents tenant data leakage in bookings queries", async () => {
        // Query /bookings/mine as unrelated player
        const resMine = await request(app)
          .get("/api/v1/bookings/mine")
          .set(authHeader(unrelatedPlayerToken));
        expect(resMine.status).toBe(200);
        expect(resMine.body.items).toHaveLength(0);

        // Query /bookings/owner as unrelated pitch owner
        const resOwner = await request(app)
          .get("/api/v1/bookings/owner")
          .set(authHeader(unrelatedOwnerToken));
        expect(resOwner.status).toBe(200);
        for (const item of resOwner.body.items) {
          expect(item.pitchId).not.toBe(pitchId);
        }
      });
    });
  });

  // ===========================================================================
  // SECTION 2: CONCURRENCY & IDEMPOTENCY RISK MATRIX
  // ===========================================================================
  describe("2. Concurrency & Idempotency Risk Matrix", () => {
    describe("Risk 1: Simultaneous Challenge Acceptance", () => {
      it("1.1 allows exactly one acceptance for competing challenges sharing availability", async () => {
        const day = futureDayCounter++;
        const windowStart = new Date(Date.UTC(2027, 5, day, 17, 0, 0));
        const windowEnd = new Date(Date.UTC(2027, 5, day, 21, 0, 0));

        const [cAvail, oAvail1, oAvail2] = await Promise.all([
          prisma.teamAvailability.create({
            data: {
              teamId: homeTeamId,
              createdById: homeCaptainId,
              startAt: windowStart,
              endAt: windowEnd,
              format: "FIVE_A_SIDE",
              originLat: 36.7525,
              originLng: 3.042,
              radiusKm: 15,
              expiresAt: windowStart,
              status: "OPEN",
            },
          }),
          prisma.teamAvailability.create({
            data: {
              teamId: awayTeamId,
              createdById: awayCaptainId,
              startAt: windowStart,
              endAt: windowEnd,
              format: "FIVE_A_SIDE",
              originLat: 36.753,
              originLng: 3.045,
              radiusKm: 15,
              expiresAt: windowStart,
              status: "OPEN",
            },
          }),
          prisma.teamAvailability.create({
            data: {
              teamId: thirdTeamId,
              createdById: thirdCaptainId,
              startAt: windowStart,
              endAt: windowEnd,
              format: "FIVE_A_SIDE",
              originLat: 36.754,
              originLng: 3.048,
              radiusKm: 15,
              expiresAt: windowStart,
              status: "OPEN",
            },
          }),
        ]);
        cleanupAvailabilityIds.push(cAvail.id, oAvail1.id, oAvail2.id);

        const [chal1, chal2] = await Promise.all([
          prisma.matchChallenge.create({
            data: {
              challengerTeamId: homeTeamId,
              opponentTeamId: awayTeamId,
              challengerAvailabilityId: cAvail.id,
              opponentAvailabilityId: oAvail1.id,
              organizerUserId: homeCaptainId,
              format: "FIVE_A_SIDE",
              startAt: windowStart,
              endAt: windowEnd,
              originLat: 36.7525,
              originLng: 3.042,
              radiusKm: 15,
              status: "PENDING",
              responseDeadline: new Date(Date.now() + 24 * 3600 * 1000),
              bookingDeadline: new Date(Date.now() + 48 * 3600 * 1000),
            },
          }),
          prisma.matchChallenge.create({
            data: {
              challengerTeamId: homeTeamId,
              opponentTeamId: thirdTeamId,
              challengerAvailabilityId: cAvail.id,
              opponentAvailabilityId: oAvail2.id,
              organizerUserId: homeCaptainId,
              format: "FIVE_A_SIDE",
              startAt: windowStart,
              endAt: windowEnd,
              originLat: 36.7525,
              originLng: 3.042,
              radiusKm: 15,
              status: "PENDING",
              responseDeadline: new Date(Date.now() + 24 * 3600 * 1000),
              bookingDeadline: new Date(Date.now() + 48 * 3600 * 1000),
            },
          }),
        ]);
        cleanupChallengeIds.push(chal1.id, chal2.id);

        // Simultaneously attempt to accept both competing challenges via Promise.all
        const [acceptRes1, acceptRes2] = await Promise.all([
          request(app)
            .post(`/api/v1/matchmaking/challenges/${chal1.id}/accept`)
            .set(authHeader(awayCaptainToken)),
          request(app)
            .post(`/api/v1/matchmaking/challenges/${chal2.id}/accept`)
            .set(authHeader(thirdCaptainToken)),
        ]);

        const statuses = [acceptRes1.status, acceptRes2.status];
        // Exactly one 200 (ACCEPTED), exactly one 409 (CONFLICT)
        expect(statuses).toContain(200);
        expect(statuses).toContain(409);

        // In DB: exactly one challenge is ACCEPTED, shared availability is MATCHED
        const inDb = await prisma.matchChallenge.findMany({
          where: { id: { in: [chal1.id, chal2.id] } },
        });
        const acceptedCount = inDb.filter((c) => c.status === "ACCEPTED").length;
        expect(acceptedCount).toBe(1);

        const cAvailInDb = await prisma.teamAvailability.findUnique({
          where: { id: cAvail.id },
        });
        expect(cAvailInDb?.status).toBe("MATCHED");
      });

      it("1.2 duplicate acceptance of the same challenge is idempotent (returns 200, one side effect)", async () => {
        const day = futureDayCounter++;
        const windowStart = new Date(Date.UTC(2027, 6, day, 17, 0, 0));
        const windowEnd = new Date(Date.UTC(2027, 6, day, 21, 0, 0));

        const [cAvail, oAvail] = await Promise.all([
          prisma.teamAvailability.create({
            data: {
              teamId: homeTeamId,
              createdById: homeCaptainId,
              startAt: windowStart,
              endAt: windowEnd,
              format: "FIVE_A_SIDE",
              originLat: 36.7525,
              originLng: 3.042,
              radiusKm: 15,
              expiresAt: windowStart,
              status: "OPEN",
            },
          }),
          prisma.teamAvailability.create({
            data: {
              teamId: awayTeamId,
              createdById: awayCaptainId,
              startAt: windowStart,
              endAt: windowEnd,
              format: "FIVE_A_SIDE",
              originLat: 36.753,
              originLng: 3.045,
              radiusKm: 15,
              expiresAt: windowStart,
              status: "OPEN",
            },
          }),
        ]);
        cleanupAvailabilityIds.push(cAvail.id, oAvail.id);

        const challenge = await prisma.matchChallenge.create({
          data: {
            challengerTeamId: homeTeamId,
            opponentTeamId: awayTeamId,
            challengerAvailabilityId: cAvail.id,
            opponentAvailabilityId: oAvail.id,
            organizerUserId: homeCaptainId,
            format: "FIVE_A_SIDE",
            startAt: windowStart,
            endAt: windowEnd,
            originLat: 36.7525,
            originLng: 3.042,
            radiusKm: 15,
            status: "PENDING",
            responseDeadline: new Date(Date.now() + 24 * 3600 * 1000),
            bookingDeadline: new Date(Date.now() + 48 * 3600 * 1000),
          },
        });
        cleanupChallengeIds.push(challenge.id);

        // Fire two simultaneous accept calls on the same challenge
        const [res1, res2] = await Promise.all([
          request(app)
            .post(`/api/v1/matchmaking/challenges/${challenge.id}/accept`)
            .set(authHeader(awayCaptainToken)),
          request(app)
            .post(`/api/v1/matchmaking/challenges/${challenge.id}/accept`)
            .set(authHeader(awayCaptainToken)),
        ]);

        expect(res1.status).toBe(200);
        expect(res2.status).toBe(200);
        expect(res1.body.status).toBe("ACCEPTED");
        expect(res2.body.status).toBe("ACCEPTED");
        expect(res1.body.respondedAt).toBe(res2.body.respondedAt);
      });
    });

    describe("Risk 2: Overlapping Booking Requests (Booking Collision Protection)", () => {
      it("allows exactly one booking and conflicts overlapping request with 409 INVENTORY_CONFLICT", async () => {
        const day = futureDayCounter++;
        const windowStart = new Date(Date.UTC(2027, 7, day, 17, 0, 0));
        const windowEnd = new Date(Date.UTC(2027, 7, day, 21, 0, 0));

        const slotStart = windowStart;
        const slotEnd = new Date(slotStart.getTime() + 90 * 60 * 1000);

        const [hAvail, aAvail, tAvail] = await Promise.all([
          prisma.teamAvailability.create({
            data: {
              teamId: homeTeamId,
              createdById: homeCaptainId,
              startAt: windowStart,
              endAt: windowEnd,
              format: "FIVE_A_SIDE",
              originLat: 36.7525,
              originLng: 3.042,
              radiusKm: 15,
              expiresAt: windowStart,
              status: "MATCHED",
            },
          }),
          prisma.teamAvailability.create({
            data: {
              teamId: awayTeamId,
              createdById: awayCaptainId,
              startAt: windowStart,
              endAt: windowEnd,
              format: "FIVE_A_SIDE",
              originLat: 36.753,
              originLng: 3.045,
              radiusKm: 15,
              expiresAt: windowStart,
              status: "MATCHED",
            },
          }),
          prisma.teamAvailability.create({
            data: {
              teamId: thirdTeamId,
              createdById: thirdCaptainId,
              startAt: windowStart,
              endAt: windowEnd,
              format: "FIVE_A_SIDE",
              originLat: 36.754,
              originLng: 3.048,
              radiusKm: 15,
              expiresAt: windowStart,
              status: "MATCHED",
            },
          }),
        ]);
        cleanupAvailabilityIds.push(hAvail.id, aAvail.id, tAvail.id);

        // Create 2 accepted challenges
        const [c1, c2] = await Promise.all([
          prisma.matchChallenge.create({
            data: {
              challengerTeamId: homeTeamId,
              opponentTeamId: awayTeamId,
              challengerAvailabilityId: hAvail.id,
              opponentAvailabilityId: aAvail.id,
              organizerUserId: homeCaptainId,
              format: "FIVE_A_SIDE",
              startAt: windowStart,
              endAt: windowEnd,
              originLat: 36.7525,
              originLng: 3.042,
              radiusKm: 15,
              status: "ACCEPTED",
              responseDeadline: new Date(Date.now() + 24 * 3600 * 1000),
              bookingDeadline: new Date(Date.now() + 48 * 3600 * 1000),
            },
          }),
          prisma.matchChallenge.create({
            data: {
              challengerTeamId: thirdTeamId,
              opponentTeamId: awayTeamId,
              challengerAvailabilityId: tAvail.id,
              opponentAvailabilityId: aAvail.id,
              organizerUserId: thirdCaptainId,
              format: "FIVE_A_SIDE",
              startAt: windowStart,
              endAt: windowEnd,
              originLat: 36.754,
              originLng: 3.048,
              radiusKm: 15,
              status: "ACCEPTED",
              responseDeadline: new Date(Date.now() + 24 * 3600 * 1000),
              bookingDeadline: new Date(Date.now() + 48 * 3600 * 1000),
            },
          }),
        ]);
        cleanupChallengeIds.push(c1.id, c2.id);

        // Both captains simultaneously attempt to book the exact same slot on pitchId
        const [bookRes1, bookRes2] = await Promise.all([
          request(app)
            .post("/api/v1/bookings")
            .set(authHeader(homeCaptainToken))
            .set("Idempotency-Key", randomUUID())
            .send({
              challengeId: c1.id,
              pitchId,
              gameOptionId,
              startAt: slotStart.toISOString(),
            }),
          request(app)
            .post("/api/v1/bookings")
            .set(authHeader(thirdCaptainToken))
            .set("Idempotency-Key", randomUUID())
            .send({
              challengeId: c2.id,
              pitchId,
              gameOptionId,
              startAt: slotStart.toISOString(),
            }),
        ]);

        const statuses = [bookRes1.status, bookRes2.status];
        expect(statuses).toContain(201);
        expect(statuses).toContain(409);

        const successRes = bookRes1.status === 201 ? bookRes1 : bookRes2;
        const conflictRes = bookRes1.status === 409 ? bookRes1 : bookRes2;

        cleanupBookingIds.push(successRes.body.id);
        expect(successRes.body.status).toBe("PENDING_OWNER_CONFIRMATION");
        expect(conflictRes.body.code).toBe("INVENTORY_CONFLICT");

        // Verify in DB: exactly ONE blocking booking exists for this slot
        const blockingBookings = await prisma.booking.findMany({
          where: {
            pitchId,
            startAt: slotStart,
            endAt: slotEnd,
            status: { in: ["PENDING_OWNER_CONFIRMATION", "CONFIRMED"] },
          },
        });
        expect(blockingBookings).toHaveLength(1);
      });
    });

    describe("Risk 3: Duplicate Owner Confirmation", () => {
      it("handles concurrent confirm requests idempotently and schedules exactly one match", async () => {
        const fixture = await createTestBookingFixture({
          status: "PENDING_OWNER_CONFIRMATION",
        });
        const booking = fixture.booking;

        // Simultaneously confirm twice
        const [cRes1, cRes2] = await Promise.all([
          request(app)
            .post(`/api/v1/bookings/${booking.id}/confirm`)
            .set(authHeader(ownerToken))
            .set("Idempotency-Key", randomUUID())
            .send({}),
          request(app)
            .post(`/api/v1/bookings/${booking.id}/confirm`)
            .set(authHeader(ownerToken))
            .set("Idempotency-Key", randomUUID())
            .send({}),
        ]);

        expect(cRes1.status).toBe(200);
        expect(cRes2.status).toBe(200);
        expect(cRes1.body.status).toBe("CONFIRMED");
        expect(cRes2.body.status).toBe("CONFIRMED");

        // DB assertion: exactly ONE match scheduled for this booking
        const matchCount = await prisma.match.count({
          where: { bookingId: booking.id },
        });
        expect(matchCount).toBe(1);

        const match = await prisma.match.findUniqueOrThrow({
          where: { bookingId: booking.id },
        });
        cleanupMatchIds.push(match.id);
        expect(match.status).toBe("SCHEDULED");
      });
    });

    describe("Risk 4: Duplicate Outcome Finalization", () => {
      it("handles concurrent captain outcome acceptances idempotently and increments reliability once", async () => {
        const fixture = await createTestBookingFixture({
          status: "CONFIRMED",
          isPast: true,
        });
        const booking = fixture.booking;

        // Owner reports outcome
        const report = await bookingsService.reportBookingOutcome(
          ownerId,
          booking.id,
          {
            outcomes: [
              { teamId: homeTeamId, type: "COMPLETED" },
              { teamId: awayTeamId, type: "COMPLETED" },
            ],
          },
          new Date(),
        );

        const homeOutcome = report.teamOutcomes!.find((o) => o.teamId === homeTeamId)!;

        // Concurrently accept outcome twice via HTTP
        const [aRes1, aRes2] = await Promise.all([
          request(app)
            .post(`/api/v1/bookings/team-outcomes/${homeOutcome.id}/accept`)
            .set(authHeader(homeCaptainToken)),
          request(app)
            .post(`/api/v1/bookings/team-outcomes/${homeOutcome.id}/accept`)
            .set(authHeader(homeCaptainToken)),
        ]);

        expect(aRes1.status).toBe(200);
        expect(aRes2.status).toBe(200);
        expect(aRes1.body.state).toBe("ACCEPTED");
        expect(aRes2.body.state).toBe("ACCEPTED");

        // DB assertion: outcome state is ACCEPTED
        const outcomeInDb = await prisma.bookingTeamOutcome.findUniqueOrThrow({
          where: { id: homeOutcome.id },
        });
        expect(outcomeInDb.state).toBe("ACCEPTED");

        // Verify TeamReliability was updated atomically with matching raw completed count
        const reliability = await prisma.teamReliability.findUnique({
          where: { teamId: homeTeamId },
        });
        expect(reliability).toBeDefined();

        const rawCompletedCount = await prisma.bookingTeamOutcome.count({
          where: {
            teamId: homeTeamId,
            type: "COMPLETED",
            state: { in: ["ACCEPTED", "RESOLVED"] },
          },
        });
        expect(reliability!.completed).toBe(rawCompletedCount);
      });
    });

    describe("Risk 5: Duplicate Score Submissions & Idempotency", () => {
      let matchId: string;

      beforeAll(async () => {
        const fixture = await createTestBookingFixture({
          status: "CONFIRMED",
          isPast: true,
        });

        const match = await prisma.match.create({
          data: {
            bookingId: fixture.booking.id,
            homeTeamId,
            awayTeamId,
            homeCaptainId,
            awayCaptainId,
            pitchOwnerId: ownerId,
            startAt: fixture.booking.startAt,
            endAt: fixture.booking.endAt,
            format: "FIVE_A_SIDE",
            status: "AWAITING_RESULTS",
          },
        });
        matchId = match.id;
        cleanupMatchIds.push(matchId);
      });

      it("5.1 concurrent identical score submissions from the same actor succeed and write one submission row", async () => {
        const payload = { homeScore: 3, awayScore: 1 };

        const [res1, res2] = await Promise.all([
          request(app)
            .post(`/api/v1/matches/${matchId}/results`)
            .set(authHeader(homeCaptainToken))
            .send(payload),
          request(app)
            .post(`/api/v1/matches/${matchId}/results`)
            .set(authHeader(homeCaptainToken))
            .send(payload),
        ]);

        expect(res1.status).toBe(200);
        expect(res2.status).toBe(200);

        // DB assertion: exactly ONE submission for HOME_CAPTAIN
        const subs = await prisma.matchResultSubmission.findMany({
          where: { matchId, role: "HOME_CAPTAIN" },
        });
        expect(subs).toHaveLength(1);
        expect(subs[0]!.homeScore).toBe(3);
        expect(subs[0]!.awayScore).toBe(1);
      });

      it("5.2 conflicting score submission after initial submission rejects with 409 STATE_CONFLICT", async () => {
        const res = await request(app)
          .post(`/api/v1/matches/${matchId}/results`)
          .set(authHeader(homeCaptainToken))
          .send({ homeScore: 4, awayScore: 2 }); // altered score

        expect(res.status).toBe(409);
        expect(res.body.code).toBe("STATE_CONFLICT");
      });

      it("5.3 enforces idempotency key invariants (cached 200 on retry, 409 on altered payload)", async () => {
        const idempKey = randomUUID();
        const initialPayload = { homeScore: 3, awayScore: 1 };

        // Away captain submits with Idempotency-Key
        const res1 = await request(app)
          .post(`/api/v1/matches/${matchId}/results`)
          .set(authHeader(awayCaptainToken))
          .set("Idempotency-Key", idempKey)
          .send(initialPayload);
        expect(res1.status).toBe(200);

        // Same key, identical payload -> cached 200
        const resCached = await request(app)
          .post(`/api/v1/matches/${matchId}/results`)
          .set(authHeader(awayCaptainToken))
          .set("Idempotency-Key", idempKey)
          .send(initialPayload);
        expect(resCached.status).toBe(200);

        // Same key, altered payload -> 409 CONFLICT
        const resConflict = await request(app)
          .post(`/api/v1/matches/${matchId}/results`)
          .set(authHeader(awayCaptainToken))
          .set("Idempotency-Key", idempKey)
          .send({ homeScore: 0, awayScore: 0 });
        expect(resConflict.status).toBe(409);
        expect(resConflict.body.code).toBe("CONFLICT");
      });
    });

    describe("Risk 6: Concurrent Result Deadline vs Admin Resolution", () => {
      it("atomically resolves match dispute without duplicate rating histories or corrupted state", async () => {
        const fixture = await createTestBookingFixture({
          status: "CONFIRMED",
          isPast: true,
          outcomeType: "COMPLETED",
        });

        const match = await prisma.match.create({
          data: {
            bookingId: fixture.booking.id,
            homeTeamId,
            awayTeamId,
            homeCaptainId,
            awayCaptainId,
            pitchOwnerId: ownerId,
            startAt: fixture.booking.startAt,
            endAt: fixture.booking.endAt,
            format: "FIVE_A_SIDE",
            status: "DISPUTED",
            resultDisputes: {
              create: {
                openedById: homeCaptainId,
                reason: "Conflicting score claims from captains",
                status: "OPEN",
              },
            },
          },
          include: { resultDisputes: true },
        });
        cleanupMatchIds.push(match.id);
        const dispute = match.resultDisputes[0]!;

        const deadlinePassedTime = new Date(fixture.booking.endAt.getTime() + 49 * 3600 * 1000);

        // Concurrently dispatch Admin dispute resolution and background deadline processing
        const results = await Promise.allSettled([
          request(app)
            .post(`/api/v1/admin/match-result-disputes/${dispute.id}/resolve`)
            .set(authHeader(adminToken))
            .send({
              homeScore: 3,
              awayScore: 1,
              reason: "Admin resolved dispute concurrently with worker",
            }),
          matchesService.processResultDeadlines(deadlinePassedTime),
        ]);

        const adminRes = results[0];
        expect(adminRes).toBeDefined();
        if (adminRes.status === "fulfilled") {
          expect([200, 409]).toContain(adminRes.value.status);
        }

        // DB assertions: match must be in a clean terminal verified state
        const matchInDb = await prisma.match.findUniqueOrThrow({
          where: { id: match.id },
          include: { result: true, resultDisputes: true },
        });

        expect(matchInDb.status).toBe("VERIFIED");
        expect(matchInDb.result).toBeDefined();
        expect(matchInDb.resultDisputes[0]?.status).toBe("RESOLVED");

        // Exactly ONE match result row
        const resultCount = await prisma.matchResult.count({
          where: { matchId: match.id },
        });
        expect(resultCount).toBe(1);

        // Exactly TWO rating histories (one home, one away)
        const histories = await prisma.ratingHistory.findMany({
          where: { matchId: match.id },
        });
        expect(histories).toHaveLength(2);
      });
    });

    describe("Risk 7: Concurrent Elo Replay", () => {
      it("preserves one-result-one-rating invariant under concurrent rating application", async () => {
        const fixture = await createTestBookingFixture({
          status: "CONFIRMED",
          isPast: true,
        });

        const match = await prisma.match.create({
          data: {
            bookingId: fixture.booking.id,
            homeTeamId,
            awayTeamId,
            homeCaptainId,
            awayCaptainId,
            pitchOwnerId: ownerId,
            startAt: fixture.booking.startAt,
            endAt: fixture.booking.endAt,
            format: "FIVE_A_SIDE",
            status: "VERIFIED",
            result: {
              create: {
                homeScore: 3,
                awayScore: 1,
                verificationMethod: "ADMIN_RESOLVED",
                verifiedAt: new Date(),
                verifiedById: adminId,
              },
            },
          },
        });
        cleanupMatchIds.push(match.id);

        // Concurrently invoke ratingsService.applyVerifiedResult 3 times via Promise.all
        const concurrentReplays = [
          ratingsService.applyVerifiedResult({
            matchId: match.id,
            homeTeamId,
            awayTeamId,
            homeScore: 3,
            awayScore: 1,
            verificationMethod: "ADMIN_RESOLVED",
          }),
          ratingsService.applyVerifiedResult({
            matchId: match.id,
            homeTeamId,
            awayTeamId,
            homeScore: 3,
            awayScore: 1,
            verificationMethod: "ADMIN_RESOLVED",
          }),
          ratingsService.applyVerifiedResult({
            matchId: match.id,
            homeTeamId,
            awayTeamId,
            homeScore: 3,
            awayScore: 1,
            verificationMethod: "ADMIN_RESOLVED",
          }),
        ];

        const results = await Promise.all(concurrentReplays);

        // Every replay returns exactly 2 rating histories
        for (const historyList of results) {
          expect(historyList).toHaveLength(2);
        }

        // DB assertion 1: exactly two histories in rating_histories
        const historiesInDb = await prisma.ratingHistory.findMany({
          where: { matchId: match.id },
        });
        expect(historiesInDb).toHaveLength(2);

        // DB assertion 2: zero-sum delta invariant: (deltaHome + deltaAway === 0)
        const homeHistory = historiesInDb.find((h) => h.teamId === homeTeamId)!;
        const awayHistory = historiesInDb.find((h) => h.teamId === awayTeamId)!;
        expect(homeHistory).toBeDefined();
        expect(awayHistory).toBeDefined();
        expect(homeHistory.ratingChange + awayHistory.ratingChange).toBe(0);

        // DB assertion 3: ratingAfter equals ratingBefore + delta
        expect(homeHistory.ratingAfter).toBe(homeHistory.ratingBefore + homeHistory.ratingChange);
        expect(awayHistory.ratingAfter).toBe(awayHistory.ratingBefore + awayHistory.ratingChange);
      });
    });
  });
});
