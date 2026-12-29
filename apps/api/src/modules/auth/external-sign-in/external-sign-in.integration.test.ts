import { generateKeyPairSync, randomBytes, randomUUID, type KeyObject } from "node:crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../../app";
import { env } from "../../../config/env";
import { hashPassword } from "../../../lib/password";
import { prisma } from "../../../lib/prisma";
import { withTransaction } from "../../../lib/transaction";
import {
  authHeader,
  createTestUserWithRoles,
  disconnectTestDependencies,
  registerTestUser,
  uniqueEmail,
} from "../../../test/integration-helpers";
import { createRefreshSessionWithPassword, replacePassword } from "../auth.repository";
import { revokeDueAppleTokens } from "./external-sign-in.service";

const app = createApp();
const password = "password123";
const settings = { ...env };

const GOOGLE_CLIENT = "footconnect.apps.googleusercontent.com";
const BUNDLE = "com.footconnect.mobile";
const EXPO_GO = "host.exp.Exponent";

// ---- A stand-in for Google and Apple: the same endpoints, with keys of our own ----

const kid = `key-${randomUUID()}`;
const published = generateKeyPairSync("rsa", { modulusLength: 2048 });
const unpublished = generateKeyPairSync("rsa", { modulusLength: 2048 });
const appleKey = generateKeyPairSync("ec", { namedCurve: "P-256" });

