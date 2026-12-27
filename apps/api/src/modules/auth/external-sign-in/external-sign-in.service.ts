import { randomBytes, randomUUID } from "node:crypto";
import { Prisma, type SignInProvider, type User } from "@prisma/client";
import {
  DISPLAY_NAME_MAX_LENGTH,
  type AddressHasAccountDetails,
  type AuthResponse,
  type MobilePlatform,
  type SignInMethodsResponse,
  type SignInNonceResponse,
} from "@footconnect/shared";
import { env } from "../../../config/env";
import { decrypt, encrypt } from "../../../lib/encryption";
import { logger } from "../../../lib/logger";
import { verifyPassword } from "../../../lib/password";
import { withTransaction, type TransactionContext } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import { toAuthUser } from "../../users/users.service";
import { createRefreshSession } from "../auth.repository";
import {
  assertRolesAllowedOnSurface,
  createTokenPair,
  endAllSessions,
  refreshExpiresAt,
} from "../auth.service";
import { exchangeAuthorizationCode, revokeRefreshToken } from "./apple-tokens";
import * as repo from "./external-sign-in.repository";
import { invalidSignIn, PROVIDER_NAMES, verifyIdentityToken, type ExternalIdentity } from "./identity-token";

/** Long enough to choose an account, then remember a password. */
const NONCE_TTL_MS = 15 * 60 * 1000;

// ---- Which methods are on ----

function isOn(provider: SignInProvider, platform: MobilePlatform): boolean {
  const platforms: MobilePlatform[] =
    provider === "GOOGLE" ? env.GOOGLE_SIGN_IN_PLATFORMS : env.APPLE_SIGN_IN_PLATFORMS;
  return platforms.includes(platform);
}

export function getSignInMethods(): SignInMethodsResponse {
  const on = (platform: MobilePlatform) => ({ google: isOn("GOOGLE", platform), apple: isOn("APPLE", platform) });
  return { ios: on("ios"), android: on("android") };
}

function methodOff(name: string): HttpError {
  return new HttpError(403, `${name} sign-in isn't available yet.`, "SIGN_IN_METHOD_OFF");
}

export async function issueNonce(now: Date = new Date()): Promise<SignInNonceResponse> {
  if (env.GOOGLE_SIGN_IN_PLATFORMS.length + env.APPLE_SIGN_IN_PLATFORMS.length === 0) {
    throw methodOff("Google or Apple");
  }
  const nonce = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + NONCE_TTL_MS);
  await repo.createNonce(nonce, expiresAt, now);
  return { nonce, expiresAt: expiresAt.toISOString() };
}

// ---- Signing in ----

/** Who is signing in, once the method is on and the token is genuine, made for us and not used before. */
export async function identify(
  provider: SignInProvider,
  input: { identityToken: string; platform: MobilePlatform },
): Promise<ExternalIdentity> {
  if (!isOn(provider, input.platform)) throw methodOff(PROVIDER_NAMES[provider]);
  const identity = await verifyIdentityToken(provider, input.identityToken);
  if (!(await repo.isNonceLive(identity.nonce, new Date()))) throw invalidSignIn(provider);
  return identity;
}

export interface ExternalSignInInput {
  displayName?: string;
  password?: string;
  takeOverAddress?: true;
  /** Apple only. */
  authorizationCode?: string;
}

type Plan =
  | { kind: "open"; userId: string }
  | { kind: "create"; email: string; displayName: string }
  | { kind: "connect"; userId: string; passwordHash: string }
  | { kind: "takeOver"; userId: string; email: string };

/** Decides what the sign-in does, or refuses it. Changes nothing (ADR 0009). */
async function planSignIn(identity: ExternalIdentity, input: ExternalSignInInput): Promise<Plan> {
  const name = PROVIDER_NAMES[identity.provider];
  const connected = await repo.findConnectedUser(identity.provider, identity.subject);
  if (connected) return { kind: "open", userId: connected.id };

  if (!identity.email) {
    throw new HttpError(422, `${name} didn't share an email address, so an account can't be created.`);
  }

  const existing = await repo.findUserByEmail(identity.email);
  if (!existing) {
    const displayName = input.displayName ?? identity.name?.slice(0, DISPLAY_NAME_MAX_LENGTH).trim();
    if (!displayName) throw new HttpError(422, "What's your name?", "DISPLAY_NAME_REQUIRED");
    return { kind: "create", email: identity.email, displayName };
  }
  assertRolesAllowedOnSurface(existing.roles, "mobile");

  // One Google and one Apple account each. A second one can only come in by taking over.
  const hasAnother = existing.connectedAccounts.some(({ provider }) => provider === identity.provider);
  const passwordHash = hasAnother ? null : existing.passwordHash;
  if (input.password && passwordHash) {
    if (!(await verifyPassword(passwordHash, input.password))) throw new HttpError(401, "Invalid credentials");
    return { kind: "connect", userId: existing.id, passwordHash };
  }
  // Proof beats an unverified password only. An account without one was opened with Google or Apple, and
  // a Workspace address can be given to someone new.
  const canTakeOver = identity.provesAddress && existing.passwordHash !== null;
  if (input.takeOverAddress && canTakeOver) {
    return { kind: "takeOver", userId: existing.id, email: identity.email };
  }

  const details: AddressHasAccountDetails = {
    canUsePassword: passwordHash !== null,
    canTakeOver,
  };
  const message =
    details.canUsePassword || details.canTakeOver
      ? "This address already has an account."
      : "This address already has an account. Sign in the way you did before.";
  throw new HttpError(409, message, "ADDRESS_HAS_ACCOUNT", details);
}

