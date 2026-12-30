import { z } from "zod";
import { paginationQuerySchema } from "./common";
import { currencyCodeSchema, matchFormatSchema, utcDateTimeSchema } from "./domain";

// ---------------------------------------------------------------------------
// Booking Domain & Lifecycle Constants (Milestone 08)
// ---------------------------------------------------------------------------

export const BOOKING_MIN_DURATION_MINUTES = 30;
export const BOOKING_MAX_DURATION_MINUTES = 180;
export const BOOKING_DEFAULT_CURRENCY = "DZD" as const;
export const BOOKING_MESSAGE_MAX_LENGTH = 280;

export const BOOKING_OWNER_RESPONSE_MAX_HOURS = 24;
export const BOOKING_OWNER_RESPONSE_MIN_HOURS_BEFORE_START = 2;
export const BOOKING_LATE_CANCELLATION_HOURS = 6;
/** The owner reports each team's outcome within this many hours after the scheduled end. */
export const BOOKING_OUTCOME_REPORT_WINDOW_HOURS = 24;
/** Longest from/to range a Booking or Slot query may cover. */
export const QUERY_RANGE_MAX_DAYS = 31;

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

export const bookingStatusSchema = z.enum([
  "PENDING_OWNER_CONFIRMATION",
  "CONFIRMED",
  "DECLINED",
  "CANCELLED_BY_TEAM",
  "CANCELLED_BY_OWNER",
  "EXPIRED",
]);
export type BookingStatus = z.infer<typeof bookingStatusSchema>;

export const offlinePaymentStatusSchema = z.enum([
  "UNPAID",
  "PAID_AT_VENUE",
  "WAIVED",
]);
export type OfflinePaymentStatus = z.infer<typeof offlinePaymentStatusSchema>;

/**
 * Statuses that block a challenge or a pitch slot from other bookings.
 * Enforced by PostgreSQL partial unique index on challengeId.
 */
export const BLOCKING_BOOKING_STATUSES: readonly BookingStatus[] = [
  "PENDING_OWNER_CONFIRMATION",
  "CONFIRMED",
] as const;

export function isBlockingBookingStatus(status: BookingStatus): boolean {
  return status === "PENDING_OWNER_CONFIRMATION" || status === "CONFIRMED";
}

// ---------------------------------------------------------------------------
// Helpers: Deadlines and Late Cancellation
// ---------------------------------------------------------------------------

/**
 * Owner response is due at the earlier of 24h after booking request or 2h before match start.
 */
export function calculateOwnerResponseDeadline(
  requestedAt: Date,
  startAt: Date,
): Date {
  const byHours = new Date(
    requestedAt.getTime() + BOOKING_OWNER_RESPONSE_MAX_HOURS * HOUR_MS,
  );
  const byStart = new Date(
    startAt.getTime() - BOOKING_OWNER_RESPONSE_MIN_HOURS_BEFORE_START * HOUR_MS,
  );
  return byHours.getTime() < byStart.getTime() ? byHours : byStart;
}

/**
 * A team cancellation within six hours of startAt is classified as late.
 */
export function isLateCancellation(
  startAt: Date | string,
  cancelledAt: Date | string = new Date(),
): boolean {
  const start = startAt instanceof Date ? startAt : new Date(startAt);
  const cancelled =
    cancelledAt instanceof Date ? cancelledAt : new Date(cancelledAt);
  const diffMs = start.getTime() - cancelled.getTime();
  return diffMs < BOOKING_LATE_CANCELLATION_HOURS * HOUR_MS;
}

// ---------------------------------------------------------------------------
// Price Snapshot
// ---------------------------------------------------------------------------

export const bookingPriceSnapshotSchema = z.object({
  priceAmountMinor: z.number().int().nonnegative().safe(),
  currency: currencyCodeSchema.default("DZD"),
});
export type BookingPriceSnapshot = z.infer<typeof bookingPriceSnapshotSchema>;

// ---------------------------------------------------------------------------
// Create Booking Schema
// ---------------------------------------------------------------------------

export const createBookingSchema = z
  .object({
    challengeId: z.string().uuid(),
    pitchId: z.string().uuid(),
    gameOptionId: z.string().uuid(),
    startAt: utcDateTimeSchema,
  })
  .strict();

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

// ---------------------------------------------------------------------------
// Decision & Cancel Schemas
// ---------------------------------------------------------------------------

