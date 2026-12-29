import { afterEach, describe, expect, it, vi } from "vitest";
import {
  answerSignIn,
  externalSignInProblem,
  methodState,
  startSignIn,
  type Credential,
  type PendingSignIn,
} from "./external-sign-in";
import { createPlayerSession } from "./player-session";

afterEach(() => vi.unstubAllGlobals());

const google: Credential = { provider: "google", identityToken: "google-token", email: "ada@gmail.com" };
const apple: Credential = { provider: "apple", identityToken: "apple-token", authorizationCode: "code", email: null };

const signedIn = { user: { id: "ada" }, accessToken: "access", refreshToken: "refresh" };
const refusal = (status: number, code: string, message: string, details?: unknown) =>
  Response.json({ code, message, details }, { status });
const nameNeeded = () => refusal(422, "DISPLAY_NAME_REQUIRED", "What's your name?");
const hasAccount = (canUsePassword: boolean, canTakeOver: boolean) =>
  refusal(409, "ADDRESS_HAS_ACCOUNT", "This address already has an account.", { canUsePassword, canTakeOver });

/** The real session and API client. The API gives the nonce, then `answers` in turn. */
function setup(...answers: Response[]) {
  const sent: { path: string; body: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith("/auth/nonce")) return Response.json({ nonce: "nonce-1", expiresAt: "" }, { status: 201 });
      sent.push({ path: new URL(url).pathname, body: JSON.parse(String(init.body)) });
      return answers.shift()!;
    }),
  );
  const session = createPlayerSession(
    "http://localhost",
    {
      getRefreshToken: async () => null,
      saveRefreshToken: async () => {},
      clearRefreshToken: async () => {},
    },
    { address: async () => null, stop: async () => {}, forget: async () => {} },
  );
  const changed = vi.fn();
  session.subscribe(changed);
  return { session, sent, changed };
}

const sheet = (credential: Credential | null) => ({ canOpen: async () => true, open: vi.fn(async () => credential) });

describe("startSignIn", () => {
  it("opens Google with the API's nonce, then signs in", async () => {
    const { session, sent, changed } = setup(Response.json(signedIn));
    const phone = sheet(google);
    expect(await startSignIn(session, "google", phone, "android")).toEqual({ kind: "done" });
    expect(phone.open).toHaveBeenCalledWith("nonce-1");
    expect(sent).toEqual([
      { path: "/api/v1/auth/google", body: { identityToken: "google-token", platform: "android" } },
    ]);
    expect(changed).toHaveBeenLastCalledWith({ id: "ada" }, null);
  });

  it("sends Apple's code, and the name Apple gives only once", async () => {
    const { session, sent } = setup(Response.json(signedIn));
    await startSignIn(session, "apple", sheet({ ...apple, displayName: "Ada Byron" }), "ios");
    expect(sent).toEqual([
      {
        path: "/api/v1/auth/apple",
        body: { identityToken: "apple-token", authorizationCode: "code", platform: "ios", displayName: "Ada Byron" },
      },
    ]);
  });

  it("sends nothing and reports no problem when the sheet is closed", async () => {
    const { session, sent, changed } = setup();
    expect(await startSignIn(session, "apple", sheet(null), "ios")).toEqual({ kind: "closed" });
    expect(sent).toEqual([]);
    expect(changed).not.toHaveBeenCalled();
  });

  it("asks for a name when none arrived", async () => {
    const { session } = setup(nameNeeded());
    expect(await startSignIn(session, "apple", sheet(apple), "ios")).toEqual({
      kind: "pending",
      pending: { credential: apple, need: { kind: "name" } },
    });
  });

  it("asks for the password when the address has an account", async () => {
    const { session } = setup(hasAccount(true, true));
    expect(await startSignIn(session, "google", sheet(google), "ios")).toEqual({
      kind: "pending",
      pending: { credential: google, need: { kind: "account", canUsePassword: true, canTakeOver: true } },
    });
  });

  it("refuses when there is no way into the account that has the address", async () => {
    const { session } = setup(hasAccount(false, false));
    const error = await startSignIn(session, "google", sheet(google), "ios").catch((e: unknown) => e);
    expect(externalSignInProblem(error, "http://api")).toEqual({
      message: "This address already has an account.",
      wrongApp: false,
    });
  });

  it("blames Google, not the connection, when its sheet fails", async () => {
    const { session } = setup();
    const broken = { canOpen: async () => true, open: async () => Promise.reject(new TypeError("native")) };
    const error = await startSignIn(session, "google", broken, "ios").catch((e: unknown) => e);
    expect(externalSignInProblem(error, "http://api").message).toBe("Google couldn't sign you in. Try again.");
  });
});

