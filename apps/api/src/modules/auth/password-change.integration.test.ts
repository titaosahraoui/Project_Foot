import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { prisma } from "../../lib/prisma";
import {
  authHeader,
  createTestUserWithRoles,
  dashboardCreatePitchBody,
  disconnectTestDependencies,
  registerTestUser,
} from "../../test/integration-helpers";

const app = createApp();
const password = "password123";
const createdEmails: string[] = [];

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { in: createdEmails } } });
  await disconnectTestDependencies();
});

describe("required password change (integration)", () => {
  it("sign-in says a Player does not have to change the password", async () => {
    const player = await registerTestUser(app);
    createdEmails.push(player.user.email);

    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: player.user.email, password, surface: "mobile" });

    expect(res.status).toBe(200);
    expect(res.body.user.mustChangePassword).toBe(false);
  });

  it("sign-in says a Pitch Owner must change a temporary password", async () => {
    const owner = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
    createdEmails.push(owner.user.email);
    await prisma.user.update({
      where: { id: owner.user.id },
      data: { mustChangePassword: true },
    });

    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: owner.user.email, password, surface: "desktop" });

    expect(res.status).toBe(200);
    expect(res.body.user.mustChangePassword).toBe(true);
  });
});

/** A Pitch Owner who still holds the temporary password, signed in on the desktop app. */
async function ownerWithTemporaryPassword() {
  const owner = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
  createdEmails.push(owner.user.email);
  await prisma.user.update({
    where: { id: owner.user.id },
    data: { mustChangePassword: true },
  });
  const signIn = await request(app)
    .post("/api/v1/auth/login")
    .send({ email: owner.user.email, password, surface: "desktop" });
  expect(signIn.status).toBe(200);
  return signIn.body as {
    accessToken: string;
    refreshToken: string;
    user: { id: string; email: string };
  };
}

describe("while a password change is required", () => {
  it("refuses the account's other requests with a dedicated code", async () => {
    const owner = await ownerWithTemporaryPassword();
    const headers = authHeader(owner.accessToken);

    const createPitch = await request(app)
      .post("/api/v1/pitches")
      .set(headers)
      .send(dashboardCreatePitchBody);
    expect(createPitch.status).toBe(403);
    expect(createPitch.body.code).toBe("PASSWORD_CHANGE_REQUIRED");

    const myPitches = await request(app).get("/api/v1/pitches/mine").set(headers);
    expect(myPitches.status).toBe(403);
    expect(myPitches.body.code).toBe("PASSWORD_CHANGE_REQUIRED");

    const editProfile = await request(app)
      .patch("/api/v1/users/me")
      .set(headers)
      .send({ displayName: "Renamed" });
    expect(editProfile.status).toBe(403);
    expect(editProfile.body.code).toBe("PASSWORD_CHANGE_REQUIRED");
  });

  it("still lets the account read itself, refresh its session and sign out", async () => {
    const owner = await ownerWithTemporaryPassword();

    const me = await request(app).get("/api/v1/users/me").set(authHeader(owner.accessToken));
    expect(me.status).toBe(200);
    expect(me.body.mustChangePassword).toBe(true);

    const refreshed = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: owner.refreshToken, surface: "desktop" });
    expect(refreshed.status).toBe(200);

    const loggedOut = await request(app)
      .post("/api/v1/auth/logout")
      .send({ refreshToken: refreshed.body.refreshToken });
    expect(loggedOut.status).toBe(204);
  });

  it("refuses a token issued before the change was required", async () => {
    const owner = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
    createdEmails.push(owner.user.email);
    // This access token was issued while the flag was still off.
    await prisma.user.update({
      where: { id: owner.user.id },
      data: { mustChangePassword: true },
    });

    const res = await request(app)
      .get("/api/v1/pitches/mine")
      .set(authHeader(owner.accessToken));

    expect(res.status).toBe(403);
    expect(res.body.code).toBe("PASSWORD_CHANGE_REQUIRED");
  });

  it("does not affect an account with no change pending", async () => {
    const owner = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
    createdEmails.push(owner.user.email);

    const res = await request(app)
      .get("/api/v1/pitches/mine")
      .set(authHeader(owner.accessToken));

    expect(res.status).toBe(200);
  });
});