const apple = {
  /** Authorization codes it has given out: whose they are, and the refresh token each one buys. */
  codes: new Map<string, { subject: string; refreshToken: string }>(),
  revoked: [] as string[],
  down: false,
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

async function standIn(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = String(input);
  if (url === "https://www.googleapis.com/oauth2/v3/certs" || url === "https://appleid.apple.com/auth/keys") {
    return json({ keys: [{ ...published.publicKey.export({ format: "jwk" }), kid, alg: "RS256", use: "sig" }] });
  }
  if (apple.down) throw new Error("connection refused");
  const form = init?.body as URLSearchParams;
  jwt.verify(form.get("client_secret")!, appleKey.publicKey, {
    algorithms: ["ES256"],
    issuer: "TEAM123456",
    subject: BUNDLE,
    audience: "https://appleid.apple.com",
  });
  if (url === "https://appleid.apple.com/auth/token") {
    const code = apple.codes.get(form.get("code")!);
    if (!code || !apple.codes.delete(form.get("code")!)) return json({ error: "invalid_grant" }, 400);
    return json({ refresh_token: code.refreshToken, id_token: jwt.sign({ sub: code.subject }, "unchecked") });
  }
  if (url === "https://appleid.apple.com/auth/revoke") {
    apple.revoked.push(form.get("token")!);
    return new Response(null, { status: 200 });
  }
  throw new Error(`Unexpected request to ${url}`);
}

beforeEach(() => {
  vi.spyOn(globalThis, "fetch").mockImplementation(standIn);
  Object.assign(env, {
    GOOGLE_SIGN_IN_PLATFORMS: ["ios", "android"],
    APPLE_SIGN_IN_PLATFORMS: ["ios"],
    GOOGLE_CLIENT_IDS: [GOOGLE_CLIENT],
    APPLE_BUNDLE_ID: BUNDLE,
    APPLE_TEAM_ID: "TEAM123456",
    APPLE_KEY_ID: "KEY1234567",
    APPLE_PRIVATE_KEY: appleKey.privateKey.export({ type: "pkcs8", format: "pem" }),
    APPLE_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
    APPLE_ACCEPT_EXPO_GO: false,
  });
  apple.codes.clear();
  apple.revoked = [];
  apple.down = false;
});

afterEach(async () => {
  Object.assign(env, settings);
  await prisma.appleTokenRevocation.deleteMany();
});

afterAll(disconnectTestDependencies);

// ---- What the app does ----

async function newNonce(): Promise<string> {
  const response = await request(app).post("/api/v1/auth/nonce").send({});
  expect(response.status).toBe(201);
  return response.body.nonce;
}

interface Person {
  sub: string;
  email?: string;
  name?: string;
}

const person = (email: string, name?: string): Person => ({ sub: randomUUID(), email, name });
const gmail = () => `player.${randomUUID()}@gmail.com`;

async function googleToken(who: Person, claims: object = {}, key: KeyObject = published.privateKey) {
  return jwt.sign(
    { nonce: await newNonce(), aud: GOOGLE_CLIENT, email_verified: true, ...who, ...claims },
    key,
    { algorithm: "RS256", keyid: kid, issuer: "https://accounts.google.com", expiresIn: "1h" },
  );
}

async function appleToken(who: Person, claims: object = {}) {
  return jwt.sign(
    { nonce: await newNonce(), aud: BUNDLE, email_verified: "true", ...who, ...claims },
    published.privateKey,
    { algorithm: "RS256", keyid: kid, issuer: "https://appleid.apple.com", expiresIn: "1d" },
  );
}

const google = (identityToken: string, extra: object = {}) =>
  request(app).post("/api/v1/auth/google").send({ identityToken, platform: "android", ...extra });

function appleSignIn(who: Person, identityToken: string, extra: object = {}) {
  const authorizationCode = randomUUID();
  const refreshToken = `refresh-${randomUUID()}`;
  apple.codes.set(authorizationCode, { subject: who.sub, refreshToken });
  const response = request(app)
    .post("/api/v1/auth/apple")
    .send({ identityToken, authorizationCode, platform: "ios", ...extra });
  return { refreshToken, response };
}

const login = (email: string, givenPassword = password) =>
  request(app).post("/api/v1/auth/login").send({ email, password: givenPassword, surface: "mobile" });
const profile = (accessToken: string) => request(app).get("/api/v1/users/me").set(authHeader(accessToken));

const deleteAccount = (accessToken: string, confirmation: object) =>
  request(app).post("/api/v1/users/me/deletion").set(authHeader(accessToken)).send(confirmation);

/** A fresh sign-in, given as a confirmation. */
const googleProof = async (who: Person) => ({
  provider: "google",
  identityToken: await googleToken(who),
  platform: "android",
});
const appleProof = async (who: Person) => ({
  provider: "apple",
  identityToken: await appleToken(who),
  platform: "ios",
});

// ---- The tests ----

describe("Google sign-in (integration, #300)", () => {
  it("creates a Player, and later opens the same account even after the address changed", async () => {
    const ada = person(gmail(), "Ada Player");
    const first = await google(await googleToken(ada));
    expect(first.status).toBe(200);
    expect(first.body.user).toMatchObject({ email: ada.email, displayName: "Ada Player", roles: ["PLAYER"] });
    expect((await profile(first.body.accessToken)).status).toBe(200);

    const again = await google(await googleToken({ ...ada, email: gmail(), name: "Someone Else" }));
    expect(again.status).toBe(200);
    expect(again.body.user).toEqual(first.body.user);

    const refreshed = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: again.body.refreshToken, surface: "mobile" });
    expect(refreshed.status).toBe(200);
    // It has no password, so none works.
    for (const guess of [password, "null", "deleted"]) expect((await login(ada.email!, guess)).status).toBe(401);
  });

  it.each<[string, () => Promise<string>]>([
    ["signed with a key Google never published", () => googleToken(person(gmail()), {}, unpublished.privateKey)],
    ["expired", () => googleToken(person(gmail()), { iat: 1_700_000_000 })],
    ["made for another app", () => googleToken(person(gmail()), { aud: "another-app" })],
    ["made for Apple's audience", () => googleToken(person(gmail()), { aud: BUNDLE })],
    ["issued by Apple", () => appleToken(person(gmail()), { aud: GOOGLE_CLIENT })],
    ["carrying a nonce we never issued", () => googleToken(person(gmail()), { nonce: "made-up" })],
    ["without a nonce", () => googleToken(person(gmail()), { nonce: undefined })],
    [
      "signed with the public key as a shared secret",
      async () =>
        jwt.sign(
          { ...person(gmail()), nonce: await newNonce(), aud: GOOGLE_CLIENT, iss: "https://accounts.google.com" },
          JSON.stringify(published.publicKey.export({ format: "jwk" })),
          { keyid: kid },
        ),
    ],
    ["not a token at all", async () => "a.b.c"],
  ])("refuses a token %s", async (_name, makeToken) => {
    const before = await prisma.connectedAccount.count();
    const refused = await google(await makeToken(), { displayName: "Mallory" });
    expect(refused.status).toBe(401);
    expect(await prisma.connectedAccount.count()).toBe(before);
  });

  it("refuses a token used before, even twice at the same moment", async () => {
    const token = await googleToken(person(gmail(), "Ada"));
    const together = await Promise.all([google(token), google(token)]);
    expect(together.filter(({ status }) => status === 200)).toHaveLength(1);
    expect(await google(token)).toMatchObject({ status: 401, body: { code: "SIGN_IN_EXPIRED" } });
  });

  it("refuses a token whose nonce was issued too long ago", async () => {
    const nonce = await newNonce();
    await prisma.signInNonce.update({ where: { nonce }, data: { expiresAt: new Date(Date.now() - 1) } });
    expect((await google(await googleToken(person(gmail(), "Ada"), { nonce }))).status).toBe(401);
  });

  it("asks for a name when none arrives, and takes it with the same token", async () => {
    const token = await googleToken(person(gmail()));
    const refused = await google(token);
    expect(refused.status).toBe(422);
    expect(refused.body.code).toBe("DISPLAY_NAME_REQUIRED");

    const created = await google(token, { displayName: "Ada" });
    expect(created.status).toBe(200);
    expect(created.body.user.displayName).toBe("Ada");
  });

  it("refuses the address of a Pitch Owner or an Admin, whatever the app sends", async () => {
    for (const role of ["PITCH_OWNER", "ADMIN"] as const) {
      const email = gmail();
      const { user } = await createTestUserWithRoles(app, [role], { email });
      for (const extra of [{}, { password }, { takeOverAddress: true }]) {
        const refused = await google(await googleToken(person(email, "Ada")), extra);
        expect(refused.status).toBe(403);
        expect(refused.body.code).toBe("WRONG_APP_SURFACE");
      }
      expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).passwordHash).toBeTruthy();
    }
  });
});

