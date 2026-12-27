import { z } from "zod";
import { citySchema } from "./city";
import {
  avatarUrlSchema,
  displayNameSchema,
  emailSchema,
  playerCodeSchema,
  playerPositionSchema,
  skillLevelSchema,
  userRoleSchema,
} from "./user";

/** The password rules every account is held to, at registration and whenever it is changed. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 100;
export const passwordSchema = z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH);

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  displayName: displayNameSchema,
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1),
});
export type LoginInput = z.infer<typeof loginSchema>;

/**
 * Which FootConnect app is calling. Each app serves one audience:
 * the desktop dashboard is for Pitch Owners and Admins, the mobile app is for Players.
 * Both hold their own refresh token; the API never sets a cookie.
 */
export const clientSurfaceSchema = z.enum(["desktop", "mobile"]);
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
 * Refresh request: the calling app and its refresh token. The token is read from the body only;
 * a request without one is refused with 401.
 */
export const refreshSchema = z.object({
  refreshToken: z.string().optional(),
  surface: clientSurfaceSchema,
});
export type RefreshInput = z.infer<typeof refreshSchema>;

/** Sign-out request: the refresh token to revoke, in the body. Without one, nothing is revoked. */
export const logoutSchema = z.object({
  refreshToken: z.string().optional(),
});
export type LogoutInput = z.infer<typeof logoutSchema>;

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
    /** Where the Player plays, in the order they chose. Empty until the app has asked. */
    cities: z.array(citySchema),
    /** What a Captain types to invite this Player. Null for Pitch Owners and Admins. */
    playerCode: playerCodeSchema.nullable(),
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
  /**
   * The desktop and mobile apps keep this token and send it back in the body to refresh or
   * sign out. It is only ever returned in the body, never as a cookie.
   */
  refreshToken: z.string().optional(),
});
export type AuthResponse = z.infer<typeof authResponseSchema>;


/** Replace the password. The current one must be given, and the new one must differ from it. */
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: passwordSchema,
  })
  .strict()
  .refine((input) => input.currentPassword !== input.newPassword, {
    message: "New password must be different from the current password",
    path: ["newPassword"],
  });
export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;

/**
 * The server message for an account that belongs on another FootConnect app
 * (Players on mobile, Pitch Owners and Admins on the dashboard), if that is the error.
 */
export function getWrongAppMessage(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("body" in error)) return null;
  const body = (error as { body: unknown }).body;
  if (typeof body !== "object" || body === null) return null;
  const { code, message } = body as { code?: unknown; message?: unknown };
  return code === "WRONG_APP_SURFACE" && typeof message === "string" ? message : null;
}
