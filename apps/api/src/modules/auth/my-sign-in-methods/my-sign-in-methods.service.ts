import { Prisma, type SignInProvider } from "@prisma/client";
import type {
  AddPasswordDto,
  ConfirmationDto,
  ConnectAppleDto,
  ConnectGoogleDto,
  MySignInMethods,
  SignInMethod,
} from "@footconnect/shared";
import { hashPassword } from "../../../lib/password";
import { withTransaction, type TransactionContext } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import { revokeOtherSessions } from "../auth.repository";
import { assertCurrentPassword } from "../auth.service";
import * as connections from "../external-sign-in/external-sign-in.repository";
import { appleRefreshToken, identify } from "../external-sign-in/external-sign-in.service";
import { invalidSignIn, PROVIDER_NAMES, type ExternalIdentity } from "../external-sign-in/identity-token";
import * as repo from "./my-sign-in-methods.repository";

const PROVIDERS = { google: "GOOGLE", apple: "APPLE" } as const;

/** Where Apple's "Hide My Email" addresses are. */
const HIDDEN_EMAIL_DOMAIN = "@privaterelay.appleid.com";

function toMySignInMethods(account: repo.Account): MySignInMethods {
  const has = (provider: SignInProvider) => account.connectedAccounts.some((c) => c.provider === provider);
  const password = account.passwordHash !== null;
  return {
    password,
    google: has("GOOGLE"),
    apple: has("APPLE"),
    canAddPassword: !password && !account.email.endsWith(HIDDEN_EMAIL_DOMAIN),
  };
}

async function readAccount(userId: string, tx?: TransactionContext): Promise<repo.Account> {
  const account = await repo.findAccount(userId, tx);
  if (!account) throw new HttpError(401, "User no longer exists");
  return account;
}

export async function getMySignInMethods(userId: string): Promise<MySignInMethods> {
  return toMySignInMethods(await readAccount(userId));
}

/** Changes the methods of the account as it is now. Changes wait for each other, so none can miss another. */
function changeMethods(
  userId: string,
  change: (account: repo.Account, tx: TransactionContext) => Promise<void>,
): Promise<MySignInMethods> {
  return withTransaction(async (tx) => {
    await connections.lockUser(userId, tx);
    await change(await readAccount(userId, tx), tx);
    return toMySignInMethods(await readAccount(userId, tx));
  });
}

// ---- Confirming that it's the Player ----

/** A sign-in that is no longer valid is a 400 here. After a 401 the app would renew its session. */
async function whileSignedIn<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof HttpError && error.code === "SIGN_IN_EXPIRED") {
      throw new HttpError(400, error.message, error.code);
    }
    throw error;
  }
}

async function redeem({ provider, nonce }: ExternalIdentity, tx: TransactionContext): Promise<void> {
  if (!(await connections.consumeNonce(nonce, new Date(), tx))) throw invalidSignIn(provider);
}

export type CheckedConfirmation = { passwordHash: string } | { identity: ExternalIdentity };

/** Refuses unless this is the account's password, or a fresh sign-in with an account connected to it. */
export async function checkConfirmation(
  userId: string,
  { password, signIn }: ConfirmationDto,
): Promise<CheckedConfirmation> {
  if (!signIn) return { passwordHash: await assertCurrentPassword(userId, password ?? "") };

  const provider = PROVIDERS[signIn.provider];
  const identity = await whileSignedIn(identify(provider, signIn));
  const connected = await connections.findConnectedUser(provider, identity.subject);
  if (connected?.id !== userId) {
    const name = PROVIDER_NAMES[provider];
    throw new HttpError(400, `That isn't the ${name} account you sign in to FootConnect with.`, "VALIDATION_ERROR");
  }
  return { identity };
}

/**
 * Uses the confirmation up, in the transaction that does what it confirms. Lock the account first: it
 * may have been taken over since the check (ADR 0009), and be someone else's now.
 */