/**
 * The encrypted token that lets us disconnect from Apple when the account is deleted. A new connection
 * needs it. An account that is already connected opens without: Apple being down must not lock it out.
 */
export async function appleRefreshToken(
  identity: ExternalIdentity,
  authorizationCode: string | undefined,
  alreadyConnected: boolean,
): Promise<string | null> {
  // Only Expo's own Apple account could exchange a code made in Expo Go.
  if (identity.provider !== "APPLE" || identity.fromExpoGo || !authorizationCode) return null;

  let refreshToken: string | null;
  try {
    refreshToken = await exchangeAuthorizationCode(authorizationCode, identity.subject);
  } catch (err) {
    logger.warn({ err }, "Could not exchange an Apple authorization code");
    if (alreadyConnected) return null;
    throw new HttpError(503, "Apple can't be reached right now. Try again.");
  }
  if (refreshToken) return encrypt(refreshToken, env.APPLE_TOKEN_ENCRYPTION_KEY);
  if (alreadyConnected) return null;
  throw invalidSignIn("APPLE");
}

/** Carries out the plan, unless the account changed since it was made. */
async function carryOut(
  plan: Plan,
  identity: ExternalIdentity,
  encryptedRefreshToken: string | null,
  now: Date,
  tx: TransactionContext,
): Promise<User> {
  const { provider, subject } = identity;
  if (plan.kind === "create") {
    const user = await repo.createPlayer({ email: plan.email, displayName: plan.displayName }, tx);
    await repo.createConnection({ provider, subject, userId: user.id, encryptedRefreshToken }, tx);
    return user;
  }

  const user = await repo.lockUser(plan.userId, tx);
  if (!user) throw accountChanged();
  switch (plan.kind) {
    case "open": {
      const connected = await repo.findConnectedUser(provider, subject, tx);
      if (connected?.id !== user.id) throw accountChanged();
      if (encryptedRefreshToken) await repo.replaceRefreshToken(provider, subject, encryptedRefreshToken, tx);
      return user;
    }
    case "connect": {
      if (user.passwordHash !== plan.passwordHash) throw accountChanged();
      await repo.createConnection({ provider, subject, userId: user.id, encryptedRefreshToken }, tx);
      return user;
    }
    case "takeOver": {
      if (user.email !== plan.email || user.passwordHash === null) throw accountChanged();
      // Whoever registered the address first keeps no way in: not a password, a session, or another
      // Google or Apple account.
      await repo.removeConnections(user.id, now, tx);
      await endAllSessions(user.id, tx);
      await repo.createConnection({ provider, subject, userId: user.id, encryptedRefreshToken }, tx);
      return repo.removePassword(user.id, tx);
    }
  }
}

function accountChanged(): HttpError {
  return new HttpError(409, "Your account changed while you were signing in. Try again.");
}

/**
 * Opens the account this Google or Apple account is connected to. The first time, creates a Player, or
 * connects the account that already has the address (ADR 0009).
 */
export async function signIn(identity: ExternalIdentity, input: ExternalSignInInput): Promise<AuthResponse> {
  const plan = await planSignIn(identity, input);
  const encryptedRefreshToken = await appleRefreshToken(identity, input.authorizationCode, plan.kind === "open");

  const jti = randomUUID();
  const now = new Date();
  try {
    const user = await withTransaction(async (tx) => {
      if (!(await repo.consumeNonce(identity.nonce, now, tx))) throw invalidSignIn(identity.provider);
      const account = await carryOut(plan, identity, encryptedRefreshToken, now, tx);
      await createRefreshSession({ jti, userId: account.id, surface: "mobile", expiresAt: refreshExpiresAt() }, tx);
      return account;
    });
    return { user: toAuthUser(user), ...createTokenPair(user, jti) };
  } catch (error) {
    // Another request registered the address, or connected this account, first.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw accountChanged();
    throw error;
  }
}

// ---- Disconnecting ----

/** Disconnects Google and Apple from an account being deleted. Apple is told afterwards, by the worker. */
export function disconnectAll(userId: string, now: Date, tx: TransactionContext): Promise<void> {
  return repo.removeConnections(userId, now, tx);
}

const REVOCATION_BATCH = 20;
const REVOCATION_MAX_DELAY_MS = 24 * 60 * 60 * 1000;

/** Revokes the Apple tokens that are due. A failure is tried again later, at most a day apart, until it works. */
export async function revokeDueAppleTokens(now: Date = new Date()): Promise<void> {
  if (!env.APPLE_BUNDLE_ID) return;
  for (const { id, encryptedRefreshToken, attempts } of await repo.findDueRevocations(now, REVOCATION_BATCH)) {
    try {
      await revokeRefreshToken(decrypt(encryptedRefreshToken, env.APPLE_TOKEN_ENCRYPTION_KEY));
      await repo.deleteRevocation(id);
    } catch (err) {
      const delayMs = Math.min(2 ** attempts * 60_000, REVOCATION_MAX_DELAY_MS);
      logger.warn({ err, attempts: attempts + 1 }, "Could not revoke an Apple token; trying again later");
      await repo.postponeRevocation(id, attempts + 1, new Date(now.getTime() + delayMs));
    }
  }
}
