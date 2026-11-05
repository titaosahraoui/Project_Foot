import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../lib/prisma";
import { hashPassword, verifyPassword } from "../lib/password";
import { disconnectTestDependencies } from "../test/integration-helpers";
import {
  assertDevelopmentSeedAllowed,
  DEV_SEED_EMAILS,
  seedDevelopmentUsers,
} from "./seed";
import {
  assertSeedAllowed,
  runPilotSeed,
  DEV_PASSWORD,
  ALGIERS_DISTRICTS,
  makeDeterministicUuid,
} from "./pilot-seed";

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { in: DEV_SEED_EMAILS } } });
  await disconnectTestDependencies();
});

describe("development user seed (integration)", () => {
  it("only allows the seed runner in development", () => {
    expect(() => assertDevelopmentSeedAllowed("development")).not.toThrow();
    expect(() => assertDevelopmentSeedAllowed("production")).toThrow(
      "Development seed requires NODE_ENV=development.",
    );
    expect(() => assertDevelopmentSeedAllowed("test")).toThrow();
    expect(() => assertDevelopmentSeedAllowed(undefined)).toThrow();
  });

  it("is idempotent and creates usable player, owner, and admin accounts", async () => {
    await prisma.user.deleteMany({ where: { email: { in: DEV_SEED_EMAILS } } });
    const passwordHash = await hashPassword("password123");

    await seedDevelopmentUsers(prisma, passwordHash);
    await seedDevelopmentUsers(prisma, passwordHash);

    const users = await prisma.user.findMany({
      where: { email: { in: DEV_SEED_EMAILS } },
      orderBy: { email: "asc" },
    });

    expect(users).toHaveLength(3);
    expect(
      users.find((user) => user.email === "player@footconnect.local")?.roles,
    ).toEqual(["PLAYER"]);
    expect(
      users.find((user) => user.email === "owner@footconnect.local")?.roles,
    ).toEqual(["PITCH_OWNER"]);
    expect(
      users.find((user) => user.email === "admin@footconnect.local")?.roles,
    ).toEqual(["ADMIN"]);
    expect(users.every((user) => !user.mustChangePassword)).toBe(true);
    await expect(
      Promise.all(
        users.map((user) => verifyPassword(user.passwordHash, "password123")),
      ),
    ).resolves.toEqual([true, true, true]);
  });

  it("clears a pending password change on the dev accounts when re-seeded", async () => {
    const passwordHash = await hashPassword("password123");
    await seedDevelopmentUsers(prisma, passwordHash);
    await prisma.user.update({
      where: { email: "owner@footconnect.local" },
      data: { mustChangePassword: true },
    });

    await seedDevelopmentUsers(prisma, passwordHash);

    const owner = await prisma.user.findUniqueOrThrow({
      where: { email: "owner@footconnect.local" },
    });
    expect(owner.mustChangePassword).toBe(false);
  });
});

