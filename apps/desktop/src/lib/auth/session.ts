import type { ApiClient } from "@footconnect/api-client";
import {
  getWrongAppMessage,
  hasStatus,
  type AuthResponse,
  type AuthUser,
  type LoginInput,
} from "@footconnect/shared";
import type { CredentialStore } from "../credentials";

export const SESSION_ENDED_NOTICE = "Your session ended. Please sign in again.";

export type SessionApi = Pick<ApiClient, "login" | "refresh" | "logout">;

export type SessionState =
  | { status: "signedIn"; user: AuthUser }
  /** `notice` says why the app signed the user out by itself, for the sign-in screen. */
  | { status: "signedOut"; notice: string | null }
  /** The API could not be reached or failed: the stored token is kept so the owner can retry. */
  | { status: "unreachable" };

/**
 * The desktop session (#110): the access token stays in memory, the refresh token lives in
 * Windows Credential Manager. The stored token is deleted only when the API refuses it (401 or
 * 403) and always on sign-out; any other failure keeps it, so a PC that boots before its network
 * does not sign the owner out.
 */
export function createSession({
  api,
  credentials,
  setAccessToken,
}: {
  api: SessionApi;
  credentials: CredentialStore;
  setAccessToken: (token: string | null) => void;
}) {
  async function apply(response: AuthResponse): Promise<SessionState> {
    // Store the rotated token before anything else: the old one is already revoked.
    if (response.refreshToken) await credentials.set(response.refreshToken);
    setAccessToken(response.accessToken);
    return { status: "signedIn", user: response.user };
  }

  async function renewWith(token: string): Promise<SessionState> {
    try {
      return await apply(await api.refresh(token));
    } catch (error) {
      if (hasStatus(error) && (error.status === 401 || error.status === 403)) {
        await credentials.delete();
        setAccessToken(null);
        return { status: "signedOut", notice: getWrongAppMessage(error) ?? SESSION_ENDED_NOTICE };
      }
      return { status: "unreachable" };
    }
  }

  return {
    /** At launch: refresh the stored token, if there is one. */
    async restore(): Promise<SessionState> {
      const token = await credentials.get();
      if (!token) return { status: "signedOut", notice: null };
      return renewWith(token);
    },

    /** Before the access token expires. A missing token means the session ended elsewhere. */
    async renew(): Promise<SessionState> {
      const token = await credentials.get();
      if (!token) {
        setAccessToken(null);
        return { status: "signedOut", notice: SESSION_ENDED_NOTICE };
      }
      return renewWith(token);
    },

    /** Errors (wrong credentials, wrong app) reach the caller to show on the form. */
    async signIn(input: LoginInput): Promise<SessionState> {
      return apply(await api.login(input));
    },

    /**
     * End the session on the server, then always forget it here, even offline: the server session
     * then lives until it expires, but nothing on this PC can use it.
     */
    async signOut(): Promise<void> {
      try {
        const token = await credentials.get();
        await api.logout(token ?? undefined);
      } catch {
        // Nothing to do: the token is deleted below either way.
      } finally {
        await credentials.delete();
        setAccessToken(null);
      }
    },
  };
}

export type Session = ReturnType<typeof createSession>;
