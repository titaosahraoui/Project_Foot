/**
 * Unit Test Suite for Lifecycle Queue & Worker Infrastructure (M13-T02)
 *
 * Verifies:
 * 1. Deterministic Job IDs (<name>.<base64url(resourceId)>.<base64url(deadlineIso)>)
 * 2. Bounded Exponential Backoff & Retained Failed Jobs
 * 3. Enqueueing with Calculated Delays
 * 4. Worker Handler Routing to Public Services
 */

import { Job, type Queue } from "bullmq";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildLifecycleJobId,
  enqueueLifecycleJob,
  tryEnqueueLifecycleJob,
  LIFECYCLE_JOB_DEFAULTS,
  LIFECYCLE_JOB_NAMES,
  type LifecycleJobData,
  type LifecycleJobName,
} from "./queue";
import { handleLifecycleJob } from "../workers/lifecycle.worker";
import * as matchmakingService from "../modules/matchmaking/matchmaking.service";
import * as bookingsService from "../modules/bookings/bookings.service";
import * as matchesService from "../modules/matches/matches.service";
import * as notificationsService from "../modules/notifications/notifications.service";

// Mock public services so we verify pure routing without DB or network access
vi.mock("../modules/matchmaking/matchmaking.service", () => ({
  expireDueChallenges: vi.fn(),
  expireDueAvailability: vi.fn(),
  sendChallengeReminder: vi.fn(),
}));

vi.mock("../modules/bookings/bookings.service", () => ({
  expireDueBookings: vi.fn(),
  finalizeDueTeamOutcomes: vi.fn(),
  sendBookingRequestReminder: vi.fn(),
}));

vi.mock("../modules/matches/matches.service", () => ({
  processResultDeadlines: vi.fn(),
  finalizeConsensusWindows: vi.fn(),
  keepLineupsAtKickOff: vi.fn(),
  sendScoreReminders: vi.fn(),
}));

vi.mock("../modules/notifications/notifications.service", () => ({
  createNotification: vi.fn(),
}));

