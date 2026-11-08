import { describe, expect, it } from "vitest";
import {
  OUTCOME_QUARTER_POINTS,
  bookingDecisionSchema,
  bookingDetailSchema,
  bookingOutcomeDisputeSchema,
  bookingOutcomeDisputeStatusSchema,
  bookingOutcomeReportSchema,
  bookingSchema,
  bookingTeamOutcomeSchema,
  bookingTeamOutcomeStateSchema,
  bookingTeamOutcomeTypeSchema,
  calculateOwnerResponseDeadline,
  cancelBookingSchema,
  confirmBookingSchema,
  createBookingSchema,
  declineBookingSchema,
  disputeBookingOutcomeSchema,
  getOutcomeQuarterPoints,
  isLateCancellation,
  listBookingsQuerySchema,
  reportBookingOutcomeSchema,
  resolveBookingOutcomeDisputeSchema,
  teamReliabilitySchema,
  teamReliabilitySummarySchema,
  updateBookingPaymentStatusSchema,
  ownerActionsResponseSchema,
  viewerActionQueueResponseSchema,
  type ViewerActionQueueItem,
  type ViewerActionQueueResponse,
} from "./booking";

describe("booking shared contracts (Milestone 08)", () => {
  const validUUIDs = {
    bookingId: "a1a1a1a1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
    pitchId: "01010101-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
    challengeId: "c1c1c1c1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
    organizerUserId: "e1e1e1e1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
    challengerTeamId: "f1f1f1f1-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
    opponentTeamId: "02020202-b2b2-c3c3-d4d4-e5e5e5e5e5e5",
  };

  const startAt = new Date("2026-10-15T18:00:00.000Z").toISOString();
  const endAt = new Date("2026-10-15T19:30:00.000Z").toISOString();

  describe("calculateOwnerResponseDeadline", () => {
    it("selects 24 hours after requested when start is far in future", () => {
      const requestedAt = new Date("2026-10-10T10:00:00.000Z");
      const matchStart = new Date("2026-10-20T18:00:00.000Z");

      const deadline = calculateOwnerResponseDeadline(requestedAt, matchStart);
      expect(deadline.toISOString()).toBe("2026-10-11T10:00:00.000Z");
    });

    it("selects 2 hours before start when start is less than 26 hours away", () => {
      const requestedAt = new Date("2026-10-10T10:00:00.000Z");
      const matchStart = new Date("2026-10-11T08:00:00.000Z"); // 22h later

      const deadline = calculateOwnerResponseDeadline(requestedAt, matchStart);
      // matchStart - 2h = 2026-10-11T06:00:00.000Z
      expect(deadline.toISOString()).toBe("2026-10-11T06:00:00.000Z");
    });
  });

  describe("isLateCancellation", () => {
    const matchStart = new Date("2026-10-15T18:00:00.000Z");

    it("returns false if cancelled 6 hours or more before start", () => {
      const cancelledAt = new Date("2026-10-15T12:00:00.000Z"); // exactly 6h before
      expect(isLateCancellation(matchStart, cancelledAt)).toBe(false);

      const earlier = new Date("2026-10-15T10:00:00.000Z"); // 8h before
      expect(isLateCancellation(matchStart, earlier)).toBe(false);
    });

    it("returns true if cancelled strictly less than 6 hours before start", () => {
      const late = new Date("2026-10-15T12:00:01.000Z"); // 5h 59m 59s before
      expect(isLateCancellation(matchStart, late)).toBe(true);

      const veryLate = new Date("2026-10-15T17:00:00.000Z"); // 1h before
      expect(isLateCancellation(matchStart, veryLate)).toBe(true);
    });
  });

  describe("createBookingSchema", () => {
    const gameOptionId = "5b3b3b3b-3b3b-4b3b-8b3b-3b3b3b3b3b3b";

    it("takes challenge, pitch, Game Option and start", () => {
      const parsed = createBookingSchema.parse({
        challengeId: validUUIDs.challengeId,
        pitchId: validUUIDs.pitchId,
        gameOptionId,
        startAt,
      });
      expect(parsed.gameOptionId).toBe(gameOptionId);
    });

    it("rejects a client-sent endAt and a missing Game Option", () => {
      const base = { challengeId: validUUIDs.challengeId, pitchId: validUUIDs.pitchId, startAt };
      expect(() => createBookingSchema.parse({ ...base, gameOptionId, endAt })).toThrow();
      expect(() => createBookingSchema.parse(base)).toThrow();
    });
  });

  describe("decision and cancel schemas", () => {
    it("validates booking decision", () => {
      expect(bookingDecisionSchema.parse({ decision: "CONFIRM" })).toEqual({ decision: "CONFIRM" });
      expect(bookingDecisionSchema.parse({ decision: "DECLINE", reason: "Slot unavailable" })).toEqual({
        decision: "DECLINE",
        reason: "Slot unavailable",
      });
      expect(() => bookingDecisionSchema.parse({ decision: "MAYBE" })).toThrow();
    });

    it("validates confirmBookingSchema and declineBookingSchema", () => {
      expect(confirmBookingSchema.parse({})).toEqual({});
      expect(confirmBookingSchema.parse({ reason: "Looking forward to hosting" })).toEqual({
        reason: "Looking forward to hosting",
      });
      expect(declineBookingSchema.parse({ reason: "Pitch undergoing repair" })).toEqual({
        reason: "Pitch undergoing repair",
      });
    });

    it("validates cancelBookingSchema", () => {
      expect(cancelBookingSchema.parse({})).toEqual({});
      expect(
        cancelBookingSchema.parse({
          reason: "Weather conditions",
          responsibleTeamId: validUUIDs.challengerTeamId,
        }),
      ).toEqual({
        reason: "Weather conditions",
        responsibleTeamId: validUUIDs.challengerTeamId,
      });
    });
  });

  describe("listBookingsQuerySchema", () => {
    it("parses valid list query with pagination and filters", () => {
      const query = listBookingsQuerySchema.parse({
        role: "owner",
        status: "PENDING_OWNER_CONFIRMATION",
        page: "2",
        limit: "10",
      });
      expect(query.role).toBe("owner");
      expect(query.status).toBe("PENDING_OWNER_CONFIRMATION");
      expect(query.page).toBe(2);
      expect(query.limit).toBe(10);
    });

    it("parses valid date range within 31 days", () => {
      const from = "2026-11-01T00:00:00.000Z";
      const to = "2026-11-15T00:00:00.000Z";
      const query = listBookingsQuerySchema.parse({
        role: "owner",
        from,
        to,
      });
      expect(query.from).toBe(from);
      expect(query.to).toBe(to);
    });

    it("allows exact 31-day query range", () => {
      const from = "2026-08-01T00:00:00.000Z";
      const to = new Date(new Date(from).getTime() + 31 * 24 * 60 * 60 * 1000).toISOString();
      const query = listBookingsQuerySchema.parse({
        role: "owner",
        from,
        to,
      });
      expect(query.from).toBe(from);
      expect(query.to).toBe(to);
    });

    it("rejects date range exceeding 31 days", () => {
      const from = "2026-08-01T00:00:00.000Z";
      const to = new Date(new Date(from).getTime() + 31 * 24 * 60 * 60 * 1000 + 1000).toISOString();
      expect(() =>
        listBookingsQuerySchema.parse({
          role: "owner",
          from,
          to,
        }),
      ).toThrow("Query range cannot exceed 31 days");
    });

    it("rejects when to is before from", () => {
      expect(() =>
        listBookingsQuerySchema.parse({
          from: "2026-11-15T00:00:00.000Z",
          to: "2026-11-01T00:00:00.000Z",
        }),
      ).toThrow("End time must be after or equal to start time");
    });

    it("rejects when only from is provided", () => {
      expect(() =>
        listBookingsQuerySchema.parse({
          from: "2026-11-01T00:00:00.000Z",
        }),
      ).toThrow("Both from and to must be provided for date range filter");
    });

    it("rejects when only to is provided", () => {
      expect(() =>
        listBookingsQuerySchema.parse({
          to: "2026-11-01T00:00:00.000Z",
        }),
      ).toThrow("Both from and to must be provided for date range filter");
    });
  });

  describe("bookingSchema & bookingDetailSchema", () => {
    const validBooking = {
      id: validUUIDs.bookingId,
      pitchId: validUUIDs.pitchId,
      challengeId: validUUIDs.challengeId,
      organizerUserId: validUUIDs.organizerUserId,
      challengerTeamId: validUUIDs.challengerTeamId,
      opponentTeamId: validUUIDs.opponentTeamId,
      startAt,
      endAt,
      priceAmountMinor: 500000,
      currency: "DZD" as const,
      status: "PENDING_OWNER_CONFIRMATION" as const,
      paymentStatus: "UNPAID" as const,
      ownerResponseDeadline: new Date("2026-10-11T10:00:00.000Z").toISOString(),
      confirmedAt: null,
      declinedAt: null,
      cancelledAt: null,
      expiresAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    it("validates standard booking DTO", () => {
      const parsed = bookingSchema.parse(validBooking);
      expect(parsed.id).toBe(validUUIDs.bookingId);
      expect(parsed.priceAmountMinor).toBe(500000);
      expect(parsed.currency).toBe("DZD");
      expect(parsed.status).toBe("PENDING_OWNER_CONFIRMATION");
      expect(parsed.paymentStatus).toBe("UNPAID");
    });

    it("validates cancelled booking DTO with cancellation metadata", () => {
      const cancelledBooking = {
        ...validBooking,
        status: "CANCELLED_BY_TEAM" as const,
        cancelledAt: new Date().toISOString(),
        cancelledByUserId: validUUIDs.organizerUserId,
        responsibleTeamId: validUUIDs.challengerTeamId,
        cancellationReason: "Sudden player injury",
        isLateCancellation: true,
      };
      const parsed = bookingSchema.parse(cancelledBooking);
      expect(parsed.status).toBe("CANCELLED_BY_TEAM");
      expect(parsed.cancelledByUserId).toBe(validUUIDs.organizerUserId);
      expect(parsed.responsibleTeamId).toBe(validUUIDs.challengerTeamId);
      expect(parsed.cancellationReason).toBe("Sudden player injury");
      expect(parsed.isLateCancellation).toBe(true);
    });

    it("validates bookingDetailSchema with expanded relations", () => {
      const detail = bookingDetailSchema.parse({
        ...validBooking,
        pitch: {
          id: validUUIDs.pitchId,
          name: "Stade du 5 Juillet Annex",
          address: "Chemin Doudou Mokhtar",
          city: "Algiers",
          surface: "ARTIFICIAL_TURF",
          size: "FIVE_A_SIDE",
          priceAmountMinor: 500000,
          currency: "DZD",
          photos: [],
        },
        challengerTeam: {
          id: validUUIDs.challengerTeamId,
          name: "Challenger FC",
          logoUrl: null,
        },
        opponentTeam: {
          id: validUUIDs.opponentTeamId,
          name: "Opponent FC",
          logoUrl: null,
        },
        organizerUser: {
          id: validUUIDs.organizerUserId,
          displayName: "Captain Organizer",
          email: "captain@test.com",
        },
        matchId: null,
        viewerPermissions: {
          canConfirm: true,
          canDecline: true,
          canCancel: false,
        },
      });

      expect(detail.pitch?.name).toBe("Stade du 5 Juillet Annex");
      expect(detail.viewerPermissions?.canConfirm).toBe(true);
    });
  });

  describe("booking outcomes & team reliability models (Milestone 10 - M10-T01)", () => {
    it("defines integer quarter points for team outcomes", () => {
      expect(OUTCOME_QUARTER_POINTS.COMPLETED).toBe(4);
      expect(OUTCOME_QUARTER_POINTS.LATE_CANCELLATION).toBe(1);
      expect(OUTCOME_QUARTER_POINTS.NO_SHOW).toBe(0);

      expect(getOutcomeQuarterPoints("COMPLETED")).toBe(4);
      expect(getOutcomeQuarterPoints("LATE_CANCELLATION")).toBe(1);
      expect(getOutcomeQuarterPoints("NO_SHOW")).toBe(0);
      expect(getOutcomeQuarterPoints("EXCLUDED_OWNER_CANCELLATION")).toBeNull();
    });

    it("validates bookingTeamOutcomeTypeSchema enums", () => {
      expect(bookingTeamOutcomeTypeSchema.parse("COMPLETED")).toBe("COMPLETED");
      expect(bookingTeamOutcomeTypeSchema.parse("LATE_CANCELLATION")).toBe("LATE_CANCELLATION");
      expect(bookingTeamOutcomeTypeSchema.parse("NO_SHOW")).toBe("NO_SHOW");
      expect(bookingTeamOutcomeTypeSchema.parse("EXCLUDED_OWNER_CANCELLATION")).toBe(
        "EXCLUDED_OWNER_CANCELLATION",
      );
      expect(() => bookingTeamOutcomeTypeSchema.parse("UNKNOWN")).toThrow();
    });

    it("validates bookingTeamOutcomeStateSchema enums", () => {
      expect(bookingTeamOutcomeStateSchema.parse("PENDING_RESPONSE")).toBe("PENDING_RESPONSE");
      expect(bookingTeamOutcomeStateSchema.parse("ACCEPTED")).toBe("ACCEPTED");
      expect(bookingTeamOutcomeStateSchema.parse("DISPUTED")).toBe("DISPUTED");
      expect(bookingTeamOutcomeStateSchema.parse("RESOLVED")).toBe("RESOLVED");
      expect(() => bookingTeamOutcomeStateSchema.parse("INVALID")).toThrow();
    });

    it("validates bookingOutcomeDisputeStatusSchema enums", () => {
      expect(bookingOutcomeDisputeStatusSchema.parse("OPEN")).toBe("OPEN");
      expect(bookingOutcomeDisputeStatusSchema.parse("RESOLVED")).toBe("RESOLVED");
      expect(() => bookingOutcomeDisputeStatusSchema.parse("CLOSED")).toThrow();
    });

    describe("reportBookingOutcomeSchema", () => {
      it("validates owner report input with trimmed notes and exactly two team outcomes", () => {
        const input = {
          notes: "  Great match, both teams arrived on time and played well.  ",
          outcomes: [
            { teamId: validUUIDs.challengerTeamId, type: "COMPLETED" },
            { teamId: validUUIDs.opponentTeamId, type: "COMPLETED" },
          ],
        };
        const parsed = reportBookingOutcomeSchema.parse(input);
        expect(parsed.notes).toBe("Great match, both teams arrived on time and played well.");
        expect(parsed.outcomes).toHaveLength(2);
      });

      it("permits report without optional notes", () => {
        const input = {
          outcomes: [
            { teamId: validUUIDs.challengerTeamId, type: "COMPLETED" },
            { teamId: validUUIDs.opponentTeamId, type: "NO_SHOW" },
          ],
        };
        const parsed = reportBookingOutcomeSchema.parse(input);
        expect(parsed.notes).toBeUndefined();
      });

      it("rejects empty whitespace-only notes", () => {
        expect(() =>
          reportBookingOutcomeSchema.parse({
            notes: "   ",
            outcomes: [
              { teamId: validUUIDs.challengerTeamId, type: "COMPLETED" },
              { teamId: validUUIDs.opponentTeamId, type: "COMPLETED" },
            ],
          }),
        ).toThrow();
      });

      it("rejects notes exceeding 500 characters", () => {
        expect(() =>
          reportBookingOutcomeSchema.parse({
            notes: "a".repeat(501),
            outcomes: [
              { teamId: validUUIDs.challengerTeamId, type: "COMPLETED" },
              { teamId: validUUIDs.opponentTeamId, type: "COMPLETED" },
            ],
          }),
        ).toThrow();
      });

      it("rejects outcome arrays not having exactly two entries", () => {
        expect(() =>
          reportBookingOutcomeSchema.parse({
            outcomes: [{ teamId: validUUIDs.challengerTeamId, type: "COMPLETED" }],
          }),
        ).toThrow();

        expect(() =>
          reportBookingOutcomeSchema.parse({
            outcomes: [
              { teamId: validUUIDs.challengerTeamId, type: "COMPLETED" },
              { teamId: validUUIDs.opponentTeamId, type: "COMPLETED" },
              { teamId: "a1a1a1a1-b2b2-c3c3-d4d4-e5e5e5e5e5e5", type: "COMPLETED" },
            ],
          }),
        ).toThrow();
      });
    });

    describe("disputeBookingOutcomeSchema", () => {
      it("validates dispute reason trimmed within 1-500 characters", () => {
        const parsed = disputeBookingOutcomeSchema.parse({
          reason: "   We were at the pitch 15 minutes before scheduled kickoff.   ",
        });
        expect(parsed.reason).toBe("We were at the pitch 15 minutes before scheduled kickoff.");
      });

      it("rejects empty or whitespace reason", () => {
        expect(() => disputeBookingOutcomeSchema.parse({ reason: "   " })).toThrow();
      });

      it("rejects reason exceeding 500 characters", () => {
        expect(() =>
          disputeBookingOutcomeSchema.parse({ reason: "x".repeat(501) }),
        ).toThrow();
      });
    });

    describe("resolveBookingOutcomeDisputeSchema", () => {
      it("validates admin dispute resolution command", () => {
        const parsed = resolveBookingOutcomeDisputeSchema.parse({
          adjustedType: "COMPLETED",
          resolutionNotes: "Confirmed via venue CCTV that team arrived on time.",
        });
        expect(parsed.adjustedType).toBe("COMPLETED");
        expect(parsed.resolutionNotes).toContain("CCTV");
      });
    });

    describe("DTO schemas", () => {
      it("validates bookingOutcomeDisputeSchema", () => {
        const dispute = bookingOutcomeDisputeSchema.parse({
          id: validUUIDs.bookingId,
          teamOutcomeId: validUUIDs.challengeId,
          captainId: validUUIDs.organizerUserId,
          reason: "We arrived on time.",
          status: "OPEN",
          createdAt: startAt,
        });
        expect(dispute.status).toBe("OPEN");
        expect(dispute.resolvedAt).toBeUndefined();
      });

      it("validates bookingTeamOutcomeSchema", () => {
        const teamOutcome = bookingTeamOutcomeSchema.parse({
          id: validUUIDs.bookingId,
          reportId: validUUIDs.challengeId,
          bookingId: validUUIDs.bookingId,
          teamId: validUUIDs.challengerTeamId,
          type: "COMPLETED",
          state: "PENDING_RESPONSE",
          responseDeadline: endAt,
          createdAt: startAt,
          updatedAt: startAt,
        });
        expect(teamOutcome.type).toBe("COMPLETED");
        expect(teamOutcome.state).toBe("PENDING_RESPONSE");
      });

      it("validates bookingOutcomeReportSchema", () => {
        const report = bookingOutcomeReportSchema.parse({
          id: validUUIDs.bookingId,
          bookingId: validUUIDs.bookingId,
          ownerId: validUUIDs.organizerUserId,
          reportedAt: startAt,
          notes: "Match conducted smoothly",
        });
        expect(report.ownerId).toBe(validUUIDs.organizerUserId);
      });

      it("validates teamReliabilitySchema & teamReliabilitySummarySchema", () => {
        const reliability = teamReliabilitySchema.parse({
          teamId: validUUIDs.challengerTeamId,
          completed: 10,
          lateCancellations: 1,
          noShows: 0,
          resolvedCount: 11,
          earnedQuarterPoints: 41, // 10*4 + 1*1 = 41
          percentage: 93,
          updatedAt: startAt,
        });
        expect(reliability.percentage).toBe(93);

        const summary = teamReliabilitySummarySchema.parse({
          ...reliability,
          label: "RELIABLE",
        });
        expect(summary.label).toBe("RELIABLE");

        const newTeam = teamReliabilitySchema.parse({
          teamId: validUUIDs.opponentTeamId,
          completed: 1,
          lateCancellations: 0,
          noShows: 0,
          resolvedCount: 1,
          earnedQuarterPoints: 4,
          percentage: null,
          updatedAt: startAt,
        });
        expect(newTeam.percentage).toBeNull();
      });
    });

    describe("Owner action queues schemas (M13-T06)", () => {
      it("validates empty owner actions envelope", () => {
        const parsed = ownerActionsResponseSchema.parse({
          pendingBookings: [],
          outcomeReportsDue: [],
          scoreSubmissionsDue: [],
          activeDisputes: [],
          counts: {
            pendingBookings: 0,
            outcomeReportsDue: 0,
            scoreSubmissionsDue: 0,
            activeDisputes: 0,
            total: 0,
          },
        });
        expect(parsed.counts.total).toBe(0);
        expect(parsed.pendingBookings).toHaveLength(0);
      });

      it("validates populated owner actions envelope", () => {
        const nowIso = new Date().toISOString();
        const parsed = ownerActionsResponseSchema.parse({
          pendingBookings: [
            {
              id: validUUIDs.bookingId,
              bookingId: validUUIDs.bookingId,
              pitchId: validUUIDs.pitchId,
              pitchName: "Camp Nou Astroturf",
              challengerTeamId: validUUIDs.challengerTeamId,
              challengerTeamName: "FC Barsha",
              opponentTeamId: validUUIDs.opponentTeamId,
              opponentTeamName: "Madridistas",
              startAt,
              endAt,
              priceAmountMinor: 500000,
              currency: "DZD",
              status: "PENDING_OWNER_CONFIRMATION",
              deadline: endAt,
              createdAt: startAt,
            },
          ],
          outcomeReportsDue: [
            {
              id: `outcome_${validUUIDs.bookingId}`,
              bookingId: validUUIDs.bookingId,
              pitchId: validUUIDs.pitchId,
              pitchName: "Camp Nou Astroturf",
              challengerTeamId: validUUIDs.challengerTeamId,
              challengerTeamName: "FC Barsha",
              opponentTeamId: validUUIDs.opponentTeamId,
              opponentTeamName: "Madridistas",
              startAt,
              endAt,
              status: "CONFIRMED",
              deadline: endAt,
              createdAt: startAt,
            },
          ],
          scoreSubmissionsDue: [
            {
              id: `score_${validUUIDs.bookingId}`,
              matchId: validUUIDs.bookingId,
              bookingId: validUUIDs.bookingId,
              pitchId: validUUIDs.pitchId,
              pitchName: "Camp Nou Astroturf",
              homeTeamId: validUUIDs.challengerTeamId,
              homeTeamName: "FC Barsha",
              awayTeamId: validUUIDs.opponentTeamId,
              awayTeamName: "Madridistas",
              startAt,
              endAt,
              status: "AWAITING_RESULTS",
              deadline: endAt,
              submittedRoles: ["HOME_CAPTAIN"],
              createdAt: startAt,
            },
          ],
          activeDisputes: [
            {
              id: validUUIDs.bookingId,
              disputeType: "BOOKING_OUTCOME",
              bookingId: validUUIDs.bookingId,
              pitchId: validUUIDs.pitchId,
              pitchName: "Camp Nou Astroturf",
              teamId: validUUIDs.challengerTeamId,
              teamName: "FC Barsha",
              reason: "We showed up on time",
              status: "OPEN",
              createdAt: nowIso,
            },
          ],
          counts: {
            pendingBookings: 1,
            outcomeReportsDue: 1,
            scoreSubmissionsDue: 1,
            activeDisputes: 1,
            total: 4,
          },
        });
        expect(parsed.counts.total).toBe(4);
        expect(parsed.pendingBookings[0]!.pitchName).toBe("Camp Nou Astroturf");
        expect(parsed.scoreSubmissionsDue[0]!.submittedRoles).toContain("HOME_CAPTAIN");
        expect(parsed.activeDisputes[0]!.disputeType).toBe("BOOKING_OUTCOME");
      });
    });

    describe("Viewer action queue schemas (M10-T06 & Spec 3.1)", () => {
      it("validates viewer action queue with owner confirmation and score items", () => {
        const item1: ViewerActionQueueItem = {
          id: `owner_confirmation_${validUUIDs.bookingId}`,
          bookingId: validUUIDs.bookingId,
          type: "OWNER_CONFIRMATION",
          title: "Booking Request: Pitch 1",
          description: "Team A vs Team B",
          pitchId: validUUIDs.pitchId,
          pitchName: "Pitch 1",
          challengerTeamId: validUUIDs.challengerTeamId,
          challengerTeamName: "Team A",
          opponentTeamId: validUUIDs.opponentTeamId,
          opponentTeamName: "Team B",
          deadline: endAt,
          canAct: true,
          createdAt: startAt,
        };

        const item2: ViewerActionQueueItem = {
          id: `owner_score_${validUUIDs.bookingId}`,
          bookingId: validUUIDs.bookingId,
          matchId: validUUIDs.challengeId,
          type: "OWNER_SCORE",
          title: "Submit Match Score: Pitch 1",
          description: "Team A vs Team B",
          pitchId: validUUIDs.pitchId,
          pitchName: "Pitch 1",
          deadline: endAt,
          canAct: true,
          createdAt: startAt,
        };

        const queue: ViewerActionQueueResponse = viewerActionQueueResponseSchema.parse({
          items: [item1, item2],
          ownerConfirmationsPending: [item1],
          ownerReportsPending: [],
          ownerScoresPending: [item2],
          captainReviewsPending: [],
        });

        expect(queue.items).toHaveLength(2);
        expect(queue.ownerConfirmationsPending).toHaveLength(1);
        expect(queue.ownerConfirmationsPending![0]!.type).toBe("OWNER_CONFIRMATION");
        expect(queue.ownerScoresPending).toHaveLength(1);
        expect(queue.ownerScoresPending![0]!.type).toBe("OWNER_SCORE");
      });
    });
  });

  describe("updateBookingPaymentStatusSchema (#31)", () => {
    it("accepts valid paymentStatus values: PAID_AT_VENUE, WAIVED, UNPAID", () => {
      expect(updateBookingPaymentStatusSchema.parse({ paymentStatus: "PAID_AT_VENUE" })).toEqual({
        paymentStatus: "PAID_AT_VENUE",
      });
      expect(updateBookingPaymentStatusSchema.parse({ paymentStatus: "WAIVED" })).toEqual({
        paymentStatus: "WAIVED",
      });
      expect(updateBookingPaymentStatusSchema.parse({ paymentStatus: "UNPAID" })).toEqual({
        paymentStatus: "UNPAID",
      });
    });

    it("rejects invalid payment status values and extra properties", () => {
      expect(() => updateBookingPaymentStatusSchema.parse({ paymentStatus: "ONLINE" })).toThrow();
      expect(() => updateBookingPaymentStatusSchema.parse({ paymentStatus: "PAID_AT_VENUE", extra: 123 })).toThrow();
    });
  });
});


