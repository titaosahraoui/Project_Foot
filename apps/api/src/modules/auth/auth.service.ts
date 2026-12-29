import { randomUUID } from "node:crypto";
import { Prisma, type User } from "@prisma/client";
import type {
  AuthResponse,
  AuthUser,
  ChangePasswordDto,
  ClientSurface,
  CreatePitchOwnerDto,
  CreatePitchOwnerResponse,
  LoginRequest,
  PitchOwnerListResponse,
  RegisterRequest,
  ResetPitchOwnerPasswordResponse,
  UserRole,
} from "@footconnect/shared";
import { env } from "../../config/env";
import {
  readRefreshToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  type RefreshTokenPayload,
} from "../../lib/jwt";
import {
  generateTemporaryPassword,
  hashPassword,
  verifyPassword,
} from "../../lib/password";
import { withTransaction, type RepositoryContext } from "../../lib/transaction";
import { HttpError } from "../../middleware/error-handler";
import * as pushService from "../notifications/push/push.service";
import { toAuthUser, toPitchOwnerAccount } from "../users/users.service";
import * as repo from "./auth.repository";

const refreshTtlSeconds = () => env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60;
export const refreshExpiresAt = () =>
  new Date(Date.now() + refreshTtlSeconds() * 1000);

export function createTokenPair(user: User, jti: string) {
  return {
    accessToken: signAccessToken({ userId: user.id, roles: user.roles, sessionId: jti }),
    refreshToken: signRefreshToken(user.id, jti),
  };
}

/** Postgres refused the row because the email is already stored (the unique index on users.email). */
function isEmailTakenError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function register(input: RegisterRequest): Promise<AuthResponse> {
  // Every new account is a Player, so registration only happens where Players belong.
  assertRolesAllowedOnSurface(["PLAYER"], input.surface);

  const existing = await repo.findByEmail(input.email);
  if (existing) throw new HttpError(409, "Email already registered");

  const passwordHash = await hashPassword(input.password);
  const jti = randomUUID();
  let user: User;
  try {
    user = await repo.createUserWithRefreshSession({
      user: {
        email: input.email,
        passwordHash,
        displayName: input.displayName,
      },
      session: { jti, surface: input.surface, expiresAt: refreshExpiresAt() },
    });
  } catch (error) {
    if (isEmailTakenError(error)) throw new HttpError(409, "Email already registered");
    throw error;
  }

  const tokens = createTokenPair(user, jti);
  return { user: toAuthUser(user), ...tokens };
}

async function newTemporaryPassword() {
  const temporaryPassword = generateTemporaryPassword();
  return { temporaryPassword, passwordHash: await hashPassword(temporaryPassword) };
}

/**
 * Create a Pitch Owner with a generated temporary password. Only its hash is stored, and
 * the owner must replace the password before anything else works (see changePassword).
 */
export async function createPitchOwnerAccount(
  input: CreatePitchOwnerDto,
): Promise<CreatePitchOwnerResponse> {
  const existing = await repo.findByEmail(input.email);
  if (existing) throw new HttpError(409, "Email already registered");

  const { temporaryPassword, passwordHash } = await newTemporaryPassword();
  try {
    const user = await repo.createUser({
      email: input.email,
      passwordHash,
      displayName: input.displayName,
      roles: ["PITCH_OWNER"],
      mustChangePassword: true,
    });
    return { pitchOwner: toPitchOwnerAccount(user), temporaryPassword };
  } catch (error) {
    if (isEmailTakenError(error)) throw new HttpError(409, "Email already registered");
    throw error;
  }
}

/** Every Pitch Owner account, newest first. */
export async function listPitchOwnerAccounts(): Promise<PitchOwnerListResponse> {
  const owners = await repo.listPitchOwners();
  return { pitchOwners: owners.map(toPitchOwnerAccount) };
}

/**
 * Issue a Pitch Owner a new temporary password after they lost theirs. It is returned here only.
 * The owner is signed out everywhere and must choose a new password at next sign-in.
 */