describe("Lifecycle Queue & Worker Infrastructure (unit - M13-T02)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ---------------------------------------------------------------------------
  // 1. Deterministic Job IDs
  // ---------------------------------------------------------------------------

  describe("Deterministic Job IDs", () => {
    it("generates deterministic job IDs with format <name>.<base64url(resourceId)>.<base64url(deadlineIso)>", () => {
      const deadline = new Date("2026-10-25T12:00:00.000Z");
      const resourceId = "res-uuid-123";

      const jobId = buildLifecycleJobId("challenge-expiry", resourceId, deadline);
      expect(jobId).toBe("challenge-expiry.cmVzLXV1aWQtMTIz.MjAyNi0xMC0yNVQxMjowMDowMC4wMDBa");

      // Works identically when passing string ISO vs Date instance
      const jobIdStr = buildLifecycleJobId(
        "challenge-expiry",
        resourceId,
        "2026-10-25T12:00:00.000Z",
      );
      expect(jobIdStr).toBe(jobId);
    });

    it("passes BullMQ job-option validation with colon-bearing resource IDs", async () => {
      const backend = { addJob: vi.fn().mockResolvedValue("job") };
      const queue = { name: "lifecycle", qualifiedName: "bull:lifecycle", toKey: (key: string) => key, backend } as unknown as Queue;
      const id = buildLifecycleJobId("booking-expiry", "score:submitted:123", "2026-10-25T12:00:00.000Z");
      await expect(Job.create(queue, "booking-expiry", {}, { jobId: id })).resolves.toBeDefined();
      await expect(Job.create(queue, "booking-expiry", {}, { jobId: "score:submitted:123:2026-10-25T12:00:00.000Z" })).rejects.toThrow("Custom Id cannot contain :");
      expect(backend.addJob).toHaveBeenCalledTimes(1);
    });

    it("supports all 17 named lifecycle jobs and excludes notification-delivery", () => {
      expect((LIFECYCLE_JOB_NAMES as readonly string[])).not.toContain("notification-delivery");
      expect(LIFECYCLE_JOB_NAMES).toHaveLength(17);

      const deadline = "2026-11-01T15:30:00.000Z";
      const resourceId = "resource-abc";

      for (const name of LIFECYCLE_JOB_NAMES) {
        const jobId = buildLifecycleJobId(name, resourceId, deadline);
        expect(jobId).toBe(`${name}.${Buffer.from(resourceId).toString("base64url")}.${Buffer.from(deadline).toString("base64url")}`);
        expect(jobId).not.toContain(":");
      }
    });
  });

  // ---------------------------------------------------------------------------
  // 2. Retry Options & Failure Retention
  // ---------------------------------------------------------------------------

  describe("Retry & Failure Retention Options", () => {
    it("configures bounded exponential backoff and retains failed jobs", () => {
      expect(LIFECYCLE_JOB_DEFAULTS.attempts).toBe(5);
      expect(LIFECYCLE_JOB_DEFAULTS.backoff).toEqual({
        type: "exponential",
        delay: 1000,
      });
      // Retained failed jobs for operator inspection & recovery
      expect(LIFECYCLE_JOB_DEFAULTS.removeOnFail).toBe(false);
      // Completed jobs clean up automatically after 24 hours
      expect(LIFECYCLE_JOB_DEFAULTS.removeOnComplete).toBeDefined();
    });
  });

  // ---------------------------------------------------------------------------
  // 3. Queue Enqueueing with Calculated Delays
  // ---------------------------------------------------------------------------

  describe("enqueueLifecycleJob", () => {
    it("returns promptly when Redis does not respond", async () => {
      vi.useFakeTimers();
      try {
        const queue = { add: vi.fn().mockImplementation(() => new Promise(() => {})) } as unknown as Queue<LifecycleJobData>;
        const pending = tryEnqueueLifecycleJob("booking-expiry", "booking", new Date(), undefined, queue);
        await vi.advanceTimersByTimeAsync(2000);
        await expect(pending).resolves.toBeNull();
      } finally { vi.useRealTimers(); }
    });

    it("calculates positive delay for future deadlines and attaches deterministic jobId", async () => {
      const now = new Date("2026-10-25T10:00:00.000Z");
      const futureDeadline = new Date("2026-10-25T10:15:00.000Z"); // 15 mins = 900,000ms
      const resourceId = "match-456";

      const mockQueue = {
        add: vi.fn().mockResolvedValue({ id: "job-1" }),
      } as unknown as Queue<LifecycleJobData>;

      await enqueueLifecycleJob(
        "result-deadline",
        resourceId,
        futureDeadline,
        { extra: "data" },
        mockQueue,
        now,
      );

      expect(mockQueue.add).toHaveBeenCalledTimes(1);
      const [calledJobName, calledData, calledOpts] = (mockQueue.add as any).mock.calls[0];

      expect(calledJobName).toBe("result-deadline");
      expect(calledData).toEqual({
        jobName: "result-deadline",
        resourceId: "match-456",
        deadlineIso: "2026-10-25T10:15:00.000Z",
        payload: { extra: "data" },
      });
      expect(calledOpts.jobId).toBe("result-deadline.bWF0Y2gtNDU2.MjAyNi0xMC0yNVQxMDoxNTowMC4wMDBa");
      expect(calledOpts.delay).toBe(900000);
      expect(calledOpts.attempts).toBe(5);
      expect(calledOpts.removeOnFail).toBe(false);
    });

    it("clamps delay to 0 for deadlines already in the past", async () => {
      const now = new Date("2026-10-25T12:00:00.000Z");
      const pastDeadline = new Date("2026-10-25T11:00:00.000Z"); // 1 hour ago
      const resourceId = "booking-789";

      const mockQueue = {
        add: vi.fn().mockResolvedValue({ id: "job-2" }),
      } as unknown as Queue<LifecycleJobData>;

      await enqueueLifecycleJob(
        "booking-expiry",
        resourceId,
        pastDeadline,
        undefined,
        mockQueue,
        now,
      );

      const [, , calledOpts] = (mockQueue.add as any).mock.calls[0];
      expect(calledOpts.delay).toBe(0);
      expect(calledOpts.jobId).toBe("booking-expiry.Ym9va2luZy03ODk.MjAyNi0xMC0yNVQxMTowMDowMC4wMDBa");
    });
  });

  // ---------------------------------------------------------------------------
  // 4. Worker Handler Routing to Public Services
  // ---------------------------------------------------------------------------

  describe("Worker Handler Routing", () => {
    function makeJob(name: LifecycleJobName, resourceId: string, deadlineIso: string, payload?: Record<string, unknown>): Job<LifecycleJobData> {
      return {
        id: `${name}:${resourceId}:${deadlineIso}`,
        name,
        data: {
          jobName: name,
          resourceId,
          deadlineIso,
          payload,
        },
      } as unknown as Job<LifecycleJobData>;
    }

    it("routes challenge-expiry to matchmakingService.expireDueChallenges", async () => {
      vi.mocked(matchmakingService.expireDueChallenges).mockResolvedValue({ count: 2 });

      const job = makeJob("challenge-expiry", "chal-1", "2026-10-25T12:00:00.000Z");
      const result = await handleLifecycleJob(job);

      expect(matchmakingService.expireDueChallenges).toHaveBeenCalledWith(
        new Date("2026-10-25T12:00:00.000Z"),
      );
      expect(result).toEqual({ count: 2 });
    });

    it("routes availability-expiry to matchmakingService.expireDueAvailability", async () => {
      vi.mocked(matchmakingService.expireDueAvailability).mockResolvedValue({ count: 3 });

      const job = makeJob("availability-expiry", "avail-1", "2026-10-25T13:00:00.000Z");
      const result = await handleLifecycleJob(job);

      expect(matchmakingService.expireDueAvailability).toHaveBeenCalledWith(
        new Date("2026-10-25T13:00:00.000Z"),
      );
      expect(result).toEqual({ count: 3 });
    });

    it("routes booking-expiry to bookingsService.expireDueBookings", async () => {
      vi.mocked(bookingsService.expireDueBookings).mockResolvedValue({ count: 1 });

      const job = makeJob("booking-expiry", "book-1", "2026-10-25T14:00:00.000Z");
      const result = await handleLifecycleJob(job);

      expect(bookingsService.expireDueBookings).toHaveBeenCalledWith(
        new Date("2026-10-25T14:00:00.000Z"),
      );
      expect(result).toEqual({ count: 1 });
    });

    it("routes outcome-finalization to bookingsService.finalizeDueTeamOutcomes", async () => {
      vi.mocked(bookingsService.finalizeDueTeamOutcomes).mockResolvedValue({ finalizedCount: 4 });

      const job = makeJob("outcome-finalization", "outcome-1", "2026-10-25T15:00:00.000Z");
      const result = await handleLifecycleJob(job);

      expect(bookingsService.finalizeDueTeamOutcomes).toHaveBeenCalledWith(
        new Date("2026-10-25T15:00:00.000Z"),
      );
      expect(result).toEqual({ finalizedCount: 4 });
    });

    it("routes result-deadline to matchesService.processResultDeadlines", async () => {
      vi.mocked(matchesService.processResultDeadlines).mockResolvedValue({
        processedCount: 2,
        verifiedCaptainsAgreedCount: 1,
        disputedCount: 0,
        consensusPendingCount: 1,
      });

      const job = makeJob("result-deadline", "match-1", "2026-10-25T16:00:00.000Z");
      const result = await handleLifecycleJob(job);

      expect(matchesService.processResultDeadlines).toHaveBeenCalledWith(
        new Date("2026-10-25T16:00:00.000Z"),
      );
      expect(result).toEqual({
        processedCount: 2,
        verifiedCaptainsAgreedCount: 1,
        disputedCount: 0,
        consensusPendingCount: 1,
      });
    });

    it("routes consensus-finalization to matchesService.finalizeConsensusWindows", async () => {
      vi.mocked(matchesService.finalizeConsensusWindows).mockResolvedValue({ finalizedCount: 1 });

      const job = makeJob("consensus-finalization", "window-1", "2026-10-25T17:00:00.000Z");
      const result = await handleLifecycleJob(job);

      expect(matchesService.finalizeConsensusWindows).toHaveBeenCalledWith(
        new Date("2026-10-25T17:00:00.000Z"),
      );
      expect(result).toEqual({ finalizedCount: 1 });
    });

    it("routes lineup-lock to matchesService.keepLineupsAtKickOff with the real time", async () => {
      vi.useFakeTimers({ now: new Date("2026-10-25T21:00:00.000Z") });
      try {
        vi.mocked(matchesService.keepLineupsAtKickOff).mockResolvedValue({ keptTeamIds: ["team-1"] });
        const result = await handleLifecycleJob(makeJob("lineup-lock", "match-1", "2026-10-25T18:00:00.000Z"));
        expect(matchesService.keepLineupsAtKickOff).toHaveBeenCalledWith("match-1", new Date());
        expect(result).toEqual({ keptTeamIds: ["team-1"] });
      } finally {
        vi.useRealTimers();
      }
    });

    it("routes match-reminder to notificationsService.createNotification when payload is provided", async () => {
      vi.mocked(notificationsService.createNotification).mockResolvedValue({
        id: "notif-remind-1",
        recipientUserId: "user-target-1",
        type: "MATCH_REMINDER",
        title: "Match Starting Soon",
        body: "Your 5-a-side match starts in 1 hour.",
        resourceType: "match",
        resourceId: "match-999",
        eventKey: "match:match-999:reminder:1h",
        readAt: null,
        createdAt: new Date(),
      });

      const job = makeJob(
        "match-reminder",
        "match-999",
        "2026-10-25T18:00:00.000Z",
        {
          recipientUserId: "user-target-1",
          type: "MATCH_REMINDER",
          title: "Match Starting Soon",
          body: "Your 5-a-side match starts in 1 hour.",
          eventKey: "match:match-999:reminder:1h",
        },
      );

      const result = await handleLifecycleJob(job);

      expect(notificationsService.createNotification).toHaveBeenCalledWith({
        recipientUserId: "user-target-1",
        type: "MATCH_REMINDER",
        title: "Match Starting Soon",
        body: "Your 5-a-side match starts in 1 hour.",
        resourceType: "match",
        resourceId: "match-999",
        eventKey: "match:match-999:reminder:1h",
      });
      expect((result as any).id).toBe("notif-remind-1");
    });

    it.each([
      ["challenge-reminder", () => matchmakingService.sendChallengeReminder],
      ["booking-request-reminder", () => bookingsService.sendBookingRequestReminder],
      ["score-reminder", () => matchesService.sendScoreReminders],
    ] as const)("routes %s with the real time, never earlier than the job's own", async (name, send) => {
      vi.useFakeTimers({ now: new Date("2026-10-25T18:00:00.000Z") });
      try {
        await handleLifecycleJob(makeJob(name, "res-1", "2026-10-25T15:00:00.000Z"));
        await handleLifecycleJob(makeJob(name, "res-1", "2026-10-25T18:00:00.050Z"));
        expect(vi.mocked(send()).mock.calls.map(([id, clock]) => [id, clock!()])).toEqual([
          ["res-1", new Date("2026-10-25T18:00:00.000Z")],
          ["res-1", new Date("2026-10-25T18:00:00.050Z")],
        ]);
      } finally {
        vi.useRealTimers();
      }
    });

    it("rejects notification-delivery as an unhandled lifecycle job", async () => {
      const job = makeJob(
        "notification-delivery" as any,
        "team-777",
        "2026-10-25T19:00:00.000Z",
      );

      await expect(handleLifecycleJob(job)).rejects.toThrow("Unhandled lifecycle job name: notification-delivery");
    });

    it("throws an error for unrecognized job names", async () => {
      const invalidJob = {
        name: "unknown-job",
        data: {
          jobName: "unknown-job" as any,
          resourceId: "res-x",
          deadlineIso: "2026-10-25T20:00:00.000Z",
        },
      } as unknown as Job<LifecycleJobData>;

      await expect(handleLifecycleJob(invalidJob)).rejects.toThrow("Unhandled lifecycle job name");
    });
  });
});
