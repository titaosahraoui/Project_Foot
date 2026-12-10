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
  uniqueEmail,
} from "../../test/integration-helpers";

const app = createApp();

const createdEmails: string[] = [];

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { in: createdEmails } } });
  await disconnectTestDependencies();
});

describe("creating a Pitch from the dashboard form (create-pitch report)", () => {
  it("a Player is refused, which is how the reported 'create pitch is broken' surfaced", async () => {
    const player = await registerTestUser(app);
    createdEmails.push(player.user.email);

    const res = await request(app)
      .post("/api/v1/pitches")
      .set(authHeader(player.accessToken))
      .send(dashboardCreatePitchBody);

    expect(res.status).toBe(403);
    expect(res.body.code).toBe("FORBIDDEN");
  });

  it("a Pitch Owner's dashboard submission is accepted by the API", async () => {
    const owner = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
    createdEmails.push(owner.user.email);

    const res = await request(app)
      .post("/api/v1/pitches")
      .set(authHeader(owner.accessToken))
      .send(dashboardCreatePitchBody);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      name: "Arena Hub",
      ownerId: owner.user.id,
      gameOptions: [{ format: "SEVEN_A_SIDE", durationMinutes: 60, price: { amountMinor: 400000, currency: "DZD" } }],
    });
  });
});

