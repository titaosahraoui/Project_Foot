import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Prisma } from "@prisma/client";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { verifyRefreshToken } from "../../lib/jwt";
import { prisma } from "../../lib/prisma";
import { createTestUserWithRoles, disconnectTestDependencies } from "../../test/integration-helpers";

// Runs the shipped migration against a database that still has the `web` surface, then rolls back.
const statements = readFileSync(
  resolve(__dirname, "../../../prisma/migrations/20261210120000_drop_web_client_surface/migration.sql"),
  "utf8",
)
  .split(/;\r?\n/)
  .map((s) => s.trim())
  .filter((s) => s.length > 0 && !s.split(/\r?\n/).every((l) => l.startsWith("--")));

class Rollback extends Error {}

type SessionState = { surface: string | null; revokedAt: Date | null };

const app = createApp();
const createdUserIds: string[] = [];

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  await disconnectTestDependencies();
});

/** A database that predates this migration: `ClientSurface` still holds `web`. */
async function restoreWebSurface(tx: Prisma.TransactionClient) {
  await tx.$executeRawUnsafe('ALTER TYPE "ClientSurface" RENAME TO "ClientSurface_current"');
  await tx.$executeRawUnsafe(`CREATE TYPE "ClientSurface" AS ENUM ('web', 'desktop', 'mobile')`);
  await tx.$executeRawUnsafe(
    'ALTER TABLE "refresh_sessions" ALTER COLUMN "surface" TYPE "ClientSurface" USING ("surface"::text::"ClientSurface")',
  );
  await tx.$executeRawUnsafe('DROP TYPE "ClientSurface_current"');
}

describe("drop the web client surface migration (integration - 12.2)", () => {
  it("ends web sessions, leaves every other session alone, and keeps only desktop and mobile", async () => {
    const owner = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
    createdUserIds.push(owner.user.id);
    const alreadyRevokedAt = new Date("2026-12-01T10:00:00Z");
    const jtis = {
      web: "drop-web-surface-web",
      revokedWeb: "drop-web-surface-revoked-web",
      desktop: "drop-web-surface-desktop",
      mobile: "drop-web-surface-mobile",
      none: "drop-web-surface-none",
    };
    const expiresAt = new Date(Date.now() + 86_400_000);

    const result: { sessions?: Record<string, SessionState>; enumValues?: string[] } = {};
    await prisma
      .$transaction(async (tx) => {
        await restoreWebSurface(tx);
        const insert = (jti: string, surface: string | null, revokedAt: Date | null = null) =>
          tx.$executeRaw`INSERT INTO "refresh_sessions" ("jti", "userId", "expiresAt", "revokedAt", "surface")
            VALUES (${jti}, ${owner.user.id}, ${expiresAt}, ${revokedAt}, ${surface}::"ClientSurface")`;
        await insert(jtis.web, "web");
        await insert(jtis.revokedWeb, "web", alreadyRevokedAt);
        await insert(jtis.desktop, "desktop");
        await insert(jtis.mobile, "mobile");
        await insert(jtis.none, null);

        for (const statement of statements) await tx.$executeRawUnsafe(statement);

        const rows = await tx.$queryRaw<Array<{ jti: string } & SessionState>>`
          SELECT "jti", "surface"::text AS "surface", "revokedAt" FROM "refresh_sessions"
          WHERE "jti" IN (${jtis.web}, ${jtis.revokedWeb}, ${jtis.desktop}, ${jtis.mobile}, ${jtis.none})`;
        result.sessions = Object.fromEntries(rows.map(({ jti, ...state }) => [jti, state]));
        const values = await tx.$queryRaw<Array<{ value: string }>>`
          SELECT unnest(enum_range(NULL::"ClientSurface"))::text AS "value"`;
        result.enumValues = values.map((v) => v.value);
        throw new Rollback();
      })
      .catch((e) => {
        if (!(e instanceof Rollback)) throw e;
      });

    expect(result.sessions?.[jtis.web]).toEqual({ surface: null, revokedAt: expect.any(Date) });
    expect(result.sessions?.[jtis.revokedWeb]).toEqual({ surface: null, revokedAt: alreadyRevokedAt });
    expect(result.sessions?.[jtis.desktop]).toEqual({ surface: "desktop", revokedAt: null });
    expect(result.sessions?.[jtis.mobile]).toEqual({ surface: "mobile", revokedAt: null });
    expect(result.sessions?.[jtis.none]).toEqual({ surface: null, revokedAt: null });
    expect(result.enumValues).toEqual(["desktop", "mobile"]);
  });

  it("leaves a former web session unable to refresh", async () => {
    const owner = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
    createdUserIds.push(owner.user.id);
    const signedIn = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: owner.user.email, password: "password123", surface: "desktop" });
    expect(signedIn.status).toBe(200);
    const { refreshToken } = signedIn.body;
    const { jti } = verifyRefreshToken(refreshToken);

    // Run the migration against the owner's live session as if it were a web session, and
    // record what it leaves behind.
    let migrated: SessionState | undefined;
    await prisma
      .$transaction(async (tx) => {
        await restoreWebSurface(tx);
        await tx.$executeRaw`UPDATE "refresh_sessions" SET "surface" = 'web' WHERE "jti" = ${jti}`;
        for (const statement of statements) await tx.$executeRawUnsafe(statement);
        [migrated] = await tx.$queryRaw<SessionState[]>`
          SELECT "surface"::text AS "surface", "revokedAt" FROM "refresh_sessions" WHERE "jti" = ${jti}`;
        throw new Rollback();
      })
      .catch((e) => {
        if (!(e instanceof Rollback)) throw e;
      });
    expect(migrated).toEqual({ surface: null, revokedAt: expect.any(Date) });

    // That state, committed, is a session the API no longer renews on any app.
    await prisma.refreshSession.update({
      where: { jti },
      data: { surface: null, revokedAt: migrated!.revokedAt },
    });
    const res = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken, surface: "desktop" });
    expect(res.status).toBe(401);
  });
});
