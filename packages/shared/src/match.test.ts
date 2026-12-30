import { describe, expect, it } from "vitest";
import {
  formatMatchAlgiersLabels,
  formatMatchResultViewerState,
  matchDetailSchema,
  matchLineupsResponseSchema,
  matchParticipantRoleSchema,
  matchParticipantSchema,
  matchResultDisputeSchema,
  matchResultDisputeStatusSchema,
  matchResultSchema,
  matchResultSubmissionSchema,
  matchResultSubmitterRoleSchema,
  matchResultViewerClosedViewSchema,
  matchResultViewerPendingViewSchema,
  matchResultViewerSubmittedViewSchema,
  matchScoreSchema,
  matchStatusSchema,
  matchSummarySchema,
  matchTeamLineupViewSchema,
  resultVerificationMethodSchema,
  resolveMatchResultDisputeInputSchema,
  scheduleMatchFromBookingSchema,
  scheduledMatchSummarySchema,
  submitMatchResultInputSchema,
  tournamentScoreInputSchema,
  type MatchResultSubmission,
} from "./match";

describe("match schemas", () => {
  it("validates all MatchStatus values", () => {
    const statuses = [
      "SCHEDULED",
      "AWAITING_RESULTS",
      "CONSENSUS_PENDING",
      "VERIFIED",
      "DISPUTED",
      "CANCELLED",
      "NO_SHOW",
    ];

    for (const status of statuses) {
      expect(matchStatusSchema.parse(status)).toBe(status);
    }

    expect(() => matchStatusSchema.parse("UNKNOWN_STATUS")).toThrow();
  });

  it("validates MatchParticipantRole values", () => {
    expect(matchParticipantRoleSchema.parse("HOME")).toBe("HOME");
    expect(matchParticipantRoleSchema.parse("AWAY")).toBe("AWAY");
    expect(() => matchParticipantRoleSchema.parse("REFEREE")).toThrow();
  });

  it("validates MatchParticipant schema", () => {
    const participant = {
      id: "11111111-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      matchId: "a1a1a1a1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      teamId: "c1c1c1c1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      captainId: "e1e1e1e1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      role: "HOME",
      createdAt: "2026-10-10T12:00:00.000Z",
    };
    const parsed = matchParticipantSchema.parse(participant);
    expect(parsed.role).toBe("HOME");
  });

  it("validates a complete ScheduledMatchSummary with participants", () => {
    const data = {
      id: "a1a1a1a1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      bookingId: "b1b1b1b1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      homeTeamId: "c1c1c1c1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      awayTeamId: "d1d1d1d1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      homeCaptainId: "e1e1e1e1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      awayCaptainId: "f1f1f1f1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      pitchOwnerId: "01010101-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      startAt: "2026-10-15T18:00:00.000Z",
      endAt: "2026-10-15T19:30:00.000Z",
      format: "FIVE_A_SIDE",
      status: "SCHEDULED",
      createdAt: "2026-10-10T12:00:00.000Z",
      updatedAt: "2026-10-10T12:00:00.000Z",
      participants: [
        {
          id: "11111111-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
          matchId: "a1a1a1a1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
          teamId: "c1c1c1c1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
          captainId: "e1e1e1e1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
          role: "HOME",
          createdAt: "2026-10-10T12:00:00.000Z",
        },
        {
          id: "22222222-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
          matchId: "a1a1a1a1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
          teamId: "d1d1d1d1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
          captainId: "f1f1f1f1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
          role: "AWAY",
          createdAt: "2026-10-10T12:00:00.000Z",
        },
      ],
    };

    const parsed = scheduledMatchSummarySchema.parse(data);
    expect(parsed.id).toBe(data.id);
    expect(parsed.status).toBe("SCHEDULED");
    expect(parsed.participants).toHaveLength(2);
    expect(parsed.participants?.[0]?.role).toBe("HOME");
  });

  it("validates scheduleMatchFromBookingSchema", () => {
    const input = {
      bookingId: "b1b1b1b1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      homeTeamId: "c1c1c1c1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      awayTeamId: "d1d1d1d1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      pitchOwnerId: "01010101-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      startAt: "2026-10-15T18:00:00.000Z",
      endAt: "2026-10-15T19:30:00.000Z",
      format: "SEVEN_A_SIDE",
    };

    const parsed = scheduleMatchFromBookingSchema.parse(input);
    expect(parsed.bookingId).toBe(input.bookingId);
    expect(parsed.format).toBe("SEVEN_A_SIDE");
  });

  it("formats Africa/Algiers timezone labels with fixed UTC+1 offset", () => {
    const startAt = "2026-11-20T18:00:00.000Z"; // 19:00 in Algiers
    const endAt = "2026-11-20T19:30:00.000Z"; // 20:30 in Algiers

    const labels = formatMatchAlgiersLabels(startAt, endAt);
    expect(labels.algiersKickoffLabel).toBe("19:00");
    expect(labels.algiersTimeRangeLabel).toBe("19:00 – 20:30");
    expect(labels.algiersDateLabel).toContain("Nov 20, 2026");
  });

  it("validates MatchSummary and MatchDetail schemas", () => {
    const summaryData = {
      id: "a1a1a1a1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      bookingId: "b1b1b1b1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      homeTeamId: "c1c1c1c1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      awayTeamId: "d1d1d1d1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      homeCaptainId: "e1e1e1e1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      awayCaptainId: "f1f1f1f1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      pitchOwnerId: "01010101-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      startAt: "2026-11-20T18:00:00.000Z",
      endAt: "2026-11-20T19:30:00.000Z",
      format: "FIVE_A_SIDE",
      status: "SCHEDULED",
      createdAt: "2026-10-10T12:00:00.000Z",
      updatedAt: "2026-10-10T12:00:00.000Z",
      homeTeam: {
        id: "c1c1c1c1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
        name: "El Harrach Stars",
        logoUrl: null,
        elo: 1250,
      },
      awayTeam: {
        id: "d1d1d1d1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
        name: "Bab El Oued FC",
        logoUrl: null,
        elo: 1180,
      },
      pitch: {
        id: "99999999-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
        name: "Stade du 5 Juillet Arena",
        address: "123 Stadium Ave",
        city: "Algiers",
        surface: "ARTIFICIAL_TURF",
        format: "FIVE_A_SIDE",
        latitude: 36.75,
        longitude: 3.05,
      },
      homeCaptain: {
        id: "e1e1e1e1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
        displayName: "Riyad M.",
      },
      awayCaptain: {
        id: "f1f1f1f1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
        displayName: "Ismail B.",
      },
      algiersDateLabel: "Fri, Nov 20, 2026",
      algiersTimeRangeLabel: "19:00 – 20:30",
      algiersKickoffLabel: "19:00",
      priceAmountMinor: 400000,
      currency: "DZD",
      paymentStatus: "UNPAID",
    };

    const parsedSummary = matchSummarySchema.parse(summaryData);
    expect(parsedSummary.status).toBe("SCHEDULED");
    expect(parsedSummary.priceAmountMinor).toBe(400000);
    expect(parsedSummary.currency).toBe("DZD");

    const detailData = {
      ...summaryData,
      pitchOwner: {
        id: "01010101-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
        displayName: "Stadium Owner",
      },
      participants: [
        {
          id: "11111111-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
          matchId: "a1a1a1a1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
          teamId: "c1c1c1c1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
          captainId: "e1e1e1e1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
          role: "HOME",
          createdAt: "2026-10-10T12:00:00.000Z",
        },
      ],
      viewerActions: {
        canSubmitLineup: true,
        lineupDeadline: "2026-11-20T17:45:00.000Z",
        canCancel: false,
        canSubmitResult: false,
        canDispute: false,
        role: "HOME_CAPTAIN",
        allowedActions: ["SUBMIT_LINEUP"],
      },
    };

    const parsedDetail = matchDetailSchema.parse(detailData);
    expect(parsedDetail.participants).toHaveLength(1);
    expect(parsedDetail.viewerActions.canSubmitLineup).toBe(true);
    expect(parsedDetail.pitchOwner.displayName).toBe("Stadium Owner");
  });

  it("validates matchTeamLineupViewSchema and matchLineupsResponseSchema with hidden and visible history", () => {
    const samplePlayer = {
      id: "33333333-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      snapshotId: "44444444-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      userId: "55555555-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      displayName: "Youcef Atal",
      avatarUrl: null,
      primaryPosition: "DEF",
      positionCode: "RB",
      sortOrder: 1,
    };

    const snapshotV1 = {
      id: "44444444-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      matchId: "a1a1a1a1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      teamId: "c1c1c1c1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      formationCode: "1-2-1",
      submittedById: "e1e1e1e1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      submittedAt: "2026-10-10T12:00:00.000Z",
      version: 1,
      isCurrent: true,
      replacedAt: null,
      replacedById: null,
      replacementReason: null,
      players: [samplePlayer],
    };

    // Owning captain view (includes history)
    const homeView = matchTeamLineupViewSchema.parse({
      teamId: "c1c1c1c1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      current: snapshotV1,
      lineup: snapshotV1,
      history: [snapshotV1],
    });
    expect(homeView.current?.version).toBe(1);
    expect(homeView.history).toHaveLength(1);

    // Other viewer view (history hidden / undefined)
    const awayView = matchTeamLineupViewSchema.parse({
      teamId: "d1d1d1d1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      current: null,
      lineup: null,
    });
    expect(awayView.current).toBeNull();
    expect(awayView.history).toBeUndefined();

    // Full response
    const fullResponse = matchLineupsResponseSchema.parse({
      matchId: "a1a1a1a1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      homeTeamId: "c1c1c1c1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      awayTeamId: "d1d1d1d1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
      homeTeam: homeView,
      awayTeam: awayView,
      lineups: [homeView, awayView],
    });

    expect(fullResponse.matchId).toBe("a1a1a1a1-b2b2-c3c3-d4d4-e5e5e5e5e5e5");
    expect(fullResponse.homeTeam.history).toHaveLength(1);
    expect(fullResponse.awayTeam.history).toBeUndefined();
  });

  // =========================================================================
  // Milestone 11: Match Result Consensus & Verification (M11-T01)
  // =========================================================================

  describe("match result consensus schemas (M11-T01)", () => {
    it("validates matchScoreSchema integers 0-99 and rejects out of bounds or non-integers", () => {
      expect(matchScoreSchema.parse(0)).toBe(0);
      expect(matchScoreSchema.parse(5)).toBe(5);
      expect(matchScoreSchema.parse(99)).toBe(99);

      expect(() => matchScoreSchema.parse(-1)).toThrow();
      expect(() => matchScoreSchema.parse(100)).toThrow();
      expect(() => matchScoreSchema.parse(3.5)).toThrow();
      expect(() => matchScoreSchema.parse("5")).toThrow();
    });

    it("validates canonical home/away orientation via submitMatchResultInputSchema", () => {
      const valid = submitMatchResultInputSchema.parse({
        homeScore: 3,
        awayScore: 2,
      });
      expect(valid.homeScore).toBe(3);
      expect(valid.awayScore).toBe(2);

      // Rejects invalid scores
      expect(() =>
        submitMatchResultInputSchema.parse({
          homeScore: -1,
          awayScore: 2,
        }),
      ).toThrow();
      expect(() =>
        submitMatchResultInputSchema.parse({
          homeScore: 3,
          awayScore: 100,
        }),
      ).toThrow();
    });

    it("validates MatchResultSubmitterRole values", () => {
      expect(matchResultSubmitterRoleSchema.parse("HOME_CAPTAIN")).toBe("HOME_CAPTAIN");
      expect(matchResultSubmitterRoleSchema.parse("AWAY_CAPTAIN")).toBe("AWAY_CAPTAIN");
      expect(matchResultSubmitterRoleSchema.parse("PITCH_OWNER")).toBe("PITCH_OWNER");
      expect(() => matchResultSubmitterRoleSchema.parse("REFEREE")).toThrow();
      expect(() => matchResultSubmitterRoleSchema.parse("ADMIN")).toThrow();
    });

    it("validates ResultVerificationMethod values", () => {
      expect(resultVerificationMethodSchema.parse("UNANIMOUS")).toBe("UNANIMOUS");
      expect(resultVerificationMethodSchema.parse("MAJORITY")).toBe("MAJORITY");
      expect(resultVerificationMethodSchema.parse("CAPTAINS_AGREED")).toBe("CAPTAINS_AGREED");
      expect(resultVerificationMethodSchema.parse("ADMIN_RESOLVED")).toBe("ADMIN_RESOLVED");
      expect(() => resultVerificationMethodSchema.parse("AUTOMATIC")).toThrow();
    });

    it("validates MatchResultDisputeStatus values", () => {
      expect(matchResultDisputeStatusSchema.parse("OPEN")).toBe("OPEN");
      expect(matchResultDisputeStatusSchema.parse("RESOLVED")).toBe("RESOLVED");
      expect(() => matchResultDisputeStatusSchema.parse("PENDING")).toThrow();
    });

    it("validates MatchResultSubmission schema with immutable audit fields", () => {
      const submission: MatchResultSubmission = {
        id: "77777777-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
        matchId: "a1a1a1a1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
        submitterUserId: "e1e1e1e1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
        role: "HOME_CAPTAIN",
        homeScore: 4,
        awayScore: 1,
        submittedAt: "2026-10-15T20:00:00.000Z",
      };

      const parsed = matchResultSubmissionSchema.parse(submission);
      expect(parsed.role).toBe("HOME_CAPTAIN");
      expect(parsed.homeScore).toBe(4);
      expect(parsed.awayScore).toBe(1);
    });

    it("validates MatchResult schema", () => {
      const result = {
        id: "88888888-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
        matchId: "a1a1a1a1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
        homeScore: 3,
        awayScore: 3,
        verificationMethod: "UNANIMOUS",
        verifiedAt: "2026-10-15T21:00:00.000Z",
        verifiedById: null,
      };

      const parsed = matchResultSchema.parse(result);
      expect(parsed.verificationMethod).toBe("UNANIMOUS");
      expect(parsed.homeScore).toBe(3);
      expect(parsed.verifiedById).toBeNull();
    });

    it("validates MatchResultDispute schema with resolution audit fields", () => {
      const dispute = {
        id: "99999999-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
        matchId: "a1a1a1a1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
        openedById: "f1f1f1f1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
        reason: "The score was 2-1 not 4-1; owner mistakenly reported opponent's claims.",
        status: "RESOLVED",
        resolutionNotes: "Admin verified pitch camera footage; final score set to 2-1.",
        resolvedAt: "2026-10-16T10:00:00.000Z",
        resolvedById: "00000000-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
        resolvedHomeScore: 2,
        resolvedAwayScore: 1,
        createdAt: "2026-10-15T22:00:00.000Z",
        updatedAt: "2026-10-16T10:00:00.000Z",
      };

      const parsed = matchResultDisputeSchema.parse(dispute);
      expect(parsed.status).toBe("RESOLVED");
      expect(parsed.resolvedHomeScore).toBe(2);
      expect(parsed.resolvedAwayScore).toBe(1);
    });

    it("takes a shootout only for a level score, and only one that somebody won", () => {
      const level = { homeScore: 2, awayScore: 2 };
      const won = { homeScore: 4, awayScore: 3 };
      const accepts = (input: object) => [
        tournamentScoreInputSchema.safeParse(input).success,
        resolveMatchResultDisputeInputSchema.safeParse({ ...input, reason: "Video" }).success,
      ];
      expect(accepts({ ...level, shootout: won })).toEqual([true, true]);
      // Whether it needs one depends on the stage, which only the API knows.
      expect(accepts(level)).toEqual([true, true]);
      expect(accepts({ ...level, shootout: { homeScore: 4, awayScore: 4 } })).toEqual([false, false]);
      expect(accepts({ homeScore: 2, awayScore: 1, shootout: won })).toEqual([false, false]);
    });

    it("validates resolveMatchResultDisputeInputSchema", () => {
      const valid = resolveMatchResultDisputeInputSchema.parse({
        homeScore: 3,
        awayScore: 2,
        reason: "Admin review of footage confirmed score 3-2",
      });
      expect(valid.homeScore).toBe(3);
      expect(valid.awayScore).toBe(2);
      expect(valid.reason).toBe("Admin review of footage confirmed score 3-2");

      // Trims reason
      const trimmed = resolveMatchResultDisputeInputSchema.parse({
        homeScore: 0,
        awayScore: 0,
        reason: "  Valid reason trimmed  ",
      });
      expect(trimmed.reason).toBe("Valid reason trimmed");

      // Rejects negative score
      expect(() =>
        resolveMatchResultDisputeInputSchema.parse({
          homeScore: -1,
          awayScore: 2,
          reason: "Valid reason",
        }),
      ).toThrow();

      // Rejects score > 99
      expect(() =>
        resolveMatchResultDisputeInputSchema.parse({
          homeScore: 100,
          awayScore: 2,
          reason: "Valid reason",
        }),
      ).toThrow();

      // Rejects empty or whitespace reason
      expect(() =>
        resolveMatchResultDisputeInputSchema.parse({
          homeScore: 3,
          awayScore: 2,
          reason: "   ",
        }),
      ).toThrow();

      // Rejects reason > 500 chars
      expect(() =>
        resolveMatchResultDisputeInputSchema.parse({
          homeScore: 3,
          awayScore: 2,
          reason: "a".repeat(501),
        }),
      ).toThrow();

      // Strict rejection of unknown keys
      expect(() =>
        resolveMatchResultDisputeInputSchema.parse({
          homeScore: 3,
          awayScore: 2,
          reason: "Valid reason",
          extra: true,
        }),
      ).toThrow();
    });

    describe("hidden viewer response types and formatMatchResultViewerState", () => {
      const matchId = "a1a1a1a1-b2b2-c3c3-d4d4-e5e5e5e5e5e5";
      const homeSubmission: MatchResultSubmission = {
        id: "11111111-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
        matchId,
        submitterUserId: "e1e1e1e1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
        role: "HOME_CAPTAIN",
        homeScore: 3,
        awayScore: 2,
        submittedAt: "2026-10-15T20:00:00.000Z",
      };
      const awaySubmission: MatchResultSubmission = {
        id: "22222222-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
        matchId,
        submitterUserId: "f1f1f1f1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
        role: "AWAY_CAPTAIN",
        homeScore: 3,
        awayScore: 2,
        submittedAt: "2026-10-15T20:10:00.000Z",
      };

      it("returns only submitted role count before a viewer submits (all scores hidden)", () => {
        // Away captain hasn't submitted yet, but Home captain has submitted
        const viewerState = formatMatchResultViewerState({
          matchId,
          status: "AWAITING_RESULTS",
          viewerRole: "AWAY_CAPTAIN",
          submissions: [homeSubmission],
        });

        // Conforms to pending view schema
        const validated = matchResultViewerPendingViewSchema.parse(viewerState);
        expect(validated.hasViewerSubmitted).toBe(false);
        expect(validated.submittedRoleCount).toBe(1);
        expect(validated.submittedRoles).toEqual(["HOME_CAPTAIN"]);
        expect(validated.mySubmission).toBeNull();
        expect(validated.result).toBeNull();
        expect(viewerState.allSubmissions).toBeUndefined();
      });

      it("hides nothing in a tournament, and tells each Captain that they can dispute the score", () => {
        const consensusWindow = {
          id: "33333333-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
          matchId,
          proposedHomeScore: 2,
          proposedAwayScore: 2,
          dissentingRole: null,
          opensAt: "2027-02-08T21:30:00.000Z",
          closesAt: "2027-02-09T21:30:00.000Z",
          status: "OPEN" as const,
          createdAt: "2027-02-08T21:30:00.000Z",
          updatedAt: "2027-02-08T21:30:00.000Z",
        };
        const ownerScore: MatchResultSubmission = { ...homeSubmission, role: "PITCH_OWNER", homeScore: 2, awayScore: 2 };
        const seenBy = (viewerRole: "HOME_CAPTAIN" | "AWAY_CAPTAIN" | "PITCH_OWNER" | null) =>
          formatMatchResultViewerState({
            matchId,
            status: "CONSENSUS_PENDING",
            viewerRole,
            submissions: [ownerScore],
            consensusWindow,
            tournament: { shootout: { homeScore: 4, awayScore: 3 } },
          });

        for (const role of ["HOME_CAPTAIN", "AWAY_CAPTAIN"] as const) {
          expect(seenBy(role)).toMatchObject({
            hasViewerSubmitted: false,
            allSubmissions: [{ homeScore: 2, awayScore: 2 }],
            consensusWindow: { proposedHomeScore: 2, proposedAwayScore: 2, dissentingRole: role },
            shootout: { homeScore: 4, awayScore: 3 },
          });
        }
        expect(seenBy("PITCH_OWNER").consensusWindow?.dissentingRole).toBeNull();
        expect(seenBy(null).allSubmissions).toHaveLength(1);
      });

      it("reveals viewer's own submission after they submit, keeping other scores hidden while pending", () => {
        // Home captain has submitted; Away captain has also submitted
        const viewerState = formatMatchResultViewerState({
          matchId,
          status: "AWAITING_RESULTS",
          viewerRole: "HOME_CAPTAIN",
          submissions: [homeSubmission, awaySubmission],
        });

        // Conforms to submitted view schema
        const validated = matchResultViewerSubmittedViewSchema.parse(viewerState);
        expect(validated.hasViewerSubmitted).toBe(true);
        expect(validated.submittedRoleCount).toBe(2);
        expect(validated.submittedRoles).toEqual(["HOME_CAPTAIN", "AWAY_CAPTAIN"]);
        expect(validated.mySubmission?.role).toBe("HOME_CAPTAIN");
        expect(validated.mySubmission?.homeScore).toBe(3);
        expect(validated.mySubmission?.awayScore).toBe(2);
        // While still awaiting results, allSubmissions is not exposed
        expect(viewerState.allSubmissions).toBeUndefined();
      });

      it("reveals all allowed details and all submissions upon consensus closure (VERIFIED)", () => {
        const result = {
          id: "33333333-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
          matchId,
          homeScore: 3,
          awayScore: 2,
          verificationMethod: "UNANIMOUS" as const,
          verifiedAt: "2026-10-15T20:30:00.000Z",
          verifiedById: null,
        };

        const viewerState = formatMatchResultViewerState({
          matchId,
          status: "VERIFIED",
          viewerRole: "HOME_CAPTAIN",
          submissions: [homeSubmission, awaySubmission],
          result,
        });

        const validated = matchResultViewerClosedViewSchema.parse(viewerState);
        expect(validated.status).toBe("VERIFIED");
        expect(validated.result?.verificationMethod).toBe("UNANIMOUS");
        expect(validated.result?.homeScore).toBe(3);
        expect(validated.allSubmissions).toHaveLength(2);
        expect(validated.allSubmissions[0]?.homeScore).toBe(3);
      });
    });
  });
});
