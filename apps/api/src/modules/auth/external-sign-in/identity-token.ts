import { createPublicKey, type JsonWebKey, type KeyObject } from "node:crypto";
import type { SignInProvider } from "@prisma/client";
import { emailSchema } from "@footconnect/shared";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env, EXPO_GO_AUDIENCE } from "../../../config/env";
import { logger } from "../../../lib/logger";
import { HttpError } from "../../../middleware/error-handler";

export const PROVIDER_NAMES: Readonly<Record<SignInProvider, string>> = { GOOGLE: "Google", APPLE: "Apple" };

const PROVIDERS: Readonly<
  Record<SignInProvider, { keysUrl: string; issuers: [string, ...string[]]; audiences: () => string[] }>
> = {
  GOOGLE: {
    keysUrl: "https://www.googleapis.com/oauth2/v3/certs",
    issuers: ["https://accounts.google.com", "accounts.google.com"],
    audiences: () => env.GOOGLE_CLIENT_IDS,
  },
  APPLE: {
    keysUrl: "https://appleid.apple.com/auth/keys",
    issuers: ["https://appleid.apple.com"],
    audiences: () => [
      ...(env.APPLE_BUNDLE_ID ? [env.APPLE_BUNDLE_ID] : []),
      ...(env.APPLE_ACCEPT_EXPO_GO ? [EXPO_GO_AUDIENCE] : []),
    ],
  },
};

const REQUEST_TIMEOUT_MS = 5_000;
const KEYS_MAX_AGE_MS = 60 * 60 * 1000;
/** A made-up key id must not make us ask for the keys again each time. */
const KEYS_MIN_AGE_MS = 60 * 1000;

const keysSchema = z.object({ keys: z.array(z.object({ kid: z.string() }).passthrough()) });
const keyCache = new Map<SignInProvider, { keys: Map<string, KeyObject>; fetchedAt: number }>();

async function fetchKeys(provider: SignInProvider): Promise<Map<string, KeyObject>> {
  try {
    const response = await fetch(PROVIDERS[provider].keysUrl, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Unexpected status ${response.status}`);
    const { keys } = keysSchema.parse(await response.json());
    return new Map(keys.map((key) => [key.kid, createPublicKey({ key: key as JsonWebKey, format: "jwk" })]));
  } catch (err) {
    logger.warn({ err, provider }, "Could not read the keys that sign identity tokens");
    throw new HttpError(503, `${PROVIDER_NAMES[provider]} can't be reached right now. Try again.`);
  }
}

async function publishedKey(provider: SignInProvider, kid: string): Promise<KeyObject | undefined> {
  const cached = keyCache.get(provider);
  const age = cached ? Date.now() - cached.fetchedAt : Infinity;
  if (cached && age < (cached.keys.has(kid) ? KEYS_MAX_AGE_MS : KEYS_MIN_AGE_MS)) return cached.keys.get(kid);

  const keys = await fetchKeys(provider);
  keyCache.set(provider, { keys, fetchedAt: Date.now() });
  return keys.get(kid);
}

const claimsSchema = z.object({
  sub: z.string().min(1),
  aud: z.string(),
  exp: z.number(),
  nonce: z.string().min(1),
  email: z.string().optional(),
  // Apple has sent this as a string too.
  email_verified: z.union([z.boolean(), z.enum(["true", "false"])]).optional(),
  hd: z.string().optional(),
  name: z.string().optional(),
});

/** Who a Google or Apple identity token says is signing in. */
export interface ExternalIdentity {
  provider: SignInProvider;
  /** The permanent identifier. */
  subject: string;
  nonce: string;
  email: string | null;
  /** Google runs this address, so signing in with Google proves whose it is (ADR 0009). */
  provesAddress: boolean;
  name: string | null;
  fromExpoGo: boolean;
}

/** The code tells the app to start again, where a wrong password can be typed again. */
export function invalidSignIn(provider: SignInProvider): HttpError {
  const message = `That ${PROVIDER_NAMES[provider]} sign-in is no longer valid. Try again.`;
  return new HttpError(401, message, "SIGN_IN_EXPIRED");
}

/** Checks the token's signature, issuer, audience and expiry. The caller checks the nonce. */
export async function verifyIdentityToken(provider: SignInProvider, token: string): Promise<ExternalIdentity> {
  const kid = jwt.decode(token, { complete: true })?.header.kid;
  const key = kid ? await publishedKey(provider, kid) : undefined;
  if (!key) throw invalidSignIn(provider);

  let claims: z.infer<typeof claimsSchema>;
  try {
    const { issuers, audiences } = PROVIDERS[provider];
    claims = claimsSchema.parse(
      jwt.verify(token, key, {
        algorithms: ["RS256"],
        issuer: issuers,
        audience: audiences() as [string, ...string[]],
      }),
    );
  } catch {
    throw invalidSignIn(provider);
  }

  const email = emailSchema.safeParse(claims.email).data ?? null;
  const emailVerified = claims.email_verified === true || claims.email_verified === "true";
  return {
    provider,
    subject: claims.sub,
    nonce: claims.nonce,
    email,
    // Google's own rule: Gmail, or a Workspace domain (`hd`). It verifies other addresses only once.
    provesAddress:
      provider === "GOOGLE" && emailVerified && Boolean(email?.endsWith("@gmail.com") || claims.hd),
    name: claims.name?.trim() || null,
    fromExpoGo: claims.aud === EXPO_GO_AUDIENCE,
  };
}
