/** The migration that ships Player codes (Spec 20, #299), run over accounts as the released API left them. */

import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, expect, it } from "vitest";
import { prisma } from "../../lib/prisma";
import { disconnectTestDependencies } from "../../test/integration-helpers";

// Statements end at a blank line: the function's body has semicolons of its own.
const statements = readFileSync(
  resolve(__dirname, "../../../prisma/migrations/20261227210000_player_codes/migration.sql"),
  "utf8",
)
  .split(/;\r?\n\r?\n/)
  .map((statement) => statement.trim())
  .filter(Boolean);

class Rollback extends Error {}

afterAll(disconnectTestDependencies);

it("gives every account a code of its own, and a deleted one none", async () => {
  const ids = Array.from({ length: 50 }, () => randomUUID());
  const deletedId = ids[0]!;
  let codes = new Map<string, string | null>();

  await prisma
    .$transaction(async (tx) => {
      await tx.$executeRawUnsafe('ALTER TABLE "users" DROP COLUMN "playerCode"');
      await tx.$executeRawUnsafe("DROP FUNCTION generate_player_code()");
      for (const id of ids) {
        await tx.$executeRaw`
          INSERT INTO "users" ("id", "email", "passwordHash", "displayName", "updatedAt", "deletedAt")
          VALUES (${id}, ${`${id}@test.local`}, 'hash', 'Existing Player', now(),
            ${id === deletedId ? new Date() : null})`;
      }

      for (const statement of statements) await tx.$executeRawUnsafe(statement);

      const rows = await tx.user.findMany({ where: { id: { in: ids } } });
      codes = new Map(rows.map((row) => [row.id, row.playerCode]));
      throw new Rollback();
    })
    .catch((error) => {
      if (!(error instanceof Rollback)) throw error;
    });

  expect(codes.get(deletedId)).toBeNull();
  codes.delete(deletedId);
  expect(new Set(codes.values()).size).toBe(49);
  for (const code of codes.values()) expect(code).toMatch(/^[34679ACDEFGHJKMNPQRTVWXY]{6}$/);
});
