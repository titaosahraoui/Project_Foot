import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../../lib/prisma";
import { disconnectTestDependencies } from "../../test/integration-helpers";

// Runs the data steps of the shipped migration against legacy-shaped rows, then rolls everything back.
const sql = readFileSync(
  resolve(__dirname, "../../../prisma/migrations/20261107180000_remove_pitch_size_and_price/migration.sql"),
  "utf8",
);
const dataSteps = sql
  .slice(sql.indexOf("-- DATA STEP 1"), sql.indexOf('ALTER TABLE "pitch_availability_rules"'))
  .split(/;\r?\n/) // CRLF on Windows checkouts
  .map((s) => s.trim())
  .filter((s) => s.length > 0 && !s.split(/\r?\n/).every((l) => l.startsWith("--")));

class Rollback extends Error {}

afterAll(disconnectTestDependencies);

describe("remove pitch size and price migration data steps (integration - 2.5)", () => {
  it("snapshots Format and Duration on old Bookings and rounds Operating Hours inwards", async () => {
    const result: Record<string, unknown> = {};
    await prisma
      .$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica"); // legacy rows skip FK checks
        await tx.$executeRawUnsafe('ALTER TABLE "pitches" ADD COLUMN "size" text');
        await tx.$executeRawUnsafe('ALTER TABLE "pitch_availability_rules" DROP CONSTRAINT "pitch_availability_rules_half_hour_check"');

        const pitch = await tx.pitch.create({
          data: { ownerId: randomUUID(), name: "Legacy", address: "1 Old Road", city: "Algiers", lat: 36.7, lng: 3.0, surface: "NATURAL_GRASS" },
        });
        await tx.$executeRawUnsafe(`UPDATE "pitches" SET "size" = 'SEVEN_A_SIDE' WHERE "id" = '${pitch.id}'`);

        const booking = (startAt: string, endAt: string, extra: object = {}) =>
          tx.booking.create({
            data: {
              pitchId: pitch.id, challengeId: randomUUID(), organizerUserId: randomUUID(),
              challengerTeamId: randomUUID(), opponentTeamId: randomUUID(),
              startAt, endAt, priceAmountMinor: 100, ownerResponseDeadline: startAt, ...extra,
            },
          });
        const old = await booking("2026-10-01T18:00:00Z", "2026-10-01T19:30:00Z");
        const snapshotted = await booking("2026-10-02T18:00:00Z", "2026-10-02T19:00:00Z", { format: "FIVE_A_SIDE", durationMinutes: 60 });

        const rule = (startMinute: number, endMinute: number, dayOfWeek: number) =>
          tx.pitchAvailabilityRule.create({ data: { pitchId: pitch.id, dayOfWeek, startMinute, endMinute } });
        const offGrid = await rule(425, 1395, 1); // 07:05-23:15 -> 07:30-23:00
        const onGrid = await rule(420, 1380, 2);
        const vanishing = await rule(610, 650, 3); // 10:10-10:50 holds no half-hour pair

        for (const statement of dataSteps) await tx.$executeRawUnsafe(statement);

        result.old = await tx.booking.findUniqueOrThrow({ where: { id: old.id } });
        result.snapshotted = await tx.booking.findUniqueOrThrow({ where: { id: snapshotted.id } });
        result.offGrid = await tx.pitchAvailabilityRule.findUniqueOrThrow({ where: { id: offGrid.id } });
        result.onGrid = await tx.pitchAvailabilityRule.findUniqueOrThrow({ where: { id: onGrid.id } });
        result.vanishing = await tx.pitchAvailabilityRule.findUnique({ where: { id: vanishing.id } });
        throw new Rollback();
      })
      .catch((e) => {
        if (!(e instanceof Rollback)) throw e;
      });

    expect(result.old).toMatchObject({ format: "SEVEN_A_SIDE", durationMinutes: 90 });
    expect(result.snapshotted).toMatchObject({ format: "FIVE_A_SIDE", durationMinutes: 60 });
    expect(result.offGrid).toMatchObject({ startMinute: 450, endMinute: 1380 });
    expect(result.onGrid).toMatchObject({ startMinute: 420, endMinute: 1380 });
    expect(result.vanishing).toBeNull();
  });

  it("rejects off-grid Operating Hours at the database", async () => {
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica"); // so only the CHECK can object
        await tx.$executeRawUnsafe(
          `INSERT INTO "pitch_availability_rules" ("id","pitchId","dayOfWeek","startMinute","endMinute","updatedAt") VALUES ('${randomUUID()}','${randomUUID()}',1,425,600,now())`,
        );
      }),
    ).rejects.toThrow(/half_hour_check/);
  });
});
