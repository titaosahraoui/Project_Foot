import { ApiError } from "@footconnect/api-client";
import type { AdminBookingOutcomeDispute, AdminMatchResultDispute } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import {
  countOpenDisputes,
  disputeResolutionErrorMessage,
  getMatchDisputeOpenerLabel,
  getMatchDisputePitch,
  getMatchSubmitterLabel,
  getResolvedOutcomeLabel,
  parseBookingDisputeResolution,
  parseMatchDisputeResolution,
  pickSelectedDispute,
} from "./adminDisputes";

describe("pickSelectedDispute", () => {
  const first = { id: "d-1", status: "OPEN" as const };
  const second = { id: "d-2", status: "RESOLVED" as const };

  it("selects the first dispute when nothing is chosen yet", () => {
    expect(pickSelectedDispute([first, second], null)).toBe(first);
  });

  it("keeps the matching dispute when selectedId is in the list", () => {
    expect(pickSelectedDispute([first, second], "d-2")).toBe(second);
  });

  it("falls back to the first dispute when the previously selected id disappears after a refetch", () => {
    expect(pickSelectedDispute([second], "d-1")).toBe(second);
  });

  it("returns undefined for an empty or missing list", () => {
    expect(pickSelectedDispute([], "d-1")).toBeUndefined();
    expect(pickSelectedDispute(undefined, null)).toBeUndefined();
  });
});

describe("countOpenDisputes", () => {
  it("counts only OPEN disputes", () => {
    expect(
      countOpenDisputes([{ status: "OPEN" }, { status: "RESOLVED" }, { status: "OPEN" }]),
    ).toBe(2);
    expect(countOpenDisputes(undefined)).toBe(0);
  });
});

describe("parseBookingDisputeResolution", () => {
  it("trims valid reasons and accepts every outcome option", () => {
    expect(
      parseBookingDisputeResolution({
        outcome: "COMPLETED",
        reason: "  Both teams arrived and played the full match.  ",
      }),
    ).toEqual({
      ok: true,
      input: {
        outcome: "COMPLETED",
        reason: "Both teams arrived and played the full match.",
      },
    });
  });

  it("refuses blank reasons and reasons over 500 characters", () => {
    const expected = {
      ok: false,
      error: "Resolution reason is required (1-500 characters).",
    };
    expect(parseBookingDisputeResolution({ outcome: "NO_SHOW", reason: "   " })).toEqual(expected);
    expect(
      parseBookingDisputeResolution({ outcome: "LATE_CANCELLATION", reason: "a".repeat(501) }),
    ).toEqual(expected);
  });
});

describe("getResolvedOutcomeLabel", () => {
  const baseDispute: AdminBookingOutcomeDispute = {
    id: "d-1",
    teamOutcomeId: "to-1",
    captainId: "u-1",
    reason: "We showed up on time.",
    status: "RESOLVED",
    createdAt: "2026-12-09T10:00:00.000Z",
    teamOutcome: {
      id: "to-1",
      reportId: "rep-1",
      bookingId: "b-1",
      teamId: "t-1",
      type: "COMPLETED",
      state: "RESOLVED",
      responseDeadline: "2026-12-10T10:00:00.000Z",
      createdAt: "2026-12-09T09:00:00.000Z",
      updatedAt: "2026-12-09T10:30:00.000Z",
      team: { id: "t-1", name: "Atlas Hydra FC", logoUrl: null },
      booking: {
        id: "b-1",
        pitchId: "p-1",
        pitch: { id: "p-1", name: "Hydra Pitch", address: null, city: "Algiers" },
        challengerTeam: { id: "t-1", name: "Atlas Hydra FC" },
        opponentTeam: { id: "t-2", name: "Casbah United" },
        startAt: "2026-12-08T18:00:00.000Z",
        endAt: "2026-12-08T19:00:00.000Z",
      },
      report: {
        id: "rep-1",
        ownerId: "o-1",
        reportedAt: "2026-12-09T09:00:00.000Z",
        notes: "Reported from API DTO",
      },
    },
  };

  it("reads the adjudicated outcome from teamOutcome.type and falls back to RESOLVED", () => {
    expect(getResolvedOutcomeLabel(baseDispute)).toBe("COMPLETED");
    expect(getResolvedOutcomeLabel({ ...baseDispute, teamOutcome: undefined })).toBe("RESOLVED");
  });
});

