import { z } from "zod";
import { matchFormatSchema, tournamentStageSchema, utcDateTimeSchema } from "./domain";
import {
  disputeBookingSummarySchema,
  offlinePaymentStatusSchema,
} from "./booking";
import { paginationQuerySchema } from "./common";
import { divisionLevelSchema } from "./division";
import { playerPositionSchema } from "./user";

export const matchStatusSchema = z.enum([
  "SCHEDULED",
  "AWAITING_RESULTS",
  "CONSENSUS_PENDING",
  "VERIFIED",
  "DISPUTED",
  "CANCELLED",
  "NO_SHOW",
]);
export type MatchStatus = z.infer<typeof matchStatusSchema>;

export const matchParticipantRoleSchema = z.enum(["HOME", "AWAY"]);
export type MatchParticipantRole = z.infer<typeof matchParticipantRoleSchema>;

export const matchParticipantSchema = z.object({
  id: z.string().uuid(),
  matchId: z.string().uuid(),
  teamId: z.string().uuid(),
  captainId: z.string().uuid(),
  role: matchParticipantRoleSchema,
  createdAt: z.string().datetime({ offset: true }),
});
export type MatchParticipant = z.infer<typeof matchParticipantSchema>;

export const scheduledMatchSummarySchema = z.object({
  id: z.string().uuid(),
  bookingId: z.string().uuid(),
  homeTeamId: z.string().uuid(),
  awayTeamId: z.string().uuid(),
  homeCaptainId: z.string().uuid(),
  awayCaptainId: z.string().uuid(),
  pitchOwnerId: z.string().uuid(),
  startAt: z.string().datetime({ offset: true }),
  endAt: z.string().datetime({ offset: true }),
  format: matchFormatSchema,
  status: matchStatusSchema,
  createdAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
  participants: z.array(matchParticipantSchema).optional(),
});
export type ScheduledMatchSummary = z.infer<typeof scheduledMatchSummarySchema>;

export const scheduleMatchFromBookingSchema = z.object({
  bookingId: z.string().uuid(),
  homeTeamId: z.string().uuid().optional(),
  awayTeamId: z.string().uuid().optional(),
  challengerTeamId: z.string().uuid().optional(),
  opponentTeamId: z.string().uuid().optional(),
  homeCaptainId: z.string().uuid().optional(),
  awayCaptainId: z.string().uuid().optional(),
  pitchOwnerId: z.string().uuid(),
  startAt: z.union([z.string().datetime({ offset: true }), z.date()]),
  endAt: z.union([z.string().datetime({ offset: true }), z.date()]),
  format: matchFormatSchema,
});
export type ScheduleMatchFromBookingInput = z.infer<
  typeof scheduleMatchFromBookingSchema
>;

// ---------------------------------------------------------------------------
// Match Summary & Detail (M09-T01)
// ---------------------------------------------------------------------------

export const matchTeamSummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  logoUrl: z.string().nullable().optional(),
  elo: z.number().int(),
});
export type MatchTeamSummary = z.infer<typeof matchTeamSummarySchema>;

export const matchPitchSummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  address: z.string().nullable().optional(),
  city: z.string(),
  surface: z.string(),
  format: z.string().optional(),
  latitude: z.number(),
  longitude: z.number(),
});
export type MatchPitchSummary = z.infer<typeof matchPitchSummarySchema>;

export const matchCaptainSummarySchema = z.object({
  id: z.string().uuid(),
  displayName: z.string(),
});
export type MatchCaptainSummary = z.infer<typeof matchCaptainSummarySchema>;

export const matchViewerActionsSchema = z.object({
  canSubmitLineup: z.boolean().default(false),
  lineupDeadline: z.string().datetime({ offset: true }).nullable().optional(),
  canCancel: z.boolean().default(false),
  canSubmitResult: z.boolean().default(false),
  /** When the score closes: the consensus window's end, otherwise the scheduled end plus the submission window. Null once the match can't take a score. */
  resultDeadline: z.string().datetime({ offset: true }).nullable().optional(),
  canDispute: z.boolean().default(false),
  role: z.string().default("NONE"),
  allowedActions: z.array(z.string()).default([]),
});
export type MatchViewerActions = z.infer<typeof matchViewerActionsSchema>;

