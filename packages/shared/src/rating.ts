import { z } from "zod";
import { citySchema } from "./city";
import { paginationQuerySchema } from "./common";
import { teamReliabilitySummarySchema } from "./booking";
import { divisionLevelSchema } from "./division";

/** The Elo every Player starts at. A Team with no Lineup to start from does too. */
export const STARTING_ELO = 1000;

/** A Player's first rated matches, before their Elo and Division show. */
export const PLACEMENT_MATCHES = 4;

// ---------------------------------------------------------------------------
// Team Rating Summary Schema
// ---------------------------------------------------------------------------

export const teamRatingSummarySchema = z.object({
  teamId: z.string().uuid().optional(),
  /** The home city, whose ranked Teams `rank` and `rankedTeamsCount` count. */
  city: citySchema.optional(),
  rank: z.number().int().positive().nullable().optional(),
  rankedTeamsCount: z.number().int().nonnegative().optional(),
  rating: z.number().int(),
  matchesPlayed: z.number().int().nonnegative(),
  wins: z.number().int().nonnegative(),
  draws: z.number().int().nonnegative(),
  losses: z.number().int().nonnegative(),
  /** Null while the Team is Unranked. */
  division: divisionLevelSchema.nullable().optional(),
  createdAt: z.union([z.string().datetime({ offset: true }), z.date()]).optional(),
  updatedAt: z.union([z.string().datetime({ offset: true }), z.date()]).optional(),
});
export type TeamRatingSummary = z.infer<typeof teamRatingSummarySchema>;

// ---------------------------------------------------------------------------
// Player Rating Summary Schema (Spec 17)
// ---------------------------------------------------------------------------

/** `elo` and `division` are null during Placement: the hidden number is never sent. */
export const playerRatingSummarySchema = z.object({
  userId: z.string().uuid(),
  elo: z.number().int().nullable(),
  division: divisionLevelSchema.nullable(),
  ratedMatches: z.number().int().nonnegative(),
});
export type PlayerRatingSummary = z.infer<typeof playerRatingSummarySchema>;

// ---------------------------------------------------------------------------
// Promotions (Spec 18)
// ---------------------------------------------------------------------------

const promotionTeamSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  logoUrl: z.string().nullable(),
});

/** A Promotion, or a first Division, that the Player hasn't seen yet. */
export const playerPromotionSchema = z.object({
  kind: z.enum(["PROMOTION", "FIRST_DIVISION"]),
  /** The Division last seen. Null for a first Division. */
  divisionFrom: divisionLevelSchema.nullable(),
  /** The Division held now. */
  divisionTo: divisionLevelSchema,
  /** The Elo last seen. Null for a first Division: it was hidden during Placement. */
  eloFrom: z.number().int().nullable(),
  /** The Elo now. It can be below the Division's lower limit, inside the cushion. */
  eloTo: z.number().int(),
  /** The match that lifted the Player. */
  match: z.object({
    id: z.string().uuid(),
    homeTeam: promotionTeamSchema,
    awayTeam: promotionTeamSchema,
    homeScore: z.number().int().nonnegative(),
    awayScore: z.number().int().nonnegative(),
  }),
});
export type PlayerPromotion = z.infer<typeof playerPromotionSchema>;

export const playerSeenMatchesSchema = z.object({
  /** The number of the Player's latest rated match, or 0. Send this one to mark it as seen. */
  matchNumber: z.number().int().nonnegative(),
  /** How many of their rated matches the Player has seen the result of. */
  seenMatches: z.number().int().nonnegative(),
});
export type PlayerSeenMatches = z.infer<typeof playerSeenMatchesSchema>;

export const waitingPromotionSchema = playerSeenMatchesSchema.extend({
  promotion: playerPromotionSchema.nullable(),
});
export type WaitingPromotion = z.infer<typeof waitingPromotionSchema>;

export const markMatchesSeenInputSchema = z.object({
  /** The `matchNumber` the app was given, so a late call can't hide a newer Promotion. */
  matchNumber: z.number().int().positive().max(2_147_483_647),
});
export type MarkMatchesSeenInput = z.infer<typeof markMatchesSeenInputSchema>;

