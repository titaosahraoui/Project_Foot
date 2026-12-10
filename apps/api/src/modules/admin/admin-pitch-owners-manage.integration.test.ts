import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { prisma } from "../../lib/prisma";
import {
  authHeader,
  createTestUserWithRoles,
  disconnectTestDependencies,
  registerTestUser,
  uniqueEmail,
} from "../../test/integration-helpers";

const app = createApp();

const createdEmails: string[] = [];

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { in: createdEmails } } });
  await disconnectTestDependencies();
});

async function newAdmin() {
  const admin = await createTestUserWithRoles(app, ["ADMIN"]);
  createdEmails.push(admin.user.email);
  return admin;
}

/** A Pitch Owner made the way Admins make them: with a temporary password. */
async function adminCreatesOwner(adminToken: string) {
  const email = uniqueEmail("managed-owner");
  createdEmails.push(email);
  const created = await request(app)
    .post("/api/v1/admin/pitch-owners")
    .set(authHeader(adminToken))
    .send({ email, displayName: "Managed Owner" });
  expect(created.status).toBe(201);
  return {
    id: created.body.pitchOwner.id as string,
    email,
    temporaryPassword: created.body.temporaryPassword as string,
  };
}

describe("an Admin creates a Pitch Owner", () => {
  it("refuses a different-case copy of an existing Player email", async () => {
    const admin = await newAdmin();
    const player = await registerTestUser(app);
    createdEmails.push(player.user.email);

    const res = await request(app)
      .post("/api/v1/admin/pitch-owners")
      .set(authHeader(admin.accessToken))
      .send({ email: player.user.email.toUpperCase(), displayName: "Clash Owner" });
    expect(res.status).toBe(409);
  });
});

describe("an Admin lists Pitch Owners", () => {
  it("returns Pitch Owners only, each with whether a password change is still required", async () => {
    const admin = await newAdmin();
    const player = await registerTestUser(app);
    createdEmails.push(player.user.email);
    const settledOwner = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
    createdEmails.push(settledOwner.user.email);
    const freshOwner = await adminCreatesOwner(admin.accessToken);

    const res = await request(app)
      .get("/api/v1/admin/pitch-owners")
      .set(authHeader(admin.accessToken));

    expect(res.status).toBe(200);
    const owners: { id: string; email: string; displayName: string; createdAt: string; mustChangePassword: boolean }[] =
      res.body.pitchOwners;
    const byId = new Map(owners.map((o) => [o.id, o]));

    expect(byId.get(freshOwner.id)).toMatchObject({
      email: freshOwner.email,
      displayName: "Managed Owner",
      mustChangePassword: true,
    });
    expect(byId.get(freshOwner.id)?.createdAt).toEqual(expect.any(String));
    expect(byId.get(settledOwner.user.id)).toMatchObject({ mustChangePassword: false });

    expect(byId.has(player.user.id)).toBe(false);
    expect(byId.has(admin.user.id)).toBe(false);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|argon2/);
  });

  it("refuses Players, Pitch Owners and anonymous callers", async () => {
    const player = await registerTestUser(app);
    createdEmails.push(player.user.email);
    const owner = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
    createdEmails.push(owner.user.email);

    const asPlayer = await request(app)
      .get("/api/v1/admin/pitch-owners")
      .set(authHeader(player.accessToken));
    expect(asPlayer.status).toBe(403);

    const asOwner = await request(app)
      .get("/api/v1/admin/pitch-owners")
      .set(authHeader(owner.accessToken));
    expect(asOwner.status).toBe(403);

    const anonymous = await request(app).get("/api/v1/admin/pitch-owners");
    expect(anonymous.status).toBe(401);
  });
});

