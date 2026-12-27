import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../../../config/env";

const APPLE_URL = "https://appleid.apple.com";
const REQUEST_TIMEOUT_MS = 5_000;

const tokenResponseSchema = z.object({ refresh_token: z.string().min(1), id_token: z.string() });

/** Proves to Apple that the request comes from us. Signed with the key from the Apple Developer account. */
function clientSecret(): string {
  return jwt.sign({}, env.APPLE_PRIVATE_KEY, {
    algorithm: "ES256",
    keyid: env.APPLE_KEY_ID,
    issuer: env.APPLE_TEAM_ID,
    subject: env.APPLE_BUNDLE_ID,
    audience: APPLE_URL,
    expiresIn: "5m",
  });
}

function post(path: string, fields: Record<string, string>): Promise<Response> {
  return fetch(`${APPLE_URL}${path}`, {
    method: "POST",
    body: new URLSearchParams({ client_id: env.APPLE_BUNDLE_ID, client_secret: clientSecret(), ...fields }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

/** Apple's own word for what went wrong, such as `invalid_grant`. Never the tokens we sent. */
async function appleError(action: string, response: Response): Promise<Error> {
  const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
  return new Error(`Apple refused to ${action}: ${response.status} ${String(body?.error ?? "")}`.trim());
}

/**
 * Exchanges the authorization code of a sign-in for the refresh token that can later disconnect it.
 * Null if Apple refuses the code, or it belongs to someone else's sign-in. Throws if Apple can't answer.
 */
export async function exchangeAuthorizationCode(code: string, subject: string): Promise<string | null> {
  const response = await post("/auth/token", { grant_type: "authorization_code", code });
  if (!response.ok) {
    const error = await appleError("exchange a code", response);
    if (error.message.endsWith("invalid_grant")) return null;
    throw error;
  }
  const tokens = tokenResponseSchema.parse(await response.json());
  // Straight from Apple over TLS, so its signature needs no check.
  return jwt.decode(tokens.id_token)?.sub === subject ? tokens.refresh_token : null;
}

/** Disconnects FootConnect from someone's Apple account. Apple accepts a token already revoked. */
export async function revokeRefreshToken(refreshToken: string): Promise<void> {
  const response = await post("/auth/revoke", { token: refreshToken, token_type_hint: "refresh_token" });
  if (!response.ok) throw await appleError("revoke a token", response);
}
