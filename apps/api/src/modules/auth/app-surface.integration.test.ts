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

  it.each([
    { endpoint: "login", body: { email: "web@test.com", password } },
    { endpoint: "register", body: { email: "web@test.com", password, displayName: "Web" } },
    { endpoint: "refresh", body: { refreshToken: "any-token" } },
  ])("refuses the retired web surface on $endpoint with a validation error", async ({ endpoint, body }) => {
    const res = await request(app)
      .post(`/api/v1/auth/${endpoint}`)
      .send({ ...body, surface: "web" });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });

  it("never sets a cookie, and refreshes and signs out with the body token only", async () => {
    const email = uniqueEmail("surface-no-cookie");
    createdEmails.push(email);
    const registered = await request(app)
      .post("/api/v1/auth/register")
      .send({ email, password, displayName: "No Cookie", surface: "mobile" });
    expect(registered.status).toBe(201);
    expect(registered.headers["set-cookie"]).toBeUndefined();

    const signedIn = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password, surface: "mobile" });
    expect(signedIn.status).toBe(200);
    expect(signedIn.headers["set-cookie"]).toBeUndefined();
    const { refreshToken } = signedIn.body;

    const cookieOnly = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", `fc_refresh=${refreshToken}`)
      .send({ surface: "mobile" });
    expect(cookieOnly.status).toBe(401);

    const cookieLogout = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", `fc_refresh=${refreshToken}`)
      .send({});
    expect(cookieLogout.status).toBe(204);
    expect(cookieLogout.headers["set-cookie"]).toBeUndefined();

    const refreshed = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken, surface: "mobile" });
    expect(refreshed.status).toBe(200);
    expect(refreshed.headers["set-cookie"]).toBeUndefined();

    const out = await request(app)
      .post("/api/v1/auth/logout")
      .send({ refreshToken: refreshed.body.refreshToken });
    expect(out.status).toBe(204);
    expect(out.headers["set-cookie"]).toBeUndefined();

    const afterLogout = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: refreshed.body.refreshToken, surface: "mobile" });
    expect(afterLogout.status).toBe(401);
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

    const desktop = await request(app).post("/api/v1/auth/login").send({ email, password, surface: "desktop" });
    expect(desktop.status).toBe(200);
  });

  it("refuses a sign-in that does not say which app is calling", async () => {
    const email = await registerPlayer();

    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });

  it("refuses registration from the desktop app", async () => {
    const email = uniqueEmail("surface-desktop-register");
    createdEmails.push(email);

    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ email, password, displayName: "Would-be Owner", surface: "desktop" });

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

  it("refuses refreshing a mobile session as the desktop app, and ends that session", async () => {
    const email = uniqueEmail("surface-refresh-switch");
    createdEmails.push(email);
    const registered = await request(app)
      .post("/api/v1/auth/register")
      .send({ email, password, displayName: "Switcher", surface: "mobile" });
    const { refreshToken } = registered.body;

    const asDesktop = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken, surface: "desktop" });
    expect(asDesktop.status).toBe(403);
    expect(asDesktop.body.code).toBe("WRONG_APP_SURFACE");

    const backOnMobile = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken, surface: "mobile" });
    expect(backOnMobile.status).toBe(401);
  });

  it("signs a Player out of a dashboard session that predates app enforcement", async () => {
    const email = uniqueEmail("surface-legacy-dashboard");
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
      .send({ refreshToken, surface: "desktop" });
    expect(onDashboard.status).toBe(403);
    expect(onDashboard.body.code).toBe("WRONG_APP_SURFACE");

    const retry = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken, surface: "desktop" });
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
    { roles: ["PITCH_OWNER"], surface: "mobile", allowed: false },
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
