/**
 * Integration Test Suite for Booking Reputation HTTP Endpoints (Milestone 10 - Task 06)
 *
 * Verifies:
 *   1. POST /api/v1/bookings/:id/outcome-report
 *   2. GET /api/v1/bookings/:id/outcome-report
 *   3. POST /api/v1/bookings/team-outcomes/:id/accept
 *   4. POST /api/v1/bookings/team-outcomes/:id/dispute
 *   5. GET /api/v1/bookings/team-outcomes/:id
 *   6. GET /api/v1/bookings/teams/:teamId/reliability & GET /api/v1/teams/:id/reliability
 *   7. GET /api/v1/bookings/action-queue
 */

import { randomUUID } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { prisma } from "../../lib/prisma";
import {
  authHeader,
  createTestUserWithRoles,
  disconnectTestDependencies,
  registerTestUser,
} from "../../test/integration-helpers";

describe("reputation endpoints (integration - M10-T06)", { timeout: 60000 }, () => {
  let app: Express;

  const now = Date.now();
  const slotStart = new Date(now - 3 * 3600 * 1000);
  const slotEnd = new Date(now - 1 * 3600 * 1000);

  let ownerUser: { id: string };
  let ownerToken: string;

  let challengerCaptain: { id: string };
  let challengerToken: string;

  let opponentCaptain: { id: string };
  let opponentToken: string;

  let pitchId: string;
  let challengerTeamId: string;
  let opponentTeamId: string;
  let bookingId: string;
  let challengerOutcomeId: string;
  let opponentOutcomeId: string;

  beforeAll(async () => {
    app = createApp();

    // 1. Create pitch owner with PITCH_OWNER role
    const ownerAuth = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
    ownerUser = ownerAuth.user;
    ownerToken = ownerAuth.accessToken;

    // 2. Create challenger captain
    const chalReg = await registerTestUser(app);
    challengerCaptain = chalReg.user;
    challengerToken = chalReg.accessToken;

    // 3. Create opponent captain
    const oppReg = await registerTestUser(app);
    opponentCaptain = oppReg.user;
    opponentToken = oppReg.accessToken;

    // 4. Create Pitch
    const pitch = await prisma.pitch.create({
      data: {
        name: `Reputation Arena ${randomUUID().slice(0, 6)}`,
        ownerId: ownerUser.id,
        address: "Reputation Road",
        city: "Algiers",
        surface: "ARTIFICIAL_TURF",
        size: "FIVE_A_SIDE",
        lat: 36.75,
        lng: 3.05,
        priceAmountMinor: 6000,
        currency: "DZD",
        isActive: true,
      },
    });
    pitchId = pitch.id;

    // 5. Create Teams
    const chalTeam = await prisma.team.create({
      data: {
        name: `Challengers ${randomUUID().slice(0, 6)}`,
        lat: 36.75,
        lng: 3.05,
      },
    });
    challengerTeamId = chalTeam.id;

    const oppTeam = await prisma.team.create({
      data: {
        name: `Opponents ${randomUUID().slice(0, 6)}`,
        lat: 36.75,
        lng: 3.05,
      },
    });
    opponentTeamId = oppTeam.id;

    // Memberships
    await Promise.all([
      prisma.teamMembership.create({
        data: {
          teamId: challengerTeamId,
          userId: challengerCaptain.id,
          role: "CAPTAIN",
          status: "ACTIVE",
        },
      }),
      prisma.teamMembership.create({
        data: {
          teamId: opponentTeamId,
          userId: opponentCaptain.id,
          role: "CAPTAIN",
          status: "ACTIVE",
        },
      }),
    ]);

    // 6. Create Availabilities and Challenge
    const [chalAvail, oppAvail] = await Promise.all([
      prisma.teamAvailability.create({
        data: {
          teamId: challengerTeamId,
          createdById: challengerCaptain.id,
          format: "FIVE_A_SIDE",
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 10,
          eloTolerance: 150,
          startAt: slotStart,
          endAt: slotEnd,
          expiresAt: slotStart,
          status: "MATCHED",
        },
      }),
      prisma.teamAvailability.create({
        data: {
          teamId: opponentTeamId,
          createdById: opponentCaptain.id,
          format: "FIVE_A_SIDE",
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 10,
          eloTolerance: 150,
          startAt: slotStart,
          endAt: slotEnd,
          expiresAt: slotStart,
          status: "MATCHED",
        },
      }),
    ]);

    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerTeamId,
        opponentTeamId,
        challengerAvailabilityId: chalAvail.id,
        opponentAvailabilityId: oppAvail.id,
        organizerUserId: challengerCaptain.id,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        status: "ACCEPTED",
        startAt: slotStart,
        endAt: slotEnd,
        responseDeadline: new Date(slotStart.getTime() + 2 * 3600 * 1000),
        bookingDeadline: new Date(slotStart.getTime() + 4 * 3600 * 1000),
      },
    });

    // 7. Create played CONFIRMED booking
    const booking = await prisma.booking.create({
      data: {
        pitchId,
        challengeId: challenge.id,
        organizerUserId: challengerCaptain.id,
        challengerTeamId,
        opponentTeamId,
        startAt: slotStart,
        endAt: slotEnd,
        priceAmountMinor: 6000,
        currency: "DZD",
        status: "CONFIRMED",
        paymentStatus: "UNPAID",
        ownerResponseDeadline: slotEnd,
        confirmedAt: slotStart,
      },
    });
    bookingId = booking.id;
  });

  afterAll(async () => {
    await disconnectTestDependencies();
  });

  it("1. owner can check action-queue before reporting outcome", async () => {
    const res = await request(app)
      .get("/api/v1/bookings/action-queue")
      .set(authHeader(ownerToken));

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("items");
    expect(res.body).toHaveProperty("ownerReportsPending");
    const item = res.body.ownerReportsPending.find(
      (i: any) => i.bookingId === bookingId,
    );
    expect(item).toBeDefined();
    expect(item.type).toBe("OWNER_REPORT");
  });

  it("2. owner reports outcome via POST /api/v1/bookings/:id/outcome-report", async () => {
    const reportPayload = {
      notes: "Clean match with no issues",
      outcomes: [
        { teamId: challengerTeamId, type: "COMPLETED" },
        { teamId: opponentTeamId, type: "COMPLETED" },
      ],
    };

    const res = await request(app)
      .post(`/api/v1/bookings/${bookingId}/outcome-report`)
      .set(authHeader(ownerToken))
      .send(reportPayload);

    expect(res.status).toBe(201);
    expect(res.body.bookingId).toBe(bookingId);
    expect(res.body.ownerId).toBe(ownerUser.id);
    expect(res.body.teamOutcomes).toHaveLength(2);

    const cOutcome = res.body.teamOutcomes.find((o: any) => o.teamId === challengerTeamId);
    const oOutcome = res.body.teamOutcomes.find((o: any) => o.teamId === opponentTeamId);
    expect(cOutcome.state).toBe("PENDING_RESPONSE");
    expect(oOutcome.state).toBe("PENDING_RESPONSE");

    challengerOutcomeId = cOutcome.id;
    opponentOutcomeId = oOutcome.id;
  });

  it("3. fetches outcome report via GET /api/v1/bookings/:id/outcome-report", async () => {
    const res = await request(app)
      .get(`/api/v1/bookings/${bookingId}/outcome-report`)
      .set(authHeader(challengerToken));

    expect(res.status).toBe(200);
    expect(res.body.bookingId).toBe(bookingId);
    expect(res.body.teamOutcomes).toHaveLength(2);
  });

  it("4. captain checks action-queue and finds pending review", async () => {
    const res = await request(app)
      .get("/api/v1/bookings/action-queue")
      .set(authHeader(challengerToken));

    expect(res.status).toBe(200);
    const review = res.body.captainReviewsPending.find(
      (r: any) => r.outcomeId === challengerOutcomeId,
    );
    expect(review).toBeDefined();
    expect(review.type).toBe("CAPTAIN_REVIEW");
    expect(review.outcomeType).toBe("COMPLETED");
  });

  it("5. captain gets individual outcome via GET /api/v1/bookings/team-outcomes/:id", async () => {
    const res = await request(app)
      .get(`/api/v1/bookings/team-outcomes/${challengerOutcomeId}`)
      .set(authHeader(challengerToken));

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(challengerOutcomeId);
    expect(res.body.type).toBe("COMPLETED");
    expect(res.body.state).toBe("PENDING_RESPONSE");
  });

  it("6. challenger captain accepts outcome via POST /api/v1/bookings/team-outcomes/:id/accept", async () => {
    const res = await request(app)
      .post(`/api/v1/bookings/team-outcomes/${challengerOutcomeId}/accept`)
      .set(authHeader(challengerToken))
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.state).toBe("ACCEPTED");
    expect(res.body.finalizedAt).not.toBeNull();
  });

  it("7. team reliability is recomputed and exposed on both routes", async () => {
    const res1 = await request(app)
      .get(`/api/v1/bookings/teams/${challengerTeamId}/reliability`)
      .set(authHeader(challengerToken));

    expect(res1.status).toBe(200);
    expect(res1.body.teamId).toBe(challengerTeamId);
    expect(res1.body.completed).toBe(1);
    expect(res1.body.resolvedCount).toBe(1);
    expect(res1.body.earnedQuarterPoints).toBe(4);
    // < 3 matches => percentage null, label NEW
    expect(res1.body.label).toBe("NEW");

    const res2 = await request(app)
      .get(`/api/v1/teams/${challengerTeamId}/reliability`)
      .set(authHeader(challengerToken));

    expect(res2.status).toBe(200);
    expect(res2.body.completed).toBe(1);
  });

  it("8. opponent captain disputes outcome via POST /api/v1/bookings/team-outcomes/:id/dispute", async () => {
    const res = await request(app)
      .post(`/api/v1/bookings/team-outcomes/${opponentOutcomeId}/dispute`)
      .set(authHeader(opponentToken))
      .send({ reason: "There was a referee issue" });

    expect(res.status).toBe(200);
    expect(res.body.state).toBe("DISPUTED");
    expect(res.body.dispute).toBeDefined();
    expect(res.body.dispute.reason).toBe("There was a referee issue");
    expect(res.body.dispute.status).toBe("OPEN");
  });
});