describe("changing the password", () => {
  const newPassword = "my-own-secret";

  it("refuses a wrong current password and changes nothing", async () => {
    const owner = await ownerWithTemporaryPassword();

    const res = await request(app)
      .post("/api/v1/auth/change-password")
      .set(authHeader(owner.accessToken))
      .send({ currentPassword: "not-the-temporary-one", newPassword });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
    expect(res.body.message).toBe("Current password is incorrect");

    const me = await request(app)
      .get("/api/v1/users/me")
      .set(authHeader(owner.accessToken));
    expect(me.body.mustChangePassword).toBe(true);
  });

  it.each([
    ["the same password as the current one", { currentPassword: password, newPassword: password }],
    ["a password shorter than 8 characters", { currentPassword: password, newPassword: "short" }],
  ])("refuses %s", async (_description, body) => {
    const owner = await ownerWithTemporaryPassword();

    const res = await request(app)
      .post("/api/v1/auth/change-password")
      .set(authHeader(owner.accessToken))
      .send(body);

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });

  it("replaces the temporary password, clears the requirement, and retires the old one", async () => {
    const owner = await ownerWithTemporaryPassword();

    const changed = await request(app)
      .post("/api/v1/auth/change-password")
      .set(authHeader(owner.accessToken))
      .send({ currentPassword: password, newPassword });

    expect(changed.status).toBe(200);
    expect(changed.body).toMatchObject({ id: owner.user.id, mustChangePassword: false });

    const oldPassword = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: owner.user.email, password, surface: "desktop" });
    expect(oldPassword.status).toBe(401);

    const newSignIn = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: owner.user.email, password: newPassword, surface: "desktop" });
    expect(newSignIn.status).toBe(200);
    expect(newSignIn.body.user.mustChangePassword).toBe(false);
  });

  it("signs out the account's other sessions but keeps the one it was changed from", async () => {
    const owner = await ownerWithTemporaryPassword();
    const otherSession = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: owner.user.email, password, surface: "desktop" });
    expect(otherSession.status).toBe(200);

    const changed = await request(app)
      .post("/api/v1/auth/change-password")
      .set(authHeader(owner.accessToken))
      .send({ currentPassword: password, newPassword });
    expect(changed.status).toBe(200);

    const otherRefresh = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: otherSession.body.refreshToken, surface: "desktop" });
    expect(otherRefresh.status).toBe(401);

    const thisRefresh = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: owner.refreshToken, surface: "desktop" });
    expect(thisRefresh.status).toBe(200);
  });

  it("ends the account's other sessions at once, not when their access tokens expire", async () => {
    const owner = await ownerWithTemporaryPassword();
    const otherSession = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: owner.user.email, password, surface: "desktop" });
    expect(otherSession.status).toBe(200);
    const otherHeaders = authHeader(otherSession.body.accessToken);
    const before = await request(app).get("/api/v1/users/me").set(otherHeaders);
    expect(before.status).toBe(200);

    const changed = await request(app)
      .post("/api/v1/auth/change-password")
      .set(authHeader(owner.accessToken))
      .send({ currentPassword: password, newPassword });
    expect(changed.status).toBe(200);

    const after = await request(app).get("/api/v1/users/me").set(otherHeaders);
    expect(after.status).toBe(401);
  });

  it("ends a session's access token at once when the account signs out", async () => {
    const owner = await ownerWithTemporaryPassword();

    const loggedOut = await request(app)
      .post("/api/v1/auth/logout")
      .send({ refreshToken: owner.refreshToken });
    expect(loggedOut.status).toBe(204);

    const me = await request(app).get("/api/v1/users/me").set(authHeader(owner.accessToken));
    expect(me.status).toBe(401);
  });

  it("keeps a session's access token working through a refresh, until that token expires", async () => {
    const owner = await ownerWithTemporaryPassword();

    const refreshed = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: owner.refreshToken, surface: "desktop" });
    expect(refreshed.status).toBe(200);

    const me = await request(app).get("/api/v1/users/me").set(authHeader(owner.accessToken));
    expect(me.status).toBe(200);
  });
});
