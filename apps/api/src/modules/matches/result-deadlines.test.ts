/**
 * Unit & fixed-clock tests for Match Result Consensus Deadlines (Milestone 11 - Task 04).
 *
 * Requirements:
 * - MatchConsensusWindow with matchId unique, proposed scores, dissentingRole nullable,
 *   opensAt, closesAt, and status OPEN|DISPUTED|VERIFIED.
 * - processResultDeadlines(now, tx?)
 * - finalizeConsensusWindows(now, tx?)
 * - START_MAJORITY_PENDING creates one 24-hour window and match CONSENSUS_PENDING.
 * - No dispute before closesAt verifies MAJORITY.
 * - Matching captains with missing owner at the 48-hour deadline verifies CAPTAINS_AGREED
 *   without a majority window.
 * - All commands are retry-safe (idempotent).
 * - Tests cover:
 *   1. Exact deadline instants (48h boundary for submissions, 24h boundary for majority window).
 *   2. Delayed job replay (running past deadline, multiple times without side effects).
 *   3. Late third submission before close (matching score verifies unanimous; dissenting updates role).
 *   4. No duplicate result / window.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import * as bookingsService from "../bookings/bookings.service";
import * as ratingsService from "../ratings/ratings.service";
import * as repo from "./matches.repository";
import * as matchesService from "./matches.service";

vi.mock("./matches.repository");
vi.mock("../bookings/bookings.service");
vi.mock("../ratings/ratings.service", () => ({
  applyVerifiedResult: vi.fn().mockResolvedValue([]),
}));
vi.mock("../../lib/transaction", () => ({
  withTransaction: vi.fn((cb) => cb({})),
}));

describe("result consensus deadlines and majority windows (unit - M11-T04)", () => {
  const matchId = "match-m11-t04-1";
  const bookingId = "booking-m11-t04-1";
  const homeCaptainId = "user-home-cap";
  const awayCaptainId = "user-away-cap";
  const pitchOwnerId = "user-pitch-owner";

  // Match ends at T0
  const matchStart = new Date("2026-11-20T18:00:00.000Z");
  const matchEnd = new Date("2026-11-20T19:30:00.000Z");

  // 48-hour submission deadline is matchEnd + 48 hours
  const submissionDeadline = new Date(matchEnd.getTime() + 48 * 60 * 60 * 1000); // 2026-11-22T19:30:00.000Z
  const justBeforeDeadline = new Date(submissionDeadline.getTime() - 1);
  const exactlyAtDeadline = new Date(submissionDeadline.getTime());
  const wellAfterDeadline = new Date(submissionDeadline.getTime() + 5 * 60 * 60 * 1000);

  function buildMockMatch(overrides: Partial<any> = {}) {
    return {
      id: matchId,
      bookingId,
      booking: { tournamentMatchId: null },
      homeTeamId: "team-home",
      awayTeamId: "team-away",
      homeCaptainId,
      awayCaptainId,
      pitchOwnerId,
      startAt: matchStart,
      endAt: matchEnd,
      format: "FIVE_A_SIDE" as const,
      status: "AWAITING_RESULTS" as const,
      createdAt: matchStart,
      updatedAt: matchStart,
      participants: [],
      resultSubmissions: [],
      result: null,
      resultDisputes: [],
      consensusWindow: null,
      ...overrides,
    };
  }

  beforeEach(() => {
    vi.restoreAllMocks();
    // Neither Team has a Lineup
    vi.spyOn(repo, "findCurrentLineupsByMatchId").mockResolvedValue([]);
    // Default: booking gate permits verification
    vi.spyOn(bookingsService, "assertBookingOutcomesPermitVerification").mockResolvedValue({
      permitted: true,
      status: "PERMITTED",
    });
  });

  describe("processResultDeadlines", () => {
    it("does not process matches before the 48-hour submission deadline (exact boundary)", async () => {
      // Mock findMatchesDueForSubmissionDeadline to return empty array when before deadline
      vi.spyOn(repo, "findMatchesDueForSubmissionDeadline").mockImplementation(async (now) => {
        if (now.getTime() < submissionDeadline.getTime()) {
          return [];
        }
        return [buildMockMatch() as any];
      });

      const result = await matchesService.processResultDeadlines(justBeforeDeadline);
      expect(result.processedCount).toBe(0);
      expect(repo.findMatchesDueForSubmissionDeadline).toHaveBeenCalledWith(justBeforeDeadline);
      expect(repo.updateMatchStatus).not.toHaveBeenCalled();
      expect(repo.createMatchResult).not.toHaveBeenCalled();
      expect(repo.createMatchConsensusWindow).not.toHaveBeenCalled();
    });

    it("at exact 48-hour deadline: verifies CAPTAINS_AGREED without majority window when matching captains with missing owner", async () => {
      const match = buildMockMatch({
        resultSubmissions: [
          {
            id: "sub-1",
            matchId,
            submitterUserId: homeCaptainId,
            role: "HOME_CAPTAIN",
            homeScore: 3,
            awayScore: 2,
            submittedAt: matchEnd,
          },
          {
            id: "sub-2",
            matchId,
            submitterUserId: awayCaptainId,
            role: "AWAY_CAPTAIN",
            homeScore: 3,
            awayScore: 2,
            submittedAt: matchEnd,
          },
        ],
      });

      vi.spyOn(repo, "findMatchesDueForSubmissionDeadline").mockResolvedValue([match as any]);
      vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue(match as any);
      vi.spyOn(repo, "createMatchResult").mockResolvedValue({ id: "res-1" } as any);
      vi.spyOn(repo, "updateMatchStatus").mockResolvedValue({} as any);

      const result = await matchesService.processResultDeadlines(exactlyAtDeadline);

      expect(result.processedCount).toBe(1);
      expect(result.verifiedCaptainsAgreedCount).toBe(1);

      // Asserts CAPTAINS_AGREED result created
      expect(repo.createMatchResult).toHaveBeenCalledWith(
        expect.objectContaining({
          matchId,
          homeScore: 3,
          awayScore: 2,
          verificationMethod: "CAPTAINS_AGREED",
          verifiedAt: exactlyAtDeadline,
        }),
        expect.anything(),
      );

      // Asserts match moved to VERIFIED
      expect(repo.updateMatchStatus).toHaveBeenCalledWith(matchId, "VERIFIED", expect.anything());

      // Asserts NO majority window was created
      expect(repo.createMatchConsensusWindow).not.toHaveBeenCalled();
    });

    it("at exact 48-hour deadline: creates 24-hour majority window and moves match to CONSENSUS_PENDING when two match with one missing captain", async () => {
      // Home captain and pitch owner agree on 2 - 0, away captain is missing
      const match = buildMockMatch({
        resultSubmissions: [
          {
            id: "sub-1",
            matchId,
            submitterUserId: homeCaptainId,
            role: "HOME_CAPTAIN",
            homeScore: 2,
            awayScore: 0,
            submittedAt: matchEnd,
          },
          {
            id: "sub-3",
            matchId,
            submitterUserId: pitchOwnerId,
            role: "PITCH_OWNER",
            homeScore: 2,
            awayScore: 0,
            submittedAt: matchEnd,
          },
        ],
      });

      vi.spyOn(repo, "findMatchesDueForSubmissionDeadline").mockResolvedValue([match as any]);
      vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue(match as any);
      vi.spyOn(repo, "createMatchConsensusWindow").mockResolvedValue({ id: "win-1" } as any);
      vi.spyOn(repo, "updateMatchStatus").mockResolvedValue({} as any);

      const result = await matchesService.processResultDeadlines(exactlyAtDeadline);

      expect(result.processedCount).toBe(1);
      expect(result.consensusPendingCount).toBe(1);

      // Asserts 24-hour window created
      const expectedClosesAt = new Date(exactlyAtDeadline.getTime() + 24 * 60 * 60 * 1000);
      expect(repo.createMatchConsensusWindow).toHaveBeenCalledWith(
        expect.objectContaining({
          matchId,
          proposedHomeScore: 2,
          proposedAwayScore: 0,
          dissentingRole: null, // missing captain -> dissentingRole is null
          opensAt: exactlyAtDeadline,
          closesAt: expectedClosesAt,
          status: "OPEN",
        }),
        expect.anything(),
      );

      // Asserts match moved to CONSENSUS_PENDING
      expect(repo.updateMatchStatus).toHaveBeenCalledWith(
        matchId,
        "CONSENSUS_PENDING",
        expect.anything(),
      );

      // No result created yet
      expect(repo.createMatchResult).not.toHaveBeenCalled();
    });

    it("at 48-hour deadline: moves match to DISPUTED when fewer than two match (e.g. only 1 submission)", async () => {
      const match = buildMockMatch({
        resultSubmissions: [
          {
            id: "sub-1",
            matchId,
            submitterUserId: homeCaptainId,
            role: "HOME_CAPTAIN",
            homeScore: 1,
            awayScore: 0,
            submittedAt: matchEnd,
          },
        ],
      });

      vi.spyOn(repo, "findMatchesDueForSubmissionDeadline").mockResolvedValue([match as any]);
      vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue(match as any);
      vi.spyOn(repo, "updateMatchStatus").mockResolvedValue({} as any);

      const result = await matchesService.processResultDeadlines(exactlyAtDeadline);

      expect(result.processedCount).toBe(1);
      expect(result.disputedCount).toBe(1);
      expect(repo.updateMatchStatus).toHaveBeenCalledWith(matchId, "DISPUTED", expect.anything());
      expect(repo.createMatchResult).not.toHaveBeenCalled();
      expect(repo.createMatchConsensusWindow).not.toHaveBeenCalled();
    });

    it("delayed job replay: safe to re-run and handles late execution without duplicating", async () => {
      // First run: already completed match in VERIFIED status
      const matchAlreadyVerified = buildMockMatch({
        status: "VERIFIED",
        result: {
          id: "res-1",
          matchId,
          homeScore: 3,
          awayScore: 2,
          verificationMethod: "CAPTAINS_AGREED",
        },
      });

      vi.spyOn(repo, "findMatchesDueForSubmissionDeadline").mockResolvedValue([matchAlreadyVerified as any]);
      vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue(matchAlreadyVerified as any);

      const result = await matchesService.processResultDeadlines(wellAfterDeadline);

      // Already in terminal status -> skipped safely
      expect(result.processedCount).toBe(0);
      expect(repo.createMatchResult).not.toHaveBeenCalled();
      expect(repo.createMatchConsensusWindow).not.toHaveBeenCalled();
      expect(repo.updateMatchStatus).not.toHaveBeenCalled();
    });
  });

  describe("finalizeConsensusWindows", () => {
    const windowOpensAt = exactlyAtDeadline;
    const windowClosesAt = new Date(windowOpensAt.getTime() + 24 * 60 * 60 * 1000); // 2026-11-23T19:30:00.000Z
    const justBeforeWindowClose = new Date(windowClosesAt.getTime() - 1);
    const exactlyAtWindowClose = new Date(windowClosesAt.getTime());
    const wellAfterWindowClose = new Date(windowClosesAt.getTime() + 6 * 60 * 60 * 1000);

    function buildMockWindow(overrides: Partial<any> = {}) {
      return {
        id: "win-1",
        matchId,
        proposedHomeScore: 2,
        proposedAwayScore: 0,
        dissentingRole: null,
        opensAt: windowOpensAt,
        closesAt: windowClosesAt,
        status: "OPEN" as const,
        createdAt: windowOpensAt,
        updatedAt: windowOpensAt,
        match: buildMockMatch({
          status: "CONSENSUS_PENDING",
        }),
        ...overrides,
      };
    }

    it("does not finalize windows before closesAt (exact boundary)", async () => {
      vi.spyOn(repo, "findDueConsensusWindows").mockImplementation(async (now) => {
        if (now.getTime() < windowClosesAt.getTime()) {
          return [];
        }
        return [buildMockWindow() as any];
      });

      const result = await matchesService.finalizeConsensusWindows(justBeforeWindowClose);
      expect(result.finalizedCount).toBe(0);
      expect(repo.updateMatchConsensusWindow).not.toHaveBeenCalled();
      expect(repo.createMatchResult).not.toHaveBeenCalled();
    });

    it("at exact closesAt: verifies MAJORITY when no dispute was filed", async () => {
      const window = buildMockWindow();

      vi.spyOn(repo, "findDueConsensusWindows").mockResolvedValue([window as any]);
      vi.spyOn(repo, "findMatchConsensusWindow").mockResolvedValue(window as any);
      vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue(window.match as any);
      vi.spyOn(repo, "createMatchResult").mockResolvedValue({ id: "res-majority" } as any);
      vi.spyOn(repo, "updateMatchConsensusWindow").mockResolvedValue({} as any);
      vi.spyOn(repo, "updateMatchStatus").mockResolvedValue({} as any);

      const result = await matchesService.finalizeConsensusWindows(exactlyAtWindowClose);

      expect(result.finalizedCount).toBe(1);

      // Asserts MatchResult created with MAJORITY
      expect(repo.createMatchResult).toHaveBeenCalledWith(
        expect.objectContaining({
          matchId,
          homeScore: 2,
          awayScore: 0,
          verificationMethod: "MAJORITY",
          verifiedAt: exactlyAtWindowClose,
        }),
        expect.anything(),
      );

      // Asserts window marked VERIFIED
      expect(repo.updateMatchConsensusWindow).toHaveBeenCalledWith(
        matchId,
        { status: "VERIFIED" },
        expect.anything(),
      );

      // Asserts match moved to VERIFIED
      expect(repo.updateMatchStatus).toHaveBeenCalledWith(
        matchId,
        "VERIFIED",
        expect.anything(),
      );
    });

    it("delayed job replay: safe to re-run and does not duplicate MatchResult", async () => {
      // Window is already VERIFIED
      const windowAlreadyVerified = buildMockWindow({
        status: "VERIFIED",
      });

      vi.spyOn(repo, "findDueConsensusWindows").mockResolvedValue([]);
      vi.spyOn(repo, "findMatchConsensusWindow").mockResolvedValue(windowAlreadyVerified as any);

      const result = await matchesService.finalizeConsensusWindows(wellAfterWindowClose);

      expect(result.finalizedCount).toBe(0);
      expect(repo.createMatchResult).not.toHaveBeenCalled();
      expect(repo.updateMatchConsensusWindow).not.toHaveBeenCalled();
    });
  });

  describe("submitResult with consensus windows and late third submission", () => {
    it("creates 24-hour majority window on START_MAJORITY_PENDING when 3 parties submit and 2 agree", async () => {
      // Home: 2-1, Away: 2-1, Owner: 0-0
      const match = buildMockMatch({
        status: "AWAITING_RESULTS",
        resultSubmissions: [
          {
            id: "sub-1",
            matchId,
            submitterUserId: homeCaptainId,
            role: "HOME_CAPTAIN",
            homeScore: 2,
            awayScore: 1,
            submittedAt: matchEnd,
          },
          {
            id: "sub-2",
            matchId,
            submitterUserId: awayCaptainId,
            role: "AWAY_CAPTAIN",
            homeScore: 2,
            awayScore: 1,
            submittedAt: matchEnd,
          },
        ],
      });

      vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue(match as any);
      vi.spyOn(repo, "createMatchResultSubmission").mockResolvedValue({
        id: "sub-3",
        matchId,
        submitterUserId: pitchOwnerId,
        role: "PITCH_OWNER",
        homeScore: 0,
        awayScore: 0,
        submittedAt: matchEnd,
      } as any);
      vi.spyOn(repo, "createMatchConsensusWindow").mockResolvedValue({ id: "win-1" } as any);
      vi.spyOn(repo, "updateMatchStatus").mockResolvedValue({} as any);

      const submitTime = new Date(matchEnd.getTime() + 1000);
      const res = await matchesService.submitResult(
        pitchOwnerId,
        matchId,
        { homeScore: 0, awayScore: 0 },
        undefined,
        submitTime,
      );

      expect(res.status).toBe("CONSENSUS_PENDING");
      expect(repo.createMatchConsensusWindow).toHaveBeenCalledWith(
        expect.objectContaining({
          matchId,
          proposedHomeScore: 2,
          proposedAwayScore: 1,
          dissentingRole: "PITCH_OWNER",
          opensAt: submitTime,
          closesAt: new Date(submitTime.getTime() + 24 * 60 * 60 * 1000),
          status: "OPEN",
        }),
        expect.anything(),
      );
      expect(repo.updateMatchStatus).toHaveBeenCalledWith(
        matchId,
        "CONSENSUS_PENDING",
        expect.anything(),
      );
    });

    it("late third submission before close with matching score verifies UNANIMOUS and updates window", async () => {
      // Window was OPEN because Home & Owner agreed on 2 - 0, Away captain was missing.
      const windowOpensAt = exactlyAtDeadline;
      const windowClosesAt = new Date(windowOpensAt.getTime() + 24 * 60 * 60 * 1000);
      const lateSubmissionTime = new Date(windowOpensAt.getTime() + 10 * 60 * 60 * 1000); // 10h into window

      const match = buildMockMatch({
        status: "CONSENSUS_PENDING",
        consensusWindow: {
          id: "win-1",
          matchId,
          proposedHomeScore: 2,
          proposedAwayScore: 0,
          dissentingRole: null,
          opensAt: windowOpensAt,
          closesAt: windowClosesAt,
          status: "OPEN",
        },
        resultSubmissions: [
          {
            id: "sub-1",
            matchId,
            submitterUserId: homeCaptainId,
            role: "HOME_CAPTAIN",
            homeScore: 2,
            awayScore: 0,
            submittedAt: matchEnd,
          },
          {
            id: "sub-3",
            matchId,
            submitterUserId: pitchOwnerId,
            role: "PITCH_OWNER",
            homeScore: 2,
            awayScore: 0,
            submittedAt: matchEnd,
          },
        ],
      });

      vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue(match as any);
      vi.spyOn(repo, "createMatchResultSubmission").mockResolvedValue({
        id: "sub-2",
        matchId,
        submitterUserId: awayCaptainId,
        role: "AWAY_CAPTAIN",
        homeScore: 2,
        awayScore: 0,
        submittedAt: lateSubmissionTime,
      } as any);
      vi.spyOn(repo, "createMatchResult").mockResolvedValue({ id: "res-unanimous" } as any);
      vi.spyOn(repo, "updateMatchConsensusWindow").mockResolvedValue({} as any);
      vi.spyOn(repo, "updateMatchStatus").mockResolvedValue({} as any);

      // Away captain submits matching 2 - 0
      const res = await matchesService.submitResult(
        awayCaptainId,
        matchId,
        { homeScore: 2, awayScore: 0 },
        undefined,
        lateSubmissionTime,
      );

      // Verifies unanimous!
      expect(res.status).toBe("VERIFIED");
      expect(repo.createMatchResult).toHaveBeenCalledWith(
        expect.objectContaining({
          matchId,
          homeScore: 2,
          awayScore: 0,
          verificationMethod: "UNANIMOUS",
          verifiedAt: lateSubmissionTime,
        }),
        expect.anything(),
      );
      expect(repo.updateMatchStatus).toHaveBeenCalledWith(matchId, "VERIFIED", expect.anything());
      expect(repo.updateMatchConsensusWindow).toHaveBeenCalledWith(
        matchId,
        { status: "VERIFIED" },
        expect.anything(),
      );
    });

    it("late third submission before close with dissenting score updates dissentingRole and does not duplicate window", async () => {
      const windowOpensAt = exactlyAtDeadline;
      const windowClosesAt = new Date(windowOpensAt.getTime() + 24 * 60 * 60 * 1000);
      const lateSubmissionTime = new Date(windowOpensAt.getTime() + 10 * 60 * 60 * 1000);

      const match = buildMockMatch({
        status: "CONSENSUS_PENDING",
        consensusWindow: {
          id: "win-1",
          matchId,
          proposedHomeScore: 2,
          proposedAwayScore: 0,
          dissentingRole: null,
          opensAt: windowOpensAt,
          closesAt: windowClosesAt,
          status: "OPEN",
        },
        resultSubmissions: [
          {
            id: "sub-1",
            matchId,
            submitterUserId: homeCaptainId,
            role: "HOME_CAPTAIN",
            homeScore: 2,
            awayScore: 0,
            submittedAt: matchEnd,
          },
          {
            id: "sub-3",
            matchId,
            submitterUserId: pitchOwnerId,
            role: "PITCH_OWNER",
            homeScore: 2,
            awayScore: 0,
            submittedAt: matchEnd,
          },
        ],
      });

      vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue(match as any);
      vi.spyOn(repo, "createMatchResultSubmission").mockResolvedValue({
        id: "sub-2",
        matchId,
        submitterUserId: awayCaptainId,
        role: "AWAY_CAPTAIN",
        homeScore: 1,
        awayScore: 1,
        submittedAt: lateSubmissionTime,
      } as any);
      vi.spyOn(repo, "updateMatchConsensusWindow").mockResolvedValue({} as any);

      // Away captain submits dissenting 1 - 1
      const res = await matchesService.submitResult(
        awayCaptainId,
        matchId,
        { homeScore: 1, awayScore: 1 },
        undefined,
        lateSubmissionTime,
      );

      // Match remains CONSENSUS_PENDING
      expect(res.status).toBe("CONSENSUS_PENDING");
      // Dissenting role updated to AWAY_CAPTAIN on existing window
      expect(repo.updateMatchConsensusWindow).toHaveBeenCalledWith(
        matchId,
        { dissentingRole: "AWAY_CAPTAIN" },
        expect.anything(),
      );
      // NO new window created
      expect(repo.createMatchConsensusWindow).not.toHaveBeenCalled();
      // Result not created yet
      expect(repo.createMatchResult).not.toHaveBeenCalled();
    });
  });
});
