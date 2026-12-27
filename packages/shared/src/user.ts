import { z } from "zod";
import { playerCitiesSchema } from "./city";

/** Mirrors the Prisma `UserRole` enum so clients don't depend on Prisma. */
export const userRoleSchema = z.enum(["PLAYER", "PITCH_OWNER", "ADMIN"]);
export type UserRole = z.infer<typeof userRoleSchema>;

/** Mirrors the Prisma `SkillLevel` enum. */
export const skillLevelSchema = z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED", "PRO"]);
export type SkillLevel = z.infer<typeof skillLevelSchema>;

export const playerPositionSchema = z.enum(["GK", "DEF", "MID", "FWD", "FLEX"]);
export type PlayerPosition = z.infer<typeof playerPositionSchema>;

export const DISPLAY_NAME_MAX_LENGTH = 50;
export const displayNameSchema = z.string().trim().min(1).max(DISPLAY_NAME_MAX_LENGTH);

export const avatarUrlSchema = z
  .string()
  .url()
  .refine((value) => new URL(value).protocol === "https:", {
    message: "Avatar URL must use HTTPS",
  });

function hasPairedCoordinates(value: { lat?: number | null; lng?: number | null }) {
  const hasLat = value.lat !== undefined;
  const hasLng = value.lng !== undefined;
  if (hasLat !== hasLng) return false;
  return !hasLat || (value.lat === null) === (value.lng === null);
}

/** Editable profile fields. All optional; `null` clears a value. */
export const updateProfileSchema = z
  .object({
    displayName: displayNameSchema.optional(),
    position: playerPositionSchema.nullable().optional(),
    skillLevel: skillLevelSchema.nullable().optional(),
    bio: z.string().max(500).nullable().optional(),
    lat: z.number().min(-90).max(90).nullable().optional(),
    lng: z.number().min(-180).max(180).nullable().optional(),
    avatarUrl: avatarUrlSchema.nullable().optional(),
    cities: playerCitiesSchema.optional(),
  })
  .refine(hasPairedCoordinates, {
    message: "Latitude and longitude must be provided together",
    path: ["lat"],
  });
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

/**
 * A Player code as stored: six characters, none of which look alike. A typed one may be in any
 * case, with spaces or dashes. `generate_player_code()` in the database uses the same characters.
 */
export const playerCodeSchema = z
  .string()
  .transform((typed) => typed.replace(/[\s\-–—]/g, "").toUpperCase())
  .pipe(z.string().regex(/^[34679ACDEFGHJKMNPQRTVWXY]{6}$/, "Enter a Player code like K7M-4QX"));

/** A stored Player code as people read it: `K7M-4QX`. */
export function formatPlayerCode(code: string): string {
  return `${code.slice(0, 3)}-${code.slice(3)}`;
}

/** What the app shows in place of a Player who deleted their account. */
export const DELETED_PLAYER_NAME = "Deleted player";

/**
 * Deletes the signed-in Player's account for good. `newCaptains` names one Player for each Team
 * they captain that has other Players, and nobody for the Teams they are alone in.
 */
export const deleteAccountSchema = z
  .object({
    password: z.string().min(1),
    newCaptains: z
      .array(z.object({ teamId: z.string().uuid(), userId: z.string().uuid() }).strict())
      .default([])
      .refine((choices) => new Set(choices.map((c) => c.teamId)).size === choices.length, {
        message: "Choose one new Captain for each Team",
      }),
  })
  .strict();
export type DeleteAccountInput = z.input<typeof deleteAccountSchema>;
export type DeleteAccountDto = z.output<typeof deleteAccountSchema>;


/** A Pitch Owner account as Admins see it. Never carries a password or its hash. */
export const pitchOwnerAccountSchema = z.object({
  // Not .uuid(): the dev seed's owners have ids like "owner001-0000-4000-8000-...", which are not hex.
  id: z.string().min(1),
  email: z.string().email(),
  displayName: displayNameSchema,
  createdAt: z.string(),
  mustChangePassword: z.boolean(),
});
export type PitchOwnerAccount = z.infer<typeof pitchOwnerAccountSchema>;

/** One email is one account whatever its capitalisation, so emails are trimmed and lowercased before they are validated. */
export const emailSchema = z.string().trim().toLowerCase().email();

/** Admin input. No password here: FootConnect generates a temporary one and the owner replaces it at first sign-in. */
export const createPitchOwnerSchema = z
  .object({
    email: emailSchema,
    displayName: displayNameSchema,
  })
  .strict();
export type CreatePitchOwnerDto = z.infer<typeof createPitchOwnerSchema>;

/** The new account and its temporary password, which is shown to the Admin once and never returned again. */
export const createPitchOwnerResponseSchema = z.object({
  pitchOwner: pitchOwnerAccountSchema,
  temporaryPassword: z.string(),
});
export type CreatePitchOwnerResponse = z.infer<typeof createPitchOwnerResponseSchema>;

/** Every Pitch Owner account, newest first, for the Admin's Pitch Owners page. */
export const pitchOwnerListResponseSchema = z.object({
  pitchOwners: z.array(pitchOwnerAccountSchema),
});
export type PitchOwnerListResponse = z.infer<typeof pitchOwnerListResponseSchema>;

/** A reset returns the same thing as a creation: the account and a new temporary password, shown once. */
export const resetPitchOwnerPasswordResponseSchema = createPitchOwnerResponseSchema;
export type ResetPitchOwnerPasswordResponse = CreatePitchOwnerResponse;
