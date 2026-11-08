import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { signAccessToken } from "../../lib/jwt";
import { prisma } from "../../lib/prisma";
import * as bookingsService from "./bookings.service";
import {
  authHeader,
  disconnectTestDependencies,
  uniqueEmail,
} from "../../test/integration-helpers";

const app = createApp();

describe("HTTP regression test: owner cancellation requires a reason and is excluded from reliability (#29)", { timeout: 60000 }, () => {
  const runId = randomUUID();
  const password = "password123";

  let pitchOwnerId: string;
  let pitchOwnerToken: string;
  let organizerId: string;
  let opponentCaptainId: string;

  let pitchId: string;
  let gameOptionId: string;
  let challengerTeamId: string;
  let opponentTeamId: string;

  const baseNow = new Date();
  const slotStart = new Date(baseNow.getTime() + 48 * 3600 * 1000);
  const slotEnd = new Date(slotStart.getTime() + 90 * 60 * 1000);

  beforeAll(async () => {
    // 1. Create users
    const [owner, organizer, oppCap] = await Promise.all([
      prisma.user.create({
        data: {
          email: uniqueEmail(`owner_reg_${runId}`),
          passwordHash: password,
          displayName: "Regression Pitch Owner",
          roles: ["PITCH_OWNER"],
        },
      }),
      prisma.user.create({
        data: {
          email: uniqueEmail(`org_reg_${runId}`),
          passwordHash: password,
          displayName: "Regression Organizer",
          roles: ["PLAYER"],
        },
      }),
      prisma.user.create({
        data: {
          email: uniqueEmail(`oppcap_reg_${runId}`),
          passwordHash: password,
          displayName: "Regression Opponent Captain",
          roles: ["PLAYER"],
        },
      }),
    ]);

    pitchOwnerId = owner.id;
    pitchOwnerToken = signAccessToken({ userId: pitchOwnerId, roles: ["PITCH_OWNER"] });
    organizerId = organizer.id;
    opponentCaptainId = oppCap.id;

    // 2. Create pitch & game option
    const pitch = await prisma.pitch.create({
      data: {
        ownerId: pitchOwnerId,
        name: `Regression Pitch ${runId}`,
        description: "Turf pitch for cancellation regression",
        address: "10 Rue Didouche Mourad",
        city: "Algiers",
        surface: "ARTIFICIAL_TURF",
        amenities: ["LIGHTING", "PARKING", "CHANGING_ROOMS"],
        lat: 36.7538,
        lng: 3.0588,
      },
    });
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
              userId: organizerId,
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
              userId: opponentCaptainId,
              role: "CAPTAIN",
              status: "ACTIVE",
            },
          },
        },
      }),
    ]);
    challengerTeamId = cTeam.id;
    opponentTeamId = oTeam.id;

    // 4. Create availabilities & challenge
    const [cAvail, oAvail] = await Promise.all([
      prisma.teamAvailability.create({
        data: {
          teamId: challengerTeamId,
          createdById: organizerId,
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
          createdById: opponentCaptainId,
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

    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerAvailabilityId: cAvail.id,
        opponentAvailabilityId: oAvail.id,
        challengerTeamId,
        opponentTeamId,
        organizerUserId: organizerId,
        format: "FIVE_A_SIDE",
        startAt: slotStart,
        endAt: slotEnd,
        originLat: 36.7538,
        originLng: 3.0588,
        radiusKm: 15,
        responseDeadline: new Date(Date.now() + 6 * 3600 * 1000),
        bookingDeadline: new Date(Date.now() + 18 * 3600 * 1000),
        status: "ACCEPTED",
      },
    });
  });

  afterAll(async () => {
    if (challengerTeamId && opponentTeamId) {
      await prisma.matchParticipant.deleteMany({
        where: { teamId: { in: [challengerTeamId, opponentTeamId] } },
      });
      await prisma.match.deleteMany({
        where: {
          OR: [
            { homeTeamId: challengerTeamId },
            { awayTeamId: challengerTeamId },
            { homeTeamId: opponentTeamId },
            { awayTeamId: opponentTeamId },
          ],
        },
      });
    }
    if (pitchId) {
      await prisma.booking.deleteMany({ where: { pitchId } });
      await prisma.gameOption.deleteMany({ where: { pitchId } });
      await prisma.pitch.deleteMany({ where: { id: pitchId } });
    }
    if (challengerTeamId && opponentTeamId) {
      await prisma.matchChallenge.deleteMany({
        where: {
          OR: [
            { challengerTeamId },
            { opponentTeamId },
          ],
        },
      });
    }
    if (challengerTeamId && opponentTeamId) {
      await prisma.teamMembership.deleteMany({
        where: { teamId: { in: [challengerTeamId, opponentTeamId] } },
      });
      await prisma.teamAvailability.deleteMany({
        where: { teamId: { in: [challengerTeamId, opponentTeamId] } },
      });
      await prisma.team.deleteMany({
        where: { id: { in: [challengerTeamId, opponentTeamId] } },
      });
    }
    const userIds = [pitchOwnerId, organizerId, opponentCaptainId].filter(Boolean);
    if (userIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: userIds } },
      });
    }
    await disconnectTestDependencies();
  });

  async function createChallenge(): Promise<string> {
    const [cAvail, oAvail] = await Promise.all([
      prisma.teamAvailability.create({
        data: {
          teamId: challengerTeamId,
          createdById: organizerId,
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
          createdById: opponentCaptainId,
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

    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerAvailabilityId: cAvail.id,
        opponentAvailabilityId: oAvail.id,
        challengerTeamId,
        opponentTeamId,
        organizerUserId: organizerId,
        format: "FIVE_A_SIDE",
        startAt: slotStart,
        endAt: slotEnd,
        originLat: 36.7538,
        originLng: 3.0588,
        radiusKm: 15,
        responseDeadline: new Date(Date.now() + 6 * 3600 * 1000),
        bookingDeadline: new Date(Date.now() + 18 * 3600 * 1000),
        status: "ACCEPTED",
      },
    });
    return challenge.id;
  }

  let slotOffset = 100;

  async function createConfirmedBooking(): Promise<string> {
    slotOffset += 24;
    const start = new Date(baseNow.getTime() + slotOffset * 3600 * 1000);
    const end = new Date(start.getTime() + 90 * 60 * 1000);
    const chId = await createChallenge();

    const booking = await prisma.booking.create({
      data: {
        pitchId,
        challengeId: chId,
        organizerUserId: organizerId,
        challengerTeamId,
        opponentTeamId,
        startAt: start,
        endAt: end,
        priceAmountMinor: 450000,
        currency: "DZD",
        format: "FIVE_A_SIDE",
        gameOptionId,
        status: "PENDING_OWNER_CONFIRMATION",
        ownerResponseDeadline: new Date(Date.now() + 2 * 3600 * 1000),
      },
    });

    await bookingsService.confirmBooking(pitchOwnerId, booking.id, baseNow);
    return booking.id;
  }

  it("rejects owner cancellation when reason is missing or empty with 400 VALIDATION_ERROR", async () => {
    const bookingId = await createConfirmedBooking();

    // 1. Missing reason field completely
    const resNoReason = await request(app)
      .post(`/api/v1/bookings/${bookingId}/cancel`)
      .set(authHeader(pitchOwnerToken))
      .send({});

    expect(resNoReason.status).toBe(400);
    expect(resNoReason.body.code).toBe("VALIDATION_ERROR");
    expect(resNoReason.body.message).toMatch(/reason/i);

    // 2. Whitespace-only reason
    const resWhitespace = await request(app)
      .post(`/api/v1/bookings/${bookingId}/cancel`)
      .set(authHeader(pitchOwnerToken))
      .send({ reason: "   " });

    expect(resWhitespace.status).toBe(400);
    expect(resWhitespace.body.code).toBe("VALIDATION_ERROR");
    expect(resWhitespace.body.message).toMatch(/reason/i);

    // Verify booking is still CONFIRMED
    const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
    expect(booking?.status).toBe("CONFIRMED");
  });

  it("accepts owner cancellation with valid reason and excludes both teams from reliability penalty", async () => {
    const bookingId = await createConfirmedBooking();

    const cancelReason = "Pitch flooded due to severe storm; emergency closure";
    const res = await request(app)
      .post(`/api/v1/bookings/${bookingId}/cancel`)
      .set(authHeader(pitchOwnerToken))
      .send({ reason: cancelReason });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("CANCELLED_BY_OWNER");
    expect(res.body.cancellationReason).toBe(cancelReason);
    expect(res.body.cancelledByUserId).toBe(pitchOwnerId);
    expect(res.body.responsibleTeamId).toBeNull();

    // Verify associated match is CANCELLED
    const match = await prisma.match.findUnique({ where: { bookingId } });
    expect(match?.status).toBe("CANCELLED");

    // Check reliability for challenger team via HTTP endpoint
    const challengerRelRes = await request(app)
      .get(`/api/v1/bookings/teams/${challengerTeamId}/reliability`)
      .set(authHeader(pitchOwnerToken));

    expect(challengerRelRes.status).toBe(200);
    expect(challengerRelRes.body.resolvedCount).toBe(0);
    expect(challengerRelRes.body.lateCancellations).toBe(0);
    expect(challengerRelRes.body.noShows).toBe(0);
    expect(challengerRelRes.body.completed).toBe(0);
    expect(challengerRelRes.body.label).toBe("NEW");

    // Check reliability for opponent team via HTTP endpoint
    const opponentRelRes = await request(app)
      .get(`/api/v1/bookings/teams/${opponentTeamId}/reliability`)
      .set(authHeader(pitchOwnerToken));

    expect(opponentRelRes.status).toBe(200);
    expect(opponentRelRes.body.resolvedCount).toBe(0);
    expect(opponentRelRes.body.lateCancellations).toBe(0);
    expect(opponentRelRes.body.noShows).toBe(0);
    expect(opponentRelRes.body.completed).toBe(0);
    expect(opponentRelRes.body.label).toBe("NEW");
  });
});