// ---------------------------------------------------------------------------
// Rating History Entry Schema (M12-T02)
// ---------------------------------------------------------------------------

export const ratingHistoryOpponentSummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  logoUrl: z.string().nullable().optional(),
});
export type RatingHistoryOpponentSummary = z.infer<
  typeof ratingHistoryOpponentSummarySchema
>;

export const ratingHistoryMatchSummarySchema = z.object({
  id: z.string().uuid(),
  homeScore: z.number().int().nonnegative().optional(),
  awayScore: z.number().int().nonnegative().optional(),
  verificationMethod: z.string().optional(),
});
export type RatingHistoryMatchSummary = z.infer<
  typeof ratingHistoryMatchSummarySchema
>;

export const ratingHistoryEntrySchema = z.object({
  id: z.string().uuid(),
  teamId: z.string().uuid(),
  opponentTeamId: z.string().uuid(),
  matchId: z.string().uuid(),
  ratingBefore: z.number().int(),
  expectedScore: z.union([z.number(), z.string()]),
  actualScore: z.union([z.number(), z.string()]),
  ratingChange: z.number().int(),
  ratingAfter: z.number().int(),
  createdAt: z.union([z.string().datetime({ offset: true }), z.date()]),
  opponent: ratingHistoryOpponentSummarySchema.optional(),
  match: ratingHistoryMatchSummarySchema.optional(),
});
export type RatingHistoryEntry = z.infer<typeof ratingHistoryEntrySchema>;

export const paginatedRatingHistorySchema = z.object({
  items: z.array(ratingHistoryEntrySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type PaginatedRatingHistory = z.infer<
  typeof paginatedRatingHistorySchema
>;

// ---------------------------------------------------------------------------
// Leaderboard Schemas
// ---------------------------------------------------------------------------

export const leaderboardTeamSummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  logoUrl: z.string().nullable().optional(),
  lat: z.number().nullable().optional(),
  lng: z.number().nullable().optional(),
  memberCount: z.number().int().nonnegative().optional(),
});
export type LeaderboardTeamSummary = z.infer<
  typeof leaderboardTeamSummarySchema
>;

export const leaderboardEntrySchema = z.object({
  rank: z.number().int().positive(),
  team: leaderboardTeamSummarySchema,
  rating: z.number().int(),
  matchesPlayed: z.number().int().nonnegative(),
  wins: z.number().int().nonnegative(),
  draws: z.number().int().nonnegative(),
  losses: z.number().int().nonnegative(),
  division: divisionLevelSchema.nullable().optional(),
  reliability: teamReliabilitySummarySchema.nullable().optional(),
});
export type LeaderboardEntry = z.infer<typeof leaderboardEntrySchema>;

export const leaderboardQuerySchema = paginationQuerySchema.extend({
  /** A city, in any letter case. Older apps send "algiers", or none, which means Algiers. */
  area: z.string().optional().default("algiers"),
});
export type LeaderboardQuery = z.infer<typeof leaderboardQuerySchema>;

export const paginatedLeaderboardSchema = z.object({
  items: z.array(leaderboardEntrySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type PaginatedLeaderboard = z.infer<typeof paginatedLeaderboardSchema>;

// ---------------------------------------------------------------------------
// Apply Verified Result Input Schema (M12-T03)
// ---------------------------------------------------------------------------

export const applyVerifiedResultInputSchema = z.object({
  matchId: z.string().min(1),
  homeTeamId: z.string().min(1),
  awayTeamId: z.string().min(1),
  homeScore: z.number().int().min(0),
  awayScore: z.number().int().min(0),
  verificationMethod: z.enum([
    "UNANIMOUS",
    "MAJORITY",
    "CAPTAINS_AGREED",
    "ADMIN_RESOLVED",
    "PITCH_OWNER",
  ]),
  /** The Players in each Team's kept Lineup. Empty when it kept none. */
  homePlayerIds: z.array(z.string().min(1)).default([]),
  awayPlayerIds: z.array(z.string().min(1)).default([]),
});
export type ApplyVerifiedResultInput = z.input<
  typeof applyVerifiedResultInputSchema
>;