describe("an Admin creates a Pitch Owner", () => {
  it("returns the account and a temporary password, which signs in on the desktop app and only there", async () => {
    const admin = await createTestUserWithRoles(app, ["ADMIN"]);
    createdEmails.push(admin.user.email);
    const email = uniqueEmail("new-owner");
    createdEmails.push(email);

    const created = await request(app)
      .post("/api/v1/admin/pitch-owners")
      .set(authHeader(admin.accessToken))
      .send({ email, displayName: "Nadia Owner" });

    expect(created.status).toBe(201);
    expect(created.body.pitchOwner).toMatchObject({
      email,
      displayName: "Nadia Owner",
      mustChangePassword: true,
    });
    const temporaryPassword: string = created.body.temporaryPassword;
    expect(temporaryPassword.length).toBeGreaterThanOrEqual(12);

    const onDesktop = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: temporaryPassword, surface: "desktop" });
    expect(onDesktop.status).toBe(200);
    expect(onDesktop.body.user).toMatchObject({
      roles: ["PITCH_OWNER"],
      mustChangePassword: true,
    });

    const onMobile = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: temporaryPassword, surface: "mobile" });
    expect(onMobile.status).toBe(403);
    expect(onMobile.body.code).toBe("WRONG_APP_SURFACE");
  });

  it("stores only a hash of the temporary password", async () => {
    const admin = await createTestUserWithRoles(app, ["ADMIN"]);
    createdEmails.push(admin.user.email);
    const email = uniqueEmail("hashed-owner");
    createdEmails.push(email);

    const created = await request(app)
      .post("/api/v1/admin/pitch-owners")
      .set(authHeader(admin.accessToken))
      .send({ email, displayName: "Hashed Owner" });
    expect(created.status).toBe(201);

    const stored = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(stored.passwordHash).not.toContain(created.body.temporaryPassword);
    expect(stored.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it("refuses an email that is already in use, and leaves that account as it was", async () => {
    const admin = await createTestUserWithRoles(app, ["ADMIN"]);
    createdEmails.push(admin.user.email);
    const player = await registerTestUser(app);
    createdEmails.push(player.user.email);

    const res = await request(app)
      .post("/api/v1/admin/pitch-owners")
      .set(authHeader(admin.accessToken))
      .send({ email: player.user.email, displayName: "Would-be Owner" });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe("CONFLICT");

    const stillPlayer = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: player.user.email, password: "password123", surface: "mobile" });
    expect(stillPlayer.status).toBe(200);
    expect(stillPlayer.body.user.roles).toEqual(["PLAYER"]);
  });

  it("refuses an email already in use in another letter case", async () => {
    const admin = await createTestUserWithRoles(app, ["ADMIN"]);
    createdEmails.push(admin.user.email);
    const existing = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
    createdEmails.push(existing.user.email);

    const res = await request(app)
      .post("/api/v1/admin/pitch-owners")
      .set(authHeader(admin.accessToken))
      .send({ email: existing.user.email.toUpperCase(), displayName: "Second Owner" });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe("CONFLICT");
  });

  it("refuses an email that already belongs to a Pitch Owner", async () => {
    const admin = await createTestUserWithRoles(app, ["ADMIN"]);
    createdEmails.push(admin.user.email);
    const owner = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
    createdEmails.push(owner.user.email);

    const res = await request(app)
      .post("/api/v1/admin/pitch-owners")
      .set(authHeader(admin.accessToken))
      .send({ email: owner.user.email, displayName: "Second Owner" });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe("CONFLICT");
  });

  it("refuses Players, Pitch Owners and anonymous callers", async () => {
    const player = await registerTestUser(app);
    createdEmails.push(player.user.email);
    const owner = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
    createdEmails.push(owner.user.email);
    const body = { email: uniqueEmail("refused-owner"), displayName: "Refused" };

    const asPlayer = await request(app)
      .post("/api/v1/admin/pitch-owners")
      .set(authHeader(player.accessToken))
      .send(body);
    expect(asPlayer.status).toBe(403);
    expect(asPlayer.body.code).toBe("FORBIDDEN");

    const asOwner = await request(app)
      .post("/api/v1/admin/pitch-owners")
      .set(authHeader(owner.accessToken))
      .send(body);
    expect(asOwner.status).toBe(403);
    expect(asOwner.body.code).toBe("FORBIDDEN");

    const anonymous = await request(app).post("/api/v1/admin/pitch-owners").send(body);
    expect(anonymous.status).toBe(401);
  });

  it("rejects a malformed email or a blank display name", async () => {
    const admin = await createTestUserWithRoles(app, ["ADMIN"]);
    createdEmails.push(admin.user.email);

    const badEmail = await request(app)
      .post("/api/v1/admin/pitch-owners")
      .set(authHeader(admin.accessToken))
      .send({ email: "not-an-email", displayName: "Nadia" });
    expect(badEmail.status).toBe(400);
    expect(badEmail.body.code).toBe("VALIDATION_ERROR");

    const blankName = await request(app)
      .post("/api/v1/admin/pitch-owners")
      .set(authHeader(admin.accessToken))
      .send({ email: uniqueEmail("blank-name"), displayName: "   " });
    expect(blankName.status).toBe(400);
    expect(blankName.body.code).toBe("VALIDATION_ERROR");
  });

  it("can create a Pitch only after changing the temporary password (create-pitch regression)", async () => {
    const admin = await createTestUserWithRoles(app, ["ADMIN"]);
    createdEmails.push(admin.user.email);
    const email = uniqueEmail("journey-owner");
    createdEmails.push(email);
    const created = await request(app)
      .post("/api/v1/admin/pitch-owners")
      .set(authHeader(admin.accessToken))
      .send({ email, displayName: "Journey Owner" });
    expect(created.status).toBe(201);
    const temporaryPassword: string = created.body.temporaryPassword;

    const signIn = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: temporaryPassword, surface: "desktop" });
    expect(signIn.status).toBe(200);
    const headers = authHeader(signIn.body.accessToken);

    const beforeChange = await request(app)
      .post("/api/v1/pitches")
      .set(headers)
      .send(dashboardCreatePitchBody);
    expect(beforeChange.status).toBe(403);
    expect(beforeChange.body.code).toBe("PASSWORD_CHANGE_REQUIRED");

    const changed = await request(app)
      .post("/api/v1/auth/change-password")
      .set(headers)
      .send({ currentPassword: temporaryPassword, newPassword: "owner-chosen-secret" });
    expect(changed.status).toBe(200);

    const pitch = await request(app)
      .post("/api/v1/pitches")
      .set(headers)
      .send(dashboardCreatePitchBody);
    expect(pitch.status).toBe(201);
    expect(pitch.body).toMatchObject({
      name: "Arena Hub",
      ownerId: created.body.pitchOwner.id,
    });
  });
});