describe("an address that already has an account (integration, #300)", () => {
  it("opens with its password only, which then keeps working beside Google", async () => {
    // A Google account with an address Google doesn't run proves nothing.
    const existing = await registerTestUser(app, { email: uniqueEmail("yahoo") });
    const token = await googleToken(person(existing.user.email, "Ada"));

    for (const extra of [{}, { takeOverAddress: true }]) {
      const refused = await google(token, extra);
      expect(refused.status).toBe(409);
      expect(refused.body).toMatchObject({
        code: "ADDRESS_HAS_ACCOUNT",
        details: { canUsePassword: true, canTakeOver: false },
      });
    }
    expect((await google(token, { password: "wrong-password" })).status).toBe(401);

    const connected = await google(token, { password });
    expect(connected.status).toBe(200);
    expect(connected.body.user.id).toBe(existing.user.id);
    expect((await profile(existing.accessToken)).status).toBe(200);
    expect((await login(existing.user.email)).status).toBe(200);
  });

  it.each([
    ["Gmail", gmail, {}],
    ["Google Workspace", () => uniqueEmail("workspace"), { hd: "test.com" }],
  ])("can be taken over with %s, which leaves the first owner no way in", async (_name, address, claims) => {
    const email = address();
    const squatter = await registerTestUser(app, { email });
    const squatterApple = person(email);
    const connecting = appleSignIn(squatterApple, await appleToken(squatterApple), { password });
    expect((await connecting.response).status).toBe(200);
    const session = await login(email);

    const token = await googleToken(person(email, "Real Owner"), claims);
    const refused = await google(token);
    expect(refused.body.details).toEqual({ canUsePassword: true, canTakeOver: true });
    expect((await login(email)).status).toBe(200);

    const owner = await google(token, { takeOverAddress: true });
    expect(owner.status).toBe(200);
    expect(owner.body.user.id).toBe(squatter.user.id);
    expect((await profile(owner.body.accessToken)).status).toBe(200);

    expect((await login(email)).status).toBe(401);
    for (const old of [squatter.accessToken, session.body.accessToken]) {
      expect((await profile(old)).status).toBe(401);
    }
    const refresh = { refreshToken: session.body.refreshToken, surface: "mobile" };
    expect((await request(app).post("/api/v1/auth/refresh").send(refresh)).status).toBe(401);
    const back = await appleSignIn(squatterApple, await appleToken(squatterApple)).response;
    expect(back.status).toBe(409);
    await revokeDueAppleTokens();
    expect(apple.revoked).toEqual([connecting.refreshToken]);
  });

  it("does not trust a Workspace domain Google has not verified the address for", async () => {
    const { user } = await registerTestUser(app);
    const token = await googleToken(person(user.email, "Ada"), { hd: "test.com", email_verified: false });
    expect((await google(token, { takeOverAddress: true })).status).toBe(409);
  });

  it("offers no way in when it has no password and Google can't prove the address", async () => {
    const email = uniqueEmail("no-password");
    expect((await google(await googleToken(person(email, "Ada")))).status).toBe(200);
    const other = person(email);
    const refused = await appleSignIn(other, await appleToken(other), { password }).response;
    expect(refused.status).toBe(409);
    expect(refused.body.details).toEqual({ canUsePassword: false, canTakeOver: false });
  });

  it("is not handed to a second Google account when the first one opened it", async () => {
    const email = uniqueEmail("reassigned");
    const first = person(email, "Ada");
    expect((await google(await googleToken(first, { hd: "test.com" }))).status).toBe(200);

    const second = await googleToken(person(email, "Bob"), { hd: "test.com" });
    const refused = await google(second, { takeOverAddress: true });
    expect(refused.status).toBe(409);
    expect(refused.body.details).toEqual({ canUsePassword: false, canTakeOver: false });
    expect((await google(await googleToken(first))).status).toBe(200);
  });

  it("counts password guesses with those of the normal sign-in", async () => {
    const { user } = await registerTestUser(app);
    const token = await googleToken(person(user.email, "Ada"));
    for (let i = 0; i < 5; i++) {
      expect((await google(token, { password: "wrong-password" })).status).toBe(401);
      expect((await login(user.email, "wrong-password")).status).toBe(401);
    }
    const over = await google(token, { password });
    expect(over.status).toBe(429);
    expect(over.headers["retry-after"]).toBe("60");
    expect((await login(user.email)).status).toBe(429);
  });

  it("gives nothing to a password checked just before it was removed", async () => {
    const { user } = await registerTestUser(app);
    const { passwordHash } = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: null } });

    const session = { jti: randomUUID(), userId: user.id, surface: "mobile" as const, expiresAt: new Date() };
    expect(await createRefreshSessionWithPassword(session, passwordHash!)).toBe(false);
    const change = {
      userId: user.id,
      currentPasswordHash: passwordHash!,
      passwordHash: await hashPassword("new-password"),
    };
    expect(await withTransaction((tx) => replacePassword(change, tx))).toBeNull();
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).passwordHash).toBeNull();
  });
});

