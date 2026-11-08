import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { signAccessToken } from "../../lib/jwt";
import { prisma } from "../../lib/prisma";
import {
  authHeader,
  disconnectTestDependencies,
  uniqueEmail,
} from "../../test/integration-helpers";

const app = createApp();

describe("HTTP integration test: booking payment marking (#31)", { timeout: 60000 }, () => {
  const runId = randomUUID();
  const password = "password123";

  let pitchOwnerId: string;
  let pitchOwnerToken: string;
  let otherOwnerId: string;
  let otherOwnerToken: string;
  let captainId: string;
  let captainToken: string;
  let adminId: string;
  let adminToken: string;

  let pitchId: string;
  let gameOptionId: string;
  let challengerTeamId: string;
  let opponentTeamId: string;
  let challengerAvailId: string;
  let opponentAvailId: string;

  const baseNow = new Date();
  const slotStart = new Date(baseNow.getTime() + 48 * 3600 * 1000);
  const slotEnd = new Date(slotStart.getTime() + 90 * 60 * 1000);

  beforeAll(async () => {
    // 1. Create users with different roles
    const [owner, otherOwner, captain, admin] = await Promise.all([
      prisma.user.create({
        data: {
          email: uniqueEmail(`pay_owner_${runId}`),
          passwordHash: password,
          displayName: "Payment Pitch Owner",
          roles: ["PITCH_OWNER"],
        },
      }),
      prisma.user.create({
        data: {
          email: uniqueEmail(`pay_other_owner_${runId}`),
          passwordHash: password,
          displayName: "Other Pitch Owner",
          roles: ["PITCH_OWNER"],
        },
      }),
      prisma.user.create({
        data: {
          email: uniqueEmail(`pay_cap_${runId}`),
          passwordHash: password,
          displayName: "Payment Captain",
          roles: ["PLAYER"],
        },
      }),
      prisma.user.create({
        data: {
          email: uniqueEmail(`pay_admin_${runId}`),
          passwordHash: password,
          displayName: "Payment Admin",
          roles: ["ADMIN"],
        },
      }),
    ]);

    pitchOwnerId = owner.id;
    pitchOwnerToken = signAccessToken({ userId: pitchOwnerId, roles: ["PITCH_OWNER"] });
    otherOwnerId = otherOwner.id;
    otherOwnerToken = signAccessToken({ userId: otherOwnerId, roles: ["PITCH_OWNER"] });
    captainId = captain.id;
    captainToken = signAccessToken({ userId: captainId, roles: ["PLAYER"] });
    adminId = admin.id;
    adminToken = signAccessToken({ userId: adminId, roles: ["ADMIN"] });

    // 2. Create pitches
    const [pitch, _otherPitch] = await Promise.all([
      prisma.pitch.create({
        data: {
          ownerId: pitchOwnerId,
          name: `Payment Pitch ${runId}`,
          description: "Pitch for payment marking test",
          address: "10 Rue Didouche Mourad",
          city: "Algiers",
          surface: "ARTIFICIAL_TURF",
          amenities: ["LIGHTING", "PARKING"],
          lat: 36.7538,
          lng: 3.0588,
        },
      }),
      prisma.pitch.create({
        data: {
          ownerId: otherOwnerId,
          name: `Other Pitch ${runId}`,
          description: "Other owner pitch",
          address: "20 Rue Didouche Mourad",
          city: "Algiers",
          surface: "NATURAL_GRASS",
          amenities: ["LIGHTING"],
          lat: 36.7538,
          lng: 3.0588,
        },
      }),
    ]);
    pitchId = pitch.id;

    const gameOption = await prisma.gameOption.create({
      data: {
        pitchId,
        durationMinutes: 90,
        priceAmountMinor: 450000,
        currency: "DZD",
        format: "FIVE_A_SIDE",
        isActive: true,
      },
    });
    gameOptionId = gameOption.id;

    // 3. Create teams
    const [cTeam, oTeam] = await Promise.all([
      prisma.team.create({
        data: {
          name: `Challenger FC ${runId}`,
          members: {
            create: {
              userId: captainId,
              role: "CAPTAIN",
              status: "ACTIVE",
            },
          },
        },
      }),
      prisma.team.create({
        data: {
          name: `Opponent FC ${runId}`,
          members: {
            create: {
              userId: captainId,
              role: "CAPTAIN",
              status: "ACTIVE",
            },
          },
        },
      }),
    ]);
    challengerTeamId = cTeam.id;
    opponentTeamId = oTeam.id;

    // 4. Create team availabilities for challenge relations
    const [cAvail, oAvail] = await Promise.all([
      prisma.teamAvailability.create({
        data: {
          teamId: challengerTeamId,
          createdById: captainId,
          format: "FIVE_A_SIDE",
          startAt: slotStart,
          endAt: slotEnd,
          expiresAt: slotEnd,
          originLat: 36.7538,
          originLng: 3.0588,
          radiusKm: 15,
          status: "MATCHED",
        },
      }),
      prisma.teamAvailability.create({
        data: {
          teamId: opponentTeamId,
          createdById: captainId,
          format: "FIVE_A_SIDE",
          startAt: slotStart,
          endAt: slotEnd,
          expiresAt: slotEnd,
          originLat: 36.7538,
          originLng: 3.0588,
          radiusKm: 15,
          status: "MATCHED",
        },
      }),
    ]);
    challengerAvailId = cAvail.id;
    opponentAvailId = oAvail.id;
  });

  afterAll(async () => {
    await disconnectTestDependencies();
  });

  let testSlotCounter = 0;

  async function createFixtureBooking(status: "CONFIRMED" | "PENDING_OWNER_CONFIRMATION" | "DECLINED" | "CANCELLED_BY_TEAM" | "CANCELLED_BY_OWNER" | "EXPIRED", overrides: { startAt?: Date; endAt?: Date } = {}) {
    testSlotCounter += 1;
    const bookingStart = overrides.startAt ?? new Date(slotStart.getTime() + testSlotCounter * 4 * 3600 * 1000);
    const bookingEnd = overrides.endAt ?? new Date(bookingStart.getTime() + 90 * 60 * 1000);

    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerAvailabilityId: challengerAvailId,
        opponentAvailabilityId: opponentAvailId,
        challengerTeamId,
        opponentTeamId,
        organizerUserId: captainId,
        status: "ACCEPTED",
        format: "FIVE_A_SIDE",
        startAt: bookingStart,
        endAt: bookingEnd,
        originLat: 36.7538,
        originLng: 3.0588,
        radiusKm: 15,
        responseDeadline: new Date(Date.now() + 6 * 3600 * 1000),
        bookingDeadline: new Date(Date.now() + 18 * 3600 * 1000),
      },
    });

    return prisma.booking.create({
      data: {
        pitchId,
        challengeId: challenge.id,
        organizerUserId: captainId,
        challengerTeamId,
        opponentTeamId,
        gameOptionId,
        format: "FIVE_A_SIDE",
        durationMinutes: 90,
        startAt: bookingStart,
        endAt: bookingEnd,
        priceAmountMinor: 450000,
        currency: "DZD",
        status,
        paymentStatus: "UNPAID",
        ownerResponseDeadline: new Date(slotStart.getTime() - 2 * 3600 * 1000),
        cancellationReason: status.startsWith("CANCELLED") ? "Test cancellation" : undefined,
      },
    });
  }

  it("runs full payment lifecycle: PAID_AT_VENUE -> WAIVED -> UNPAID and setting same value is idempotent", async () => {
    const booking = await createFixtureBooking("CONFIRMED");

    // 1. Mark as PAID_AT_VENUE
    const resPaid = await request(app)
      .patch(`/api/v1/bookings/${booking.id}/payment`)
      .set(authHeader(pitchOwnerToken))
      .send({ paymentStatus: "PAID_AT_VENUE" });

    expect(resPaid.status).toBe(200);
    expect(resPaid.body.paymentStatus).toBe("PAID_AT_VENUE");

    // Setting same value again does nothing (idempotent 200)
    const resPaidSame = await request(app)
      .patch(`/api/v1/bookings/${booking.id}/payment`)
      .set(authHeader(pitchOwnerToken))
      .send({ paymentStatus: "PAID_AT_VENUE" });

    expect(resPaidSame.status).toBe(200);
    expect(resPaidSame.body.paymentStatus).toBe("PAID_AT_VENUE");

    // 2. Mark as WAIVED
    const resWaived = await request(app)
      .patch(`/api/v1/bookings/${booking.id}/payment`)
      .set(authHeader(pitchOwnerToken))
      .send({ paymentStatus: "WAIVED" });

    expect(resWaived.status).toBe(200);
    expect(resWaived.body.paymentStatus).toBe("WAIVED");

    // 3. Undo back to UNPAID
    const resUnpaid = await request(app)
      .patch(`/api/v1/bookings/${booking.id}/payment`)
      .set(authHeader(pitchOwnerToken))
      .send({ paymentStatus: "UNPAID" });

    expect(resUnpaid.status).toBe(200);
    expect(resUnpaid.body.paymentStatus).toBe("UNPAID");

    // Verify persisted in database
    const refreshed = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
    });
    expect(refreshed.paymentStatus).toBe("UNPAID");
  });

  it("works after the match end time", async () => {
    const pastStart = new Date(baseNow.getTime() - 4 * 3600 * 1000);
    const pastEnd = new Date(baseNow.getTime() - 2 * 3600 * 1000);
    const booking = await createFixtureBooking("CONFIRMED", {
      startAt: pastStart,
      endAt: pastEnd,
    });

    const res = await request(app)
      .patch(`/api/v1/bookings/${booking.id}/payment`)
      .set(authHeader(pitchOwnerToken))
      .send({ paymentStatus: "PAID_AT_VENUE" });

    expect(res.status).toBe(200);
    expect(res.body.paymentStatus).toBe("PAID_AT_VENUE");
  });

  it("refuses payment marking on non-confirmed statuses with 409 STATE_CONFLICT", async () => {
    const nonConfirmedStatuses = [
      "PENDING_OWNER_CONFIRMATION",
      "DECLINED",
      "EXPIRED",
      "CANCELLED_BY_TEAM",
      "CANCELLED_BY_OWNER",
    ] as const;

    for (const status of nonConfirmedStatuses) {
      const booking = await createFixtureBooking(status);

      const res = await request(app)
        .patch(`/api/v1/bookings/${booking.id}/payment`)
        .set(authHeader(pitchOwnerToken))
        .send({ paymentStatus: "PAID_AT_VENUE" });

      expect(res.status).toBe(409);
      expect(res.body.code).toBe("STATE_CONFLICT");
    }
  });

  it("refuses non-owner actors: other owner (403), captain (403), admin (403)", async () => {
    const booking = await createFixtureBooking("CONFIRMED");

    // 1. Another pitch owner
    const resOtherOwner = await request(app)
      .patch(`/api/v1/bookings/${booking.id}/payment`)
      .set(authHeader(otherOwnerToken))
      .send({ paymentStatus: "PAID_AT_VENUE" });

    expect(resOtherOwner.status).toBe(403);

    // 2. Captain (PLAYER)
    const resCaptain = await request(app)
      .patch(`/api/v1/bookings/${booking.id}/payment`)
      .set(authHeader(captainToken))
      .send({ paymentStatus: "PAID_AT_VENUE" });

    expect(resCaptain.status).toBe(403);

    // 3. Admin
    const resAdmin = await request(app)
      .patch(`/api/v1/bookings/${booking.id}/payment`)
      .set(authHeader(adminToken))
      .send({ paymentStatus: "PAID_AT_VENUE" });

    expect(resAdmin.status).toBe(403);
  });

  it("leaves team reliability and outcome reports unaffected by payment marking", async () => {
    const pastStart = new Date(baseNow.getTime() - 8 * 3600 * 1000);
    const pastEnd = new Date(baseNow.getTime() - 6 * 3600 * 1000);
    const booking = await createFixtureBooking("CONFIRMED", {
      startAt: pastStart,
      endAt: pastEnd,
    });

    // Read initial reliability for challenger team
    const initialRelRes = await request(app)
      .get(`/api/v1/bookings/teams/${challengerTeamId}/reliability`)
      .set(authHeader(pitchOwnerToken));
    expect(initialRelRes.status).toBe(200);
    const initialRel = initialRelRes.body;

    // Mark payment as PAID_AT_VENUE
    const payRes = await request(app)
      .patch(`/api/v1/bookings/${booking.id}/payment`)
      .set(authHeader(pitchOwnerToken))
      .send({ paymentStatus: "PAID_AT_VENUE" });
    expect(payRes.status).toBe(200);

    // Read reliability again: completely identical metrics
    const afterRelRes = await request(app)
      .get(`/api/v1/bookings/teams/${challengerTeamId}/reliability`)
      .set(authHeader(pitchOwnerToken));
    expect(afterRelRes.status).toBe(200);
    expect(afterRelRes.body.completed).toBe(initialRel.completed);
    expect(afterRelRes.body.earnedQuarterPoints).toBe(initialRel.earnedQuarterPoints);
    expect(afterRelRes.body.lateCancellations).toBe(initialRel.lateCancellations);
    expect(afterRelRes.body.noShows).toBe(initialRel.noShows);
    expect(afterRelRes.body.percentage).toBe(initialRel.percentage);
    expect(afterRelRes.body.resolvedCount).toBe(initialRel.resolvedCount);
    expect(afterRelRes.body.label).toBe(initialRel.label);

    // Verify outcome report works completely unaffected by payment status
    const outcomeRes = await request(app)
      .post(`/api/v1/bookings/${booking.id}/outcome-report`)
      .set(authHeader(pitchOwnerToken))
      .send({
        notes: "Game played in full",
        outcomes: [
          { teamId: challengerTeamId, type: "COMPLETED" },
          { teamId: opponentTeamId, type: "COMPLETED" },
        ],
      });
    expect(outcomeRes.status).toBe(201);
    expect(outcomeRes.body.bookingId).toBe(booking.id);

    // Reading outcome report succeeds
    const getReportRes = await request(app)
      .get(`/api/v1/bookings/${booking.id}/outcome-report`)
      .set(authHeader(pitchOwnerToken));
    expect(getReportRes.status).toBe(200);
    expect(getReportRes.body.notes).toBe("Game played in full");
  });
});
