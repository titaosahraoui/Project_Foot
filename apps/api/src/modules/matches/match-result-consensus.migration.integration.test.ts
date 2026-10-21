import { describe, expect, it } from "vitest";
import { prisma } from "../../lib/prisma";

describe("match result consensus migration and schema (integration - M11-T01)", () => {
  it("creates MatchResultSubmitterRole, ResultVerificationMethod, and MatchResultDisputeStatus Postgres enums", async () => {
    const rows = await prisma.$queryRaw<{ type: string; label: string }[]>`
      SELECT t.typname AS type, e.enumlabel AS label
      FROM pg_type t
      JOIN pg_enum e ON e.enumtypid = t.oid
      WHERE t.typname IN ('MatchResultSubmitterRole', 'ResultVerificationMethod', 'MatchResultDisputeStatus')
      ORDER BY t.typname, e.enumsortorder;
    `;

    const byType = (type: string) =>
      rows.filter((r) => r.type === type).map((r) => r.label);

    expect(byType("MatchResultSubmitterRole")).toEqual([
      "HOME_CAPTAIN",
      "AWAY_CAPTAIN",
      "PITCH_OWNER",
    ]);

    expect(byType("ResultVerificationMethod")).toEqual([
      "UNANIMOUS",
      "MAJORITY",
      "CAPTAINS_AGREED",
      "ADMIN_RESOLVED",
    ]);

    expect(byType("MatchResultDisputeStatus")).toEqual(["OPEN", "RESOLVED"]);
  });

  it("creates match_result_submissions table with required columns and composite unique constraint", async () => {
    const columns = await prisma.$queryRaw<
      { column_name: string; data_type: string; is_nullable: string }[]
    >`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_name = 'match_result_submissions'
      ORDER BY ordinal_position;
    `;

    const columnNames = columns.map((c) => c.column_name);
    expect(columnNames).toContain("id");
    expect(columnNames).toContain("matchId");
    expect(columnNames).toContain("submitterUserId");
    expect(columnNames).toContain("role");
    expect(columnNames).toContain("homeScore");
    expect(columnNames).toContain("awayScore");
    expect(columnNames).toContain("submittedAt");

    // Check composite unique constraint on (matchId, role)
    const uniqueIndexes = await prisma.$queryRaw<
      { indexname: string; indexdef: string }[]
    >`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE tablename = 'match_result_submissions' AND indexdef LIKE '%matchId%' AND indexdef LIKE '%role%';
    `;
    expect(uniqueIndexes.some((i) => i.indexdef.includes("UNIQUE"))).toBe(true);
  });

  it("creates match_results table with required columns and unique constraint on matchId", async () => {
    const columns = await prisma.$queryRaw<
      { column_name: string; data_type: string; is_nullable: string }[]
    >`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_name = 'match_results'
      ORDER BY ordinal_position;
    `;

    const columnNames = columns.map((c) => c.column_name);
    expect(columnNames).toContain("id");
    expect(columnNames).toContain("matchId");
    expect(columnNames).toContain("homeScore");
    expect(columnNames).toContain("awayScore");
    expect(columnNames).toContain("verificationMethod");
    expect(columnNames).toContain("verifiedAt");
    expect(columnNames).toContain("verifiedById");
    expect(columnNames).toContain("createdAt");
    expect(columnNames).toContain("updatedAt");

    // Check unique constraint on matchId
    const uniqueIndexes = await prisma.$queryRaw<
      { indexname: string; indexdef: string }[]
    >`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE tablename = 'match_results' AND indexdef LIKE '%matchId%';
    `;
    expect(uniqueIndexes.some((i) => i.indexdef.includes("UNIQUE"))).toBe(true);
  });

  it("creates match_result_disputes table with required columns and audit fields", async () => {
    const columns = await prisma.$queryRaw<
      { column_name: string; data_type: string; is_nullable: string }[]
    >`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_name = 'match_result_disputes'
      ORDER BY ordinal_position;
    `;

    const columnNames = columns.map((c) => c.column_name);
    expect(columnNames).toContain("id");
    expect(columnNames).toContain("matchId");
    expect(columnNames).toContain("openedById");
    expect(columnNames).toContain("reason");
    expect(columnNames).toContain("status");
    expect(columnNames).toContain("resolutionNotes");
    expect(columnNames).toContain("resolvedAt");
    expect(columnNames).toContain("resolvedById");
    expect(columnNames).toContain("resolvedHomeScore");
    expect(columnNames).toContain("resolvedAwayScore");
    expect(columnNames).toContain("createdAt");
    expect(columnNames).toContain("updatedAt");
  });

  it("enforces foreign key cascading deletions and unique constraints across submissions and results", async () => {
    const timestamp = Date.now();

    // 1. Create pitch owner, home captain, away captain
    const owner = await prisma.user.create({
      data: {
        email: `mig_res_owner_${timestamp}@example.com`,
        passwordHash: "hash",
        displayName: "Migration Pitch Owner",
        roles: ["PITCH_OWNER"],
      },
    });

    const homeCaptain = await prisma.user.create({
      data: {
        email: `mig_res_home_${timestamp}@example.com`,
        passwordHash: "hash",
        displayName: "Home Captain",
        roles: ["PLAYER"],
      },
    });

    const awayCaptain = await prisma.user.create({
      data: {
        email: `mig_res_away_${timestamp}@example.com`,
        passwordHash: "hash",
        displayName: "Away Captain",
        roles: ["PLAYER"],
      },
    });

    // 2. Create teams
    const homeTeam = await prisma.team.create({
      data: {
        name: `Home Team ${timestamp}`,
      },
    });

    const awayTeam = await prisma.team.create({
      data: {
        name: `Away Team ${timestamp}`,
      },
    });

    // 3. Create pitch
    const pitch = await prisma.pitch.create({
      data: {
        ownerId: owner.id,
        name: `Pitch ${timestamp}`,
        address: "123 Test St",
        city: "Algiers",
        lat: 36.75,
        lng: 3.05,
        surface: "ARTIFICIAL_TURF",
        size: "FIVE_A_SIDE",
        priceAmountMinor: 300000,
      },
    });

    // 4. Create availabilities & challenge
    const startAt = new Date(Date.now() + 86400000);
    const endAt = new Date(Date.now() + 90000000);

    const homeAvail = await prisma.teamAvailability.create({
      data: {
        teamId: homeTeam.id,
        createdById: homeCaptain.id,
        startAt,
        endAt,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        expiresAt: new Date(Date.now() + 43200000),
      },
    });

    const awayAvail = await prisma.teamAvailability.create({
      data: {
        teamId: awayTeam.id,
        createdById: awayCaptain.id,
        startAt,
        endAt,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        expiresAt: new Date(Date.now() + 43200000),
      },
    });

    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerTeamId: homeTeam.id,
        opponentTeamId: awayTeam.id,
        challengerAvailabilityId: homeAvail.id,
        opponentAvailabilityId: awayAvail.id,
        organizerUserId: homeCaptain.id,
        format: "FIVE_A_SIDE",
        startAt,
        endAt,
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        responseDeadline: new Date(Date.now() + 3600000),
      },
    });

    // 5. Create booking & match
    const booking = await prisma.booking.create({
      data: {
        pitchId: pitch.id,
        challengeId: challenge.id,
        organizerUserId: homeCaptain.id,
        challengerTeamId: homeTeam.id,
        opponentTeamId: awayTeam.id,
        startAt,
        endAt,
        priceAmountMinor: 300000,
        ownerResponseDeadline: new Date(Date.now() + 3600000),
        status: "CONFIRMED",
      },
    });

    const match = await prisma.match.create({
      data: {
        bookingId: booking.id,
        homeTeamId: homeTeam.id,
        awayTeamId: awayTeam.id,
        homeCaptainId: homeCaptain.id,
        awayCaptainId: awayCaptain.id,
        pitchOwnerId: owner.id,
        startAt,
        endAt,
        format: "FIVE_A_SIDE",
        status: "AWAITING_RESULTS",
      },
    });

    // 6. Create result submission
    const sub1 = await prisma.matchResultSubmission.create({
      data: {
        matchId: match.id,
        submitterUserId: homeCaptain.id,
        role: "HOME_CAPTAIN",
        homeScore: 3,
        awayScore: 1,
      },
    });

    expect(sub1.id).toBeDefined();
    expect(sub1.homeScore).toBe(3);
    expect(sub1.awayScore).toBe(1);

    // Verify duplicate role submission fails due to unique constraint
    await expect(
      prisma.matchResultSubmission.create({
        data: {
          matchId: match.id,
          submitterUserId: homeCaptain.id,
          role: "HOME_CAPTAIN",
          homeScore: 4,
          awayScore: 2,
        },
      }),
    ).rejects.toThrow();

    // 7. Away captain submits
    const sub2 = await prisma.matchResultSubmission.create({
      data: {
        matchId: match.id,
        submitterUserId: awayCaptain.id,
        role: "AWAY_CAPTAIN",
        homeScore: 3,
        awayScore: 1,
      },
    });
    expect(sub2.id).toBeDefined();

    // 8. Create match result
    const result = await prisma.matchResult.create({
      data: {
        matchId: match.id,
        homeScore: 3,
        awayScore: 1,
        verificationMethod: "CAPTAINS_AGREED",
      },
    });
    expect(result.id).toBeDefined();

    // Verify unique constraint on matchId
    await expect(
      prisma.matchResult.create({
        data: {
          matchId: match.id,
          homeScore: 2,
          awayScore: 2,
          verificationMethod: "MAJORITY",
        },
      }),
    ).rejects.toThrow();

    // 9. Create dispute
    const dispute = await prisma.matchResultDispute.create({
      data: {
        matchId: match.id,
        openedById: awayCaptain.id,
        reason: "Disputing recorded scores due to error in entry.",
      },
    });
    expect(dispute.id).toBeDefined();
    expect(dispute.status).toBe("OPEN");

    // 10. Verify cascading delete of match removes submissions, result, and dispute
    await prisma.match.delete({
      where: { id: match.id },
    });

    const remainingSubmissions = await prisma.matchResultSubmission.findMany({
      where: { matchId: match.id },
    });
    expect(remainingSubmissions).toHaveLength(0);

    const remainingResult = await prisma.matchResult.findUnique({
      where: { matchId: match.id },
    });
    expect(remainingResult).toBeNull();

    const remainingDisputes = await prisma.matchResultDispute.findMany({
      where: { matchId: match.id },
    });
    expect(remainingDisputes).toHaveLength(0);

    // Clean up parent records
    await prisma.booking.delete({ where: { id: booking.id } });
    await prisma.matchChallenge.delete({ where: { id: challenge.id } });
    await prisma.teamAvailability.deleteMany({
      where: { id: { in: [homeAvail.id, awayAvail.id] } },
    });
    await prisma.pitch.delete({ where: { id: pitch.id } });
    await prisma.team.deleteMany({
      where: { id: { in: [homeTeam.id, awayTeam.id] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [owner.id, homeCaptain.id, awayCaptain.id] } },
    });
  });
});