describe("Apple sign-in (integration, #300)", () => {
  const storedToken = async (sub: string) =>
    (await prisma.connectedAccount.findUnique({ where: { provider_subject: { provider: "APPLE", subject: sub } } }))
      ?.encryptedRefreshToken;

  it("keeps the refresh token encrypted and revokes it after the account is deleted, trying again if Apple is down", async () => {
    const ada = person(uniqueEmail("relay"));
    const { refreshToken, response } = appleSignIn(ada, await appleToken(ada), { displayName: "Ada" });
    const created = await response;
    expect(created.status).toBe(200);
    expect(await storedToken(ada.sub)).toBeTruthy();
    expect(await storedToken(ada.sub)).not.toContain(refreshToken);

    apple.down = true;
    const deleted = await deleteAccount(created.body.accessToken, { signIn: await appleProof(ada) });
    expect(deleted.status).toBe(204);
    expect(await prisma.connectedAccount.count({ where: { userId: created.body.user.id } })).toBe(0);

    const now = Date.now() + 1000;
    await revokeDueAppleTokens(new Date(now));
    apple.down = false;
    await revokeDueAppleTokens(new Date(now + 30_000));
    expect(apple.revoked).toEqual([]);
    await revokeDueAppleTokens(new Date(now + 60_000));
    expect(apple.revoked).toEqual([refreshToken]);
    expect(await prisma.appleTokenRevocation.count()).toBe(0);

    // The same Apple account starts again, as a new Player.
    const back = await appleSignIn(ada, await appleToken(ada), { displayName: "Ada" }).response;
    expect(back.status).toBe(200);
    expect(back.body.user.id).not.toBe(created.body.user.id);
  });

  it("needs Apple's answer to connect, but not to open a connected account", async () => {
    const ada = person(uniqueEmail("relay"));
    apple.down = true;
    const refused = await appleSignIn(ada, await appleToken(ada), { displayName: "Ada" }).response;
    expect(refused.status).toBe(503);
    expect(await prisma.user.count({ where: { email: ada.email } })).toBe(0);

    apple.down = false;
    expect((await appleSignIn(ada, await appleToken(ada), { displayName: "Ada" }).response).status).toBe(200);
    const before = await storedToken(ada.sub);
    apple.down = true;
    expect((await appleSignIn(ada, await appleToken(ada)).response).status).toBe(200);
    expect(await storedToken(ada.sub)).toBe(before);
  });

  it("refuses an authorization code from someone else's sign-in", async () => {
    const [ada, mallory] = [person(uniqueEmail("relay")), person(uniqueEmail("relay"))];
    const token = await appleToken(ada);
    expect((await appleSignIn(mallory, token, { displayName: "Ada" }).response).status).toBe(401);
  });

  it("accepts Expo Go only where that is switched on", async () => {
    const ada = person(uniqueEmail("expo-go"));
    const token = await appleToken(ada, { aud: EXPO_GO });
    expect((await appleSignIn(ada, token, { displayName: "Ada" }).response).status).toBe(401);

    env.APPLE_ACCEPT_EXPO_GO = true;
    expect((await appleSignIn(ada, token, { displayName: "Ada" }).response).status).toBe(200);
    expect(await storedToken(ada.sub)).toBeNull();
  });
});