describe("an Admin issues a new temporary password", () => {
  it("returns a new password once; the old password and the old sessions stop working", async () => {
    const admin = await newAdmin();
    const owner = await adminCreatesOwner(admin.accessToken);

    // The owner signs in and sets a password of their own, so the flag is off.
    const firstSignIn = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: owner.email, password: owner.temporaryPassword, surface: "desktop" });
    expect(firstSignIn.status).toBe(200);
    const chosenPassword = "owner-chosen-secret";
    const changed = await request(app)
      .post("/api/v1/auth/change-password")
      .set(authHeader(firstSignIn.body.accessToken))
      .send({ currentPassword: owner.temporaryPassword, newPassword: chosenPassword });
    expect(changed.status).toBe(200);

    // A second device is signed in when the owner "loses" the password.
    const signedIn = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: owner.email, password: chosenPassword, surface: "desktop" });
    expect(signedIn.status).toBe(200);
    const oldAccess: string = signedIn.body.accessToken;
    const oldRefresh: string = signedIn.body.refreshToken;
    const stillWorks = await request(app).get("/api/v1/users/me").set(authHeader(oldAccess));
    expect(stillWorks.status).toBe(200);

    const reset = await request(app)
      .post(`/api/v1/admin/pitch-owners/${owner.id}/reset-password`)
      .set(authHeader(admin.accessToken));

    expect(reset.status).toBe(200);
    expect(reset.body.pitchOwner).toMatchObject({
      id: owner.id,
      email: owner.email,
      mustChangePassword: true,
    });
    const newTemporary: string = reset.body.temporaryPassword;
    expect(newTemporary.length).toBeGreaterThanOrEqual(12);
    expect(newTemporary).not.toBe(owner.temporaryPassword);
    expect(newTemporary).not.toBe(chosenPassword);

    // Only a hash is stored.
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: owner.id } });
    expect(stored.passwordHash).not.toContain(newTemporary);
    expect(stored.passwordHash).toMatch(/^\$argon2id\$/);

    // Old sessions are gone, immediately.
    const oldAccessAfter = await request(app).get("/api/v1/users/me").set(authHeader(oldAccess));
    expect(oldAccessAfter.status).toBe(401);
    const oldRefreshAfter = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: oldRefresh, surface: "desktop" });
    expect(oldRefreshAfter.status).toBe(401);

    // The old password stops working; the new temporary one signs in and forces a change.
    const oldPassword = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: owner.email, password: chosenPassword, surface: "desktop" });
    expect(oldPassword.status).toBe(401);

    const withTemporary = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: owner.email, password: newTemporary, surface: "desktop" });
    expect(withTemporary.status).toBe(200);
    expect(withTemporary.body.user.mustChangePassword).toBe(true);

    const blocked = await request(app)
      .get("/api/v1/bookings/owner/actions")
      .set(authHeader(withTemporary.body.accessToken));
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe("PASSWORD_CHANGE_REQUIRED");
  });

  it("also ends a session that had already been refreshed", async () => {
    const admin = await newAdmin();
    const owner = await adminCreatesOwner(admin.accessToken);

    const signedIn = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: owner.email, password: owner.temporaryPassword, surface: "desktop" });
    expect(signedIn.status).toBe(200);
    const beforeRefresh: string = signedIn.body.accessToken;

    const refreshed = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: signedIn.body.refreshToken, surface: "desktop" });
    expect(refreshed.status).toBe(200);
    const afterRefresh: string = refreshed.body.accessToken;
    expect((await request(app).get("/api/v1/users/me").set(authHeader(beforeRefresh))).status).toBe(200);

    const reset = await request(app)
      .post(`/api/v1/admin/pitch-owners/${owner.id}/reset-password`)
      .set(authHeader(admin.accessToken));
    expect(reset.status).toBe(200);

    expect((await request(app).get("/api/v1/users/me").set(authHeader(beforeRefresh))).status).toBe(401);
    expect((await request(app).get("/api/v1/users/me").set(authHeader(afterRefresh))).status).toBe(401);
    const rotatedRefresh = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: refreshed.body.refreshToken, surface: "desktop" });
    expect(rotatedRefresh.status).toBe(401);
  });

  it("is refused for accounts that are not Pitch Owners, and for ids that do not exist", async () => {
    const admin = await newAdmin();
    const player = await registerTestUser(app);
    createdEmails.push(player.user.email);
    const otherAdmin = await newAdmin();

    for (const id of [player.user.id, otherAdmin.user.id, randomUUID()]) {
      const res = await request(app)
        .post(`/api/v1/admin/pitch-owners/${id}/reset-password`)
        .set(authHeader(admin.accessToken));
      expect(res.status).toBe(404);
      expect(res.body.code).toBe("NOT_FOUND");
    }

    // The Player's password was not touched.
    const stillPlayer = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: player.user.email, password: "password123", surface: "mobile" });
    expect(stillPlayer.status).toBe(200);
    expect(stillPlayer.body.user.mustChangePassword).toBe(false);
  });

  it("is refused for Players, Pitch Owners and anonymous callers", async () => {
    const admin = await newAdmin();
    const owner = await adminCreatesOwner(admin.accessToken);
    const player = await registerTestUser(app);
    createdEmails.push(player.user.email);
    const otherOwner = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
    createdEmails.push(otherOwner.user.email);
    const url = `/api/v1/admin/pitch-owners/${owner.id}/reset-password`;

    expect((await request(app).post(url).set(authHeader(player.accessToken))).status).toBe(403);
    expect((await request(app).post(url).set(authHeader(otherOwner.accessToken))).status).toBe(403);
    expect((await request(app).post(url)).status).toBe(401);

    // The temporary password is still the owner's password.
    const signIn = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: owner.email, password: owner.temporaryPassword, surface: "desktop" });
    expect(signIn.status).toBe(200);
  });
});