describe("answerSignIn", () => {
  const pending: PendingSignIn = {
    credential: google,
    need: { kind: "account", canUsePassword: true, canTakeOver: true },
  };

  it.each([{ password: "secret" }, { takeOverAddress: true as const }])(
    "sends the same token again with %o",
    async (answer) => {
      const { session, sent } = setup(Response.json(signedIn));
      expect(await answerSignIn(session, pending, answer, "ios")).toEqual({ kind: "done" });
      expect(sent[0]?.body).toEqual({ identityToken: "google-token", platform: "ios", ...answer });
    },
  );

  it("sends the name the Player typed", async () => {
    const { session, sent } = setup(Response.json(signedIn));
    await answerSignIn(session, { credential: apple, need: { kind: "name" } }, { displayName: "Ada" }, "ios");
    expect(sent[0]?.body).toMatchObject({ identityToken: "apple-token", displayName: "Ada" });
  });

  it("tells a wrong password from a sign-in that ran out", async () => {
    const { session } = setup(
      refusal(401, "UNAUTHENTICATED", "Invalid credentials"),
      refusal(401, "SIGN_IN_EXPIRED", "That Google sign-in is no longer valid. Try again."),
    );
    const problem = async () =>
      externalSignInProblem(
        await answerSignIn(session, pending, { password: "guess" }, "ios").catch((e: unknown) => e),
        "http://api",
      ).message;
    expect(await problem()).toBe("That password isn't right.");
    expect(await problem()).toBe("That Google sign-in is no longer valid. Try again.");
  });
});

describe("externalSignInProblem", () => {
  it("sends a Pitch Owner to the dashboard", () => {
    const error = Object.assign(new Error(), {
      status: 403,
      body: { code: "WRONG_APP_SURFACE", message: "Use the dashboard." },
    });
    expect(externalSignInProblem(error, "http://api")).toEqual({ message: "Use the dashboard.", wrongApp: true });
  });

  it("says when the API can't be reached", () => {
    expect(externalSignInProblem(new TypeError("offline"), "http://api").message).toMatch(/could not reach/i);
  });
});

describe("methodState", () => {
  const methods = { ios: { google: false, apple: true }, android: { google: true, apple: false } };
  const from = (over: Partial<Parameters<typeof methodState>[0]>) =>
    methodState({ provider: "apple", platform: "ios", canOpen: true, methods, unreachable: false, ...over });

  it("is ready when the API has it on and the build can run it", () => {
    expect(from({})).toBe("ready");
    expect(from({ provider: "google", platform: "android" })).toBe("ready");
  });
  it("is coming soon when it's off for this platform", () => {
    expect(from({ provider: "google" })).toBe("soon");
  });
  it("is coming soon when the build can't run it, before the API answers", () => {
    expect(from({ canOpen: false, methods: undefined })).toBe("soon");
  });
  it("waits while it doesn't know", () => {
    expect(from({ methods: undefined })).toBe("checking");
    expect(from({ canOpen: undefined })).toBe("checking");
  });
  it("can be tried when the API couldn't be reached, so nobody is locked out until a restart", () => {
    expect(from({ methods: undefined, unreachable: true })).toBe("ready");
  });
});