describe("which methods are on (integration, #300)", () => {
  const methods = async () => (await request(app).get("/api/v1/auth/methods")).body;

  it("tells the app before anyone signs in, and refuses a method that is off", async () => {
    env.GOOGLE_SIGN_IN_PLATFORMS = ["android"];
    expect(await methods()).toEqual({
      ios: { google: false, apple: true },
      android: { google: true, apple: false },
    });

    const ada = person(gmail(), "Ada");
    const token = await googleToken(ada);
    env.APPLE_SIGN_IN_PLATFORMS = [];
    for (const refused of [
      await google(token, { platform: "ios" }),
      await appleSignIn(ada, await appleToken(ada)).response,
    ]) {
      expect(refused.status).toBe(403);
      expect(refused.body.code).toBe("SIGN_IN_METHOD_OFF");
    }
    expect((await google(token)).status).toBe(200);
  });

  it("is none by default", async () => {
    Object.assign(env, settings);
    const off = { google: false, apple: false };
    expect(await methods()).toEqual({ ios: off, android: off });
    expect((await request(app).post("/api/v1/auth/nonce").send({})).status).toBe(403);
  });
});

describe("the signed-in Player's Sign-in methods (integration, #302)", () => {
  const myMethods = async (accessToken: string) =>
    (await request(app).get("/api/v1/auth/my-methods").set(authHeader(accessToken))).body;
  const add = (accessToken: string, method: string, input: object) =>
    request(app).post(`/api/v1/auth/my-methods/${method}`).set(authHeader(accessToken)).send(input);
  const remove = (accessToken: string, method: string) =>
    request(app).delete(`/api/v1/auth/my-methods/${method}`).set(authHeader(accessToken));

  const connectGoogle = async (accessToken: string, who: Person, confirmation: object) =>
    add(accessToken, "google", { identityToken: await googleToken(who), platform: "android", confirmation });
  async function connectApple(accessToken: string, who: Person, confirmation: object) {
    const authorizationCode = randomUUID();
    const refreshToken = `refresh-${randomUUID()}`;
    apple.codes.set(authorizationCode, { subject: who.sub, refreshToken });
    const identityToken = await appleToken(who);
    const input = { identityToken, authorizationCode, platform: "ios", confirmation };
    return { refreshToken, response: await add(accessToken, "apple", input) };
  }

  const only = (method: "password" | "google" | "apple", canAddPassword = false) => ({
    password: false,
    google: false,
    apple: false,
    canAddPassword,
    [method]: true,
  });

  it("adds Apple to a password account, then removes it and revokes its token", async () => {
    const { user, accessToken } = await registerTestUser(app);
    const elsewhere = await login(user.email);
    const ada = person(uniqueEmail("another-address"));

    const { response } = await connectApple(accessToken, ada, { password });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ...only("password"), apple: true });
    const opening = appleSignIn(ada, await appleToken(ada));
    const opened = await opening.response;
    expect(opened.body.user).toMatchObject({ id: user.id, email: user.email });

    const removed = await remove(accessToken, "apple");
    expect(removed.status).toBe(200);
    expect(removed.body).toEqual(only("password"));
    await revokeDueAppleTokens();
    expect(apple.revoked).toEqual([opening.refreshToken]);

    // The session it was removed from goes on. The others end.
    expect(await myMethods(accessToken)).toEqual(only("password"));
    for (const other of [elsewhere, opened]) expect((await profile(other.body.accessToken)).status).toBe(401);
    expect((await appleSignIn(ada, await appleToken(ada), { displayName: "Ada" }).response).body.user.id).not.toBe(user.id);
  });

  it("needs a confirmation to connect, which is not a sign-in with the account being added", async () => {
    const { user, accessToken } = await registerTestUser(app);
    const mallory = person(gmail());
    const refused = [
      await connectGoogle(accessToken, mallory, {}),
      await connectGoogle(accessToken, mallory, { password: "wrong-password" }),
      await connectGoogle(accessToken, mallory, { signIn: await googleProof(mallory) }),
    ];
    expect(refused.map(({ status }) => status)).toEqual([400, 400, 400]);
    expect(await prisma.connectedAccount.count({ where: { userId: user.id } })).toBe(0);
  });

  it("refuses an account connected to another Player, also when both connect it at once", async () => {
    const [a, b] = [await registerTestUser(app), await registerTestUser(app)];
    const shared = person(gmail());
    const together = await Promise.all([a, b].map((p) => connectGoogle(p.accessToken, shared, { password })));
    expect(together.map(({ status }) => status).sort()).toEqual([200, 409]);

    const loser = together[0]!.status === 409 ? a : b;
    expect((await connectGoogle(loser.accessToken, shared, { password })).status).toBe(409);
    const theirs = person(uniqueEmail("apple"));
    expect((await connectApple(a.accessToken, theirs, { password })).response.status).toBe(200);
    const refused = await connectApple(b.accessToken, theirs, { password });
    expect(refused.response.status).toBe(409);
    // Apple was never asked, so there's no token nobody would revoke.
    expect(apple.codes.size).toBe(1);
  });

  it("has one Google account at most", async () => {
    const { accessToken } = await registerTestUser(app);
    expect((await connectGoogle(accessToken, person(gmail()), { password })).status).toBe(200);
    expect((await connectGoogle(accessToken, person(gmail()), { password })).status).toBe(409);
  });

  it("never loses the last one, even to two requests at once", async () => {
    const { accessToken } = await registerTestUser(app);
    expect((await remove(accessToken, "password")).status).toBe(409);
    expect((await connectGoogle(accessToken, person(gmail()), { password })).status).toBe(200);

    const together = await Promise.all([remove(accessToken, "password"), remove(accessToken, "google")]);
    expect(together.map(({ status }) => status).sort()).toEqual([200, 409]);
    const left = await myMethods(accessToken);
    expect([left.password, left.google].filter(Boolean)).toHaveLength(1);
  });

  it("adds a password after a fresh Google sign-in, which works once", async () => {
    const ada = person(gmail(), "Ada");
    const { accessToken } = (await google(await googleToken(ada))).body;
    expect(await myMethods(accessToken)).toEqual(only("google", true));

    const newPassword = "a-new-password";
    expect((await add(accessToken, "password", { newPassword })).status).toBe(400);
    const stranger = await googleProof(person(gmail()));
    expect((await add(accessToken, "password", { newPassword, signIn: stranger })).status).toBe(400);

    const signIn = await googleProof(ada);
    expect((await add(accessToken, "password", { newPassword, signIn })).body).toEqual({
      ...only("google"),
      password: true,
    });
    expect((await login(ada.email!, newPassword)).status).toBe(200);
    // Not a 401: the app would renew its session.
    expect(await add(accessToken, "password", { newPassword, signIn })).toMatchObject({
      status: 400,
      body: { code: "SIGN_IN_EXPIRED" },
    });
    expect((await add(accessToken, "password", { newPassword, signIn: await googleProof(ada) })).status).toBe(409);
    // From now on the password confirms deleting the account.
    expect((await deleteAccount(accessToken, { signIn: await googleProof(ada) })).status).toBe(409);
  });

  it("adds Google but no password while Apple hides the address", async () => {
    const ada = person(`${randomUUID()}@privaterelay.appleid.com`);
    const { accessToken } = (await appleSignIn(ada, await appleToken(ada), { displayName: "Ada" }).response).body;
    const refused = await add(accessToken, "password", { newPassword: password, signIn: await appleProof(ada) });
    expect(refused.status).toBe(409);

    const connected = await connectGoogle(accessToken, person(gmail()), { signIn: await appleProof(ada) });
    expect(connected.status).toBe(200);
    expect(connected.body).toEqual({ ...only("google"), apple: true });
  });

  it("lets a Player without a password delete their account with a fresh sign-in of their own", async () => {
    const ada = person(gmail(), "Ada");
    const { accessToken, user } = (await google(await googleToken(ada))).body;
    for (const confirmation of [{}, { password }, { signIn: await googleProof(person(gmail())) }]) {
      expect((await deleteAccount(accessToken, confirmation)).status).toBe(400);
    }
    expect((await profile(accessToken)).status).toBe(200);

    expect((await deleteAccount(accessToken, { signIn: await googleProof(ada) })).status).toBe(204);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).deletedAt).not.toBeNull();
  });

  it("leaves a typed address to its owner after the password is gone, and a proven one safe with a password", async () => {
    const email = gmail();
    const squatter = await registerTestUser(app, { email });
    expect((await connectApple(squatter.accessToken, person(email), { password })).response.status).toBe(200);
    expect((await remove(squatter.accessToken, "password")).status).toBe(200);

    const ada = person(email, "Ada");
    const token = await googleToken(ada);
    expect((await google(token)).body.details).toEqual({ canUsePassword: false, canTakeOver: true });
    const owner = await google(token, { takeOverAddress: true });
    expect(owner.body.user.id).toBe(squatter.user.id);
    expect(await myMethods(owner.body.accessToken)).toEqual(only("google", true));

    const signIn = await googleProof(ada);
    expect((await add(owner.body.accessToken, "password", { newPassword: password, signIn })).status).toBe(200);
    const refused = await google(await googleToken(person(email)), { takeOverAddress: true });
    expect(refused).toMatchObject({ status: 409, body: { details: { canTakeOver: false } } });
  });

  it("is for Players only", async () => {
    const owner = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
    expect((await connectGoogle(owner.accessToken, person(gmail()), { password })).status).toBe(403);
  });
});