// ---------------------------------------------------------------------------
// Replies (Spec 22): whether each Player will play
// ---------------------------------------------------------------------------

export const matchReplyAnswerSchema = z.enum(["IN", "OUT"]);
export type MatchReplyAnswer = z.infer<typeof matchReplyAnswerSchema>;

export const matchReplySchema = z.object({
  answer: matchReplyAnswerSchema,
  /** The Captain answered for the Player. */
  setByCaptain: z.boolean(),
  updatedAt: z.string().datetime({ offset: true }),
});
export type MatchReply = z.infer<typeof matchReplySchema>;

/** The Team's active Players by their Reply. */
export const matchReplyCountsSchema = z.object({
  in: z.number().int().nonnegative(),
  out: z.number().int().nonnegative(),
  noReply: z.number().int().nonnegative(),
});
export type MatchReplyCounts = z.infer<typeof matchReplyCountsSchema>;

export const setMatchReplySchema = z.object({ answer: matchReplyAnswerSchema }).strict();
export type SetMatchReplyInput = z.infer<typeof setMatchReplySchema>;

/** Every active Player of one Team with their Reply, or null before they answer. */
export const matchTeamRepliesSchema = z.object({
  matchId: z.string().uuid(),
  teamId: z.string().uuid(),
  counts: matchReplyCountsSchema,
  players: z.array(
    z.object({
      userId: z.string().uuid(),
      displayName: z.string(),
      avatarUrl: z.string().nullable(),
      reply: matchReplySchema.nullable(),
    }),
  ),
});
export type MatchTeamReplies = z.infer<typeof matchTeamRepliesSchema>;

/** The viewer's own Reply for one of their Teams in a match, and that Team's counts. */
export const viewerMatchRepliesSchema = z.object({
  teamId: z.string().uuid(),
  reply: matchReplySchema.nullable(),
  counts: matchReplyCountsSchema,
});
export type ViewerMatchReplies = z.infer<typeof viewerMatchRepliesSchema>;

/** The tournament a match belongs to, and its stage of it. */
export const matchTournamentSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  stage: tournamentStageSchema,
  /** A to D, for a group match. */
  group: z.string().nullable(),
});
export type MatchTournament = z.infer<typeof matchTournamentSchema>;

export const matchSummarySchema = z.object({
  id: z.string().uuid(),
  bookingId: z.string().uuid(),
  homeTeamId: z.string().uuid(),
  awayTeamId: z.string().uuid(),
  homeCaptainId: z.string().uuid(),
  awayCaptainId: z.string().uuid(),
  pitchOwnerId: z.string().uuid(),
  startAt: z.string().datetime({ offset: true }),
  endAt: z.string().datetime({ offset: true }),
  format: matchFormatSchema,
  status: matchStatusSchema,
  createdAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
  homeTeam: matchTeamSummarySchema,
  awayTeam: matchTeamSummarySchema,
  pitch: matchPitchSummarySchema,
  homeCaptain: matchCaptainSummarySchema,
  awayCaptain: matchCaptainSummarySchema,
  algiersDateLabel: z.string(),
  algiersTimeRangeLabel: z.string(),
  algiersKickoffLabel: z.string(),
  priceAmountMinor: z.number().int().nonnegative(),
  currency: z.string().default("DZD"),
  paymentStatus: offlinePaymentStatusSchema,
  /**
   * One entry for each Team of the match the viewer is in now: two for a Player in both. Missing
   * for everyone else, and from an API without Replies.
   */
  viewerReplies: z.array(viewerMatchRepliesSchema).optional(),
  /** Missing for an ordinary match, which has a challenge instead. */
  tournament: matchTournamentSchema.optional(),
});
export type MatchSummary = z.infer<typeof matchSummarySchema>;

const matchDetailTeamSchema = matchTeamSummarySchema.extend({
  ratingBefore: z.number().int().optional(),
  ratingAfter: z.number().int().optional(),
  ratingChange: z.number().int().optional(),
});

/**
 * What a Verified Result did to the viewer's own Player Elo. Matches 1 to 3 hide both numbers.
 * Match 4 sends only `after`: the change would give away the Elo before it.
 */