describe("parseMatchDisputeResolution", () => {
  it("trims valid reasons and accepts integer scores from 0 to 99", () => {
    expect(
      parseMatchDisputeResolution({
        homeScore: 0,
        awayScore: 99,
        reason: "  Confirmed with Pitch Owner log.  ",
      }),
    ).toEqual({
      ok: true,
      input: {
        homeScore: 0,
        awayScore: 99,
        reason: "Confirmed with Pitch Owner log.",
      },
    });
  });

  it("refuses scores outside 0-99 or non-integers", () => {
    const scoreError = {
      ok: false,
      error: "Scores must be valid integers between 0 and 99.",
    };
    expect(
      parseMatchDisputeResolution({ homeScore: -1, awayScore: 2, reason: "Valid reason" }),
    ).toEqual(scoreError);
    expect(
      parseMatchDisputeResolution({ homeScore: 2, awayScore: 100, reason: "Valid reason" }),
    ).toEqual(scoreError);
    expect(
      parseMatchDisputeResolution({ homeScore: 1.5, awayScore: 2, reason: "Valid reason" }),
    ).toEqual(scoreError);
  });

  it("refuses blank reasons and reasons over 500 characters", () => {
    const reasonError = {
      ok: false,
      error: "Resolution reason is required (1-500 characters).",
    };
    expect(
      parseMatchDisputeResolution({ homeScore: 3, awayScore: 2, reason: "   " }),
    ).toEqual(reasonError);
    expect(
      parseMatchDisputeResolution({ homeScore: 3, awayScore: 2, reason: "x".repeat(501) }),
    ).toEqual(reasonError);
  });
});

describe("match result dispute display helpers", () => {
  it("labels each submitter role using the match's team names when present", () => {
    const match = {
      homeTeam: { id: "t-1", name: "Casbah United" },
      awayTeam: { id: "t-2", name: "Kouba Stars" },
    };
    expect(getMatchSubmitterLabel("HOME_CAPTAIN", match)).toBe("Casbah United Captain");
    expect(getMatchSubmitterLabel("AWAY_CAPTAIN", match)).toBe("Kouba Stars Captain");
    expect(getMatchSubmitterLabel("PITCH_OWNER", match)).toBe("Pitch Owner");
    expect(getMatchSubmitterLabel("HOME_CAPTAIN", null)).toBe("Home Captain");
    expect(getMatchSubmitterLabel("AWAY_CAPTAIN", undefined)).toBe("Away Captain");
  });

  it("identifies who opened the match dispute, distinguishing system-opened mismatches from participants", () => {
    expect(
      getMatchDisputeOpenerLabel({ openedById: "u-1", openedBy: { id: "u-1", displayName: "Mehdi" } }),
    ).toBe("Mehdi");
    expect(getMatchDisputeOpenerLabel({ openedById: null, openedBy: null })).toBe(
      "System (All Different)",
    );
    expect(getMatchDisputeOpenerLabel({ openedById: "u-1", openedBy: null })).toBe("Participant");
  });

  it("extracts Pitch name and city with safe fallbacks", () => {
    const dispute: AdminMatchResultDispute = {
      id: "md-1",
      matchId: "m-1",
      openedById: null,
      reason: "ALL_DIFFERENT",
      status: "OPEN",
      createdAt: "2026-12-09T10:00:00.000Z",
      updatedAt: "2026-12-09T10:00:00.000Z",
      match: {
        id: "m-1",
        bookingId: "b-1",
        startAt: "2026-12-08T18:00:00.000Z",
        endAt: "2026-12-08T19:00:00.000Z",
        format: "FIVE_A_SIDE",
        status: "DISPUTED",
        homeTeam: { id: "t-1", name: "Casbah United" },
        awayTeam: { id: "t-2", name: "Kouba Stars" },
        homeCaptain: { id: "u-1", displayName: "Mehdi" },
        awayCaptain: { id: "u-2", displayName: "Rachid" },
        pitchOwner: { id: "u-3", displayName: "Karim" },
        booking: {
          id: "b-1",
          pitchId: "p-1",
          pitch: { id: "p-1", name: "Hydra Turf", address: null, city: "Hydra" },
          startAt: "2026-12-08T18:00:00.000Z",
          endAt: "2026-12-08T19:00:00.000Z",
        },
        resultSubmissions: [],
      },
    };
    expect(getMatchDisputePitch(dispute)).toEqual({ name: "Hydra Turf", city: "Hydra" });
    expect(getMatchDisputePitch({ ...dispute, match: undefined })).toEqual({
      name: "Pitch",
      city: "Algiers",
    });
  });
});

describe("disputeResolutionErrorMessage", () => {
  it("explains STATE_CONFLICT and falls back for unknown errors", () => {
    const conflict = new ApiError(409, "Already resolved", { code: "STATE_CONFLICT" });
    expect(disputeResolutionErrorMessage(conflict, "Fallback")).toBe(
      "This dispute was already resolved with a different decision. The queue has been refreshed.",
    );
    expect(disputeResolutionErrorMessage(new Error("Validation failed"), "Fallback")).toBe(
      "Validation failed",
    );
    expect(disputeResolutionErrorMessage("boom", "Fallback")).toBe("Fallback");
  });
});
