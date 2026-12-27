import {
  addressHasAccountDetailsSchema,
  getLoginErrorMessage,
  getWrongAppMessage,
  hasStatus,
  type AddressHasAccountDetails,
  type ApiErrorCode,
  type MobilePlatform,
  type SignInMethodsResponse,
} from "@footconnect/shared";
import type { createPlayerSession } from "./player-session";

export type Provider = "google" | "apple";
export const PROVIDER_NAMES: Readonly<Record<Provider, string>> = { google: "Google", apple: "Apple" };

/** What Google or Apple gives the app. The API checks the token; the email is only for words. */
export type Credential =
  | { provider: "google"; identityToken: string; email: string | null }
  | {
      provider: "apple";
      identityToken: string;
      authorizationCode: string;
      email: string | null;
      /** Apple gives it the first time only. */
      displayName?: string;
    };

/** Google's or Apple's own sign-in sheet on this phone. */
export interface SignInSheet {
  /** Whether this build and this phone can show it. */
  canOpen: () => Promise<boolean>;
  /** Null when the Player closes it. */
  open: (nonce: string) => Promise<Credential | null>;
}

/** A sign-in the API can't finish yet, and what the Player has to add. */
export interface PendingSignIn {
  credential: Credential;
  need: { kind: "name" } | ({ kind: "account" } & AddressHasAccountDetails);
}

export type SignInAnswer = { displayName: string } | { password: string } | { takeOverAddress: true };

export type SignInOutcome = { kind: "done" } | { kind: "closed" } | { kind: "pending"; pending: PendingSignIn };

type Session = Pick<
  ReturnType<typeof createPlayerSession>,
  "createSignInNonce" | "signInWithGoogle" | "signInWithApple"
>;

/** A problem in Google's or Apple's sheet, with a message for the Player. */
export class SheetProblem extends Error {}

function apiCode(error: unknown): ApiErrorCode | undefined {
  return (error as { body?: { code?: ApiErrorCode } } | null)?.body?.code;
}

export function isMethodOff(error: unknown): boolean {
  return apiCode(error) === "SIGN_IN_METHOD_OFF";
}

/** The token can't be used any more, so the Player has to start again. */
export function isExpired(error: unknown): boolean {
  return apiCode(error) === "SIGN_IN_EXPIRED";
}

function whatIsNeeded(error: unknown): PendingSignIn["need"] | null {
  if (apiCode(error) === "DISPLAY_NAME_REQUIRED") return { kind: "name" };
  if (apiCode(error) !== "ADDRESS_HAS_ACCOUNT") return null;
  const details = addressHasAccountDetailsSchema.safeParse((error as { body: { details?: unknown } }).body.details).data;
  // With neither way in, the API's message says to sign in as before.
  return details && (details.canUsePassword || details.canTakeOver) ? { kind: "account", ...details } : null;
}

async function send(
  session: Session,
  credential: Credential,
  answer: SignInAnswer | undefined,
  platform: MobilePlatform,
): Promise<SignInOutcome> {
  try {
    if (credential.provider === "google") {
      await session.signInWithGoogle({ identityToken: credential.identityToken, platform, ...answer });
    } else {
      const { identityToken, authorizationCode, displayName } = credential;
      await session.signInWithApple({ identityToken, authorizationCode, platform, displayName, ...answer });
    }
    return { kind: "done" };
  } catch (error) {
    const need = whatIsNeeded(error);
    if (!need) throw error;
    return { kind: "pending", pending: { credential, need } };
  }
}

/** What Google or Apple gives for a nonce of the API's, or null when the Player closes the sheet. */
export async function requestCredential(
  session: Pick<Session, "createSignInNonce">,
  provider: Provider,
  sheet: SignInSheet,
): Promise<Credential | null> {
  const { nonce } = await session.createSignInNonce();
  try {
    return await sheet.open(nonce);
  } catch (error) {
    if (error instanceof SheetProblem) throw error;
    throw new SheetProblem(`${PROVIDER_NAMES[provider]} couldn't sign you in. Try again.`);
  }
}

/** From the button to a session, a closed sheet, or a question for the Player. */
export async function startSignIn(
  session: Session,
  provider: Provider,
  sheet: SignInSheet,
  platform: MobilePlatform,
): Promise<SignInOutcome> {
  const credential = await requestCredential(session, provider, sheet);
  return credential ? send(session, credential, undefined, platform) : { kind: "closed" };
}

/** Sends the same token again, with what was missing. */
export function answerSignIn(
  session: Session,
  { credential }: PendingSignIn,
  answer: SignInAnswer,
  platform: MobilePlatform,
): Promise<SignInOutcome> {
  return send(session, credential, answer, platform);
}

/** The title above the message for a Pitch Owner or an Admin. */
export const WRONG_APP_TITLE = "This app is for Players";

/** Refusals whose message from the API is written for the Player. */
const EXPLAINED = [401, 403, 409, 422, 503];

export function externalSignInProblem(error: unknown, baseUrl: string): { message: string; wrongApp: boolean } {
  const wrongApp = getWrongAppMessage(error);
  if (wrongApp) return { message: wrongApp, wrongApp: true };
  if (error instanceof SheetProblem) return { message: error.message, wrongApp: false };
  if (apiCode(error) === "UNAUTHENTICATED") return { message: "That password isn't right.", wrongApp: false };
  if (error instanceof Error && hasStatus(error) && EXPLAINED.includes(error.status)) {
    return { message: error.message, wrongApp: false };
  }
  return { message: getLoginErrorMessage(error, baseUrl), wrongApp: false };
}

/** `soon` is greyed out with "Coming soon"; `checking` waits for the answer without saying so. */
export type MethodState = "ready" | "soon" | "checking";

export function methodState({
  provider,
  platform,
  canOpen,
  methods,
  unreachable,
}: {
  provider: Provider;
  platform: MobilePlatform;
  canOpen: boolean | undefined;
  methods: SignInMethodsResponse | undefined;
  /** The API didn't say. Trying then explains the problem, where "Coming soon" would be wrong. */
  unreachable: boolean;
}): MethodState {
  if (canOpen === false) return "soon";
  if (canOpen === undefined) return "checking";
  if (methods) return methods[platform][provider] ? "ready" : "soon";
  return unreachable ? "ready" : "checking";
}