export async function resetPitchOwnerPassword(
  pitchOwnerId: string,
): Promise<ResetPitchOwnerPasswordResponse> {
  const { temporaryPassword, passwordHash } = await newTemporaryPassword();
  const user = await repo.replacePitchOwnerPasswordAndRevokeAllSessions({
    userId: pitchOwnerId,
    passwordHash,
  });
  if (!user) throw new HttpError(404, "Pitch Owner not found");
  return { pitchOwner: toPitchOwnerAccount(user), temporaryPassword };
}

const ROLES_ALLOWED_ON_SURFACE: Readonly<Record<ClientSurface, readonly UserRole[]>> = {
  desktop: ["PITCH_OWNER", "ADMIN"],
  mobile: ["PLAYER"],
};

const DASHBOARD_IS_FOR_STAFF =
  "This dashboard is for Pitch Owners and Admins. Players use the FootConnect mobile app.";

const WRONG_SURFACE_MESSAGE: Readonly<Record<ClientSurface, string>> = {
  desktop: DASHBOARD_IS_FOR_STAFF,
  mobile: "Pitch Owner and Admin accounts use the FootConnect dashboard.",
};

function rolesAllowedOnSurface(roles: readonly UserRole[], surface: ClientSurface): boolean {
  return roles.some((role) => ROLES_ALLOWED_ON_SURFACE[surface].includes(role));
}

export function assertRolesAllowedOnSurface(
  roles: readonly UserRole[],
  surface: ClientSurface,
): void {
  if (!rolesAllowedOnSurface(roles, surface)) {
    throw new HttpError(403, WRONG_SURFACE_MESSAGE[surface], "WRONG_APP_SURFACE");
  }
}

export async function login(input: LoginRequest): Promise<AuthResponse> {
  const user = await repo.findByEmail(input.email);
  if (!user?.passwordHash) throw new HttpError(401, "Invalid credentials");

  const ok = await verifyPassword(user.passwordHash, input.password);
  if (!ok) throw new HttpError(401, "Invalid credentials");

  assertRolesAllowedOnSurface(user.roles, input.surface);

  const jti = randomUUID();
  const created = await repo.createRefreshSessionWithPassword(
    { jti, userId: user.id, surface: input.surface, expiresAt: refreshExpiresAt() },
    user.passwordHash,
  );
  if (!created) throw new HttpError(401, "Invalid credentials");
  return { user: toAuthUser(user), ...createTokenPair(user, jti) };
}

export async function refresh(
  token: string,
  surface: ClientSurface,
): Promise<AuthResponse> {
  let payload: RefreshTokenPayload;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    throw new HttpError(401, "Invalid refresh token");
  }

  const user = await repo.findById(payload.userId);
  if (!user || user.deletedAt) throw new HttpError(401, "User no longer exists");

  // A session belongs to the app that created it, and only to a Role allowed there.
  // Sessions from before app-surface enforcement have no recorded app; the Role
  // check alone decides for them, which signs Players out of the desktop dashboard.
  const session = await repo.findActiveRefreshSession(payload.jti, payload.userId);
  if (session) {
    const switchedApp = session.surface !== null && session.surface !== surface;
    if (switchedApp || !rolesAllowedOnSurface(user.roles, surface)) {
      await repo.revokeRefreshSession(payload.jti);
      throw new HttpError(403, WRONG_SURFACE_MESSAGE[surface], "WRONG_APP_SURFACE");
    }
  }

  const replacementJti = randomUUID();
  const rotated = await repo.rotateRefreshSession({
    currentJti: payload.jti,
    userId: payload.userId,
    replacementJti,
    replacementSurface: surface,
    replacementExpiresAt: refreshExpiresAt(),
  });
  if (!rotated)
    throw new HttpError(401, "Refresh token is invalid or has been revoked");

  const tokens = createTokenPair(user, replacementJti);
  return { user: toAuthUser(user), ...tokens };
}

/**
 * Refuses unless this is the account's password, and returns its hash. Not a 401: the app would renew
 * its session.
 */
export async function assertCurrentPassword(userId: string, password: string): Promise<string> {
  const user = await repo.findById(userId);
  if (!user) throw new HttpError(401, "User no longer exists");
  if (!user.passwordHash) {
    throw new HttpError(400, "This account has no password", "VALIDATION_ERROR");
  }
  const ok = await verifyPassword(user.passwordHash, password);
  if (!ok) throw new HttpError(400, "Current password is incorrect", "VALIDATION_ERROR");
  return user.passwordHash;
}

