import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { prisma } from "../../lib/prisma";
import {
  createTestUserWithRoles,
  disconnectTestDependencies,
  uniqueEmail,
} from "../../test/integration-helpers";

// Runs the data step of the real migration file, so the test exercises the shipped SQL.
const migrationPath = resolve(
  __dirname,
  "../../../prisma/migrations/20261104120000_add_game_options/migration.sql",
);
const migrationSql = readFileSync(migrationPath, "utf8");
const dataStepSql = migrationSql.slice(migrationSql.indexOf("INSERT INTO \"game_options\""));

const ownerEmail = uniqueEmail("game_option_migration_owner");
let ownerId = "";

beforeAll(async () => {
  const owner = await createTestUserWithRoles(createApp(), ["PITCH_OWNER"], {
    email: ownerEmail,
    password: "password123",
    displayName: "Migration Owner",
  });
  ownerId = owner.user.id;
});

beforeEach(async () => {
  await prisma.gameOption.deleteMany({ where: { pitch: { ownerId } } });
  await prisma.pitch.deleteMany({ where: { ownerId } });
});

afterAll(async () => {
  await prisma.gameOption.deleteMany({ where: { pitch: { ownerId } } });
  await prisma.pitch.deleteMany({ where: { ownerId } });
  await prisma.user.deleteMany({ where: { email: ownerEmail } });
  await disconnectTestDependencies();
});

function makePitch(overrides: { size: "FIVE_A_SIDE" | "SEVEN_A_SIDE" | "ELEVEN_A_SIDE"; priceAmountMinor: number }) {
  return prisma.pitch.create({
    data: {
      ownerId,
      name: "Pre-migration Pitch",
      address: "1 Legacy Road",
      city: "Algiers",
      lat: 36.75,
      lng: 3.05,
      surface: "NATURAL_GRASS",
      size: overrides.size,
      priceAmountMinor: overrides.priceAmountMinor,
      currency: "DZD",
    },
  });
}

describe("Game Options migration data step (integration - 2.1)", () => {
  it("gives an existing pitch one active 60-minute option at its size and hourly price", async () => {
    expect(dataStepSql).toBeDefined();
    const pitch = await makePitch({ size: "SEVEN_A_SIDE", priceAmountMinor: 350000 });

    await prisma.$executeRawUnsafe(dataStepSql!);

    const options = await prisma.gameOption.findMany({ where: { pitchId: pitch.id } });
    expect(options).toHaveLength(1);
    expect(options[0]).toMatchObject({
      format: "SEVEN_A_SIDE",
      durationMinutes: 60,
      priceAmountMinor: 350000,
      currency: "DZD",
      isActive: true,
    });
  });

  it("is idempotent and leaves pitches that already have an option alone", async () => {
    const fresh = await makePitch({ size: "FIVE_A_SIDE", priceAmountMinor: 200000 });
    const alreadyOptioned = await makePitch({ size: "ELEVEN_A_SIDE", priceAmountMinor: 900000 });
    await prisma.gameOption.create({
      data: {
        pitchId: alreadyOptioned.id,
        format: "ELEVEN_A_SIDE",
        durationMinutes: 90,
        priceAmountMinor: 1000000,
        currency: "DZD",
      },
    });

    await prisma.$executeRawUnsafe(dataStepSql!);
    await prisma.$executeRawUnsafe(dataStepSql!);

    expect(await prisma.gameOption.count({ where: { pitchId: fresh.id } })).toBe(1);
    const existing = await prisma.gameOption.findMany({ where: { pitchId: alreadyOptioned.id } });
    expect(existing).toHaveLength(1);
    expect(existing[0]?.durationMinutes).toBe(90);
  });
});
