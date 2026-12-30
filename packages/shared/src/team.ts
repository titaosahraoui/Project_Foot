import { z } from "zod";
import { citySchema } from "./city";
import { playerCodeSchema, playerPositionSchema, typedCodeSchema } from "./user";
import { teamReliabilitySummarySchema } from "./booking";
import { divisionLevelSchema } from "./division";
import { playerRatingSummarySchema } from "./rating";

export const teamMemberRoleSchema = z.enum(["CAPTAIN", "MEMBER"]);
export type TeamMemberRole = z.infer<typeof teamMemberRoleSchema>;

export const invitationStatusSchema = z.enum(["PENDING", "ACCEPTED", "DECLINED"]);
export type InvitationStatus = z.infer<typeof invitationStatusSchema>;

export const teamStatusSchema = z.enum(["ACTIVE", "ARCHIVED"]);
export type TeamStatus = z.infer<typeof teamStatusSchema>;

export const formatCodeSchema = z.enum(["FIVE_A_SIDE", "SEVEN_A_SIDE", "ELEVEN_A_SIDE"]);
export type FormatCode = z.infer<typeof formatCodeSchema>;

export const createTeamSchema = z.object({
  name: z.string().min(2).max(50),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  /** The home city. Older apps send none, which means Algiers. */
  city: citySchema.optional(),
});
export type CreateTeamInput = z.infer<typeof createTeamSchema>;

export const updateTeamSchema = z.object({
  name: z.string().min(2).max(50).optional(),
  logoUrl: z.string().url().nullable().optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
});
export type UpdateTeamInput = z.infer<typeof updateTeamSchema>;

/** Who a Captain invites: an email, which is all that older apps send, or a Player code. */
export const inviteSchema = z.union([
  z.object({ email: z.string().email() }),
  z.object({ playerCode: playerCodeSchema }),
]);
export type InviteInput = z.infer<typeof inviteSchema>;

export const transferCaptainSchema = z.object({
  newCaptainUserId: z.string().uuid(),
});
export type TransferCaptainInput = z.infer<typeof transferCaptainSchema>;

/** FootConnect player card (projection of active User + TeamMembership). */
export const playerCardSchema = z.object({
  userId: z.string().uuid(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  primaryPosition: playerPositionSchema.nullable().optional(),
  teamRole: teamMemberRoleSchema,
  role: teamMemberRoleSchema.optional(),
  joinedAt: z.string(),
  verifiedAppearances: z.number(),
  playerRating: playerRatingSummarySchema.optional(),
  cardTheme: z.literal("FOOTCONNECT_BASE"),
});
export type PlayerCard = z.infer<typeof playerCardSchema>;

/** Backwards-compatible alias for roster member. */
export const teamMemberSchema = playerCardSchema;
export type TeamMember = PlayerCard;

export const teamCompetitiveSummarySchema = z.object({
  rating: z.number(),
  matchesPlayed: z.number(),
  wins: z.number(),
  draws: z.number(),
  losses: z.number(),
  /** Null while the Team is Unranked. */
  division: divisionLevelSchema.nullable().optional(),
});
export type TeamCompetitiveSummary = z.infer<typeof teamCompetitiveSummarySchema>;

export const teamSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  logoUrl: z.string().nullable(),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  /** The home city. */
  city: citySchema,
  status: teamStatusSchema,
  competitive: teamCompetitiveSummarySchema,
  memberCount: z.number(),
  createdAt: z.string(),
  skillRating: z.number().optional(),
  wins: z.number().optional(),
  losses: z.number().optional(),
  reliability: teamReliabilitySummarySchema.optional().nullable(),
});
export type Team = z.infer<typeof teamSchema>;

export const teamDetailSchema = teamSchema.extend({
  members: z.array(playerCardSchema),
});
export type TeamDetail = z.infer<typeof teamDetailSchema>;

export const teamLineupSlotSchema = z.object({
  userId: z.string().uuid(),
  positionCode: z.string(),
  sortOrder: z.number().int().min(0),
});
export type TeamLineupSlot = z.infer<typeof teamLineupSlotSchema>;

export const setTeamLineupSchema = z.object({
  formationCode: z.string(),
  slots: z.array(teamLineupSlotSchema),
});
export type SetTeamLineupInput = z.infer<typeof setTeamLineupSchema>;

export const teamLineupSchema = z.object({
  id: z.string().uuid(),
  teamId: z.string().uuid(),
  format: formatCodeSchema,
  formationCode: z.string(),
  updatedById: z.string().uuid(),
  updatedAt: z.string(),
  slots: z.array(teamLineupSlotSchema),
});
export type TeamLineup = z.infer<typeof teamLineupSchema>;

/** A pending invitation as seen by the invitee. */
export const invitationSchema = z.object({
  id: z.string().uuid(),
  status: invitationStatusSchema,
  createdAt: z.string(),
  team: z.object({
    id: z.string().uuid(),
    name: z.string(),
    logoUrl: z.string().nullable(),
  }),
  inviter: z.object({
    displayName: z.string(),
  }),
});
export type Invitation = z.infer<typeof invitationSchema>;

// ---- Team links (Spec 24) ----

export const TEAM_CODE_LENGTH = 8;

/** The one answer for a code that is mistyped, expired or reset, or whose Team is archived. */
export const TEAM_CODE_NOT_WORKING =
  "This code doesn't work any more. Check it, or ask the Captain for a new one.";

/** A Team code as stored: eight characters. */
export const teamCodeSchema = typedCodeSchema(TEAM_CODE_LENGTH, TEAM_CODE_NOT_WORKING);

/** A stored Team code as people read it: `K7M4-QX9P`. */
export function formatTeamCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/** What looking up a Team code and joining with it send. */
export const teamCodeInputSchema = z.object({ code: teamCodeSchema }).strict();
export type TeamCodeInput = z.infer<typeof teamCodeInputSchema>;

/** A Team's link, for its Captain. */
export const teamLinkSchema = z.object({ code: teamCodeSchema, expiresAt: z.string() });
export type TeamLink = z.infer<typeof teamLinkSchema>;

/** What a Player sees of a Team before joining it with its code. */
export const teamLinkPreviewSchema = teamSchema
  .pick({ id: true, name: true, logoUrl: true, city: true, memberCount: true })
  .extend({
    /** Null while the Team is Unranked. */
    division: divisionLevelSchema.nullable(),
    captainName: z.string(),
    /** The viewer is in the Team already. */
    isMember: z.boolean(),
  });
export type TeamLinkPreview = z.infer<typeof teamLinkPreviewSchema>;
