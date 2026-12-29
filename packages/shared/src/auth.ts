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

/**
 * Sign-out request: the refresh token to revoke, in the body. Without one, nothing is revoked. With the
 * phone's push address, the account's pushes also stop there.
 */
export const logoutSchema = z.object({
  refreshToken: z.string().optional(),
  /** Any text: an address we wouldn't accept must not stop anyone from signing out. */
  pushToken: z.string().optional(),
});
export type LogoutInput = z.infer<typeof logoutSchema>;

export const mobilePlatformSchema = z.enum(["ios", "android"]);
export type MobilePlatform = z.infer<typeof mobilePlatformSchema>;

const platformSignInMethodsSchema = z.object({ google: z.boolean(), apple: z.boolean() });

/** Whether the Player app can offer Google and Apple on each platform. A password always works. */
export const signInMethodsResponseSchema = z.object({
  ios: platformSignInMethodsSchema,
  android: platformSignInMethodsSchema,
});
export type SignInMethodsResponse = z.infer<typeof signInMethodsResponseSchema>;

/** The app passes the nonce to Google or Apple, which puts it in the identity token. It signs in once. */
export const signInNonceResponseSchema = z.object({
  nonce: z.string(),
  expiresAt: z.string(),
});
export type SignInNonceResponse = z.infer<typeof signInNonceResponseSchema>;

/**
 * Sign in with a Google identity token. When the API refuses with DISPLAY_NAME_REQUIRED or
 * ADDRESS_HAS_ACCOUNT, the app sends the same token again with what was missing.
 */
export const googleSignInSchema = z
  .object({
    identityToken: z.string().min(1),
    platform: mobilePlatformSchema,
    /** Only for a new account. Replaces the name in the token. */
    displayName: displayNameSchema.optional(),
    /** The password of the account that already has this address, to connect the two. */
    password: z.string().min(1).optional(),
    /** The Player doesn't know that password: remove it, because Google proves the address (ADR 0009). */
    takeOverAddress: z.literal(true).optional(),
  })
  .strict();
export type GoogleSignInDto = z.infer<typeof googleSignInSchema>;

/** The same with Apple, which never proves an address. Apple gives the name to the app, not in the token. */
export const appleSignInSchema = googleSignInSchema
  .omit({ takeOverAddress: true })
  .extend({ authorizationCode: z.string().min(1) })
  .strict();
export type AppleSignInDto = z.infer<typeof appleSignInSchema>;

/** The `details` of an ADDRESS_HAS_ACCOUNT refusal: which ways into that account are left. */
export const addressHasAccountDetailsSchema = z.object({
  canUsePassword: z.boolean(),
  canTakeOver: z.boolean(),
});
export type AddressHasAccountDetails = z.infer<typeof addressHasAccountDetailsSchema>;

export const signInMethodSchema = z.enum(["password", "google", "apple"]);
export type SignInMethod = z.infer<typeof signInMethodSchema>;

/** The Sign-in methods the signed-in Player's account has. */
export const mySignInMethodsSchema = z.object({
  password: z.boolean(),
  google: z.boolean(),
  apple: z.boolean(),
  /** False when there is one already, or Apple hides the account's address: nobody could type it. */
  canAddPassword: z.boolean(),
});
export type MySignInMethods = z.infer<typeof mySignInMethodsSchema>;

/** A fresh sign-in with a Google or Apple account that is already connected. */
export const signInProofSchema = z
  .object({
    provider: z.enum(["google", "apple"]),
    identityToken: z.string().min(1),
    platform: mobilePlatformSchema,
  })
  .strict();
export type SignInProof = z.infer<typeof signInProofSchema>;

const confirmationFields = {
  password: z.string().min(1).optional(),
  signIn: signInProofSchema.optional(),
};
const confirmsOnce = (input: { password?: string; signIn?: SignInProof }) =>
  (input.password === undefined) !== (input.signIn === undefined);
const CONFIRM_ONCE = { message: "Confirm with your password, or with Google or Apple" };

/** Shows that whoever holds the session is the Player: the password, or a fresh sign-in. */
export const confirmationSchema = z.object(confirmationFields).strict().refine(confirmsOnce, CONFIRM_ONCE);
export type ConfirmationDto = z.infer<typeof confirmationSchema>;

/** Connects a Google account to the signed-in Player's account. */
export const connectGoogleSchema = z
  .object({
    identityToken: z.string().min(1),
    platform: mobilePlatformSchema,
    confirmation: confirmationSchema,
  })
  .strict();
export type ConnectGoogleDto = z.infer<typeof connectGoogleSchema>;

export const connectAppleSchema = connectGoogleSchema.extend({ authorizationCode: z.string().min(1) }).strict();
export type ConnectAppleDto = z.infer<typeof connectAppleSchema>;

/** Gives a password to an account that has none. */
export const addPasswordSchema = z.object({ newPassword: passwordSchema, signIn: signInProofSchema }).strict();
export type AddPasswordDto = z.infer<typeof addPasswordSchema>;

/**
 * Deletes the signed-in Player's account for good. `newCaptains` names one Player for each Team
 * they captain that has other Players, and nobody for the Teams they are alone in.
 */
export const deleteAccountSchema = z
  .object({
    ...confirmationFields,
    newCaptains: z
      .array(z.object({ teamId: z.string().uuid(), userId: z.string().uuid() }).strict())
      .default([])
      .refine((choices) => new Set(choices.map((c) => c.teamId)).size === choices.length, {
        message: "Choose one new Captain for each Team",
      }),
  })
  .strict()
  .refine(confirmsOnce, CONFIRM_ONCE);
export type DeleteAccountInput = z.input<typeof deleteAccountSchema>;
export type DeleteAccountDto = z.output<typeof deleteAccountSchema>;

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