export async function redeemConfirmation(
  userId: string,
  confirmation: CheckedConfirmation,
  tx: TransactionContext,
): Promise<void> {
  if ("passwordHash" in confirmation) {
    if ((await readAccount(userId, tx)).passwordHash !== confirmation.passwordHash) {
      throw new HttpError(409, "Your password changed meanwhile. Try again.");
    }
    return;
  }
  const { identity } = confirmation;
  await whileSignedIn(redeem(identity, tx));
  const connected = await connections.findConnectedUser(identity.provider, identity.subject, tx);
  if (connected?.id !== userId) {
    throw new HttpError(409, "Your Sign-in methods changed meanwhile. Try again.");
  }
}

// ---- Adding ----

function alreadyConnected(provider: SignInProvider): HttpError {
  return new HttpError(409, `That ${PROVIDER_NAMES[provider]} account is already connected to another Player.`);
}

async function assertCanConnect(
  account: repo.Account,
  { provider, subject }: ExternalIdentity,
  tx?: TransactionContext,
): Promise<void> {
  if (account.connectedAccounts.some((connected) => connected.provider === provider)) {
    throw new HttpError(409, `Your account already has ${PROVIDER_NAMES[provider]}.`);
  }
  if (await connections.findConnectedUser(provider, subject, tx)) throw alreadyConnected(provider);
}

/**
 * Connects a Google or Apple account. It needs a confirmation, as changing the password does: otherwise
 * whoever borrows an open session could add an account of their own and keep a way in.
 */
export async function connect(
  userId: string,
  provider: SignInProvider,
  input: ConnectGoogleDto | ConnectAppleDto,
): Promise<MySignInMethods> {
  const confirmation = await checkConfirmation(userId, input.confirmation);
  const identity = await whileSignedIn(identify(provider, input));
  // Before asking Apple for a token, which nobody would revoke if the connection were refused.
  await assertCanConnect(await readAccount(userId), identity);
  const code = "authorizationCode" in input ? input.authorizationCode : undefined;
  const encryptedRefreshToken = await whileSignedIn(appleRefreshToken(identity, code, false));

  try {
    return await changeMethods(userId, async (account, tx) => {
      await redeemConfirmation(userId, confirmation, tx);
      await whileSignedIn(redeem(identity, tx));
      await assertCanConnect(account, identity, tx);
      await connections.createConnection({ provider, subject: identity.subject, userId, encryptedRefreshToken }, tx);
    });
  } catch (error) {
    // Another Player connected it at the same moment.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw alreadyConnected(provider);
    }
    throw error;
  }
}

/** Gives the account its first password. Signing in then takes its email address, so that can't be hidden. */
export async function addPassword(
  userId: string,
  { newPassword, signIn }: AddPasswordDto,
): Promise<MySignInMethods> {
  const confirmation = await checkConfirmation(userId, { signIn });
  const passwordHash = await hashPassword(newPassword);
  return changeMethods(userId, async (account, tx) => {
    await redeemConfirmation(userId, confirmation, tx);
    const { password, canAddPassword } = toMySignInMethods(account);
    if (password) throw new HttpError(409, "Your account already has a password.");
    if (!canAddPassword) {
      throw new HttpError(409, "Apple hides your email address, so your account can't have a password.");
    }
    await repo.setPassword(userId, passwordHash, tx);
  });
}

// ---- Removing ----

/**
 * Removes a method, never the last one, and signs out every other session: one may have been opened
 * with it. Removing one that is already gone changes nothing. The worker tells Apple.
 */
export function removeMethod(userId: string, sessionId: string, method: SignInMethod): Promise<MySignInMethods> {
  return changeMethods(userId, async (account, tx) => {
    const { password, google, apple } = toMySignInMethods(account);
    const has = { password, google, apple };
    if (!has[method]) return;
    if (Object.values(has).filter(Boolean).length === 1) {
      throw new HttpError(409, "It's your only way to sign in. Add another one first.");
    }

    const now = new Date();
    if (method === "password") await connections.removePassword(userId, tx);
    else await connections.removeConnections(userId, now, tx, PROVIDERS[method]);
    await revokeOtherSessions(userId, sessionId, now, tx);
  });
}