describe("deterministic Algiers pilot seed (M14-T01 integration)", () => {
  it("enforces production guards", () => {
    expect(() => assertSeedAllowed("production")).toThrow(
      "Refusing to seed database in production environment.",
    );
    expect(() => assertSeedAllowed("development")).not.toThrow();
    expect(() => assertSeedAllowed("test")).not.toThrow();
    expect(() => assertSeedAllowed(undefined)).toThrow();
    expect(() => assertSeedAllowed("staging")).toThrow();
  });

  it(
    "seeds 12 Algiers teams with 8 players each, 5 pitch owners, 8 pitches and is strictly idempotent",
    async () => {
    // Run seed first time
    const run1 = await runPilotSeed(prisma);

    // Verify key counts from run 1
    expect(run1.pitchOwners).toBe(5);
    expect(run1.players).toBe(96);
    expect(run1.admins).toBe(1);
    expect(run1.pitches).toBeGreaterThanOrEqual(8);
    expect(run1.teams).toBeGreaterThanOrEqual(12);
    expect(run1.teamLineups).toBeGreaterThanOrEqual(12);
    expect(run1.teamLineupSlots).toBeGreaterThanOrEqual(84);
    expect(run1.teamAvailabilities).toBeGreaterThanOrEqual(1);
    expect(run1.matchChallenges).toBeGreaterThanOrEqual(5);
    expect(run1.bookings).toBeGreaterThanOrEqual(4);
    expect(run1.matches).toBeGreaterThanOrEqual(3);
    expect(run1.ratingHistories).toBeGreaterThanOrEqual(2);
    expect(run1.bookingOutcomeReports).toBeGreaterThanOrEqual(2);

    // Run seed second time to verify idempotency
    const run2 = await runPilotSeed(prisma);
    expect(run2).toEqual(run1);

    // Verify Algiers pilot data structure
    // 1. Teams exist with correct districts and ratings within [850, 1450]
    for (const dist of ALGIERS_DISTRICTS) {
      const team = await prisma.team.findFirst({
        where: { name: dist.teamName },
        include: {
          rating: true,
          reliability: true,
          members: { include: { user: true } },
          lineups: { include: { slots: true } },
        },
      });

      expect(team).not.toBeNull();
      expect(team?.lat).toBeCloseTo(dist.lat, 2);
      expect(team?.lng).toBeCloseTo(dist.lng, 2);

      // Rating must be in [850, 1450]
      expect(team?.rating?.rating).toBe(dist.rating);
      expect(team?.rating?.rating).toBeGreaterThanOrEqual(850);
      expect(team?.rating?.rating).toBeLessThanOrEqual(1450);

      // Reliability label
      expect(team?.reliability).not.toBeNull();
      expect(team?.reliability?.completed).toBe(dist.reliability.completed);
      expect(team?.reliability?.percentage).toBe(dist.reliability.percentage);

      // 8 players per team
      expect(team?.members).toHaveLength(8);
      const captain = team?.members.find((m) => m.role === "CAPTAIN");
      expect(captain).toBeDefined();

      // 7 lineup slots
      expect(team?.lineups[0]?.slots).toHaveLength(7);
    }

    // 2. 5 Pitch Owners and 8 Pitches with DZD pricing
    const pitchOwners = await prisma.user.findMany({
      where: { email: { startsWith: "owner.", endsWith: "@example.test" } },
    });
    expect(pitchOwners).toHaveLength(5);

    const pitches = await prisma.pitch.findMany({
      // Only the seeded pitches: other test files sharing this database create their own.
      where: { city: "Algiers", currency: "DZD", ownerId: { in: pitchOwners.map((o) => o.id) } },
      include: { availabilityRules: true },
    });
    expect(pitches.length).toBeGreaterThanOrEqual(8);
    for (const p of pitches) {
      expect(p.priceAmountMinor).toBeGreaterThan(0);
      expect(p.currency).toBe("DZD");
      expect(p.availabilityRules.length).toBeGreaterThanOrEqual(7);
    }

    // 3. One open availability
    const openAvail = await prisma.teamAvailability.findUnique({
      where: { id: makeDeterministicUuid("avail001", 1) },
    });
    expect(openAvail?.status).toBe("OPEN");

    // 4. One pending challenge
    const pendingChallenge = await prisma.matchChallenge.findUnique({
      where: { id: makeDeterministicUuid("chlng001", 1) },
    });
    expect(pendingChallenge?.status).toBe("PENDING");

    // 5. One accepted challenge
    const acceptedChallenge = await prisma.matchChallenge.findUnique({
      where: { id: makeDeterministicUuid("chlng001", 2) },
    });
    expect(acceptedChallenge?.status).toBe("ACCEPTED");

    // 6. One pending booking
    const pendingBooking = await prisma.booking.findUnique({
      where: { id: makeDeterministicUuid("book0001", 1) },
    });
    expect(pendingBooking?.status).toBe("PENDING_OWNER_CONFIRMATION");
    expect(pendingBooking?.currency).toBe("DZD");

    // 7. One scheduled match with lineups
    const scheduledMatch = await prisma.match.findUnique({
      where: { id: makeDeterministicUuid("match001", 1) },
      include: {
        participants: true,
        lineupSnapshots: { include: { players: true } },
      },
    });
    expect(scheduledMatch?.status).toBe("SCHEDULED");
    expect(scheduledMatch?.participants).toHaveLength(2);
    expect(scheduledMatch?.lineupSnapshots).toHaveLength(2);
    for (const snap of scheduledMatch?.lineupSnapshots ?? []) {
      expect(snap.players).toHaveLength(7);
    }

    // 8. Resolved history examples (verified match with rating history and outcome report)
    const verifiedMatch = await prisma.match.findUnique({
      where: { id: makeDeterministicUuid("match001", 2) },
      include: {
        result: true,
        resultSubmissions: true,
        ratingHistories: true,
      },
    });
    expect(verifiedMatch?.status).toBe("VERIFIED");
    expect(verifiedMatch?.result?.verificationMethod).toBe("UNANIMOUS");
    expect(verifiedMatch?.resultSubmissions).toHaveLength(3);
    expect(verifiedMatch?.ratingHistories).toHaveLength(2);

    const pastOutcomeReport = await prisma.bookingOutcomeReport.findUnique({
      where: { id: makeDeterministicUuid("report01", 1) },
      include: { teamOutcomes: true },
    });
    expect(pastOutcomeReport?.teamOutcomes).toHaveLength(2);
    for (const out of pastOutcomeReport?.teamOutcomes ?? []) {
      expect(out.type).toBe("COMPLETED");
      expect(out.state).toBe("RESOLVED");
    }

    // 9. Documented dev password verification
    const samplePlayer = await prisma.user.findUnique({
      where: { email: "player.t01.p01@example.test" },
    });
    expect(samplePlayer).not.toBeNull();
    const isValid = await verifyPassword(samplePlayer!.passwordHash, DEV_PASSWORD);
    expect(isValid).toBe(true);
  }, 120_000);
});
