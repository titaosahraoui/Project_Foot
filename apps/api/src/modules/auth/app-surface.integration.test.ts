import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { prisma } from "../../lib/prisma";
import { hashPassword } from "../../lib/password";
import {
  disconnectTestDependencies,
  uniqueEmail,
} from "../../test/integration-helpers";

const app = createApp();
const password = "password123";
const createdEmails: string[] = [];

async function registerPlayer(): Promise<string> {
  const email = uniqueEmail("surface");
  createdEmails.push(email);
  const res = await request(app)
    .post("/api/v1/auth/register")
    .send({ email, password, displayName: "Surface Player", surface: "mobile" });
  expect(res.status).toBe(201);
  return email;
}

async function createStaff(role: "ADMIN" | "PITCH_OWNER", prefix: string): Promise<string> {
  const email = uniqueEmail(prefix);
  createdEmails.push(email);
  await prisma.user.create({
    data: { email, displayName: "Staff", passwordHash: await hashPassword(password), roles: [role] },
  });
  return email;
}

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { in: createdEmails } } });
  await disconnectTestDependencies();
});

describe("app surface enforcement (integration)", () => {
  it("keeps a desktop session in the response body, never in a cookie", async () => {
    const email = await createStaff("PITCH_OWNER", "surface-desktop-owner");

    const signedIn = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password, surface: "desktop" });
    expect(signedIn.status).toBe(200);
    expect(signedIn.body.refreshToken).toBeTruthy();
    expect(signedIn.headers["set-cookie"]).toBeUndefined();

    const refreshed = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: signedIn.body.refreshToken, surface: "desktop" });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.refreshToken).toBeTruthy();
    expect(refreshed.headers["set-cookie"]).toBeUndefined();
  });

  it("keeps a web session in the refresh cookie", async () => {
    const email = await createStaff("ADMIN", "surface-web-cookie");

    const signedIn = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password, surface: "web" });
    expect(signedIn.status).toBe(200);
    const cookie = signedIn.headers["set-cookie"] as unknown as string[];
    expect(cookie.some((c) => c.startsWith("fc_refresh=") && c.includes("HttpOnly"))).toBe(true);

    const refreshed = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", cookie)
      .send({ surface: "web" });
    expect(refreshed.status).toBe(200);
    expect(refreshed.headers["set-cookie"]).toEqual(
      expect.arrayContaining([expect.stringMatching(/^fc_refresh=/)]),
    );
  });

  it("refuses a Player signing in on the desktop app", async () => {
    const email = await registerPlayer();

    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password, surface: "desktop" });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe("WRONG_APP_SURFACE");
    expect(res.body.message).toBe(
      "This dashboard is for Pitch Owners and Admins. Players use the FootConnect mobile app.",
    );
  });

  it.each([
    { from: "web", to: "desktop" },
    { from: "desktop", to: "web" },
  ] as const)(
    "refuses refreshing a $from session as $to, and ends that session",
    async ({ from, to }) => {
      const email = await createStaff("PITCH_OWNER", `surface-${from}-to-${to}`);
      const signedIn = await request(app)
        .post("/api/v1/auth/login")
        .send({ email, password, surface: from });
      expect(signedIn.status).toBe(200);
      const { refreshToken } = signedIn.body;

      const switched = await request(app)
        .post("/api/v1/auth/refresh")
        .send({ refreshToken, surface: to });
      expect(switched.status).toBe(403);
      expect(switched.body.code).toBe("WRONG_APP_SURFACE");

      const back = await request(app)
        .post("/api/v1/auth/refresh")
        .send({ refreshToken, surface: from });
      expect(back.status).toBe(401);
    },
  );

  it.each(["ADMIN", "PITCH_OWNER"] as const)("refuses a %s signing in on mobile", async (role) => {
    const email = uniqueEmail(`surface-${role.toLowerCase()}`);
    createdEmails.push(email);
    await prisma.user.create({
      data: {
        email,
        displayName: "Staff",
        passwordHash: await hashPassword(password),
        roles: [role],
      },
    });

    const mobile = await request(app).post("/api/v1/auth/login").send({ email, password, surface: "mobile" });
    expect(mobile.status).toBe(403);
    expect(mobile.body.code).toBe("WRONG_APP_SURFACE");
    expect(mobile.body.message).toBe("Pitch Owner and Admin accounts use the FootConnect dashboard.");

    const web = await request(app).post("/api/v1/auth/login").send({ email, password, surface: "web" });
    expect(web.status).toBe(200);
  });

  it("refuses a Player signing in on the web dashboard", async () => {
    const email = await registerPlayer();

    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password, surface: "web" });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe("WRONG_APP_SURFACE");
    expect(res.body.message).toBe(
      "This dashboard is for Pitch Owners and Admins. Players use the FootConnect mobile app.",
    );
  });

  it("refuses a sign-in that does not say which app is calling", async () => {
    const email = await registerPlayer();

    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });

  it("refuses registration from the web dashboard", async () => {
    const email = uniqueEmail("surface-web-register");
    createdEmails.push(email);

    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ email, password, displayName: "Would-be Owner", surface: "web" });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe("WRONG_APP_SURFACE");
    const signIn = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password, surface: "mobile" });
    expect(signIn.status).toBe(401);
  });

  it("refuses a registration that does not say which app is calling", async () => {
    const email = uniqueEmail("surface-no-app-register");
    createdEmails.push(email);

    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ email, password, displayName: "No App" });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });

  it("registers a Player from the mobile app", async () => {
    const email = uniqueEmail("surface-mobile-register");
    createdEmails.push(email);

    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ email, password, displayName: "New Player", surface: "mobile" });

    expect(res.status).toBe(201);
    expect(res.body.user.roles).toEqual(["PLAYER"]);
  });

  it("refuses refreshing a mobile session as the web dashboard, and ends that session", async () => {
    const email = uniqueEmail("surface-refresh-switch");
    createdEmails.push(email);
    const registered = await request(app)
      .post("/api/v1/auth/register")
      .send({ email, password, displayName: "Switcher", surface: "mobile" });
    const { refreshToken } = registered.body;

    const asWeb = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken, surface: "web" });
    expect(asWeb.status).toBe(403);
    expect(asWeb.body.code).toBe("WRONG_APP_SURFACE");

    const backOnMobile = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken, surface: "mobile" });
    expect(backOnMobile.status).toBe(401);
  });

  it("signs a Player out of a dashboard session that predates app enforcement", async () => {
    const email = uniqueEmail("surface-legacy-web");
    createdEmails.push(email);
    const registered = await request(app)
      .post("/api/v1/auth/register")
      .send({ email, password, displayName: "Legacy Player", surface: "mobile" });
    // Fixture: sessions issued before this change carry no app at all.
    await prisma.refreshSession.updateMany({
      where: { userId: registered.body.user.id },
      data: { surface: null },
    });
    const { refreshToken } = registered.body;

    const onDashboard = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken, surface: "web" });
    expect(onDashboard.status).toBe(403);
    expect(onDashboard.body.code).toBe("WRONG_APP_SURFACE");

    const retry = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken, surface: "web" });
    expect(retry.status).toBe(401);
  });

  it("ends a same-app session whose account Role is no longer allowed there", async () => {
    const email = await registerPlayer();
    const signedIn = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password, surface: "mobile" });
    expect(signedIn.status).toBe(200);
    // The account becomes a Pitch Owner while its mobile session is still open.
    await prisma.user.update({ where: { email }, data: { roles: ["PITCH_OWNER"] } });
    const { refreshToken } = signedIn.body;

    const res = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken, surface: "mobile" });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("WRONG_APP_SURFACE");

    const retry = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken, surface: "mobile" });
    expect(retry.status).toBe(401);
  });

  it("keeps a pre-enforcement mobile session working for a Player", async () => {
    const email = uniqueEmail("surface-legacy-mobile");
    createdEmails.push(email);
    const registered = await request(app)
      .post("/api/v1/auth/register")
      .send({ email, password, displayName: "Legacy Mobile", surface: "mobile" });
    await prisma.refreshSession.updateMany({
      where: { userId: registered.body.user.id },
      data: { surface: null },
    });

    const res = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: registered.body.refreshToken, surface: "mobile" });

    expect(res.status).toBe(200);
    expect(res.body.refreshToken).toBeTruthy();
  });

  it("refuses a refresh that does not say which app is calling", async () => {
    const email = uniqueEmail("surface-refresh-no-app");
    createdEmails.push(email);
    const registered = await request(app)
      .post("/api/v1/auth/register")
      .send({ email, password, displayName: "No App Refresh", surface: "mobile" });

    const res = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: registered.body.refreshToken });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });

  it.each([
    { roles: ["PLAYER"], surface: "mobile", allowed: true },
    { roles: ["PITCH_OWNER"], surface: "web", allowed: true },
    { roles: ["PITCH_OWNER"], surface: "mobile", allowed: false },
    { roles: ["ADMIN"], surface: "web", allowed: true },
    { roles: ["ADMIN"], surface: "mobile", allowed: false },
    { roles: ["PITCH_OWNER"], surface: "desktop", allowed: true },
    { roles: ["ADMIN"], surface: "desktop", allowed: true },
  ] as const)(
    "$roles signing in on $surface is allowed: $allowed",
    async ({ roles, surface, allowed }) => {
      const email = await registerPlayer();
      await prisma.user.update({ where: { email }, data: { roles: [...roles] } });

      const res = await request(app)
        .post("/api/v1/auth/login")
        .send({ email, password, surface });

      if (allowed) {
        expect(res.status).toBe(200);
        expect(res.body.user.roles).toEqual(roles);
      } else {
        expect(res.status).toBe(403);
        expect(res.body.code).toBe("WRONG_APP_SURFACE");
        expect(res.body.message).toBe(
          "Pitch Owner and Admin accounts use the FootConnect dashboard.",
        );
      }
    },
  );
});