export const viewerPlayerRatingSchema = z.object({
  matchNumber: z.number().int().positive(),
  change: z.number().int().nullable(),
  after: z.number().int().nullable(),
  /** The Division before the match. Null up to match 4, and for matches from before Spec 18. */
  divisionBefore: divisionLevelSchema.nullable().optional(),
  /**
   * The Division after the match. Null for matches 1 to 3. A match from before Spec 18 can have
   * one with no `divisionBefore`: only match 4 is a first Division.
   */
  divisionAfter: divisionLevelSchema.nullable().optional(),
});
export type ViewerPlayerRating = z.infer<typeof viewerPlayerRatingSchema>;

export const matchDetailSchema = matchSummarySchema.extend({
  homeTeam: matchDetailTeamSchema,
  awayTeam: matchDetailTeamSchema,
  pitchOwner: matchCaptainSummarySchema,
  participants: z.array(matchParticipantSchema),
  viewerActions: matchViewerActionsSchema,
  /** Only on a Verified match. Null when the viewer wasn't rated. */
  viewerPlayerRating: viewerPlayerRatingSchema.nullable().optional(),
});
export type MatchDetail = z.infer<typeof matchDetailSchema>;

// Query & Pagination Schemas
export const listMatchesQuerySchema = paginationQuerySchema.extend({
  state: z.enum(["upcoming", "past"]).optional(),
  pitchId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
export type ListMatchesQuery = z.infer<typeof listMatchesQuerySchema>;

export const paginatedMatchesResponseSchema = z.object({
  items: z.array(matchSummarySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type PaginatedMatches = z.infer<typeof paginatedMatchesResponseSchema>;

// Timezone & Formatting Helpers
export function formatMatchAlgiersLabels(
  startAt: Date | string,
  endAt: Date | string,
): {
  algiersDateLabel: string;
  algiersTimeRangeLabel: string;
  algiersKickoffLabel: string;
} {
  const s = typeof startAt === "string" ? new Date(startAt) : startAt;
  const e = typeof endAt === "string" ? new Date(endAt) : endAt;

  const dateLabel = s.toLocaleDateString("en-US", {
    timeZone: "Africa/Algiers",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const startTime = s.toLocaleTimeString("en-GB", {
    timeZone: "Africa/Algiers",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const endTime = e.toLocaleTimeString("en-GB", {
    timeZone: "Africa/Algiers",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  return {
    algiersDateLabel: dateLabel,
    algiersTimeRangeLabel: `${startTime} – ${endTime}`,
    algiersKickoffLabel: startTime,
  };
}

// ---------------------------------------------------------------------------
// Match Lineups (M09-T02)
// ---------------------------------------------------------------------------

export const matchLineupSlotInputSchema = z.object({
  userId: z.string().uuid(),
  positionCode: z.string().min(1).max(10),
  sortOrder: z.number().int().min(0),
});
export type MatchLineupSlotInput = z.infer<typeof matchLineupSlotInputSchema>;

export const submitMatchLineupSchema = z
  .object({
    formationCode: z.string().min(1).max(20),
    slots: z.array(matchLineupSlotInputSchema).optional(),
    players: z.array(matchLineupSlotInputSchema).optional(),
    reason: z.string().max(280).optional(),
    replace: z.boolean().optional(),
  })
  .refine((data) => data.slots !== undefined || data.players !== undefined, {
    message: "Either slots or players must be provided",
  });
export type SubmitMatchLineupInput = z.infer<typeof submitMatchLineupSchema>;

export const replaceMatchLineupSchema = z
  .object({
    formationCode: z.string().min(1).max(20),
    slots: z.array(matchLineupSlotInputSchema).optional(),
    players: z.array(matchLineupSlotInputSchema).optional(),
    reason: z.string().max(280).optional(),
  })
  .refine((data) => data.slots !== undefined || data.players !== undefined, {
    message: "Either slots or players must be provided",
  });
export type ReplaceMatchLineupInput = z.infer<typeof replaceMatchLineupSchema>;

export const matchLineupPlayerSchema = z.object({
  id: z.string().uuid(),
  snapshotId: z.string().uuid(),
  userId: z.string().uuid(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  primaryPosition: playerPositionSchema.nullable().optional(),
  positionCode: z.string(),
  sortOrder: z.number().int().min(0),
});
export type MatchLineupPlayer = z.infer<typeof matchLineupPlayerSchema>;

export const matchLineupSnapshotSchema = z.object({
  id: z.string().uuid(),
  matchId: z.string().uuid(),
  teamId: z.string().uuid(),
  formationCode: z.string(),
  submittedById: z.string().uuid(),
  submittedAt: z.string().datetime({ offset: true }),
  version: z.number().int().positive().default(1),
  isCurrent: z.boolean().default(true),
  replacedAt: z.string().datetime({ offset: true }).nullable().optional(),
  replacedById: z.string().uuid().nullable().optional(),
  replacementReason: z.string().nullable().optional(),
  players: z.array(matchLineupPlayerSchema),
});
export type MatchLineupSnapshot = z.infer<typeof matchLineupSnapshotSchema>;

// ---------------------------------------------------------------------------
// Match Lineup Views & Workflow (M09-T03)
// ---------------------------------------------------------------------------

export const putMatchLineupSchema = submitMatchLineupSchema;
export type PutMatchLineupInput = SubmitMatchLineupInput;

export const matchTeamLineupViewSchema = z.object({
  teamId: z.string().uuid(),
  current: matchLineupSnapshotSchema.nullable(),
  lineup: matchLineupSnapshotSchema.nullable().optional(),
  history: z.array(matchLineupSnapshotSchema).optional(),
});
export type MatchTeamLineupView = z.infer<typeof matchTeamLineupViewSchema>;

export const matchLineupsResponseSchema = z.object({
  matchId: z.string().uuid(),
  homeTeamId: z.string().uuid(),
  awayTeamId: z.string().uuid(),
  homeTeam: matchTeamLineupViewSchema,
  awayTeam: matchTeamLineupViewSchema,
  lineups: z.array(matchTeamLineupViewSchema),
});
export type MatchLineupsResponse = z.infer<typeof matchLineupsResponseSchema>;

// ---------------------------------------------------------------------------
// Match Result Consensus & Verification (Milestone 11)
// ---------------------------------------------------------------------------

/** Each party submits the score within this many hours after the match ends. */
export const MATCH_RESULT_SUBMISSION_WINDOW_HOURS = 48;
export const MATCH_SCORE_MIN = 0;
export const MATCH_SCORE_MAX = 99;

export const matchScoreSchema = z
  .number()
  .int()
  .min(MATCH_SCORE_MIN)
  .max(MATCH_SCORE_MAX);

export const matchResultSubmitterRoleSchema = z.enum([
  "HOME_CAPTAIN",
  "AWAY_CAPTAIN",
  "PITCH_OWNER",
]);
export type MatchResultSubmitterRole = z.infer<
  typeof matchResultSubmitterRoleSchema
>;

export const resultVerificationMethodSchema = z.enum([
  "UNANIMOUS",
  "MAJORITY",
  "CAPTAINS_AGREED",
  "ADMIN_RESOLVED",
  /** A tournament match whose score nobody disputed (ADR 0012). */
  "PITCH_OWNER",
]);
export type ResultVerificationMethod = z.infer<
  typeof resultVerificationMethodSchema
>;

export const matchResultDisputeStatusSchema = z.enum(["OPEN", "RESOLVED"]);
export type MatchResultDisputeStatus = z.infer<
  typeof matchResultDisputeStatusSchema
>;

/** The penalties after a knockout match of a tournament that ended level. Somebody always wins them. */
export const shootoutSchema = z
  .object({ homeScore: matchScoreSchema, awayScore: matchScoreSchema })
  .strict()
  .refine(({ homeScore, awayScore }) => homeScore !== awayScore, { message: "A shootout has a winner" });
export type Shootout = z.infer<typeof shootoutSchema>;

export const matchResultSubmissionSchema = z.object({
  id: z.string().uuid(),
  matchId: z.string().uuid(),
  submitterUserId: z.string().uuid(),
  role: matchResultSubmitterRoleSchema,
  homeScore: matchScoreSchema,
  awayScore: matchScoreSchema,
  /** What a Captain gave for a knockout match of a tournament that ended level. */
  shootout: shootoutSchema.nullable().optional(),
  submittedAt: z.union([z.string().datetime({ offset: true }), z.date()]),
});
export type MatchResultSubmission = z.infer<typeof matchResultSubmissionSchema>;

export const submitMatchResultInputSchema = z.object({
  homeScore: matchScoreSchema,
  awayScore: matchScoreSchema,
  /** For a Captain asked for the score of a knockout match of a tournament that ended level. */
  shootout: shootoutSchema.optional(),
});
export type SubmitMatchResultInput = z.infer<
  typeof submitMatchResultInputSchema
>;

type ScoreWithShootout = { homeScore: number; awayScore: number; shootout?: Shootout };
const hasShootoutOnlyWhenLevel = ({ homeScore, awayScore, shootout }: ScoreWithShootout) =>
  !shootout || homeScore === awayScore;
const ONLY_WHEN_LEVEL = { message: "Only a level score has a shootout", path: ["shootout"] };

/** The Pitch Owner's score of a tournament match. A knockout match that ended level needs its shootout. */
export const tournamentScoreInputSchema = z
  .object({
    homeScore: matchScoreSchema,
    awayScore: matchScoreSchema,
    shootout: shootoutSchema.optional(),
  })
  .strict()
  .refine(hasShootoutOnlyWhenLevel, ONLY_WHEN_LEVEL);
export type TournamentScoreInput = z.infer<typeof tournamentScoreInputSchema>;

export const matchResultSchema = z.object({
  id: z.string().uuid(),
  matchId: z.string().uuid(),
  homeScore: matchScoreSchema,
  awayScore: matchScoreSchema,
  verificationMethod: resultVerificationMethodSchema,
  verifiedAt: z.union([z.string().datetime({ offset: true }), z.date()]),
  verifiedById: z.string().uuid().nullable().optional(),
  ratingAppliedAt: z
    .union([z.string().datetime({ offset: true }), z.date()])
    .nullable()
    .optional(),
});
export type MatchResult = z.infer<typeof matchResultSchema>;

export const matchResultDisputeSchema = z.object({
  id: z.string().uuid(),
  matchId: z.string().uuid(),
  openedById: z.string().uuid().nullable().optional(),
  reason: z.string().min(1).max(500),
  status: matchResultDisputeStatusSchema.default("OPEN"),
  resolutionNotes: z.string().max(500).nullable().optional(),
  resolvedAt: z.union([z.string().datetime({ offset: true }), z.date()]).nullable().optional(),
  resolvedById: z.string().uuid().nullable().optional(),
  resolvedHomeScore: matchScoreSchema.nullable().optional(),
  resolvedAwayScore: matchScoreSchema.nullable().optional(),
  createdAt: z.union([z.string().datetime({ offset: true }), z.date()]),
  updatedAt: z.union([z.string().datetime({ offset: true }), z.date()]),
});
export type MatchResultDispute = z.infer<typeof matchResultDisputeSchema>;

export const disputeMatchResultInputSchema = z
  .object({
    reason: z.string().trim().min(1).max(500),
  })
  .strict();
export type DisputeMatchResultInput = z.infer<
  typeof disputeMatchResultInputSchema
>;

export const disputeMatchResultSchema = disputeMatchResultInputSchema;

export const resolveMatchResultDisputeInputSchema = z
  .object({
    homeScore: matchScoreSchema,
    awayScore: matchScoreSchema,
    /** Only for a knockout match of a tournament. Without one, the shootout entered before stays. */
    shootout: shootoutSchema.optional(),
    reason: z.string().trim().min(1).max(500),
  })
  .strict()
  .refine(hasShootoutOnlyWhenLevel, ONLY_WHEN_LEVEL);
export const resolveMatchResultDisputeSchema =
  resolveMatchResultDisputeInputSchema;
export type ResolveMatchResultDisputeInput = z.infer<
  typeof resolveMatchResultDisputeInputSchema
>;

export const matchConsensusWindowStatusSchema = z.enum([
  "OPEN",
  "DISPUTED",
  "VERIFIED",
]);
export type MatchConsensusWindowStatus = z.infer<
  typeof matchConsensusWindowStatusSchema
>;

export const matchConsensusWindowSchema = z.object({
  id: z.string().uuid(),
  matchId: z.string().uuid(),
  proposedHomeScore: matchScoreSchema,
  proposedAwayScore: matchScoreSchema,
  dissentingRole: matchResultSubmitterRoleSchema.nullable().optional(),
  opensAt: z.union([z.string().datetime({ offset: true }), z.date()]),
  closesAt: z.union([z.string().datetime({ offset: true }), z.date()]),
  status: matchConsensusWindowStatusSchema.default("OPEN"),
  createdAt: z.union([z.string().datetime({ offset: true }), z.date()]),
  updatedAt: z.union([z.string().datetime({ offset: true }), z.date()]),
});
export type MatchConsensusWindow = z.infer<typeof matchConsensusWindowSchema>;

export const adminMatchResultDisputeSchema = matchResultDisputeSchema.extend({
  openedById: z.string().uuid().nullable(),
  createdAt: utcDateTimeSchema,
  updatedAt: utcDateTimeSchema,
  resolvedAt: utcDateTimeSchema.nullable().optional(),
  openedBy: matchCaptainSummarySchema.nullable().optional(),
  resolvedBy: matchCaptainSummarySchema.nullable().optional(),
  match: z
    .object({
      id: z.string().uuid(),
      bookingId: z.string().uuid(),
      startAt: utcDateTimeSchema,
      endAt: utcDateTimeSchema,
      format: matchFormatSchema,
      status: matchStatusSchema,
      homeTeam: z.object({ id: z.string().uuid(), name: z.string() }),
      awayTeam: z.object({ id: z.string().uuid(), name: z.string() }),
      homeCaptain: matchCaptainSummarySchema,
      awayCaptain: matchCaptainSummarySchema,
      pitchOwner: matchCaptainSummarySchema,
      booking: disputeBookingSummarySchema.optional(),
      resultSubmissions: z.array(
        matchResultSubmissionSchema.extend({
          submittedAt: utcDateTimeSchema,
        }),
      ),
      result: matchResultSchema
        .extend({
          verifiedAt: utcDateTimeSchema,
        })
        .nullable()
        .optional(),
      consensusWindow: matchConsensusWindowSchema
        .extend({
          opensAt: utcDateTimeSchema,
          closesAt: utcDateTimeSchema,
          createdAt: utcDateTimeSchema.optional(),
          updatedAt: utcDateTimeSchema.optional(),
        })
        .nullable()
        .optional(),
    })
    .nullable()
    .optional(),
});
export type AdminMatchResultDispute = z.infer<
  typeof adminMatchResultDisputeSchema
>;

// Hidden viewer response types:
// Before a viewer submits, return only submitted role count;
// after submission or consensus closure, return allowed details.

export const matchResultViewerPendingViewSchema = z.object({
  matchId: z.string().uuid(),
  viewerRole: matchResultSubmitterRoleSchema.nullable(),
  hasViewerSubmitted: z.literal(false),
  submittedRoleCount: z.number().int().min(0).max(3),
  submittedRoles: z.array(matchResultSubmitterRoleSchema),
  status: matchStatusSchema,
  mySubmission: z.null(),
  result: z.null(),
  dispute: matchResultDisputeSchema.nullable().optional(),
  consensusWindow: matchConsensusWindowSchema.nullable().optional(),
});
export type MatchResultViewerPendingView = z.infer<
  typeof matchResultViewerPendingViewSchema
>;

export const matchResultViewerSubmittedViewSchema = z.object({
  matchId: z.string().uuid(),
  viewerRole: matchResultSubmitterRoleSchema.nullable(),
  hasViewerSubmitted: z.literal(true),
  submittedRoleCount: z.number().int().min(0).max(3),
  submittedRoles: z.array(matchResultSubmitterRoleSchema),
  status: matchStatusSchema,
  mySubmission: matchResultSubmissionSchema,
  result: matchResultSchema.nullable().optional(),
  dispute: matchResultDisputeSchema.nullable().optional(),
  consensusWindow: matchConsensusWindowSchema.nullable().optional(),
  allSubmissions: z.array(matchResultSubmissionSchema).optional(),
});
export type MatchResultViewerSubmittedView = z.infer<
  typeof matchResultViewerSubmittedViewSchema
>;

export const matchResultViewerClosedViewSchema = z.object({
  matchId: z.string().uuid(),
  viewerRole: matchResultSubmitterRoleSchema.nullable(),
  hasViewerSubmitted: z.boolean(),
  submittedRoleCount: z.number().int().min(0).max(3),
  submittedRoles: z.array(matchResultSubmitterRoleSchema),
  status: matchStatusSchema,
  mySubmission: matchResultSubmissionSchema.nullable().optional(),
  result: matchResultSchema.nullable().optional(),
  dispute: matchResultDisputeSchema.nullable().optional(),
  consensusWindow: matchConsensusWindowSchema.nullable().optional(),
  allSubmissions: z.array(matchResultSubmissionSchema),
});
export type MatchResultViewerClosedView = z.infer<
  typeof matchResultViewerClosedViewSchema
>;

export const matchResultViewerStateSchema = z.object({
  matchId: z.string().uuid(),
  viewerRole: matchResultSubmitterRoleSchema.nullable(),
  hasViewerSubmitted: z.boolean(),
  submittedRoleCount: z.number().int().min(0).max(3),
  submittedRoles: z.array(matchResultSubmitterRoleSchema),
  status: matchStatusSchema,
  mySubmission: matchResultSubmissionSchema.nullable().optional(),
  result: matchResultSchema.nullable().optional(),
  dispute: matchResultDisputeSchema.nullable().optional(),
  consensusWindow: matchConsensusWindowSchema.nullable().optional(),
  allSubmissions: z.array(matchResultSubmissionSchema).optional(),
  /** Only for a tournament match. Null when it had none. */
  shootout: shootoutSchema.nullable().optional(),
});
export type MatchResultViewerState = z.infer<
  typeof matchResultViewerStateSchema
>;

export function formatMatchResultViewerState(params: {
  matchId: string;
  status: MatchStatus;
  viewerRole: MatchResultSubmitterRole | null;
  submissions: MatchResultSubmission[];
  result?: MatchResult | null;
  dispute?: MatchResultDispute | null;
  consensusWindow?: MatchConsensusWindow | null;
  /** For a tournament match: nothing is hidden, and either Captain can dispute the score (ADR 0012). */
  tournament?: { shootout: Shootout | null } | null;
}): MatchResultViewerState {
  const {
    matchId,
    status,
    viewerRole,
    submissions,
    result = null,
    dispute = null,
    consensusWindow = null,
    tournament = null,
  } = params;

  const mySubmission = viewerRole
    ? submissions.find((s) => s.role === viewerRole) ?? null
    : null;
  const hasViewerSubmitted = mySubmission !== null;
  const submittedRoleCount = submissions.length;
  const submittedRoles = submissions.map((s) => s.role);
  const isConsensusClosed =
    result !== null || status === "VERIFIED" || status === "DISPUTED";

  if (tournament || isConsensusClosed) {
    const everything = {
      matchId,
      viewerRole,
      hasViewerSubmitted,
      submittedRoleCount,
      submittedRoles,
      status,
      mySubmission,
      result,
      dispute,
      consensusWindow,
      allSubmissions: submissions,
    };
    if (!tournament) return everything;
    // The apps offer Dispute to the role the window names.
    const isDisputable =
      consensusWindow?.status === "OPEN" && (viewerRole === "HOME_CAPTAIN" || viewerRole === "AWAY_CAPTAIN");
    return {
      ...everything,
      consensusWindow: isDisputable ? { ...consensusWindow, dissentingRole: viewerRole } : consensusWindow,
      shootout: tournament.shootout,
    };
  }

  if (hasViewerSubmitted) {
    return {
      matchId,
      viewerRole,
      hasViewerSubmitted: true,
      submittedRoleCount,
      submittedRoles,
      status,
      mySubmission,
      result: null,
      dispute,
      consensusWindow,
    };
  }

  return {
    matchId,
    viewerRole,
    hasViewerSubmitted: false,
    submittedRoleCount,
    submittedRoles,
    status,
    mySubmission: null,
    result: null,
    dispute: null,
    consensusWindow: null,
  };
}