export const bookingDecisionActionSchema = z.enum(["CONFIRM", "DECLINE"]);
export type BookingDecisionAction = z.infer<typeof bookingDecisionActionSchema>;

export const bookingDecisionSchema = z
  .object({
    decision: bookingDecisionActionSchema,
    reason: z
      .string()
      .trim()
      .max(BOOKING_MESSAGE_MAX_LENGTH, "Reason must not exceed 280 characters")
      .optional(),
  })
  .strict();
export type BookingDecisionInput = z.infer<typeof bookingDecisionSchema>;

export const confirmBookingSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .max(BOOKING_MESSAGE_MAX_LENGTH, "Reason must not exceed 280 characters")
      .optional(),
  })
  .strict();
export type ConfirmBookingInput = z.infer<typeof confirmBookingSchema>;

export const declineBookingSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .max(BOOKING_MESSAGE_MAX_LENGTH, "Reason must not exceed 280 characters")
      .optional(),
  })
  .strict();
export type DeclineBookingInput = z.infer<typeof declineBookingSchema>;

export const cancelBookingSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .max(BOOKING_MESSAGE_MAX_LENGTH, "Reason must not exceed 280 characters")
      .optional(),
    responsibleTeamId: z.string().uuid().optional(),
  })
  .strict();
export type CancelBookingInput = z.infer<typeof cancelBookingSchema>;

// ---------------------------------------------------------------------------
// Payment Marking Schema (Issue #31 / Spec 3.3)
// ---------------------------------------------------------------------------

export const updateBookingPaymentStatusSchema = z
  .object({
    paymentStatus: offlinePaymentStatusSchema,
  })
  .strict();
export type UpdateBookingPaymentStatusInput = z.infer<
  typeof updateBookingPaymentStatusSchema
>;

// ---------------------------------------------------------------------------
// List Query Schema
// ---------------------------------------------------------------------------

