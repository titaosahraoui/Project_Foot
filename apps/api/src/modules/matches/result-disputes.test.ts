/**
 * Unit tests for Match Result Disputes and Booking-Outcome Gate (Milestone 11 - Task 05).
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "../../middleware/error-handler";
import * as bookingsService from "../bookings/bookings.service";
import * as ratingsService from "../ratings/ratings.service";
import * as usersService from "../users/users.service";
import * as repo from "./matches.repository";
import * as service from "./matches.service";

vi.mock("../ratings/ratings.service", () => ({
  applyVerifiedResult: vi.fn().mockResolvedValue([]),
}));
vi.mock("../../lib/transaction", () => ({
  withTransaction: vi.fn((cb) => cb({})),
}));

describe("result disputes and booking-outcome gate (unit - M11-T05)", () => {
  const matchId = "match-111";
  const homeCaptainId = "user-home-cap";
  const awayCaptainId = "user-away-cap";
  const pitchOwnerId = "user-pitch-owner";
  const outsiderId = "user-outsider";

  const defaultWindowOpensAt = new Date("2026-11-20T20:00:00.000Z");
  const defaultWindowClosesAt = new Date("2026-11-21T20:00:00.000Z");
  /** A moment inside the default consensus window, so tests don't depend on the real clock. */
  const insideWindow = new Date("2026-11-21T10:00:00.000Z");

  function buildMockMatch(overrides: Partial<repo.MatchWithConsensus> = {}): repo.MatchWithConsensus {
    return {
      id: matchId,
      bookingId: "booking-111",
      homeTeamId: "team-home",
      awayTeamId: "team-away",
      homeCaptainId,
      awayCaptainId,
      pitchOwnerId,
      startAt: new Date("2026-11-20T18:00:00.000Z"),
      endAt: new Date("2026-11-20T19:30:00.000Z"),
      format: "FIVE_A_SIDE",
      status: "CONSENSUS_PENDING",
      createdAt: new Date("2026-11-20T12:00:00.000Z"),
      updatedAt: new Date("2026-11-20T20:00:00.000Z"),
      scoreRequestedAt: null,
      booking: {} as any,
      participants: [],
      resultSubmissions: [
        {
          id: "sub-1",
          matchId,
          submitterUserId: homeCaptainId,
          role: "HOME_CAPTAIN",
          homeScore: 2,
          awayScore: 1,
          homeShootout: null,
          awayShootout: null,
          submittedAt: new Date("2026-11-20T19:35:00.000Z"),
        },
        {
          id: "sub-2",
          matchId,
          submitterUserId: pitchOwnerId,
          role: "PITCH_OWNER",
          homeScore: 2,
          awayScore: 1,
          homeShootout: null,
          awayShootout: null,
          submittedAt: new Date("2026-11-20T19:40:00.000Z"),
        },
        {
          id: "sub-3",
          matchId,
          submitterUserId: awayCaptainId,
          role: "AWAY_CAPTAIN",
          homeScore: 0,
          awayScore: 0,
          homeShootout: null,
          awayShootout: null,
          submittedAt: new Date("2026-11-20T19:45:00.000Z"),
        },
      ],
      result: null,
      resultDisputes: [],
      consensusWindow: {
        id: "win-1",
        matchId,
        proposedHomeScore: 2,
        proposedAwayScore: 1,
        dissentingRole: "AWAY_CAPTAIN",
        opensAt: defaultWindowOpensAt,
        closesAt: defaultWindowClosesAt,
        status: "OPEN",
        createdAt: defaultWindowOpensAt,
        updatedAt: defaultWindowOpensAt,
      },
      ...overrides,
    };
  }

  beforeEach(() => {
    vi.restoreAllMocks();
    // Neither Team has a Lineup, submitted or saved.
    vi.spyOn(repo, "lockMatch").mockResolvedValue();
    vi.spyOn(repo, "findMatchById").mockResolvedValue(null);
    vi.spyOn(repo, "findCurrentLineupsByMatchId").mockResolvedValue([]);
    vi.spyOn(usersService, "getDeletedUserIds").mockResolvedValue(new Set());
  });

  describe("POST /disputes (disputeMatchResult)", () => {
    it("throws 404 when match is not found", async () => {
      vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue(null);

      await expect(
        service.disputeMatchResult(awayCaptainId, "non-existent", { reason: "test reason" }),
      ).rejects.toMatchObject({
        status: 404,
        code: "NOT_FOUND",
      });
    });

    it("throws 403 when actor is an outsider", async () => {
      const match = buildMockMatch();
      vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue(match);

      await expect(
        service.disputeMatchResult(outsiderId, matchId, { reason: "test reason" }),
      ).rejects.toMatchObject({
        status: 403,
        code: "FORBIDDEN",
      });
    });

    it("throws 403 when actor is non-dissenting role (e.g. agreeing home captain)", async () => {
      const match = buildMockMatch();
      vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue(match);

      await expect(
        service.disputeMatchResult(homeCaptainId, matchId, { reason: "I dissent anyway" }, insideWindow),
      ).rejects.toMatchObject({
        status: 403,
        code: "FORBIDDEN",
      });
    });

    it("throws 403 when actor is non-dissenting role (e.g. agreeing pitch owner)", async () => {
      const match = buildMockMatch();
      vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue(match);

      await expect(
        service.disputeMatchResult(pitchOwnerId, matchId, { reason: "I dissent anyway" }, insideWindow),
      ).rejects.toMatchObject({
        status: 403,
        code: "FORBIDDEN",
      });
    });

    it("throws 409 when no open consensus window exists", async () => {
      const match = buildMockMatch({ consensusWindow: null });
      vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue(match);

      await expect(
        service.disputeMatchResult(awayCaptainId, matchId, { reason: "no window" }),
      ).rejects.toMatchObject({
        status: 409,
        code: "STATE_CONFLICT",
      });
    });

    it("throws 409 when consensus window is already closed/disputed", async () => {
      const match = buildMockMatch({
        consensusWindow: {
          id: "win-1",
          matchId,
          proposedHomeScore: 2,
          proposedAwayScore: 1,
          dissentingRole: "AWAY_CAPTAIN",
          opensAt: defaultWindowOpensAt,
          closesAt: defaultWindowClosesAt,
          status: "DISPUTED",
          createdAt: defaultWindowOpensAt,
          updatedAt: defaultWindowOpensAt,
        },
      });
      vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue(match);

      await expect(
        service.disputeMatchResult(awayCaptainId, matchId, { reason: "already disputed" }),
      ).rejects.toMatchObject({
        status: 409,
        code: "STATE_CONFLICT",
      });
    });

    it("throws 409 when dispute deadline (closesAt) has passed", async () => {
      const match = buildMockMatch();
      vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue(match);

      const pastDeadline = new Date(defaultWindowClosesAt.getTime() + 1000);
      await expect(
        service.disputeMatchResult(awayCaptainId, matchId, { reason: "late dispute" }, pastDeadline),
      ).rejects.toMatchObject({
        status: 409,
        code: "STATE_CONFLICT",
      });
    });

    it("successfully creates dispute and moves window + match to DISPUTED", async () => {
      const match = buildMockMatch();
      vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue(match);
      vi.spyOn(repo, "createMatchResultDispute").mockResolvedValue({
        id: "dispute-123",
        matchId,
        openedById: awayCaptainId,
        reason: "Valid dispute reason",
        status: "OPEN",
        resolutionNotes: null,
        resolvedAt: null,
        resolvedById: null,
        resolvedHomeScore: null,
        resolvedAwayScore: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      vi.spyOn(repo, "updateMatchConsensusWindow").mockResolvedValue({} as any);
      vi.spyOn(repo, "updateMatchStatus").mockResolvedValue({} as any);

      const duringWindow = new Date(defaultWindowOpensAt.getTime() + 10000);
      const res = await service.disputeMatchResult(
        awayCaptainId,
        matchId,
        { reason: "Valid dispute reason" },
        duringWindow,
      );

      expect(res.id).toBe("dispute-123");
      expect(res.status).toBe("OPEN");
      expect(res.openedById).toBe(awayCaptainId);
      expect(repo.createMatchResultDispute).toHaveBeenCalledWith(
        expect.objectContaining({
          matchId,
          openedById: awayCaptainId,
          reason: "Valid dispute reason",
          status: "OPEN",
        }),
        expect.anything(),
      );
      expect(repo.updateMatchConsensusWindow).toHaveBeenCalledWith(
        matchId,
        { status: "DISPUTED" },
        expect.anything(),
      );
      expect(repo.updateMatchStatus).toHaveBeenCalledWith(
        matchId,
        "DISPUTED",
        expect.anything(),
      );
    });

    it("is idempotent when retried with identical reason by the same dissenting actor", async () => {
      const existingDispute: repo.MatchWithConsensus["resultDisputes"][number] = {
        id: "dispute-existing",
        matchId,
        openedById: awayCaptainId,
        reason: "Exact same reason",
        status: "OPEN",
        resolutionNotes: null,
        resolvedAt: null,
        resolvedById: null,
        resolvedHomeScore: null,
        resolvedAwayScore: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const match = buildMockMatch({
        resultDisputes: [existingDispute],
      });
      vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue(match);
      vi.spyOn(repo, "createMatchResultDispute");

      const res = await service.disputeMatchResult(
        awayCaptainId,
        matchId,
        { reason: "Exact same reason" },
        new Date(defaultWindowOpensAt.getTime() + 1000),
      );

      expect(res.id).toBe("dispute-existing");
      expect(repo.createMatchResultDispute).not.toHaveBeenCalled();
    });
  });

  describe("Booking-outcome gate in finalizeConsensusWindows", () => {
    it("creates an outcome-conflict dispute when gate returns OUTCOME_CONFLICT (e.g. NO_SHOW)", async () => {
      const match = buildMockMatch();
      vi.spyOn(repo, "findDueConsensusWindows").mockResolvedValue([
        {
          id: "win-1",
          matchId,
          proposedHomeScore: 2,
          proposedAwayScore: 1,
          dissentingRole: "AWAY_CAPTAIN",
          opensAt: defaultWindowOpensAt,
          closesAt: defaultWindowClosesAt,
          status: "OPEN",
          createdAt: defaultWindowOpensAt,
          updatedAt: defaultWindowOpensAt,
          match,
        } as any,
      ]);
      vi.spyOn(repo, "findMatchConsensusWindow").mockResolvedValue(match.consensusWindow!);
      vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue(match);
      vi.spyOn(repo, "findOpenMatchResultDispute").mockResolvedValue(null);
      vi.spyOn(repo, "createMatchResultDispute").mockResolvedValue({ id: "disp-conflict" } as any);
      vi.spyOn(repo, "updateMatchConsensusWindow").mockResolvedValue({} as any);
      vi.spyOn(repo, "updateMatchStatus").mockResolvedValue({} as any);
      vi.spyOn(repo, "createMatchResult");

      vi.spyOn(bookingsService, "assertBookingOutcomesPermitVerification").mockResolvedValue({
        permitted: false,
        status: "OUTCOME_CONFLICT",
        reason: "Booking outcome indicates NO_SHOW",
      });

      const now = new Date(defaultWindowClosesAt.getTime() + 1000);
      const res = await service.finalizeConsensusWindows(now);

      expect(res.finalizedCount).toBe(0);
      expect(repo.createMatchResult).not.toHaveBeenCalled();
      expect(repo.createMatchResultDispute).toHaveBeenCalledWith(
        expect.objectContaining({
          matchId,
          openedById: null,
          reason: "Booking outcome indicates NO_SHOW",
          status: "OPEN",
        }),
        expect.anything(),
      );
      expect(repo.updateMatchConsensusWindow).toHaveBeenCalledWith(
        matchId,
        { status: "DISPUTED" },
        expect.anything(),
      );
      expect(repo.updateMatchStatus).toHaveBeenCalledWith(
        matchId,
        "DISPUTED",
        expect.anything(),
      );
    });

    it("delays verification without creating dispute when gate returns PENDING_OUTCOMES", async () => {
      const match = buildMockMatch();
      vi.spyOn(repo, "findDueConsensusWindows").mockResolvedValue([
        {
          id: "win-1",
          matchId,
          proposedHomeScore: 2,
          proposedAwayScore: 1,
          dissentingRole: "AWAY_CAPTAIN",
          opensAt: defaultWindowOpensAt,
          closesAt: defaultWindowClosesAt,
          status: "OPEN",
          createdAt: defaultWindowOpensAt,
          updatedAt: defaultWindowOpensAt,
          match,
        } as any,
      ]);
      vi.spyOn(repo, "findMatchConsensusWindow").mockResolvedValue(match.consensusWindow!);
      vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue(match);
      vi.spyOn(repo, "createMatchResultDispute");
      vi.spyOn(repo, "createMatchResult");

      vi.spyOn(bookingsService, "assertBookingOutcomesPermitVerification").mockResolvedValue({
        permitted: false,
        status: "PENDING_OUTCOMES",
        reason: "Booking outcome report has not been submitted yet",
      });

      const now = new Date(defaultWindowClosesAt.getTime() + 1000);
      const res = await service.finalizeConsensusWindows(now);

      expect(res.finalizedCount).toBe(0);
      expect(repo.createMatchResult).not.toHaveBeenCalled();
      expect(repo.createMatchResultDispute).not.toHaveBeenCalled();
    });

    it("verifies MAJORITY when gate returns PERMITTED", async () => {
      const match = buildMockMatch();
      vi.spyOn(repo, "findDueConsensusWindows").mockResolvedValue([
        {
          id: "win-1",
          matchId,
          proposedHomeScore: 2,
          proposedAwayScore: 1,
          dissentingRole: "AWAY_CAPTAIN",
          opensAt: defaultWindowOpensAt,
          closesAt: defaultWindowClosesAt,
          status: "OPEN",
          createdAt: defaultWindowOpensAt,
          updatedAt: defaultWindowOpensAt,
          match,
        } as any,
      ]);
      vi.spyOn(repo, "findMatchConsensusWindow").mockResolvedValue(match.consensusWindow!);
      vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue(match);
      vi.spyOn(repo, "createMatchResult").mockResolvedValue({ id: "res-maj" } as any);
      vi.spyOn(repo, "updateMatchConsensusWindow").mockResolvedValue({} as any);
      vi.spyOn(repo, "updateMatchStatus").mockResolvedValue({} as any);

      vi.spyOn(bookingsService, "assertBookingOutcomesPermitVerification").mockResolvedValue({
        permitted: true,
        status: "PERMITTED",
      });

      const now = new Date(defaultWindowClosesAt.getTime() + 1000);
      const res = await service.finalizeConsensusWindows(now);

      expect(res.finalizedCount).toBe(1);
      expect(repo.createMatchResult).toHaveBeenCalledWith(
        expect.objectContaining({
          matchId,
          homeScore: 2,
          awayScore: 1,
          verificationMethod: "MAJORITY",
        }),
        expect.anything(),
      );
      expect(repo.updateMatchConsensusWindow).toHaveBeenCalledWith(
        matchId,
        { status: "VERIFIED" },
        expect.anything(),
      );
      expect(repo.updateMatchStatus).toHaveBeenCalledWith(
        matchId,
        "VERIFIED",
        expect.anything(),
      );
    });
  });

  describe("Admin match result dispute resolution (M11-T06)", () => {
    const disputeId = "dispute-admin-1";
    const resolverId = "admin-user-1";
    const now = new Date("2026-11-22T10:00:00.000Z");

    function buildMockDisputeWithRelations(
      overrides: Partial<repo.MatchResultDisputeWithRelations> = {},
    ): repo.MatchResultDisputeWithRelations {
      return {
        id: disputeId,
        matchId,
        openedById: homeCaptainId,
        reason: "Original dispute reason: score was 3-2",
        status: "OPEN",
        resolutionNotes: null,
        resolvedAt: null,
        resolvedById: null,
        resolvedHomeScore: null,
        resolvedAwayScore: null,
        createdAt: new Date("2026-11-20T21:00:00.000Z"),
        updatedAt: new Date("2026-11-20T21:00:00.000Z"),
        openedBy: { id: homeCaptainId, displayName: "Home Cap", email: "home@example.com" },
        resolvedBy: null,
        match: {
          id: matchId,
          bookingId: "booking-111",
          homeTeamId: "team-home",
          awayTeamId: "team-away",
          pitchOwnerId,
          homeCaptainId,
          awayCaptainId,
          startAt: new Date("2026-11-20T18:00:00.000Z"),
          endAt: new Date("2026-11-20T19:30:00.000Z"),
          format: "FIVE_A_SIDE",
          status: "DISPUTED",
          createdAt: new Date("2026-11-20T12:00:00.000Z"),
          updatedAt: new Date("2026-11-20T21:00:00.000Z"),
          homeTeam: { id: "team-home", name: "Home FC", logoUrl: null },
          awayTeam: { id: "team-away", name: "Away FC", logoUrl: null },
          homeCaptain: { id: homeCaptainId, displayName: "Home Cap", email: "home@example.com" },
          awayCaptain: { id: awayCaptainId, displayName: "Away Cap", email: "away@example.com" },
          pitchOwner: { id: pitchOwnerId, displayName: "Pitch Owner", email: "owner@example.com" },
          booking: {
            id: "booking-111",
            pitchId: "pitch-1",
            pitch: { id: "pitch-1", name: "Pitch 1", address: "123 Rd", city: "Algiers" },
            startAt: new Date("2026-11-20T18:00:00.000Z"),
            endAt: new Date("2026-11-20T19:30:00.000Z"),
          },
          resultSubmissions: [],
          result: null,
          consensusWindow: null,
        } as any,
        ...overrides,
      };
    }

    it("throws 404 when dispute is not found", async () => {
      vi.spyOn(repo, "findMatchResultDisputeById").mockResolvedValue(null);

      await expect(
        service.resolveMatchResultDispute(resolverId, "non-existent", {
          homeScore: 3,
          awayScore: 2,
          reason: "Resolution notes",
        }),
      ).rejects.toThrow(HttpError);
    });

    it("returns existing dispute on identical resolution (idempotent retry)", async () => {
      const resolvedDispute = buildMockDisputeWithRelations({
        status: "RESOLVED",
        resolvedHomeScore: 3,
        resolvedAwayScore: 2,
        resolutionNotes: "Admin verified score",
        resolvedAt: now,
        resolvedById: resolverId,
      });
      vi.spyOn(repo, "findMatchResultDisputeById").mockResolvedValue(resolvedDispute);

      const result = await service.resolveMatchResultDispute(
        resolverId,
        disputeId,
        {
          homeScore: 3,
          awayScore: 2,
          reason: "Admin verified score",
        },
        now,
      );

      expect(result.status).toBe("RESOLVED");
      expect(result.resolvedHomeScore).toBe(3);
      expect(result.resolvedAwayScore).toBe(2);
      expect(result.resolutionNotes).toBe("Admin verified score");
    });

    it("throws 409 STATE_CONFLICT on changed second resolution", async () => {
      const resolvedDispute = buildMockDisputeWithRelations({
        status: "RESOLVED",
        resolvedHomeScore: 3,
        resolvedAwayScore: 2,
        resolutionNotes: "Admin verified score",
        resolvedAt: now,
        resolvedById: resolverId,
      });
      vi.spyOn(repo, "findMatchResultDisputeById").mockResolvedValue(resolvedDispute);

      await expect(
        service.resolveMatchResultDispute(
          resolverId,
          disputeId,
          {
            homeScore: 4, // Changed score
            awayScore: 2,
            reason: "Admin verified score",
          },
          now,
        ),
      ).rejects.toThrow(new HttpError(409, "Dispute has already been resolved with different score or reason", "STATE_CONFLICT"));
    });

    it("throws 409 STATE_CONFLICT when booking-outcome gate does not permit verification", async () => {
      const openDispute = buildMockDisputeWithRelations();
      vi.spyOn(repo, "findMatchResultDisputeById").mockResolvedValue(openDispute);
      vi.spyOn(bookingsService, "assertBookingOutcomesPermitVerification").mockResolvedValue({
        permitted: false,
        status: "OUTCOME_CONFLICT",
        reason: "Booking outcome indicates NO_SHOW",
      });

      await expect(
        service.resolveMatchResultDispute(
          resolverId,
          disputeId,
          {
            homeScore: 3,
            awayScore: 2,
            reason: "Attempting resolution with conflicting outcome",
          },
          now,
        ),
      ).rejects.toThrow(new HttpError(409, "Booking outcome indicates NO_SHOW", "STATE_CONFLICT"));
    });

    it("resolves dispute, creates ADMIN_RESOLVED MatchResult, and sets match VERIFIED when gate permits", async () => {
      const openDispute = buildMockDisputeWithRelations();
      const resolvedDispute = buildMockDisputeWithRelations({
        status: "RESOLVED",
        resolvedHomeScore: 3,
        resolvedAwayScore: 2,
        resolutionNotes: "Footage review confirms 3-2",
        resolvedAt: now,
        resolvedById: resolverId,
      });

      vi.spyOn(repo, "findMatchResultDisputeById").mockResolvedValue(openDispute);
      vi.spyOn(bookingsService, "assertBookingOutcomesPermitVerification").mockResolvedValue({
        permitted: true,
        status: "PERMITTED",
      });
      vi.spyOn(repo, "updateMatchResultDisputeResolution").mockResolvedValue(resolvedDispute);
      vi.spyOn(repo, "createMatchResult").mockResolvedValue({ id: "res-admin" } as any);
      vi.spyOn(repo, "updateMatchStatus").mockResolvedValue({} as any);

      const result = await service.resolveMatchResultDispute(
        resolverId,
        disputeId,
        {
          homeScore: 3,
          awayScore: 2,
          reason: "Footage review confirms 3-2",
        },
        now,
      );

      expect(result.status).toBe("RESOLVED");
      expect(result.resolvedHomeScore).toBe(3);
      expect(result.resolvedAwayScore).toBe(2);
      expect(result.resolvedById).toBe(resolverId);
      expect(result.reason).toBe(openDispute.reason); // Preserves original reason!

      expect(repo.updateMatchResultDisputeResolution).toHaveBeenCalledWith(
        {
          disputeId,
          resolverId,
          homeScore: 3,
          awayScore: 2,
          reason: "Footage review confirms 3-2",
          resolvedAt: now,
        },
        expect.anything(),
      );
      expect(repo.createMatchResult).toHaveBeenCalledWith(
        {
          matchId,
          homeScore: 3,
          awayScore: 2,
          verificationMethod: "ADMIN_RESOLVED",
          verifiedAt: now,
          verifiedById: resolverId,
        },
        expect.anything(),
      );
      expect(repo.updateMatchStatus).toHaveBeenCalledWith(
        matchId,
        "VERIFIED",
        expect.anything(),
      );
    });

    it("lists match result disputes and formats detailed DTOs", async () => {
      const dispute1 = buildMockDisputeWithRelations({ id: "disp-1" });
      const dispute2 = buildMockDisputeWithRelations({ id: "disp-2", status: "RESOLVED" });
      vi.spyOn(repo, "findMatchResultDisputes").mockResolvedValue([dispute1, dispute2]);

      const list = await service.listMatchResultDisputes({ status: "OPEN" });
      expect(repo.findMatchResultDisputes).toHaveBeenCalledWith({ status: "OPEN" });
      expect(list.length).toBe(2);
      expect(list[0]?.id).toBe("disp-1");
      expect(list[1]?.id).toBe("disp-2");
    });
  });
});
