/**
 * Integration tests for Match Result Submission & Consensus (Milestone 11 - Task 03).
 *
 * Verifies:
 * - submitResult(actorId, matchId, input, idempotencyKey, now)
 * - Authorizes exactly the snapshotted home captain, away captain, or pitch owner.
 * - Match must have ended and be SCHEDULED or AWAITING_RESULTS.
 * - Inserts role's immutable submission, evaluates consensus in the same transaction, and moves match state.
 * - Idempotent identical retry returns the submission state; changed score conflicts (409).
 * - Hidden viewer data: before submission reveals only submitted roles count and roles, never scores.
 * - After actor submits, shows their score only until consensus closes.
 * - On unanimous verification candidate, calls booking-outcome compatibility gate before creating MatchResult.
 * - Team Elo rating is NOT updated in this milestone.
 * - HTTP endpoints: POST /api/v1/matches/:id/results and GET /api/v1/matches/:id/results.
 */

import { randomUUID } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { prisma } from "../../lib/prisma";
import { HttpError } from "../../middleware/error-handler";
import { authHeader, createTestSession } from "../../test/integration-helpers";
import * as bookingsService from "../bookings/bookings.service";
import * as matchesService from "./matches.service";

describe("submitResult and hidden consensus submissions (integration - M11-T03)", () => {
  let app: Express;
  const runId = randomUUID().slice(0, 8);
  const password = "password123";

  let pitchOwnerId: string;
  let homeCaptainId: string;
  let awayCaptainId: string;
  let unauthorizedUserId: string;

  let pitchOwnerToken: string;
  let homeCaptainToken: string;
  let awayCaptainToken: string;
  let unauthorizedToken: string;

  let homeTeamId: string;
  let awayTeamId: string;
  let pitchId: string;
  let homeAvailId: string;
  let awayAvailId: string;
  let challengeId: string;
  let bookingId: string;
  let matchId: string;

  // Timestamps
  const matchStart = new Date("2026-11-20T18:00:00.000Z");
  const matchEnd = new Date("2026-11-20T19:30:00.000Z");
  const timeDuringMatch = new Date("2026-11-20T18:45:00.000Z");
  const timeAfterMatch = new Date("2026-11-20T20:00:00.000Z");

  beforeAll(async () => {
    app = createApp();

    // 1. Create users
    const [pOwner, hCap, aCap, unauth] = await Promise.all([
      prisma.user.create({
        data: {
          email: `pOwner_${runId}@example.com`,
          passwordHash: password,
          displayName: "Pitch Owner User",
          roles: ["PITCH_OWNER"],
        },
      }),
      prisma.user.create({
        data: {
          email: `hCap_${runId}@example.com`,
          passwordHash: password,
          displayName: "Home Captain User",
          roles: ["PLAYER"],
        },
      }),
      prisma.user.create({
        data: {
          email: `aCap_${runId}@example.com`,
          passwordHash: password,
          displayName: "Away Captain User",
          roles: ["PLAYER"],
        },
      }),
      prisma.user.create({
        data: {
          email: `unauth_${runId}@example.com`,
          passwordHash: password,
          displayName: "Unauthorized User",
          roles: ["PLAYER"],
        },
      }),
    ]);

    pitchOwnerId = pOwner.id;
    homeCaptainId = hCap.id;
    awayCaptainId = aCap.id;
    unauthorizedUserId = unauth.id;

    pitchOwnerToken = await createTestSession(pitchOwnerId, ["PITCH_OWNER"]);
    homeCaptainToken = await createTestSession(homeCaptainId, ["PLAYER"]);
    awayCaptainToken = await createTestSession(awayCaptainId, ["PLAYER"]);
    unauthorizedToken = await createTestSession(unauthorizedUserId, ["PLAYER"]);

    // 2. Create teams with ratings
    const homeTeam = await prisma.team.create({
      data: {
        name: `Home Team ${runId}`,
        members: {
          create: [{ userId: homeCaptainId, role: "CAPTAIN", status: "ACTIVE" }],
        },
        rating: {
          create: {
            rating: 1200,
            matchesPlayed: 5,
            wins: 3,
            draws: 1,
            losses: 1,
          },
        },
      },
    });
    homeTeamId = homeTeam.id;

    const awayTeam = await prisma.team.create({
      data: {
        name: `Away Team ${runId}`,
        members: {
          create: [{ userId: awayCaptainId, role: "CAPTAIN", status: "ACTIVE" }],
        },
        rating: {
          create: {
            rating: 1150,
            matchesPlayed: 4,
            wins: 2,
            draws: 1,
            losses: 1,
          },
        },
      },
    });
    awayTeamId = awayTeam.id;

    // 3. Create pitch
    const pitch = await prisma.pitch.create({
      data: {
        name: `Camp Nou ${runId}`,
        ownerId: pitchOwnerId,
        surface: "ARTIFICIAL_TURF",
        currency: "DZD",
        address: "123 Stadium Road",
        city: "Algiers",
        lat: 36.75,
        lng: 3.05,
      },
    });
    pitchId = pitch.id;

    // 4. Create availabilities
    const hAvail = await prisma.teamAvailability.create({
      data: {
        teamId: homeTeamId,
        createdById: homeCaptainId,
        startAt: matchStart,
        endAt: matchEnd,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        eloTolerance: 150,
        expiresAt: matchStart,
        status: "MATCHED",
      },
    });
    homeAvailId = hAvail.id;

    const aAvail = await prisma.teamAvailability.create({
      data: {
        teamId: awayTeamId,
        createdById: awayCaptainId,
        startAt: matchStart,
        endAt: matchEnd,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        eloTolerance: 150,
        expiresAt: matchStart,
        status: "MATCHED",
      },
    });
    awayAvailId = aAvail.id;

    // 5. Create challenge
    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerTeamId: homeTeamId,
        opponentTeamId: awayTeamId,
        challengerAvailabilityId: homeAvailId,
        opponentAvailabilityId: awayAvailId,
        organizerUserId: homeCaptainId,
        format: "FIVE_A_SIDE",
        startAt: matchStart,
        endAt: matchEnd,
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        responseDeadline: new Date(Date.now() + 86400000),
        bookingDeadline: new Date(Date.now() + 86400000),
        status: "ACCEPTED",
      },
    });
    challengeId = challenge.id;

    // 6. Create booking
    const booking = await prisma.booking.create({
      data: {
        pitchId,
        challengeId,
        organizerUserId: homeCaptainId,
        challengerTeamId: homeTeamId,
        opponentTeamId: awayTeamId,
        startAt: matchStart,
        endAt: matchEnd,
        priceAmountMinor: 400000,
        currency: "DZD",
        status: "CONFIRMED",
        paymentStatus: "UNPAID",
        ownerResponseDeadline: new Date(Date.now() + 86400000),
        confirmedAt: new Date(),
      },
    });
    bookingId = booking.id;

    // 7. Create match
    const match = await matchesService.scheduleFromConfirmedBooking({
      bookingId,
      homeTeamId,
      awayTeamId,
      pitchOwnerId,
      startAt: matchStart,
      endAt: matchEnd,
      format: "FIVE_A_SIDE",
    });
    matchId = match.id;
  });

  afterAll(async () => {
    try {
      await prisma.matchResult.deleteMany({ where: { matchId } });
      await prisma.matchResultSubmission.deleteMany({ where: { matchId } });
      await prisma.matchResultDispute.deleteMany({ where: { matchId } });
      await prisma.matchParticipant.deleteMany({ where: { matchId } });
      await prisma.match.deleteMany({ where: { id: matchId } });
      await prisma.bookingOutcomeDispute.deleteMany({
        where: { teamOutcome: { bookingId } },
      });
      await prisma.bookingTeamOutcome.deleteMany({ where: { bookingId } });
      await prisma.bookingOutcomeReport.deleteMany({ where: { bookingId } });
      await prisma.booking.deleteMany({ where: { id: bookingId } });
      await prisma.matchChallenge.deleteMany({ where: { id: challengeId } });
      await prisma.teamAvailability.deleteMany({
        where: { id: { in: [homeAvailId, awayAvailId].filter(Boolean) } },
      });
      await prisma.pitch.deleteMany({ where: { id: pitchId } });
      await prisma.teamRating.deleteMany({ where: { teamId: { in: [homeTeamId, awayTeamId] } } });
      await prisma.teamMembership.deleteMany({ where: { teamId: { in: [homeTeamId, awayTeamId] } } });
      await prisma.team.deleteMany({ where: { id: { in: [homeTeamId, awayTeamId] } } });
      await prisma.user.deleteMany({
        where: {
          id: {
            in: [pitchOwnerId, homeCaptainId, awayCaptainId, unauthorizedUserId].filter(Boolean),
          },
        },
      });
    } catch {
      // Clean up best effort
    }
  });

  it("rejects result submission by unauthorized user (wrong captain/owner)", async () => {
    await expect(
      matchesService.submitResult(
        unauthorizedUserId,
        matchId,
        { homeScore: 2, awayScore: 1 },
        undefined,
        timeAfterMatch,
      ),
    ).rejects.toThrow(HttpError);

    try {
      await matchesService.submitResult(
        unauthorizedUserId,
        matchId,
        { homeScore: 2, awayScore: 1 },
        undefined,
        timeAfterMatch,
      );
    } catch (err: any) {
      expect(err.status).toBe(403);
      expect(err.code).toBe("FORBIDDEN");
    }
  });

  it("rejects early submission before match has ended", async () => {
    await expect(
      matchesService.submitResult(
        homeCaptainId,
        matchId,
        { homeScore: 2, awayScore: 1 },
        undefined,
        timeDuringMatch,
      ),
    ).rejects.toThrow(HttpError);

    try {
      await matchesService.submitResult(
        homeCaptainId,
        matchId,
        { homeScore: 2, awayScore: 1 },
        undefined,
        timeDuringMatch,
      );
    } catch (err: any) {
      expect(err.status).toBe(409);
      expect(err.code).toBe("STATE_CONFLICT");
      expect(err.message).toContain("before match scheduled end time");
    }
  });

  it("allows home captain to submit and verifies hidden viewer data behavior", async () => {
    // Before submission: viewer state for home captain shows nothing submitted yet
    const beforeView = await matchesService.getMatchResultViewerState(homeCaptainId, matchId);
    expect(beforeView.hasViewerSubmitted).toBe(false);
    expect(beforeView.mySubmission).toBeNull();
    expect(beforeView.submittedRoleCount).toBe(0);
    expect(beforeView.submittedRoles).toEqual([]);
    expect(beforeView.result).toBeNull();

    // Home captain submits 3 - 1
    const homeResult = await matchesService.submitResult(
      homeCaptainId,
      matchId,
      { homeScore: 3, awayScore: 1 },
      undefined,
      timeAfterMatch,
    );

    expect(homeResult.hasViewerSubmitted).toBe(true);
    expect(homeResult.viewerRole).toBe("HOME_CAPTAIN");
    expect(homeResult.mySubmission).toEqual(
      expect.objectContaining({
        role: "HOME_CAPTAIN",
        homeScore: 3,
        awayScore: 1,
      }),
    );
    expect(homeResult.submittedRoleCount).toBe(1);
    expect(homeResult.submittedRoles).toEqual(["HOME_CAPTAIN"]);
    expect(homeResult.status).toBe("AWAITING_RESULTS");
    expect(homeResult.result).toBeNull();

    // Away captain checks viewer state: MUST NOT see home captain's score!
    const awayView = await matchesService.getMatchResultViewerState(awayCaptainId, matchId);
    expect(awayView.hasViewerSubmitted).toBe(false);
    expect(awayView.viewerRole).toBe("AWAY_CAPTAIN");
    expect(awayView.mySubmission).toBeNull();
    expect(awayView.submittedRoleCount).toBe(1);
    expect(awayView.submittedRoles).toEqual(["HOME_CAPTAIN"]);
    expect(awayView.result).toBeNull();
    expect((awayView as any).allSubmissions).toBeUndefined();

    // Pitch owner checks viewer state: MUST NOT see home captain's score!
    const ownerView = await matchesService.getMatchResultViewerState(pitchOwnerId, matchId);
    expect(ownerView.hasViewerSubmitted).toBe(false);
    expect(ownerView.viewerRole).toBe("PITCH_OWNER");
    expect(ownerView.mySubmission).toBeNull();
    expect(ownerView.submittedRoleCount).toBe(1);
    expect(ownerView.submittedRoles).toEqual(["HOME_CAPTAIN"]);
    expect(ownerView.result).toBeNull();
    expect((ownerView as any).allSubmissions).toBeUndefined();
  });

  it("keeps the submitted score out of the notification event", async () => {
    const event = await prisma.notificationOutbox.findUniqueOrThrow({
      where: { eventKey: `score:submitted:${matchId}:HOME_CAPTAIN` },
    });
    expect(event.payload).toEqual({
      matchId,
      submitterRole: "HOME",
      homeCaptainId,
      awayCaptainId,
      pitchOwnerId,
      // The away Captain still has a score to submit, within 48 hours of the end.
      submitBy: new Date(matchEnd.getTime() + 48 * 3600 * 1000).toISOString(),
    });
  });

  it("handles identical retry idempotently and rejects changed score conflict", async () => {
    // 1. Identical retry without idempotency key returns existing submission
    const retry1 = await matchesService.submitResult(
      homeCaptainId,
      matchId,
      { homeScore: 3, awayScore: 1 },
      undefined,
      timeAfterMatch,
    );
    expect(retry1.hasViewerSubmitted).toBe(true);
    expect(retry1.mySubmission?.homeScore).toBe(3);
    expect(retry1.mySubmission?.awayScore).toBe(1);

    // 2. Identical retry with idempotency key
    const idempKey = "test_key_home_sub_1";
    const retry2 = await matchesService.submitResult(
      homeCaptainId,
      matchId,
      { homeScore: 3, awayScore: 1 },
      idempKey,
      timeAfterMatch,
    );
    expect(retry2.hasViewerSubmitted).toBe(true);
    expect(retry2.mySubmission?.homeScore).toBe(3);

    // 3. Changed score with the same idempotency key throws 409 CONFLICT
    await expect(
      matchesService.submitResult(
        homeCaptainId,
        matchId,
        { homeScore: 2, awayScore: 0 },
        idempKey,
        timeAfterMatch,
      ),
    ).rejects.toThrow(HttpError);

    // 4. Changed score without idempotency key throws 409 STATE_CONFLICT (duplicate role conflict)
    await expect(
      matchesService.submitResult(
        homeCaptainId,
        matchId,
        { homeScore: 4, awayScore: 2 },
        undefined,
        timeAfterMatch,
      ),
    ).rejects.toThrow(HttpError);

    try {
      await matchesService.submitResult(
        homeCaptainId,
        matchId,
        { homeScore: 4, awayScore: 2 },
        undefined,
        timeAfterMatch,
      );
    } catch (err: any) {
      expect(err.status).toBe(409);
      expect(err.code).toBe("STATE_CONFLICT");
      expect(err.message).toContain("different scores already exists");
    }
  });

  it("allows away captain to submit and preserves isolation between parties", async () => {
    // Away captain submits matching score 3 - 1
    const awayResult = await matchesService.submitResult(
      awayCaptainId,
      matchId,
      { homeScore: 3, awayScore: 1 },
      undefined,
      timeAfterMatch,
    );

    expect(awayResult.hasViewerSubmitted).toBe(true);
    expect(awayResult.viewerRole).toBe("AWAY_CAPTAIN");
    expect(awayResult.mySubmission).toEqual(
      expect.objectContaining({
        role: "AWAY_CAPTAIN",
        homeScore: 3,
        awayScore: 1,
      }),
    );
    expect(awayResult.submittedRoleCount).toBe(2);
    expect(awayResult.submittedRoles).toContain("HOME_CAPTAIN");
    expect(awayResult.submittedRoles).toContain("AWAY_CAPTAIN");
    expect(awayResult.status).toBe("AWAITING_RESULTS");
    // Not closed yet because pitch owner hasn't submitted and deadline hasn't passed
    expect(awayResult.result).toBeNull();
    expect((awayResult as any).allSubmissions).toBeUndefined();

    // Home captain still only sees their own score
    const homeView = await matchesService.getMatchResultViewerState(homeCaptainId, matchId);
    expect(homeView.mySubmission?.role).toBe("HOME_CAPTAIN");
    expect(homeView.submittedRoleCount).toBe(2);
    expect((homeView as any).allSubmissions).toBeUndefined();
  });

  it("unanimous candidate calls booking-outcome gate and delays verification if outcomes pending", async () => {
    // Pitch owner submits matching score 3 - 1
    // BUT booking outcome report has not been submitted yet!
    // The gate must return pending, delaying verification
    const ownerResult = await matchesService.submitResult(
      pitchOwnerId,
      matchId,
      { homeScore: 3, awayScore: 1 },
      undefined,
      timeAfterMatch,
    );

    expect(ownerResult.hasViewerSubmitted).toBe(true);
    expect(ownerResult.viewerRole).toBe("PITCH_OWNER");
    expect(ownerResult.submittedRoleCount).toBe(3);
    // Because booking outcomes are pending, verification is delayed and MatchResult is not created yet
    expect(ownerResult.result).toBeNull();
    expect(ownerResult.status).toBe("AWAITING_RESULTS");

    const matchInDb = await prisma.match.findUnique({
      where: { id: matchId },
      include: { result: true },
    });
    expect(matchInDb?.result).toBeNull();
    expect(matchInDb?.status).toBe("AWAITING_RESULTS");
  });

  it("verifies unanimous candidate when booking outcomes are COMPLETED, and updates Elo", async () => {
    // 1. Pitch owner reports completed outcomes for the booking
    const report = await bookingsService.reportBookingOutcome(
      pitchOwnerId,
      bookingId,
      {
        outcomes: [
          { teamId: homeTeamId, type: "COMPLETED" },
          { teamId: awayTeamId, type: "COMPLETED" },
        ],
      },
      timeAfterMatch,
    );
    expect(report.teamOutcomes).toHaveLength(2);

    // 2. Both captains accept their outcome
    const homeOutcome = report.teamOutcomes!.find((o) => o.teamId === homeTeamId)!;
    const awayOutcome = report.teamOutcomes!.find((o) => o.teamId === awayTeamId)!;

    await bookingsService.acceptTeamOutcome(homeCaptainId, homeOutcome.id, timeAfterMatch);
    await bookingsService.acceptTeamOutcome(awayCaptainId, awayOutcome.id, timeAfterMatch);

    // 3. Delete pitch owner's submission to simulate re-submitting after gate is satisfied
    await prisma.matchResultSubmission.delete({
      where: {
        matchId_role: {
          matchId,
          role: "PITCH_OWNER",
        },
      },
    });

    // Capture ratings before verification
    const homeRatingBefore = await prisma.teamRating.findUnique({ where: { teamId: homeTeamId } });
    const awayRatingBefore = await prisma.teamRating.findUnique({ where: { teamId: awayTeamId } });
    expect(homeRatingBefore?.rating).toBe(1200);
    expect(awayRatingBefore?.rating).toBe(1150);

    // 4. Pitch owner submits matching score 3 - 1 now that booking outcomes are COMPLETED
    const finalResult = await matchesService.submitResult(
      pitchOwnerId,
      matchId,
      { homeScore: 3, awayScore: 1 },
      undefined,
      timeAfterMatch,
    );

    // Unanimous consensus verified!
    expect(finalResult.status).toBe("VERIFIED");
    expect(finalResult.result).toEqual(
      expect.objectContaining({
        matchId,
        homeScore: 3,
        awayScore: 1,
        verificationMethod: "UNANIMOUS",
      }),
    );
    expect(finalResult.submittedRoleCount).toBe(3);
    // Consensus is closed, so all submissions are revealed
    expect((finalResult as any).allSubmissions).toHaveLength(3);

    // 5. Check database persisted state
    const matchInDb = await prisma.match.findUnique({
      where: { id: matchId },
      include: { result: true },
    });
    expect(matchInDb?.status).toBe("VERIFIED");
    expect(matchInDb?.result?.verificationMethod).toBe("UNANIMOUS");
    expect(matchInDb?.result?.homeScore).toBe(3);
    expect(matchInDb?.result?.awayScore).toBe(1);

    // 6. Assert Elo rating is updated (Milestone 12)
    const homeRatingAfter = await prisma.teamRating.findUnique({ where: { teamId: homeTeamId } });
    const awayRatingAfter = await prisma.teamRating.findUnique({ where: { teamId: awayTeamId } });
    expect(homeRatingAfter?.rating).toBe(1214);
    expect(awayRatingAfter?.rating).toBe(1136);
    expect(homeRatingAfter?.matchesPlayed).toBe(6);
    expect(awayRatingAfter?.matchesPlayed).toBe(5);
  }, 60000);

  it("exposes HTTP endpoints for match result submissions and viewer state", async () => {
    // 1. GET /api/v1/matches/:id/results with home captain token
    const resGet = await request(app)
      .get(`/api/v1/matches/${matchId}/results`)
      .set(authHeader(homeCaptainToken));

    expect(resGet.status).toBe(200);
    expect(resGet.body.status).toBe("VERIFIED");

    const resOwnerGet = await request(app)
      .get(`/api/v1/matches/${matchId}/results`)
      .set(authHeader(pitchOwnerToken));
    expect(resOwnerGet.status).toBe(200);

    const resAwayGet = await request(app)
      .get(`/api/v1/matches/${matchId}/results`)
      .set(authHeader(awayCaptainToken));
    expect(resAwayGet.status).toBe(200);
    expect(resGet.body.result).toEqual(
      expect.objectContaining({
        matchId,
        homeScore: 3,
        awayScore: 1,
      }),
    );

    // 2. POST /api/v1/matches/:id/results with unauthorized user returns 403
    const resForbidden = await request(app)
      .post(`/api/v1/matches/${matchId}/results`)
      .set(authHeader(unauthorizedToken))
      .send({ homeScore: 3, awayScore: 1 });

    expect(resForbidden.status).toBe(403);
    expect(resForbidden.body.code).toBe("FORBIDDEN");

    // 3. POST /api/v1/matches/:id/results with invalid payload returns 400
    const resValidation = await request(app)
      .post(`/api/v1/matches/${matchId}/results`)
      .set(authHeader(homeCaptainToken))
      .send({ homeScore: -5, awayScore: 100 });

    expect(resValidation.status).toBe(400);
    expect(resValidation.body.code).toBe("VALIDATION_ERROR");

    // 4. POST /api/v1/matches/:id/result-submissions alias endpoint works
    const resAlias = await request(app)
      .post(`/api/v1/matches/${matchId}/result-submissions`)
      .set(authHeader(homeCaptainToken))
      .send({ homeScore: 3, awayScore: 1 });

    // Since match is VERIFIED, submitting again throws 409 STATE_CONFLICT
    expect(resAlias.status).toBe(409);
    expect(resAlias.body.code).toBe("STATE_CONFLICT");
  });
});