/** Ends every session of an account, access tokens included, and its pushes. */
export async function endAllSessions(userId: string, tx: RepositoryContext): Promise<void> {
  await repo.deleteRefreshSessions(userId, tx);
  await pushService.removeAllDevices(userId, tx);
}

/**
 * Signs the account out everywhere except in this session. Its pushes stop everywhere: the app that
 * is still signed in registers its phone again when it next opens.
 */
export async function endOtherSessions(
  userId: string,
  keepSessionId: string,
  now: Date,
  tx: RepositoryContext,
): Promise<void> {
  await repo.revokeOtherSessions(userId, keepSessionId, now, tx);
  await pushService.removeAllDevices(userId, tx);
}

/**
 * Replace the account's password. The current password must be given, and every other session of
 * the account is signed out; the session the change is made from stays signed in.
 */
export async function changePassword(
  userId: string,
  currentSessionId: string,
  input: ChangePasswordDto,
): Promise<AuthUser> {
  const currentPasswordHash = await assertCurrentPassword(userId, input.currentPassword);

  const passwordHash = await hashPassword(input.newPassword);
  const updated = await withTransaction(async (tx) => {
    const user = await repo.replacePassword({ userId, currentPasswordHash, passwordHash }, tx);
    if (user) await endOtherSessions(userId, currentSessionId, new Date(), tx);
    return user;
  });
  if (!updated) throw new HttpError(409, "Your password changed meanwhile. Try again.");
  return toAuthUser(updated);
}

/**
 * What an access token may still do. A session that ended other than by rotation (signed out, a
 * password change, a reset) grants nothing, even while its access token has not expired. Rotation
 * records the session it replaced (replacedByJti), so the tokens of a rotated session keep working
 * until they expire, as they always have.
 */
export async function accountAccessState(
  userId: string,
  sessionId: string,
): Promise<{ passwordChangeRequired: boolean; sessionEnded: boolean }> {
  const session = await repo.findSessionState(userId, sessionId);
  if (!session || session.accountDeleted) {
    return { passwordChangeRequired: false, sessionEnded: true };
  }
  const sessionEnded = session.revokedAt !== null && session.replacedByJti === null;
  return { passwordChangeRequired: session.mustChangePassword, sessionEnded };
}

/**
 * Ends the session. With the phone's push address, the account's pushes also stop there, even if the
 * session has expired by itself: the phone would otherwise go on receiving them.
 */
export async function logout(token: string | undefined, pushToken?: string): Promise<void> {
  if (!token) return;
  let payload: RefreshTokenPayload;
  try {
    payload = readRefreshToken(token);
  } catch {
    // An invalid token on logout is a no-op.
    return;
  }

  if (!pushToken) return repo.revokeRefreshSession(payload.jti);
  await withTransaction(async (tx) => {
    // In this order, so the app can't register the phone again in between.
    await repo.revokeRefreshSession(payload.jti, tx);
    await pushService.removeDevice(payload.userId, pushToken, tx);
  });
}

export type BootstrapAdminResult = "created" | "already-exists";

/**
 * Create the first Admin on a fresh environment. An existing Admin (same email, any capitalisation)
 * is left untouched; an email that belongs to any other account is refused, never promoted.
 */
export async function bootstrapAdminAccount(input: {
  email: string;
  displayName: string;
  password: string;
}): Promise<BootstrapAdminResult> {
  const existing = await repo.findByEmail(input.email);
  if (existing) {
    if (existing.roles.includes("ADMIN")) return "already-exists";
    throw new Error(`${input.email} belongs to an account that is not an Admin; refusing to change its Role.`);
  }

  try {
    await repo.createUser({
      email: input.email,
      passwordHash: await hashPassword(input.password),
      displayName: input.displayName,
      roles: ["ADMIN"],
      mustChangePassword: false,
    });
  } catch (error) {
    // A concurrent run created the account between the check and the insert.
    if (isEmailTakenError(error)) return bootstrapAdminAccount(input);
    throw error;
  }
  return "created";
}
