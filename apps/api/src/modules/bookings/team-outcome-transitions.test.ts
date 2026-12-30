import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "../../middleware/error-handler";
import * as repo from "./bookings.repository";
import {
  acceptTeamOutcome,
  disputeTeamOutcome,
  finalizeDueTeamOutcomes,
} from "./bookings.service";

vi.mock("./bookings.repository");
vi.mock("../tournaments/entries/entries.repository", () => ({ countLateWithdrawals: async () => 0 }));
vi.mock("../../lib/transaction", () => ({
  withTransaction: vi.fn((cb) => cb({})),
}));

describe("team outcome transitions (unit - M10-T04)", () => {
  const captainId = randomUUID();
  const opponentCaptainId = randomUUID();
  const otherUserId = randomUUID();

  const teamId = randomUUID();
  const opponentTeamId = randomUUID();
  const bookingId = randomUUID();
  const reportId = randomUUID();
  const outcomeId = randomUUID();

  const baseTime = new Date("2026-11-28T10:00:00.000Z");
  const responseDeadline = new Date("2026-11-29T10:00:00.000Z");

  function buildMockOutcome(overrides: Partial<any> = {}) {
    return {
      id: outcomeId,
      reportId,
      bookingId,
      teamId,
      type: "COMPLETED" as const,
      state: "PENDING_RESPONSE" as const,
      responseDeadline,
      finalizedAt: null,
      createdAt: baseTime,
      updatedAt: baseTime,
      dispute: null,
      booking: {
        id: bookingId,
        challengerTeamId: teamId,
        opponentTeamId,
        organizerUserId: captainId,
        status: "CONFIRMED",
        match: {
          id: randomUUID(),
          bookingId,
          homeTeamId: teamId,
          awayTeamId: opponentTeamId,
          homeCaptainId: captainId,
          awayCaptainId: opponentCaptainId,
          participants: [
            { teamId, captainId, role: "HOME" },
            { teamId: opponentTeamId, captainId: opponentCaptainId, role: "AWAY" },
          ],
        },
        challengerTeam: {
          members: [{ userId: captainId, role: "CAPTAIN", status: "ACTIVE" }],
        },
        opponentTeam: {
          members: [{ userId: opponentCaptainId, role: "CAPTAIN", status: "ACTIVE" }],
        },
      },
      ...overrides,
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("acceptTeamOutcome", () => {
    it("atomically transitions PENDING_RESPONSE to ACCEPTED and recomputes reliability", async () => {
      const outcome = buildMockOutcome();
      vi.spyOn(repo, "findTeamOutcomeById").mockResolvedValue(outcome as any);
      vi.spyOn(repo, "updateTeamOutcome").mockResolvedValue({
        ...outcome,
        state: "ACCEPTED",
        finalizedAt: baseTime,
      } as any);
      vi.spyOn(repo, "findTeamOutcomesByTeamId").mockResolvedValue([
        {
          id: outcome.id,
          teamId,
          type: "COMPLETED",
          state: "ACCEPTED",
          dispute: null,
        } as any,
      ]);
      vi.spyOn(repo, "upsertTeamReliability").mockResolvedValue({} as any);

      const result = await acceptTeamOutcome(captainId, outcomeId, baseTime);

      expect(result.state).toBe("ACCEPTED");
      expect(result.finalizedAt).toBe(baseTime.toISOString());
      expect(repo.updateTeamOutcome).toHaveBeenCalledWith(
        outcomeId,
        expect.objectContaining({
          state: "ACCEPTED",
          finalizedAt: baseTime,
        }),
        expect.anything(),
      );
      expect(repo.upsertTeamReliability).toHaveBeenCalledWith(
        expect.objectContaining({
          teamId,
          completed: 1,
          resolvedCount: 1,
          earnedQuarterPoints: 4,
        }),
        expect.anything(),
      );
    });

    it("idempotently returns existing outcome when already ACCEPTED by same captain", async () => {
      const outcome = buildMockOutcome({
        state: "ACCEPTED",
        finalizedAt: baseTime,
      });
      vi.spyOn(repo, "findTeamOutcomeById").mockResolvedValue(outcome as any);

      const result = await acceptTeamOutcome(captainId, outcomeId, baseTime);

      expect(result.state).toBe("ACCEPTED");
      expect(repo.updateTeamOutcome).not.toHaveBeenCalled();
      expect(repo.upsertTeamReliability).not.toHaveBeenCalled();
    });

    it("throws 409 STATE_CONFLICT when outcome is already DISPUTED", async () => {
      const outcome = buildMockOutcome({
        state: "DISPUTED",
        dispute: {
          id: randomUUID(),
          teamOutcomeId: outcomeId,
          captainId,
          reason: "Did not occur",
          status: "OPEN",
          createdAt: baseTime,
        },
      });
      vi.spyOn(repo, "findTeamOutcomeById").mockResolvedValue(outcome as any);

      await expect(
        acceptTeamOutcome(captainId, outcomeId, baseTime),
      ).rejects.toThrow(HttpError);

      await expect(
        acceptTeamOutcome(captainId, outcomeId, baseTime),
      ).rejects.toMatchObject({
        status: 409,
        code: "STATE_CONFLICT",
      });
    });

    it("throws 409 STATE_CONFLICT when responseDeadline has expired", async () => {
      const outcome = buildMockOutcome();
      vi.spyOn(repo, "findTeamOutcomeById").mockResolvedValue(outcome as any);

      const expiredTime = new Date(responseDeadline.getTime() + 1000);

      await expect(
        acceptTeamOutcome(captainId, outcomeId, expiredTime),
      ).rejects.toMatchObject({
        status: 409,
        code: "STATE_CONFLICT",
      });
    });

    it("throws 403 FORBIDDEN when called by someone other than the designated match captain", async () => {
      const outcome = buildMockOutcome();
      vi.spyOn(repo, "findTeamOutcomeById").mockResolvedValue(outcome as any);

      await expect(
        acceptTeamOutcome(otherUserId, outcomeId, baseTime),
      ).rejects.toMatchObject({
        status: 403,
        code: "FORBIDDEN",
      });
    });

    it("throws 404 NOT_FOUND when outcome does not exist", async () => {
      vi.spyOn(repo, "findTeamOutcomeById").mockResolvedValue(null);

      await expect(
        acceptTeamOutcome(captainId, outcomeId, baseTime),
      ).rejects.toMatchObject({
        status: 404,
        code: "NOT_FOUND",
      });
    });
  });

  describe("disputeTeamOutcome", () => {
    it("transitions PENDING_RESPONSE to DISPUTED, creates dispute record, and does NOT change reliability", async () => {
      const outcome = buildMockOutcome();
      vi.spyOn(repo, "findTeamOutcomeById").mockResolvedValue(outcome as any);
      vi.spyOn(repo, "createOutcomeDispute").mockResolvedValue({
        ...outcome,
        state: "DISPUTED",
        dispute: {
          id: randomUUID(),
          teamOutcomeId: outcomeId,
          captainId,
          reason: "Opponent was 30 mins late",
          status: "OPEN",
          createdAt: baseTime,
          resolvedAt: null,
          resolvedById: null,
          resolutionNotes: null,
        },
      } as any);

      const result = await disputeTeamOutcome(
        captainId,
        outcomeId,
        "Opponent was 30 mins late",
        baseTime,
      );

      expect(result.state).toBe("DISPUTED");
      expect(result.dispute?.reason).toBe("Opponent was 30 mins late");
      expect(repo.createOutcomeDispute).toHaveBeenCalledWith(
        expect.objectContaining({
          teamOutcomeId: outcomeId,
          captainId,
          reason: "Opponent was 30 mins late",
          createdAt: baseTime,
        }),
        expect.anything(),
      );
      // Reliability MUST NOT be touched
      expect(repo.upsertTeamReliability).not.toHaveBeenCalled();
    });

    it("idempotently returns existing dispute when duplicate dispute has identical reason", async () => {
      const outcome = buildMockOutcome({
        state: "DISPUTED",
        dispute: {
          id: randomUUID(),
          teamOutcomeId: outcomeId,
          captainId,
          reason: "Opponent was 30 mins late",
          status: "OPEN",
          createdAt: baseTime,
        },
      });
      vi.spyOn(repo, "findTeamOutcomeById").mockResolvedValue(outcome as any);

      const result = await disputeTeamOutcome(
        captainId,
        outcomeId,
        "Opponent was 30 mins late",
        baseTime,
      );

      expect(result.state).toBe("DISPUTED");
      expect(repo.createOutcomeDispute).not.toHaveBeenCalled();
      expect(repo.upsertTeamReliability).not.toHaveBeenCalled();
    });

    it("throws 409 STATE_CONFLICT when retrying dispute with changed reason", async () => {
      const outcome = buildMockOutcome({
        state: "DISPUTED",
        dispute: {
          id: randomUUID(),
          teamOutcomeId: outcomeId,
          captainId,
          reason: "Initial reason",
          status: "OPEN",
          createdAt: baseTime,
        },
      });
      vi.spyOn(repo, "findTeamOutcomeById").mockResolvedValue(outcome as any);

      await expect(
        disputeTeamOutcome(captainId, outcomeId, "Different reason", baseTime),
      ).rejects.toMatchObject({
        status: 409,
        code: "STATE_CONFLICT",
      });
    });

    it("throws 409 STATE_CONFLICT when outcome is already ACCEPTED", async () => {
      const outcome = buildMockOutcome({
        state: "ACCEPTED",
        finalizedAt: baseTime,
      });
      vi.spyOn(repo, "findTeamOutcomeById").mockResolvedValue(outcome as any);

      await expect(
        disputeTeamOutcome(captainId, outcomeId, "Too late to dispute", baseTime),
      ).rejects.toMatchObject({
        status: 409,
        code: "STATE_CONFLICT",
      });
    });

    it("throws 409 STATE_CONFLICT when responseDeadline has expired", async () => {
      const outcome = buildMockOutcome();
      vi.spyOn(repo, "findTeamOutcomeById").mockResolvedValue(outcome as any);

      const expiredTime = new Date(responseDeadline.getTime() + 1000);

      await expect(
        disputeTeamOutcome(captainId, outcomeId, "Expired dispute", expiredTime),
      ).rejects.toMatchObject({
        status: 409,
        code: "STATE_CONFLICT",
      });
    });

    it("throws 403 FORBIDDEN when user is not the designated match captain", async () => {
      const outcome = buildMockOutcome();
      vi.spyOn(repo, "findTeamOutcomeById").mockResolvedValue(outcome as any);

      await expect(
        disputeTeamOutcome(otherUserId, outcomeId, "Some reason", baseTime),
      ).rejects.toMatchObject({
        status: 403,
        code: "FORBIDDEN",
      });
    });
  });

  describe("finalizeDueTeamOutcomes", () => {
    it("atomically finalizes due outcomes and recomputes TeamReliability for affected teams", async () => {
      const outcomeA = { id: "outcome-A", teamId: "team-A" };
      const outcomeB = { id: "outcome-B", teamId: "team-B" };

      vi.spyOn(repo, "findDuePendingTeamOutcomes").mockResolvedValue([
        outcomeA as any,
        outcomeB as any,
      ]);
      vi.spyOn(repo, "markTeamOutcomesAccepted").mockResolvedValue({ count: 1 } as any);
      vi.spyOn(repo, "findTeamOutcomesByTeamId").mockResolvedValue([
        {
          id: "resolved-1",
          teamId: "team-A",
          type: "COMPLETED",
          state: "ACCEPTED",
          dispute: null,
        } as any,
      ]);
      vi.spyOn(repo, "upsertTeamReliability").mockResolvedValue({} as any);

      const result = await finalizeDueTeamOutcomes(baseTime);

      expect(result.finalizedCount).toBe(2);
      expect(repo.markTeamOutcomesAccepted).toHaveBeenCalledWith(
        ["outcome-A"],
        baseTime,
        expect.anything(),
      );
      expect(repo.markTeamOutcomesAccepted).toHaveBeenCalledWith(
        ["outcome-B"],
        baseTime,
        expect.anything(),
      );
      expect(repo.markTeamOutcomesAccepted).toHaveBeenCalledTimes(2);
      expect(repo.upsertTeamReliability).toHaveBeenCalledTimes(2);
      expect(repo.upsertTeamReliability).toHaveBeenCalledWith(
        expect.objectContaining({ teamId: "team-A" }),
        expect.anything(),
      );
      expect(repo.upsertTeamReliability).toHaveBeenCalledWith(
        expect.objectContaining({ teamId: "team-B" }),
        expect.anything(),
      );
    });

    it("returns count 0 when no outcomes are due", async () => {
      vi.spyOn(repo, "findDuePendingTeamOutcomes").mockResolvedValue([]);

      const result = await finalizeDueTeamOutcomes(baseTime);

      expect(result.finalizedCount).toBe(0);
      expect(repo.markTeamOutcomesAccepted).not.toHaveBeenCalled();
      expect(repo.upsertTeamReliability).not.toHaveBeenCalled();
    });
  });
});
