import { ApiError } from "@footconnect/api-client";
import type { AuthResponse, AuthUser } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import type { CredentialStore } from "../credentials";
import { createSession, SESSION_ENDED_NOTICE, type SessionApi } from "./session";

const owner = { id: "owner-1", displayName: "Owner", roles: ["PITCH_OWNER"] } as AuthUser;

function authResponse(refreshToken: string): AuthResponse {
  return { user: owner, accessToken: `access-for-${refreshToken}`, refreshToken };
}

function memoryCredentials(initial: string | null = null): CredentialStore & { token: string | null } {
  const store = {
    token: initial,
    get: async () => store.token,
    set: async (token: string) => {
      store.token = token;
    },
    delete: async () => {
      store.token = null;
    },
  };
  return store;
}

function fakeApi(overrides: Partial<SessionApi> = {}): SessionApi & { loggedOut: (string | undefined)[] } {
  const loggedOut: (string | undefined)[] = [];
  return {
    loggedOut,
    login: async () => authResponse("from-login"),
    refresh: async (token) => authResponse(`rotated-${token}`),
    logout: async (token) => {
      loggedOut.push(token);
    },
    ...overrides,
  };
}

function setup(api: SessionApi, credentials: CredentialStore) {
  const accessTokens: (string | null)[] = [];
  const session = createSession({ api, credentials, setAccessToken: (t) => accessTokens.push(t) });
  return { session, accessTokens };
}

const wrongApp = new ApiError(403, "Forbidden", {
  code: "WRONG_APP_SURFACE",
  message: "This dashboard is for Pitch Owners and Admins. Players use the FootConnect mobile app.",
});

describe("restoring the session at launch", () => {
  it("is signed out, without a notice, when nothing is stored", async () => {
    const { session } = setup(fakeApi(), memoryCredentials(null));

    await expect(session.restore()).resolves.toEqual({ status: "signedOut", notice: null });
  });

  it("refreshes the stored token and stores the rotated one right away", async () => {
    const credentials = memoryCredentials("stored");
    const { session, accessTokens } = setup(fakeApi(), credentials);

    await expect(session.restore()).resolves.toEqual({ status: "signedIn", user: owner });
    expect(credentials.token).toBe("rotated-stored");
    expect(accessTokens).toEqual(["access-for-rotated-stored"]);
  });

  it("deletes the token and says the session ended when the API refuses it (401)", async () => {
    const credentials = memoryCredentials("revoked");
    const api = fakeApi({ refresh: async () => Promise.reject(new ApiError(401, "Unauthorized")) });
    const { session } = setup(api, credentials);

    await expect(session.restore()).resolves.toEqual({
      status: "signedOut",
      notice: SESSION_ENDED_NOTICE,
    });
    expect(credentials.token).toBeNull();
  });

  it("deletes the token and shows the wrong-app message on 403 WRONG_APP_SURFACE", async () => {
    const credentials = memoryCredentials("player-token");
    const { session } = setup(fakeApi({ refresh: async () => Promise.reject(wrongApp) }), credentials);

    await expect(session.restore()).resolves.toEqual({
      status: "signedOut",
      notice: "This dashboard is for Pitch Owners and Admins. Players use the FootConnect mobile app.",
    });
    expect(credentials.token).toBeNull();
  });

  it("keeps the token when the API cannot be reached, so the owner can retry", async () => {
    const credentials = memoryCredentials("stored");
    const api = fakeApi({ refresh: async () => Promise.reject(new TypeError("Failed to fetch")) });
    const { session } = setup(api, credentials);

    await expect(session.restore()).resolves.toEqual({ status: "unreachable" });
    expect(credentials.token).toBe("stored");
  });

  it("keeps the token when the API fails for another reason (rate limit, server error)", async () => {
    const credentials = memoryCredentials("stored");
    const api = fakeApi({ refresh: async () => Promise.reject(new ApiError(429, "Too many")) });
    const { session } = setup(api, credentials);

    await expect(session.restore()).resolves.toEqual({ status: "unreachable" });
    expect(credentials.token).toBe("stored");
  });
});

describe("signing in", () => {
  it("stores the refresh token from the response body and keeps the access token in memory", async () => {
    const credentials = memoryCredentials(null);
    const { session, accessTokens } = setup(fakeApi(), credentials);

    await expect(session.signIn({ email: "owner@test.com", password: "pw" })).resolves.toEqual({
      status: "signedIn",
      user: owner,
    });
    expect(credentials.token).toBe("from-login");
    expect(accessTokens).toEqual(["access-for-from-login"]);
  });

  it("passes the API's refusal to the sign-in form and stores nothing", async () => {
    const credentials = memoryCredentials(null);
    const { session } = setup(fakeApi({ login: async () => Promise.reject(wrongApp) }), credentials);

    await expect(session.signIn({ email: "player@test.com", password: "pw" })).rejects.toBe(wrongApp);
    expect(credentials.token).toBeNull();
  });
});

describe("renewing while signed in", () => {
  it("rotates the stored token", async () => {
    const credentials = memoryCredentials("current");
    const { session } = setup(fakeApi(), credentials);

    await expect(session.renew()).resolves.toEqual({ status: "signedIn", user: owner });
    expect(credentials.token).toBe("rotated-current");
  });

  it("ends the session when the stored token is gone", async () => {
    const { session } = setup(fakeApi(), memoryCredentials(null));

    await expect(session.renew()).resolves.toEqual({
      status: "signedOut",
      notice: SESSION_ENDED_NOTICE,
    });
  });
});

describe("signing out", () => {
  it("sends the stored token to the API, then deletes it", async () => {
    const credentials = memoryCredentials("current");
    const api = fakeApi();
    const { session, accessTokens } = setup(api, credentials);

    await session.signOut();

    expect(api.loggedOut).toEqual(["current"]);
    expect(credentials.token).toBeNull();
    expect(accessTokens).toEqual([null]);
  });

  it("still deletes the token when the API cannot be reached", async () => {
    const credentials = memoryCredentials("current");
    const api = fakeApi({ logout: async () => Promise.reject(new TypeError("Failed to fetch")) });
    const { session } = setup(api, credentials);

    await session.signOut();

    expect(credentials.token).toBeNull();
  });
});
