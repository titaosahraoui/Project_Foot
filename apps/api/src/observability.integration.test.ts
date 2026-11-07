import { randomUUID } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { prisma } from "./lib/prisma";
import { redis } from "./lib/redis";
import {
  authHeader,
  createTestUserWithRoles,
  disconnectTestDependencies,
  uniqueEmail,
} from "./test/integration-helpers";
import {
  metrics,
  recordWorkerHeartbeat,
  WORKER_HEARTBEAT_KEY,
} from "./lib/observability";

describe("Observability & Worker Health (Integration - M14-T04)", () => {
  let app: Express;
  const runId = randomUUID().slice(0, 8);

  let ownerId: string;
  let ownerToken: string;
  let captainId: string;
  let captainToken: string;
  let opponentCaptainId: string;
  let _opponentCaptainToken: string;
  let challengerTeamId: string;
  let opponentTeamId: string;
  let pitchId: string;
  let gameOptionId: string;

  const cleanupUserIds: string[] = [];
  const cleanupTeamIds: string[] = [];
  const cleanupPitchIds: string[] = [];
  const cleanupBookingIds: string[] = [];
  const cleanupChallengeIds: string[] = [];
  const cleanupAvailabilityIds: string[] = [];

  beforeAll(async () => {
    app = createApp();

    // 1. Create owner and player users
    const [ownerRes, capRes, oppRes] = await Promise.all([
      createTestUserWithRoles(app, ["PITCH_OWNER"], {
        email: uniqueEmail(`obs_owner_${runId}`),
        displayName: `Obs Owner ${runId}`,
      }),
      createTestUserWithRoles(app, ["PLAYER"], {
        email: uniqueEmail(`obs_cap_${runId}`),
        displayName: `Obs Captain ${runId}`,
      }),
      createTestUserWithRoles(app, ["PLAYER"], {
        email: uniqueEmail(`obs_opp_${runId}`),
        displayName: `Obs Opponent ${runId}`,
      }),
    ]);

    ownerId = ownerRes.user.id;
    ownerToken = ownerRes.accessToken;
    captainId = capRes.user.id;
    captainToken = capRes.accessToken;
    opponentCaptainId = oppRes.user.id;
    _opponentCaptainToken = oppRes.accessToken;
    cleanupUserIds.push(ownerId, captainId, opponentCaptainId);

    // 2. Create teams and pitch
    const [cTeam, oTeam] = await Promise.all([
      prisma.team.create({
        data: {
          name: `Obs Challenger ${runId}`,
          lat: 36.7525,
          lng: 3.042,
          members: {
            create: [{ userId: captainId, role: "CAPTAIN", status: "ACTIVE" }],
          },
        },
      }),
      prisma.team.create({
        data: {
          name: `Obs Opponent ${runId}`,
          lat: 36.7525,
          lng: 3.042,
          members: {
            create: [{ userId: opponentCaptainId, role: "CAPTAIN", status: "ACTIVE" }],
          },
        },
      }),
    ]);
    challengerTeamId = cTeam.id;
    opponentTeamId = oTeam.id;
    cleanupTeamIds.push(challengerTeamId, opponentTeamId);

    const pitch = await prisma.pitch.create({
      data: {
        ownerId,
        name: `Obs Arena ${runId}`,
        address: "789 Observability Boulevard",
        city: "Algiers",
        lat: 36.7525,
        lng: 3.042,
        surface: "ARTIFICIAL_TURF",
        size: "FIVE_A_SIDE",
        priceAmountMinor: 350000,
        currency: "DZD",
        isActive: true,
      },
    });
    pitchId = pitch.id;
    gameOptionId = (
      await prisma.gameOption.create({
        data: { pitchId, format: "FIVE_A_SIDE", durationMinutes: 90, priceAmountMinor: 600000 },
      })
    ).id;
    cleanupPitchIds.push(pitchId);

    // Pitch availability rules (all days 00:00 - 24:00)
    for (let day = 0; day <= 6; day++) {
      await prisma.pitchAvailabilityRule.create({
        data: {
          pitchId,
          dayOfWeek: day,
          startMinute: 0,
          endMinute: 1440,
        },
      });
    }
  });

  afterAll(async () => {
    try {
      if (cleanupBookingIds.length > 0) {
        await prisma.match.deleteMany({ where: { bookingId: { in: cleanupBookingIds } } });
        await prisma.booking.deleteMany({ where: { id: { in: cleanupBookingIds } } });
      }
      if (cleanupChallengeIds.length > 0) {
        await prisma.matchChallenge.deleteMany({ where: { id: { in: cleanupChallengeIds } } });
      }
      if (cleanupAvailabilityIds.length > 0) {
        await prisma.teamAvailability.deleteMany({ where: { id: { in: cleanupAvailabilityIds } } });
      }
      if (cleanupPitchIds.length > 0) {
        await prisma.pitch.deleteMany({ where: { id: { in: cleanupPitchIds } } });
      }
      if (cleanupTeamIds.length > 0) {
        await prisma.teamMembership.deleteMany({ where: { teamId: { in: cleanupTeamIds } } });
        await prisma.team.deleteMany({ where: { id: { in: cleanupTeamIds } } });
      }
      if (cleanupUserIds.length > 0) {
        await prisma.refreshSession.deleteMany({ where: { userId: { in: cleanupUserIds } } });
        await prisma.user.deleteMany({ where: { id: { in: cleanupUserIds } } });
      }
      // Clean test worker heartbeat key
      await redis.del(WORKER_HEARTBEAT_KEY);
    } catch (err) {
      console.warn("Cleanup warning:", err);
    }

    await disconnectTestDependencies();
  });

  describe("Extended Health Endpoint", () => {
    it("reports separate API, PostgreSQL, Redis, and lifecycle worker heartbeat", async () => {
      // Set an active worker heartbeat in Redis
      await recordWorkerHeartbeat(`worker-${runId}`, 60);

      const res = await request(app).get("/health");

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ok");
      expect(res.body.api).toBe(true);
      expect(res.body.postgres).toBe(true);
      expect(res.body.redis).toBe(true);
      expect(res.body.db).toBe(true);
      expect(res.body.worker).toBeDefined();
      expect(res.body.worker.status).toBe("ok");
      expect(res.body.worker.workerId).toBe(`worker-${runId}`);
      expect(res.body.uptimeSeconds).toBeGreaterThanOrEqual(0);
      expect(res.body.timestamp).toBeDefined();
    });

    it("missing worker heartbeat degrades health without marking database down", async () => {
      // Remove worker heartbeat key from Redis to simulate worker failure/delay
      await redis.del(WORKER_HEARTBEAT_KEY);

      const res = await request(app).get("/health");

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("degraded");
      expect(res.body.api).toBe(true);
      expect(res.body.postgres).toBe(true);
      expect(res.body.db).toBe(true);
      expect(res.body.worker.status).toBe("missing");
      expect(res.body.worker.lastHeartbeat).toBeNull();
    });
  });

  describe("Lifecycle Instrumentation & Metric Recording", () => {
    it("tracks booking conflicts when overlapping booking is requested", async () => {
      const initialConflicts = metrics.getCounter("booking_conflict");

      const start = new Date(Date.now() + 48 * 3600 * 1000);
      start.setUTCHours(18, 0, 0, 0);
      const end = new Date(start.getTime() + 90 * 60 * 1000);

      // Create availabilities for c1 and c2
      const [cAvail1, oAvail1, cAvail2, oAvail2] = await Promise.all([
        prisma.teamAvailability.create({
          data: {
            teamId: challengerTeamId,
            createdById: captainId,
            format: "FIVE_A_SIDE",
            startAt: start,
            endAt: end,
            originLat: 36.7525,
            originLng: 3.042,
            radiusKm: 15,
            expiresAt: start,
            status: "MATCHED",
          },
        }),
        prisma.teamAvailability.create({
          data: {
            teamId: opponentTeamId,
            createdById: opponentCaptainId,
            format: "FIVE_A_SIDE",
            startAt: start,
            endAt: end,
            originLat: 36.7525,
            originLng: 3.042,
            radiusKm: 15,
            expiresAt: start,
            status: "MATCHED",
          },
        }),
        prisma.teamAvailability.create({
          data: {
            teamId: challengerTeamId,
            createdById: captainId,
            format: "FIVE_A_SIDE",
            startAt: start,
            endAt: end,
            originLat: 36.7525,
            originLng: 3.042,
            radiusKm: 15,
            expiresAt: start,
            status: "MATCHED",
          },
        }),
        prisma.teamAvailability.create({
          data: {
            teamId: opponentTeamId,
            createdById: opponentCaptainId,
            format: "FIVE_A_SIDE",
            startAt: start,
            endAt: end,
            originLat: 36.7525,
            originLng: 3.042,
            radiusKm: 15,
            expiresAt: start,
            status: "MATCHED",
          },
        }),
      ]);
      cleanupAvailabilityIds.push(cAvail1.id, oAvail1.id, cAvail2.id, oAvail2.id);

      // Create dummy accepted challenge c1
      const c1 = await prisma.matchChallenge.create({
        data: {
          challengerTeamId,
          opponentTeamId,
          challengerAvailabilityId: cAvail1.id,
          opponentAvailabilityId: oAvail1.id,
          organizerUserId: captainId,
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
      cleanupChallengeIds.push(c1.id);

      // Create first booking (PENDING_OWNER_CONFIRMATION)
      const b1 = await prisma.booking.create({
        data: {
          pitchId,
          challengeId: c1.id,
          organizerUserId: captainId,
          challengerTeamId,
          opponentTeamId,
          startAt: start,
          endAt: end,
          priceAmountMinor: 350000,
          currency: "DZD",
          status: "PENDING_OWNER_CONFIRMATION",
          paymentStatus: "UNPAID",
          ownerResponseDeadline: new Date(Date.now() + 24 * 3600 * 1000),
        },
      });
      cleanupBookingIds.push(b1.id);

      // Second challenge attempting to book same pitch and slot
      const c2 = await prisma.matchChallenge.create({
        data: {
          challengerTeamId,
          opponentTeamId,
          challengerAvailabilityId: cAvail2.id,
          opponentAvailabilityId: oAvail2.id,
          organizerUserId: captainId,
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
      cleanupChallengeIds.push(c2.id);

      const res = await request(app)
        .post("/api/v1/bookings")
        .set(authHeader(captainToken))
        .set("Idempotency-Key", randomUUID())
        .send({
          challengeId: c2.id,
          pitchId,
          gameOptionId,
          startAt: start.toISOString(),
        });

      expect(res.status).toBe(409);
      expect(res.body.code).toBe("INVENTORY_CONFLICT");

      // Verify booking_conflict counter was incremented
      expect(metrics.getCounter("booking_conflict")).toBe(initialConflicts + 1);
    });

    it("tracks booking confirmations when owner confirms a booking", async () => {
      const initialConfirmations = metrics.getCounter("booking_confirmation");

      const start = new Date(Date.now() + 96 * 3600 * 1000);
      start.setUTCHours(18, 0, 0, 0);
      const end = new Date(start.getTime() + 90 * 60 * 1000);

      const [cAvail, oAvail] = await Promise.all([
        prisma.teamAvailability.create({
          data: {
            teamId: challengerTeamId,
            createdById: captainId,
            format: "FIVE_A_SIDE",
            startAt: start,
            endAt: end,
            originLat: 36.7525,
            originLng: 3.042,
            radiusKm: 15,
            expiresAt: start,
            status: "MATCHED",
          },
        }),
        prisma.teamAvailability.create({
          data: {
            teamId: opponentTeamId,
            createdById: opponentCaptainId,
            format: "FIVE_A_SIDE",
            startAt: start,
            endAt: end,
            originLat: 36.7525,
            originLng: 3.042,
            radiusKm: 15,
            expiresAt: start,
            status: "MATCHED",
          },
        }),
      ]);
      cleanupAvailabilityIds.push(cAvail.id, oAvail.id);

      const challenge = await prisma.matchChallenge.create({
        data: {
          challengerTeamId,
          opponentTeamId,
          challengerAvailabilityId: cAvail.id,
          opponentAvailabilityId: oAvail.id,
          organizerUserId: captainId,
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
          pitchId,
          challengeId: challenge.id,
          organizerUserId: captainId,
          challengerTeamId,
          opponentTeamId,
          startAt: start,
          endAt: end,
          priceAmountMinor: 350000,
          currency: "DZD",
          status: "PENDING_OWNER_CONFIRMATION",
          paymentStatus: "UNPAID",
          ownerResponseDeadline: new Date(Date.now() + 24 * 3600 * 1000),
        },
      });
      cleanupBookingIds.push(booking.id);

      const res = await request(app)
        .post(`/api/v1/bookings/${booking.id}/confirm`)
        .set(authHeader(ownerToken))
        .set("Idempotency-Key", randomUUID())
        .send({});

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("CONFIRMED");

      expect(metrics.getCounter("booking_confirmation")).toBe(initialConfirmations + 1);
    });
  });
});