export const listBookingsQuerySchema = paginationQuerySchema
  .extend({
    role: z.enum(["organizer", "captain", "owner"]).optional(),
    status: bookingStatusSchema.optional(),
    pitchId: z.string().uuid().optional(),
    challengeId: z.string().uuid().optional(),
    teamId: z.string().uuid().optional(),
    from: utcDateTimeSchema.optional(),
    to: utcDateTimeSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict()
  .refine(
    (data) => {
      if ((data.from && !data.to) || (!data.from && data.to)) {
        return false;
      }
      return true;
    },
    {
      message: "Both from and to must be provided for date range filter",
      path: ["to"],
    },
  )
  .refine(
    (data) => {
      if (data.from && data.to) {
        return new Date(data.to).getTime() >= new Date(data.from).getTime();
      }
      return true;
    },
    {
      message: "End time must be after or equal to start time",
      path: ["to"],
    },
  )
  .refine(
    (data) => {
      if (data.from && data.to) {
        const fromDate = new Date(data.from).getTime();
        const toDate = new Date(data.to).getTime();
        return toDate - fromDate <= QUERY_RANGE_MAX_DAYS * 24 * HOUR_MS;
      }
      return true;
    },
    {
      message: `Query range cannot exceed ${QUERY_RANGE_MAX_DAYS} days`,
      path: ["to"],
    },
  );
export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>;
export type ListBookingsInput = z.input<typeof listBookingsQuerySchema>;

// ---------------------------------------------------------------------------
// Core Booking DTO Schema
// ---------------------------------------------------------------------------

export const bookingSchema = z
  .object({
    id: z.string().uuid(),
    pitchId: z.string().uuid(),
    /** Null for a tournament match. Its Organizer is the tournament's Host, and its price is 0. */
    challengeId: z.string().uuid().nullable(),
    organizerUserId: z.string().uuid(),
    challengerTeamId: z.string().uuid(),
    opponentTeamId: z.string().uuid(),
    startAt: utcDateTimeSchema,
    endAt: utcDateTimeSchema,
    priceAmountMinor: z.number().int().nonnegative().safe(),
    currency: currencyCodeSchema,
    gameOptionId: z.string().uuid().nullable().optional(),
    format: matchFormatSchema.nullable().optional(),
    durationMinutes: z.number().int().positive().nullable().optional(),
    status: bookingStatusSchema,
    paymentStatus: offlinePaymentStatusSchema,
    ownerResponseDeadline: utcDateTimeSchema,
    confirmedAt: utcDateTimeSchema.nullable(),
    declinedAt: utcDateTimeSchema.nullable(),
    cancelledAt: utcDateTimeSchema.nullable(),
    expiresAt: utcDateTimeSchema.nullable(),
    cancelledByUserId: z.string().uuid().nullable().optional(),
    responsibleTeamId: z.string().uuid().nullable().optional(),
    cancellationReason: z.string().nullable().optional(),
    isLateCancellation: z.boolean().optional(),
    createdAt: utcDateTimeSchema,
    updatedAt: utcDateTimeSchema,
  })
  .strict();
export type BookingDto = z.infer<typeof bookingSchema>;

// ---------------------------------------------------------------------------
// Booking Outcomes & Team Reliability (Milestone 10)
// ---------------------------------------------------------------------------

export const OUTCOME_QUARTER_POINTS = {
  COMPLETED: 4,
  LATE_CANCELLATION: 1,
  NO_SHOW: 0,
} as const;

export type OutcomeQuarterPointType = keyof typeof OUTCOME_QUARTER_POINTS;

export function getOutcomeQuarterPoints(
  type: BookingTeamOutcomeType,
): number | null {
  if (type === "COMPLETED") return OUTCOME_QUARTER_POINTS.COMPLETED;
  if (type === "LATE_CANCELLATION") return OUTCOME_QUARTER_POINTS.LATE_CANCELLATION;
  if (type === "NO_SHOW") return OUTCOME_QUARTER_POINTS.NO_SHOW;
  return null;
}

export const bookingTeamOutcomeTypeSchema = z.enum([
  "COMPLETED",
  "LATE_CANCELLATION",
  "NO_SHOW",
  "EXCLUDED_OWNER_CANCELLATION",
]);
export type BookingTeamOutcomeType = z.infer<typeof bookingTeamOutcomeTypeSchema>;

export const bookingTeamOutcomeStateSchema = z.enum([
  "PENDING_RESPONSE",
  "ACCEPTED",
  "DISPUTED",
  "RESOLVED",
]);
export type BookingTeamOutcomeState = z.infer<
  typeof bookingTeamOutcomeStateSchema
>;

export const bookingOutcomeDisputeStatusSchema = z.enum(["OPEN", "RESOLVED"]);
export type BookingOutcomeDisputeStatus = z.infer<
  typeof bookingOutcomeDisputeStatusSchema
>;

export const outcomeTextSchema = z
  .string()
  .trim()
  .min(1, "Text must not be empty")
  .max(500, "Text must not exceed 500 characters");

export const teamOutcomeReportEntrySchema = z
  .object({
    teamId: z.string().uuid(),
    type: bookingTeamOutcomeTypeSchema,
  })
  .strict();
export type TeamOutcomeReportEntry = z.infer<typeof teamOutcomeReportEntrySchema>;

export const reportBookingOutcomeSchema = z
  .object({
    notes: outcomeTextSchema.optional(),
    outcomes: z.array(teamOutcomeReportEntrySchema).length(2),
  })
  .strict();
export type ReportBookingOutcomeInput = z.infer<
  typeof reportBookingOutcomeSchema
>;

export const disputeBookingOutcomeSchema = z
  .object({
    reason: outcomeTextSchema,
  })
  .strict();
export type DisputeBookingOutcomeInput = z.infer<
  typeof disputeBookingOutcomeSchema
>;

export const resolveDisputeInputSchema = z
  .object({
    outcome: bookingTeamOutcomeTypeSchema,
    reason: outcomeTextSchema,
  })
  .strict();
export type ResolveDisputeInput = z.infer<typeof resolveDisputeInputSchema>;

export const resolveBookingOutcomeDisputeSchema = z
  .object({
    adjustedType: bookingTeamOutcomeTypeSchema.optional(),
    resolutionNotes: outcomeTextSchema.optional(),
  })
  .strict();
export type ResolveBookingOutcomeDisputeInput = z.infer<
  typeof resolveBookingOutcomeDisputeSchema
>;

export const bookingOutcomeDisputeSchema = z
  .object({
    id: z.string().uuid(),
    teamOutcomeId: z.string().uuid(),
    captainId: z.string().uuid(),
    reason: z.string().min(1).max(500),
    status: bookingOutcomeDisputeStatusSchema,
    createdAt: utcDateTimeSchema,
    resolvedAt: utcDateTimeSchema.nullable().optional(),
    resolvedById: z.string().uuid().nullable().optional(),
    resolutionNotes: z.string().max(500).nullable().optional(),
  })
  .strict();
export type BookingOutcomeDispute = z.infer<typeof bookingOutcomeDisputeSchema>;

export const bookingTeamOutcomeSchema = z
  .object({
    id: z.string().uuid(),
    reportId: z.string().uuid(),
    bookingId: z.string().uuid(),
    teamId: z.string().uuid(),
    type: bookingTeamOutcomeTypeSchema,
    state: bookingTeamOutcomeStateSchema,
    responseDeadline: utcDateTimeSchema,
    finalizedAt: utcDateTimeSchema.nullable().optional(),
    createdAt: utcDateTimeSchema,
    updatedAt: utcDateTimeSchema,
    dispute: bookingOutcomeDisputeSchema.nullable().optional(),
  })
  .strict();
export type BookingTeamOutcome = z.infer<typeof bookingTeamOutcomeSchema>;

export const bookingOutcomeReportSchema = z
  .object({
    id: z.string().uuid(),
    bookingId: z.string().uuid(),
    ownerId: z.string().uuid(),
    reportedAt: utcDateTimeSchema,
    notes: z.string().max(500).nullable().optional(),
    createdAt: utcDateTimeSchema.optional(),
    teamOutcomes: z.array(bookingTeamOutcomeSchema).optional(),
  })
  .strict();
export type BookingOutcomeReport = z.infer<typeof bookingOutcomeReportSchema>;

export const disputeBookingSummarySchema = z.object({
  id: z.string().uuid(),
  pitchId: z.string().uuid(),
  pitch: z.object({
    id: z.string().uuid(),
    name: z.string(),
    address: z.string().nullable().optional(),
    city: z.string(),
  }),
  startAt: utcDateTimeSchema,
  endAt: utcDateTimeSchema,
});

const disputeActorSchema = z.object({
  id: z.string().uuid(),
  displayName: z.string(),
  email: z.string().optional(),
});

export const adminBookingOutcomeDisputeSchema = bookingOutcomeDisputeSchema.extend({
  captain: disputeActorSchema.optional(),
  resolvedBy: disputeActorSchema.nullable().optional(),
  teamOutcome: bookingTeamOutcomeSchema
    .extend({
      team: z.object({
        id: z.string().uuid(),
        name: z.string(),
        logoUrl: z.string().nullable().optional(),
      }),
      booking: disputeBookingSummarySchema.extend({
        challengerTeam: z.object({ id: z.string().uuid(), name: z.string() }),
        opponentTeam: z.object({ id: z.string().uuid(), name: z.string() }),
      }),
      report: z.object({
        id: z.string().uuid(),
        ownerId: z.string().uuid(),
        owner: disputeActorSchema.optional(),
        reportedAt: utcDateTimeSchema,
        notes: z.string().max(500).nullable().optional(),
      }),
    })
    .optional(),
});
export type AdminBookingOutcomeDispute = z.infer<
  typeof adminBookingOutcomeDisputeSchema
>;

export const teamReliabilitySchema = z
  .object({
    teamId: z.string().uuid(),
    completed: z.number().int().nonnegative(),
    lateCancellations: z.number().int().nonnegative(),
    noShows: z.number().int().nonnegative(),
    resolvedCount: z.number().int().nonnegative(),
    earnedQuarterPoints: z.number().int().nonnegative(),
    percentage: z.number().int().min(0).max(100).nullable(),
    updatedAt: utcDateTimeSchema,
  })
  .strict();
export type TeamReliability = z.infer<typeof teamReliabilitySchema>;

export const teamReliabilitySummarySchema = teamReliabilitySchema
  .extend({
    label: z.enum(["NEW", "RELIABLE", "AT_RISK"]).optional(),
  })
  .strict();
export type TeamReliabilitySummary = z.infer<
  typeof teamReliabilitySummarySchema
>;

// ---------------------------------------------------------------------------
// Viewer Action Queues (Milestone 10 - T06)
// ---------------------------------------------------------------------------

export const viewerActionQueueItemSchema = z
  .object({
    id: z.string(),
    /** Absent on a Captain's challenge items (CAPTAIN_ANSWER, CAPTAIN_BOOK). */
    bookingId: z.string().uuid().optional(),
    challengeId: z.string().uuid().optional(),
    type: z.enum([
      "OWNER_CONFIRMATION",
      "OWNER_REPORT",
      "OWNER_SCORE",
      "CAPTAIN_REVIEW",
      "ADMIN_DISPUTE",
      "CAPTAIN_ANSWER",
      "CAPTAIN_BOOK",
      "CAPTAIN_BOOK_AGAIN",
      "CAPTAIN_SCORE",
      "CAPTAIN_MAJORITY",
    ]),
    title: z.string(),
    description: z.string().optional(),
    pitchId: z.string().uuid().optional(),
    pitchName: z.string().optional(),
    teamId: z.string().uuid().optional(),
    teamName: z.string().optional(),
    challengerTeamId: z.string().uuid().optional(),
    challengerTeamName: z.string().optional(),
    opponentTeamId: z.string().uuid().optional(),
    opponentTeamName: z.string().optional(),
    matchId: z.string().uuid().optional(),
    outcomeId: z.string().uuid().optional(),
    outcomeType: bookingTeamOutcomeTypeSchema.optional(),
    disputeId: z.string().uuid().optional(),
    disputeStatus: z.string().optional(),
    state: z.string().optional(),
    deadline: utcDateTimeSchema.optional(),
    canAct: z.boolean(),
    createdAt: utcDateTimeSchema,
  })
  .strict();
export type ViewerActionQueueItem = z.infer<typeof viewerActionQueueItemSchema>;

export const viewerActionQueueResponseSchema = z
  .object({
    items: z.array(viewerActionQueueItemSchema),
    ownerConfirmationsPending: z.array(viewerActionQueueItemSchema).optional(),
    ownerReportsPending: z.array(viewerActionQueueItemSchema),
    ownerScoresPending: z.array(viewerActionQueueItemSchema).optional(),
    captainReviewsPending: z.array(viewerActionQueueItemSchema),
    adminDisputesPending: z.array(viewerActionQueueItemSchema).optional(),
  })
  .strict();
export type ViewerActionQueueResponse = z.infer<
  typeof viewerActionQueueResponseSchema
>;

// ---------------------------------------------------------------------------
// Owner Action Queues (Milestone 13 - T06)
// ---------------------------------------------------------------------------

export const ownerBookingActionItemSchema = z
  .object({
    id: z.string().uuid(),
    bookingId: z.string().uuid(),
    pitchId: z.string().uuid(),
    pitchName: z.string(),
    challengerTeamId: z.string().uuid(),
    challengerTeamName: z.string(),
    opponentTeamId: z.string().uuid(),
    opponentTeamName: z.string(),
    startAt: utcDateTimeSchema,
    endAt: utcDateTimeSchema,
    priceAmountMinor: z.number().int().nonnegative(),
    currency: z.string(),
    status: z.string(),
    deadline: utcDateTimeSchema,
    createdAt: utcDateTimeSchema,
  })
  .strict();
export type OwnerBookingActionItem = z.infer<
  typeof ownerBookingActionItemSchema
>;

export const ownerOutcomeActionItemSchema = z
  .object({
    id: z.string(),
    bookingId: z.string().uuid(),
    pitchId: z.string().uuid(),
    pitchName: z.string(),
    challengerTeamId: z.string().uuid(),
    challengerTeamName: z.string(),
    opponentTeamId: z.string().uuid(),
    opponentTeamName: z.string(),
    startAt: utcDateTimeSchema,
    endAt: utcDateTimeSchema,
    status: z.string(),
    deadline: utcDateTimeSchema,
    createdAt: utcDateTimeSchema,
  })
  .strict();
export type OwnerOutcomeActionItem = z.infer<
  typeof ownerOutcomeActionItemSchema
>;

export const ownerScoreActionItemSchema = z
  .object({
    id: z.string(),
    matchId: z.string().uuid(),
    bookingId: z.string().uuid(),
    pitchId: z.string().uuid(),
    pitchName: z.string(),
    homeTeamId: z.string().uuid(),
    homeTeamName: z.string(),
    awayTeamId: z.string().uuid(),
    awayTeamName: z.string(),
    startAt: utcDateTimeSchema,
    endAt: utcDateTimeSchema,
    status: z.string(),
    deadline: utcDateTimeSchema,
    submittedRoles: z.array(z.string()),
    createdAt: utcDateTimeSchema,
  })
  .strict();
export type OwnerScoreActionItem = z.infer<
  typeof ownerScoreActionItemSchema
>;

export const ownerDisputeActionItemSchema = z
  .object({
    id: z.string().uuid(),
    disputeType: z.enum(["BOOKING_OUTCOME", "MATCH_RESULT"]),
    bookingId: z.string().uuid(),
    matchId: z.string().uuid().nullable().optional(),
    pitchId: z.string().uuid(),
    pitchName: z.string(),
    teamId: z.string().uuid().optional(),
    teamName: z.string(),
    reason: z.string(),
    status: z.string(),
    createdAt: utcDateTimeSchema,
  })
  .strict();
export type OwnerDisputeActionItem = z.infer<
  typeof ownerDisputeActionItemSchema
>;

export const ownerActionsCountsSchema = z
  .object({
    pendingBookings: z.number().int().nonnegative(),
    outcomeReportsDue: z.number().int().nonnegative(),
    scoreSubmissionsDue: z.number().int().nonnegative(),
    activeDisputes: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
  })
  .strict();
export type OwnerActionsCounts = z.infer<typeof ownerActionsCountsSchema>;

export const ownerActionsResponseSchema = z
  .object({
    pendingBookings: z.array(ownerBookingActionItemSchema),
    outcomeReportsDue: z.array(ownerOutcomeActionItemSchema),
    scoreSubmissionsDue: z.array(ownerScoreActionItemSchema),
    activeDisputes: z.array(ownerDisputeActionItemSchema),
    counts: ownerActionsCountsSchema,
  })
  .strict();
export type OwnerActionsResponse = z.infer<
  typeof ownerActionsResponseSchema
>;

// ---------------------------------------------------------------------------
// Detail Schema & Accepted Condition Comparison
// ---------------------------------------------------------------------------

export const acceptedConditionComparisonSchema = z
  .object({
    agreedFormat: z.string(),
    bookedFormat: z.string(),
    formatMatches: z.boolean(),
    agreedWindowStartAt: utcDateTimeSchema,
    agreedWindowEndAt: utcDateTimeSchema,
    bookingStartAt: utcDateTimeSchema,
    bookingEndAt: utcDateTimeSchema,
    withinWindow: z.boolean(),
    agreedOriginLat: z.number(),
    agreedOriginLng: z.number(),
    agreedRadiusKm: z.number(),
    pitchLat: z.number().nullable().optional(),
    pitchLng: z.number().nullable().optional(),
    pitchDistanceKm: z.number().nullable().optional(),
    withinRadius: z.boolean(),
  })
  .strict();
export type AcceptedConditionComparison = z.infer<typeof acceptedConditionComparisonSchema>;

export const bookingDetailSchema = bookingSchema
  .extend({
    pitch: z
      .object({
        id: z.string().uuid(),
        name: z.string(),
        address: z.string(),
        city: z.string(),
        surface: z.string(),
        photos: z.array(z.string()).default([]),
      })
      .optional(),
    challengerTeam: z
      .object({
        id: z.string().uuid(),
        name: z.string(),
        logoUrl: z.string().nullable().optional(),
      })
      .optional(),
    opponentTeam: z
      .object({
        id: z.string().uuid(),
        name: z.string(),
        logoUrl: z.string().nullable().optional(),
      })
      .optional(),
    organizerUser: z
      .object({
        id: z.string().uuid(),
        displayName: z.string(),
        email: z.string().optional(),
      })
      .optional(),
    matchId: z.string().uuid().nullable().optional(),
    viewerPermissions: z
      .object({
        canConfirm: z.boolean(),
        canDecline: z.boolean(),
        canCancel: z.boolean(),
        canReportOutcome: z.boolean().optional(),
        canAcceptOutcome: z.boolean().optional(),
        canDisputeOutcome: z.boolean().optional(),
        canMarkPayment: z.boolean().optional(),
        /** Owner may submit the score once the match has ended; match-side state (already submitted, verified) still applies. */
        canSubmitScore: z.boolean().optional(),
      })
      .optional(),
    acceptedConditions: acceptedConditionComparisonSchema.optional(),
    comparison: acceptedConditionComparisonSchema.optional(),
    outcomeReport: bookingOutcomeReportSchema.nullable().optional(),
  })
  .strict();
export type BookingDetailDto = z.infer<typeof bookingDetailSchema>;

export const paginatedBookingsSchema = z
  .object({
    items: z.array(bookingDetailSchema),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  })
  .strict();
export type PaginatedBookings = z.infer<typeof paginatedBookingsSchema>;
