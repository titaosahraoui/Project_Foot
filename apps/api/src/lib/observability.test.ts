import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./redis", () => ({
  redis: {
    set: vi.fn(),
    get: vi.fn(),
    del: vi.fn(),
    ping: vi.fn(),
  },
  checkRedis: vi.fn(),
}));

import {
  getWorkerHeartbeat,
  logLifecycleTransition,
  metrics,
  recordWorkerHeartbeat,
  sanitizeTransitionPayload,
  WORKER_HEARTBEAT_KEY,
  type TransitionContext,
} from "./observability";
import { redis } from "./redis";

describe("observability (M14-T04)", () => {
  beforeEach(() => {
    metrics.reset();
    vi.restoreAllMocks();
  });

  describe("Structured Transition Logs & Sanitization", () => {
    it("formats structured transition payload with all required context fields", () => {
      const raw: TransitionContext = {
        requestId: "req-12345",
        actorId: "usr-captain-1",
        teamId: "team-alpha",
        pitchId: "pitch-hydra",
        bookingId: "bk-789",
        matchId: "m-456",
        transition: "booking.confirm",
        previousState: "PENDING_OWNER_CONFIRMATION",
        nextState: "CONFIRMED",
        idempotencyKey: "raw-idemp-uuid-5555",
        durationMs: 42,
      };

      const sanitized = sanitizeTransitionPayload(raw);

      expect(sanitized.requestId).toBe("req-12345");
      expect(sanitized.actorId).toBe("usr-captain-1");
      expect(sanitized.teamId).toBe("team-alpha");
      expect(sanitized.pitchId).toBe("pitch-hydra");
      expect(sanitized.bookingId).toBe("bk-789");
      expect(sanitized.matchId).toBe("m-456");
      expect(sanitized.transition).toBe("booking.confirm");
      expect(sanitized.previousState).toBe("PENDING_OWNER_CONFIRMATION");
      expect(sanitized.nextState).toBe("CONFIRMED");
      expect(sanitized.durationMs).toBe(42);

      // Raw idempotencyKey must be hashed, never logged as plain string
      expect(sanitized.idempotencyKeyHash).toBeDefined();
      expect(sanitized.idempotencyKeyHash).not.toBe("raw-idemp-uuid-5555");
      expect(sanitized).not.toHaveProperty("idempotencyKey");
    });

    it("strictly redacts tokens, bearer auth, and passwords", () => {
      const raw: TransitionContext = {
        transition: "auth.login",
        metadata: {
          token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.dummyPayload",
          accessToken: "jwt-access-token-123",
          refreshToken: "jwt-refresh-token-456",
          authorization: "Bearer secret-bearer-token",
          password: "myUltraSecretPassword123!",
          passwordHash: "$argon2id$v=19$m=65536,t=3,p=4$dummyhash",
        },
      };

      const sanitized = sanitizeTransitionPayload(raw);
      const json = JSON.stringify(sanitized);

      expect(json).not.toContain("myUltraSecretPassword123!");
      expect(json).not.toContain("$argon2id");
      expect(json).not.toContain("jwt-access-token-123");
      expect(json).not.toContain("jwt-refresh-token-456");
      expect(json).not.toContain("secret-bearer-token");
      expect(json).not.toContain("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9");
    });

    it("strictly redacts exact private coordinates", () => {
      const raw: TransitionContext = {
        transition: "availability.create",
        metadata: {
          lat: 36.7525,
          lng: 3.042,
          originLat: 36.7538,
          originLng: 3.0588,
          origin: { lat: 36.7525, lng: 3.042 },
        },
      };

      const sanitized = sanitizeTransitionPayload(raw);
      const json = JSON.stringify(sanitized);

      // Exact floating point coordinates must not leak into log payload
      expect(json).not.toContain("36.7525");
      expect(json).not.toContain("3.042");
      expect(json).not.toContain("36.7538");
      expect(json).not.toContain("3.0588");
    });

    it("strictly redacts or truncates full dispute notes", () => {
      const fullDisputeNote =
        "The opposing team was violent, referee was biased, captain cursed at player X and pitch owner did not provide match ball for 45 minutes.";

      const raw: TransitionContext = {
        transition: "dispute.create",
        metadata: {
          reason: fullDisputeNote,
          notes: fullDisputeNote,
          resolutionNotes: "Dispute accepted and score amended to 2-1.",
        },
      };

      const sanitized = sanitizeTransitionPayload(raw);
      const json = JSON.stringify(sanitized);

      // Full dispute text must not be emitted to log stream
      expect(json).not.toContain(fullDisputeNote);
      expect(json).not.toContain("captain cursed at player X");
    });

    it("emits structured transition via logLifecycleTransition without error", () => {
      expect(() => {
        logLifecycleTransition({
          actorId: "usr-cap",
          teamId: "team-1",
          transition: "challenge.accept",
          previousState: "PENDING",
          nextState: "ACCEPTED",
        });
      }).not.toThrow();
    });
  });

  describe("Lifecycle Metrics Counters and Timers", () => {
    it("tracks challenge conversion counter and timer", () => {
      expect(metrics.getCounter("challenge_conversion")).toBe(0);

      metrics.incrementCounter("challenge_conversion");
      metrics.incrementCounter("challenge_conversion");
      expect(metrics.getCounter("challenge_conversion")).toBe(2);

      metrics.recordTimer("challenge_conversion", 1500);
      const timerData = metrics.getTimer("challenge_conversion");
      expect(timerData.count).toBe(1);
      expect(timerData.avgMs).toBe(1500);
    });

    it("tracks booking conflict and booking confirmation counters", () => {
      expect(metrics.getCounter("booking_conflict")).toBe(0);
      expect(metrics.getCounter("booking_confirmation")).toBe(0);

      metrics.incrementCounter("booking_conflict");
      metrics.incrementCounter("booking_confirmation");
      metrics.incrementCounter("booking_confirmation");

      expect(metrics.getCounter("booking_conflict")).toBe(1);
      expect(metrics.getCounter("booking_confirmation")).toBe(2);
    });

    it("tracks no-show counter", () => {
      expect(metrics.getCounter("no_show")).toBe(0);
      metrics.incrementCounter("no_show");
      expect(metrics.getCounter("no_show")).toBe(1);
    });

    it("tracks result verification method by verification type tag", () => {
      metrics.incrementCounter("result_verification_method", { method: "UNANIMOUS" });
      metrics.incrementCounter("result_verification_method", { method: "UNANIMOUS" });
      metrics.incrementCounter("result_verification_method", { method: "MAJORITY" });
      metrics.incrementCounter("result_verification_method", { method: "ADMIN_RESOLVED" });

      expect(metrics.getCounter("result_verification_method", { method: "UNANIMOUS" })).toBe(2);
      expect(metrics.getCounter("result_verification_method", { method: "MAJORITY" })).toBe(1);
      expect(metrics.getCounter("result_verification_method", { method: "ADMIN_RESOLVED" })).toBe(1);
      expect(metrics.getCounter("result_verification_method", { method: "CAPTAINS_AGREED" })).toBe(0);
    });

    it("tracks disputes by dispute type label", () => {
      metrics.incrementCounter("disputes", { type: "booking_outcome" });
      metrics.incrementCounter("disputes", { type: "match_result" });

      expect(metrics.getCounter("disputes", { type: "booking_outcome" })).toBe(1);
      expect(metrics.getCounter("disputes", { type: "match_result" })).toBe(1);
    });

    it("tracks worker failures counter", () => {
      expect(metrics.getCounter("worker_failures")).toBe(0);
      metrics.incrementCounter("worker_failures", { jobName: "result-deadline" });
      expect(metrics.getCounter("worker_failures", { jobName: "result-deadline" })).toBe(1);
    });

    it("tracks rating application failures counter", () => {
      expect(metrics.getCounter("rating_application_failures")).toBe(0);
      metrics.incrementCounter("rating_application_failures");
      expect(metrics.getCounter("rating_application_failures")).toBe(1);
    });

    it("measures block execution duration using startTimer", () => {
      const stopTimer = metrics.startTimer("booking_confirmation");
      const elapsed = stopTimer();

      expect(elapsed).toBeGreaterThanOrEqual(0);
      const timer = metrics.getTimer("booking_confirmation");
      expect(timer.count).toBe(1);
      expect(timer.minMs).toBeGreaterThanOrEqual(0);
    });

    it("exports full snapshot of all registered metrics", () => {
      metrics.incrementCounter("booking_conflict");
      metrics.recordTimer("challenge_conversion", 450);

      const snap = metrics.snapshot();
      expect(snap.counters["booking_conflict"]).toBe(1);
      expect(snap.timers["challenge_conversion"]?.count).toBe(1);
    });
  });

  describe("Lifecycle Worker Heartbeat in Redis", () => {
    it("writes worker heartbeat to Redis with key and TTL", async () => {
      const setSpy = vi.spyOn(redis, "set").mockResolvedValue("OK" as any);

      await recordWorkerHeartbeat("worker-node-1", 60);

      expect(setSpy).toHaveBeenCalledWith(
        WORKER_HEARTBEAT_KEY,
        expect.stringContaining("worker-node-1"),
        "EX",
        60,
      );
    });

    it("returns ok status when valid heartbeat is present in Redis", async () => {
      const now = new Date();
      vi.spyOn(redis, "get").mockResolvedValue(
        JSON.stringify({
          workerId: "worker-node-1",
          timestamp: now.toISOString(),
          status: "ok",
        }),
      );

      const heartbeat = await getWorkerHeartbeat(now);
      expect(heartbeat.status).toBe("ok");
      expect(heartbeat.workerId).toBe("worker-node-1");
      expect(heartbeat.lastHeartbeat).toBe(now.toISOString());
    });

    it("returns missing status when key does not exist in Redis", async () => {
      vi.spyOn(redis, "get").mockResolvedValue(null);

      const heartbeat = await getWorkerHeartbeat();
      expect(heartbeat.status).toBe("missing");
      expect(heartbeat.lastHeartbeat).toBeNull();
    });

    it("handles Redis connection failure gracefully and returns missing status", async () => {
      vi.spyOn(redis, "get").mockRejectedValue(new Error("Redis connection timed out"));

      const heartbeat = await getWorkerHeartbeat();
      expect(heartbeat.status).toBe("missing");
      expect(heartbeat.lastHeartbeat).toBeNull();
    });
  });
});
