import { z } from "zod";
import {
  avatarUrlSchema,
  displayNameSchema,
  playerPositionSchema,
  skillLevelSchema,
  userRoleSchema,
} from "./user";

/** The password rules every account is held to, at registration and whenever it is changed. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 100;
export const passwordSchema = z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH);

export const registerSchema = z.object({
  email: z.string().email(),
  password: passwordSchema,
  displayName: displayNameSchema,
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
export type LoginInput = z.infer<typeof loginSchema>;

/**
 * Which FootConnect app is calling. Each app serves one audience:
 * the web dashboard is for Pitch Owners and Admins, the mobile app is for Players.
 */
export const clientSurfaceSchema = z.enum(["web", "mobile"]);
export type ClientSurface = z.infer<typeof clientSurfaceSchema>;

/** Wire shape of a sign-in request: credentials plus the calling app. */
export const loginRequestSchema = loginSchema.extend({
  surface: clientSurfaceSchema,
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

/** Wire shape of a registration request. Registration always creates a Player. */
export const registerRequestSchema = registerSchema.extend({
  surface: clientSurfaceSchema,
});
export type RegisterRequest = z.infer<typeof registerRequestSchema>;

/**
 * Refresh request: the calling app, plus the refresh token in the body for mobile
 * clients. The web dashboard sends its refresh token as an httpOnly cookie instead.
 */
export const refreshSchema = z.object({
  refreshToken: z.string().optional(),
  surface: clientSurfaceSchema,
});
export type RefreshInput = z.infer<typeof refreshSchema>;

/** Public, safe-to-expose user shape (never includes passwordHash). */
export const authUserSchema = z
  .object({
    id: z.string().uuid(),
    email: z.string().email(),
    displayName: displayNameSchema,
    roles: z.array(userRoleSchema),
    /** True while the account must replace its temporary password before anything else works. */
    mustChangePassword: z.boolean(),
    skillLevel: skillLevelSchema.nullable(),
    position: playerPositionSchema.nullable(),
    lat: z.number().min(-90).max(90).nullable(),
    lng: z.number().min(-180).max(180).nullable(),
    bio: z.string().max(500).nullable(),
    avatarUrl: avatarUrlSchema.nullable(),
    createdAt: z.string(),
  })
  .refine((value) => (value.lat === null) === (value.lng === null), {
    message: "Latitude and longitude must be provided together",
    path: ["lat"],
  });
export type AuthUser = z.infer<typeof authUserSchema>;

export const authResponseSchema = z.object({
  user: authUserSchema,
  accessToken: z.string(),
  /** Present for mobile clients; web receives it as an httpOnly cookie instead. */
  refreshToken: z.string().optional(),
});
export type AuthResponse = z.infer<typeof authResponseSchema>;
