/**
 * Integration & Fixed-Clock Test Suite for Lifecycle Deadlines Automation (M13-T03)
 *
 * Verifies:
 * 1. Startup reconciliation queries due/incomplete deadlines through public services and re-enqueues missing jobs
 * 2. Duplicate jobs: running duplicate jobs produces identical final state and side effects occur once
 * 3. Delayed jobs: jobs running after their deadline re-read DB and transition state cleanly
 * 4. Out-of-order jobs: jobs firing after state already transitioned (e.g. accepted, cancelled, disputed) complete safely
 * 5. Fixed-clock deadline boundaries: exact behavior before vs at/after deadline
 */

import { randomUUID } from "node:crypto";
import type { Job, Queue } from "bullmq";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "../lib/prisma";
import {
  buildLifecycleJobId,
  type LifecycleJobData,
  type LifecycleJobName,
} from "../lib/queue";
import * as matchmakingService from "../modules/matchmaking/matchmaking.service";
import {
  handleLifecycleJob,
  reconcileLifecycleDeadlines,
} from "./lifecycle.worker";

describe("Lifecycle Deadlines Automation & Fixed-Clock Simulation (integration - M13-T03)", { timeout: 60000 }, () => {
  const runId = randomUUID().slice(0, 8);
  const baseTime = new Date("2026-11-01T10:00:00.000Z");

  let captainAId: string;
  let captainBId: string;
  let ownerId: string;
  let teamAId: string;
  let teamBId: string;
  let pitchId: string;
  let baseAvailAId: string;
  let baseAvailBId: string;

  const createdUserIds: string[] = [];
  const createdTeamIds: string[] = [];
  const createdAvailIds: string[] = [];
  const createdChallengeIds: string[] = [];
  const createdBookingIds: string[] = [];
  const createdMatchIds: string[] = [];

  function makeJob(
    name: LifecycleJobName,
    resourceId: string,
    deadlineIso: string,
  ): Job<LifecycleJobData> {
    return {
      id: buildLifecycleJobId(name, resourceId, deadlineIso),
      name,
      data: {
        jobName: name,
        resourceId,
        deadlineIso,
      },
    } as unknown as Job<LifecycleJobData>;
  }

  beforeAll(async () => {
    // 1. Users
    const userA = await prisma.user.create({
      data: {
        email: `capt-a-${runId}@example.test`,
        passwordHash: "hash-placeholder",
        displayName: `Captain A ${runId}`,
        roles: ["PLAYER"],
      },
    });
    captainAId = userA.id;
    createdUserIds.push(captainAId);

    const userB = await prisma.user.create({
      data: {
        email: `capt-b-${runId}@example.test`,
        passwordHash: "hash-placeholder",
        displayName: `Captain B ${runId}`,
        roles: ["PLAYER"],
      },
    });
    captainBId = userB.id;
    createdUserIds.push(captainBId);

    const owner = await prisma.user.create({
      data: {
        email: `owner-${runId}@example.test`,
        passwordHash: "hash-placeholder",
        displayName: `Pitch Owner ${runId}`,
        roles: ["PITCH_OWNER"],
      },
    });
    ownerId = owner.id;
    createdUserIds.push(ownerId);

    // 2. Teams
    const teamA = await prisma.team.create({
      data: {
        name: `Team Alpha ${runId}`,
        members: {
          create: [
            { userId: captainAId, role: "CAPTAIN", status: "ACTIVE" },
          ],
        },
        rating: {
          create: {
            rating: 1200,
          },
        },
      },
    });
    teamAId = teamA.id;
    createdTeamIds.push(teamAId);

    const teamB = await prisma.team.create({
      data: {
        name: `Team Beta ${runId}`,
        members: {
          create: [
            { userId: captainBId, role: "CAPTAIN", status: "ACTIVE" },
          ],
        },
        rating: {
          create: {
            rating: 1200,
          },
        },
      },
    });
    teamBId = teamB.id;
    createdTeamIds.push(teamBId);

    // 3. Pitch
    const pitch = await prisma.pitch.create({
      data: {
        ownerId,
        name: `Arena ${runId}`,
        address: "Algiers",
        city: "Algiers",
        lat: 36.75,
        lng: 3.05,
        surface: "ARTIFICIAL_TURF",
        size: "FIVE_A_SIDE",
        priceAmountMinor: 400000,
        currency: "DZD",
      },
    });
    pitchId = pitch.id;

    // 4. Baseline Availabilities
    const baseAvailA = await prisma.teamAvailability.create({
      data: {
        teamId: teamAId,
        createdById: captainAId,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        eloTolerance: 300,
        startAt: new Date(baseTime.getTime() + 10000000),
        endAt: new Date(baseTime.getTime() + 13600000),
        expiresAt: new Date(baseTime.getTime() + 10000000),
        status: "OPEN",
      },
    });
    baseAvailAId = baseAvailA.id;
    createdAvailIds.push(baseAvailAId);

    const baseAvailB = await prisma.teamAvailability.create({
      data: {
        teamId: teamBId,
        createdById: captainBId,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        eloTolerance: 300,
        startAt: new Date(baseTime.getTime() + 10000000),
        endAt: new Date(baseTime.getTime() + 13600000),
        expiresAt: new Date(baseTime.getTime() + 10000000),
        status: "OPEN",
      },
    });
    baseAvailBId = baseAvailB.id;
    createdAvailIds.push(baseAvailBId);
  });

  afterAll(async () => {
    try {
      if (createdMatchIds.length > 0) {
        await prisma.matchResultSubmission.deleteMany({ where: { matchId: { in: createdMatchIds } } });
        await prisma.matchResultDispute.deleteMany({ where: { matchId: { in: createdMatchIds } } });
        await prisma.matchConsensusWindow.deleteMany({ where: { matchId: { in: createdMatchIds } } });
        await prisma.matchResult.deleteMany({ where: { matchId: { in: createdMatchIds } } });
        await prisma.matchParticipant.deleteMany({ where: { matchId: { in: createdMatchIds } } });
        await prisma.match.deleteMany({ where: { id: { in: createdMatchIds } } });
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
        await prisma.teamReliability.deleteMany({ where: { teamId: { in: createdTeamIds } } });
        await prisma.teamRating.deleteMany({ where: { teamId: { in: createdTeamIds } } });
        await prisma.teamMembership.deleteMany({ where: { teamId: { in: createdTeamIds } } });
        await prisma.team.deleteMany({ where: { id: { in: createdTeamIds } } });
      }

      if (pitchId) {
        await prisma.pitch.deleteMany({ where: { id: pitchId } });
      }

      if (createdUserIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
    } catch {
      // Best-effort cleanup
    }
  });

  // ---------------------------------------------------------------------------
  // 1. Startup Reconciliation
  // ---------------------------------------------------------------------------

  describe("1. Startup Reconciliation", () => {
    it("queries active deadlines through public services and re-enqueues missing jobs with deterministic IDs", async () => {
      // Create active availability (non-overlapping with baseAvailA)
      const avail = await prisma.teamAvailability.create({
        data: {
          teamId: teamAId,
          createdById: captainAId,
          format: "FIVE_A_SIDE",
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 15,
          eloTolerance: 300,
          startAt: new Date(baseTime.getTime() + 50000000),
          endAt: new Date(baseTime.getTime() + 53600000),
          expiresAt: new Date(baseTime.getTime() + 50000000),
          status: "OPEN",
        },
      });
      createdAvailIds.push(avail.id);

      // Create active pending challenge
      const challenge = await prisma.matchChallenge.create({
        data: {
          challengerTeamId: teamAId,
          opponentTeamId: teamBId,
          challengerAvailabilityId: avail.id,
          opponentAvailabilityId: baseAvailBId,
          organizerUserId: captainAId,
          format: "FIVE_A_SIDE",
          startAt: new Date(baseTime.getTime() + 20000000),
          endAt: new Date(baseTime.getTime() + 23600000),
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 15,
          status: "PENDING",
          responseDeadline: new Date(baseTime.getTime() + 18000000),
          bookingDeadline: new Date(baseTime.getTime() + 19000000),
        },
      });
      createdChallengeIds.push(challenge.id);

      // Create active requested booking
      const booking = await prisma.booking.create({
        data: {
          pitchId,
          challengeId: challenge.id,
          organizerUserId: captainAId,
          challengerTeamId: teamAId,
          opponentTeamId: teamBId,
          startAt: new Date(baseTime.getTime() + 30000000),
          endAt: new Date(baseTime.getTime() + 33600000),
          priceAmountMinor: 400000,
          currency: "DZD",
          status: "PENDING_OWNER_CONFIRMATION",
          paymentStatus: "UNPAID",
          ownerResponseDeadline: new Date(baseTime.getTime() + 28000000),
        },
      });
      createdBookingIds.push(booking.id);

      // Mock queue to inspect enqueued jobs
      const enqueuedJobs: Array<{ jobName: string; data: any; opts: any }> = [];
      const mockQueue = {
        add: vi.fn().mockImplementation((jobName, data, opts) => {
          enqueuedJobs.push({ jobName, data, opts });
          return Promise.resolve({ id: opts.jobId });
        }),
      } as unknown as Queue<LifecycleJobData>;

      const result = await reconcileLifecycleDeadlines(baseTime, mockQueue);

      expect(result.deadlines.length).toBeGreaterThanOrEqual(3);

      const availJob = enqueuedJobs.find((j) => j.data.resourceId === avail.id);
      expect(availJob).toBeDefined();
      expect(availJob?.jobName).toBe("availability-expiry");
      expect(availJob?.opts.jobId).toBe(`availability-expiry:${avail.id}:${avail.expiresAt.toISOString()}`);

      const chalJob = enqueuedJobs.find((j) => j.data.resourceId === challenge.id);
      expect(chalJob).toBeDefined();
      expect(chalJob?.jobName).toBe("challenge-expiry");
      expect(chalJob?.opts.jobId).toBe(`challenge-expiry:${challenge.id}:${challenge.responseDeadline.toISOString()}`);

      const bookJob = enqueuedJobs.find((j) => j.data.resourceId === booking.id);
      expect(bookJob).toBeDefined();
      expect(bookJob?.jobName).toBe("booking-expiry");
      expect(bookJob?.opts.jobId).toBe(`booking-expiry:${booking.id}:${booking.ownerResponseDeadline.toISOString()}`);
    });
  });

  // ---------------------------------------------------------------------------
  // 2. Duplicate Jobs
  // ---------------------------------------------------------------------------

  describe("2. Duplicate Jobs", () => {
    it("handles repeated execution of the same challenge-expiry job idempotently", async () => {
      const responseDeadline = new Date(baseTime.getTime() + 5000000);

      const challenge = await prisma.matchChallenge.create({
        data: {
          challengerTeamId: teamAId,
          opponentTeamId: teamBId,
          challengerAvailabilityId: baseAvailAId,
          opponentAvailabilityId: baseAvailBId,
          organizerUserId: captainAId,
          format: "FIVE_A_SIDE",
          startAt: new Date(baseTime.getTime() + 8000000),
          endAt: new Date(baseTime.getTime() + 11600000),
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 15,
          status: "PENDING",
          responseDeadline,
          bookingDeadline: new Date(baseTime.getTime() + 7000000),
        },
      });
      createdChallengeIds.push(challenge.id);

      const job = makeJob("challenge-expiry", challenge.id, responseDeadline.toISOString());

      // Invoke 3 duplicate executions concurrently
      const results = await Promise.all([
        handleLifecycleJob(job),
        handleLifecycleJob(job),
        handleLifecycleJob(job),
      ]);

      // All executions succeed without throwing
      expect(results).toHaveLength(3);

      // Challenge in DB is now EXPIRED
      const updated = await prisma.matchChallenge.findUniqueOrThrow({ where: { id: challenge.id } });
      expect(updated.status).toBe("EXPIRED");

      // Fourth subsequent execution is also a clean no-op
      const fourthResult = await handleLifecycleJob(job);
      expect(fourthResult).toEqual({ count: 0 });
    });
  });

  // ---------------------------------------------------------------------------
  // 3. Delayed Jobs
  // ---------------------------------------------------------------------------

  describe("3. Delayed Jobs", () => {
    it("processes a delayed booking-expiry job safely and marks it EXPIRED", async () => {
      const ownerResponseDeadline = new Date(baseTime.getTime() + 2000000);

      const challenge = await prisma.matchChallenge.create({
        data: {
          challengerTeamId: teamAId,
          opponentTeamId: teamBId,
          challengerAvailabilityId: baseAvailAId,
          opponentAvailabilityId: baseAvailBId,
          organizerUserId: captainAId,
          format: "FIVE_A_SIDE",
          startAt: new Date(baseTime.getTime() + 8000000),
          endAt: new Date(baseTime.getTime() + 11600000),
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 15,
          status: "ACCEPTED",
          responseDeadline: new Date(baseTime.getTime() + 1000000),
          bookingDeadline: new Date(baseTime.getTime() + 7000000),
        },
      });
      createdChallengeIds.push(challenge.id);

      const booking = await prisma.booking.create({
        data: {
          pitchId,
          challengeId: challenge.id,
          organizerUserId: captainAId,
          challengerTeamId: teamAId,
          opponentTeamId: teamBId,
          startAt: new Date(baseTime.getTime() + 10000000),
          endAt: new Date(baseTime.getTime() + 13600000),
          priceAmountMinor: 400000,
          currency: "DZD",
          status: "PENDING_OWNER_CONFIRMATION",
          paymentStatus: "UNPAID",
          ownerResponseDeadline,
        },
      });
      createdBookingIds.push(booking.id);

      // Delayed by 2 days past deadline
      const delayedDate = new Date(ownerResponseDeadline.getTime() + 48 * 3600 * 1000);
      const job = makeJob("booking-expiry", booking.id, delayedDate.toISOString());

      await handleLifecycleJob(job);

      const updated = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
      expect(updated.status).toBe("EXPIRED");
    });
  });

  // ---------------------------------------------------------------------------
  // 4. Out-of-Order Jobs
  // ---------------------------------------------------------------------------

  describe("4. Out-of-Order Jobs", () => {
    it("safely ignores challenge-expiry job if challenge was already ACCEPTED", async () => {
      const responseDeadline = new Date(baseTime.getTime() + 4000000);

      const challenge = await prisma.matchChallenge.create({
        data: {
          challengerTeamId: teamAId,
          opponentTeamId: teamBId,
          challengerAvailabilityId: baseAvailAId,
          opponentAvailabilityId: baseAvailBId,
          organizerUserId: captainAId,
          format: "FIVE_A_SIDE",
          startAt: new Date(baseTime.getTime() + 8000000),
          endAt: new Date(baseTime.getTime() + 11600000),
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 15,
          status: "ACCEPTED", // Already accepted by captain before expiry job ran!
          responseDeadline,
          bookingDeadline: new Date(baseTime.getTime() + 7000000),
        },
      });
      createdChallengeIds.push(challenge.id);

      const job = makeJob("challenge-expiry", challenge.id, responseDeadline.toISOString());

      // Run expiry job
      await handleLifecycleJob(job);

      // Challenge remains ACCEPTED (not expired!)
      const current = await prisma.matchChallenge.findUniqueOrThrow({ where: { id: challenge.id } });
      expect(current.status).toBe("ACCEPTED");
    });

    it("safely ignores booking-expiry job if booking was already CONFIRMED", async () => {
      const ownerResponseDeadline = new Date(baseTime.getTime() + 2000000);

      const challenge = await prisma.matchChallenge.create({
        data: {
          challengerTeamId: teamAId,
          opponentTeamId: teamBId,
          challengerAvailabilityId: baseAvailAId,
          opponentAvailabilityId: baseAvailBId,
          organizerUserId: captainAId,
          format: "FIVE_A_SIDE",
          startAt: new Date(baseTime.getTime() + 8000000),
          endAt: new Date(baseTime.getTime() + 11600000),
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 15,
          status: "ACCEPTED",
          responseDeadline: new Date(baseTime.getTime() + 1000000),
          bookingDeadline: new Date(baseTime.getTime() + 7000000),
        },
      });
      createdChallengeIds.push(challenge.id);

      const booking = await prisma.booking.create({
        data: {
          pitchId,
          challengeId: challenge.id,
          organizerUserId: captainAId,
          challengerTeamId: teamAId,
          opponentTeamId: teamBId,
          startAt: new Date(baseTime.getTime() + 10000000),
          endAt: new Date(baseTime.getTime() + 13600000),
          priceAmountMinor: 400000,
          currency: "DZD",
          status: "CONFIRMED", // Owner confirmed before deadline job executed
          paymentStatus: "UNPAID",
          ownerResponseDeadline,
          confirmedAt: new Date(),
        },
      });
      createdBookingIds.push(booking.id);

      const job = makeJob("booking-expiry", booking.id, ownerResponseDeadline.toISOString());

      await handleLifecycleJob(job);

      const current = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
      expect(current.status).toBe("CONFIRMED");
    });
  });

  // ---------------------------------------------------------------------------
  // 5. Fixed-Clock Boundary Tests
  // ---------------------------------------------------------------------------

  describe("5. Fixed-Clock Boundary Tests", () => {
    it("keeps availability OPEN 1ms before deadline, expires it at exact deadline", async () => {
      const expiresAt = new Date(baseTime.getTime() + 600000); // in 10 minutes

      const avail = await prisma.teamAvailability.create({
        data: {
          teamId: teamBId,
          createdById: captainBId,
          format: "FIVE_A_SIDE",
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 15,
          eloTolerance: 300,
          startAt: new Date(baseTime.getTime() + 1000000),
          endAt: new Date(baseTime.getTime() + 4600000),
          expiresAt,
          status: "OPEN",
        },
      });
      createdAvailIds.push(avail.id);

      // 1. Clock at 1ms before deadline
      const justBefore = new Date(expiresAt.getTime() - 1);
      const beforeResult = await matchmakingService.expireDueAvailability(justBefore);
      expect(beforeResult.count).toBe(0);
      const availBefore = await prisma.teamAvailability.findUniqueOrThrow({ where: { id: avail.id } });
      expect(availBefore.status).toBe("OPEN");

      // 2. Clock exactly at deadline
      const atDeadline = new Date(expiresAt.getTime());
      const atResult = await matchmakingService.expireDueAvailability(atDeadline);
      expect(atResult.count).toBeGreaterThanOrEqual(1);
      const availAfter = await prisma.teamAvailability.findUniqueOrThrow({ where: { id: avail.id } });
      expect(availAfter.status).toBe("EXPIRED");
    });
  });
});
