import { describe, expect, it } from "vitest";
import { prisma } from "../../lib/prisma";

describe("booking outcomes & reliability migration and schema (integration - M10-T01)", () => {
  it("creates the BookingTeamOutcomeType, BookingTeamOutcomeState, and BookingOutcomeDisputeStatus Postgres enums", async () => {
    const rows = await prisma.$queryRaw<{ type: string; label: string }[]>`
      SELECT t.typname AS type, e.enumlabel AS label
      FROM pg_type t
      JOIN pg_enum e ON e.enumtypid = t.oid
      WHERE t.typname IN ('BookingTeamOutcomeType', 'BookingTeamOutcomeState', 'BookingOutcomeDisputeStatus')
      ORDER BY t.typname, e.enumsortorder;
    `;

    const byType = (type: string) =>
      rows.filter((r) => r.type === type).map((r) => r.label);

    expect(byType("BookingTeamOutcomeType")).toEqual([
      "COMPLETED",
      "LATE_CANCELLATION",
      "NO_SHOW",
      "EXCLUDED_OWNER_CANCELLATION",
    ]);

    expect(byType("BookingTeamOutcomeState")).toEqual([
      "PENDING_RESPONSE",
      "ACCEPTED",
      "DISPUTED",
      "RESOLVED",
    ]);

    expect(byType("BookingOutcomeDisputeStatus")).toEqual(["OPEN", "RESOLVED"]);
  });

  it("creates booking_outcome_reports table with required columns, types, and constraints", async () => {
    const columns = await prisma.$queryRaw<
      { column_name: string; data_type: string; is_nullable: string }[]
    >`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_name = 'booking_outcome_reports'
      ORDER BY ordinal_position;
    `;

    const columnNames = columns.map((c) => c.column_name);
    expect(columnNames).toContain("id");
    expect(columnNames).toContain("bookingId");
    expect(columnNames).toContain("ownerId");
    expect(columnNames).toContain("reportedAt");
    expect(columnNames).toContain("notes");
    expect(columnNames).toContain("createdAt");
    expect(columnNames).toContain("updatedAt");

    // Check unique constraint on bookingId
    const uniqueIndexes = await prisma.$queryRaw<
      { indexname: string; indexdef: string }[]
    >`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE tablename = 'booking_outcome_reports' AND indexdef LIKE '%bookingId%';
    `;
    expect(uniqueIndexes.some((i) => i.indexdef.includes("UNIQUE"))).toBe(true);
  });

  it("creates booking_team_outcomes table with required columns and constraints", async () => {
    const columns = await prisma.$queryRaw<
      { column_name: string; data_type: string; is_nullable: string }[]
    >`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_name = 'booking_team_outcomes'
      ORDER BY ordinal_position;
    `;

    const columnNames = columns.map((c) => c.column_name);
    expect(columnNames).toContain("id");
    expect(columnNames).toContain("reportId");
    expect(columnNames).toContain("bookingId");
    expect(columnNames).toContain("teamId");
    expect(columnNames).toContain("type");
    expect(columnNames).toContain("state");
    expect(columnNames).toContain("responseDeadline");
    expect(columnNames).toContain("finalizedAt");
    expect(columnNames).toContain("createdAt");
    expect(columnNames).toContain("updatedAt");

    // Check composite unique constraint on (bookingId, teamId)
    const uniqueIndexes = await prisma.$queryRaw<
      { indexname: string; indexdef: string }[]
    >`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE tablename = 'booking_team_outcomes' AND indexdef LIKE '%bookingId%' AND indexdef LIKE '%teamId%';
    `;
    expect(uniqueIndexes.some((i) => i.indexdef.includes("UNIQUE"))).toBe(true);
  });

  it("creates booking_outcome_disputes table with required columns and constraints", async () => {
    const columns = await prisma.$queryRaw<
      { column_name: string; data_type: string; is_nullable: string }[]
    >`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_name = 'booking_outcome_disputes'
      ORDER BY ordinal_position;
    `;

    const columnNames = columns.map((c) => c.column_name);
    expect(columnNames).toContain("id");
    expect(columnNames).toContain("teamOutcomeId");
    expect(columnNames).toContain("captainId");
    expect(columnNames).toContain("reason");
    expect(columnNames).toContain("status");
    expect(columnNames).toContain("createdAt");
    expect(columnNames).toContain("resolvedAt");
    expect(columnNames).toContain("resolvedById");
    expect(columnNames).toContain("resolutionNotes");

    // Check unique constraint on teamOutcomeId
    const uniqueIndexes = await prisma.$queryRaw<
      { indexname: string; indexdef: string }[]
    >`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE tablename = 'booking_outcome_disputes' AND indexdef LIKE '%teamOutcomeId%';
    `;
    expect(uniqueIndexes.some((i) => i.indexdef.includes("UNIQUE"))).toBe(true);
  });

  it("creates team_reliabilities table with required columns and primary key on teamId", async () => {
    const columns = await prisma.$queryRaw<
      { column_name: string; data_type: string; is_nullable: string }[]
    >`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_name = 'team_reliabilities'
      ORDER BY ordinal_position;
    `;

    const columnNames = columns.map((c) => c.column_name);
    expect(columnNames).toContain("teamId");
    expect(columnNames).toContain("completed");
    expect(columnNames).toContain("lateCancellations");
    expect(columnNames).toContain("noShows");
    expect(columnNames).toContain("resolvedCount");
    expect(columnNames).toContain("earnedQuarterPoints");
    expect(columnNames).toContain("percentage");
    expect(columnNames).toContain("updatedAt");

    // Check primary key constraint on teamId
    const pkConstraints = await prisma.$queryRaw<
      { constraint_name: string; column_name: string }[]
    >`
      SELECT kcu.constraint_name, kcu.column_name
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name
      WHERE tc.table_name = 'team_reliabilities' AND tc.constraint_type = 'PRIMARY KEY';
    `;
    expect(pkConstraints.some((c) => c.column_name === "teamId")).toBe(true);
  });

  it("enforces foreign key cascading deletions across report, outcomes, and disputes", async () => {
    // 1. Create pitch owner & captain
    const owner = await prisma.user.create({
      data: {
        email: `mig_owner_${Date.now()}@example.com`,
        passwordHash: "hash",
        displayName: "Migration Owner",
        roles: ["PITCH_OWNER"],
      },
    });

    const captain = await prisma.user.create({
      data: {
        email: `mig_cap_${Date.now()}@example.com`,
        passwordHash: "hash",
        displayName: "Migration Captain",
        roles: ["PLAYER"],
      },
    });

    // 2. Create pitch & team
    const pitch = await prisma.pitch.create({
      data: {
        ownerId: owner.id,
        name: "Migration Arena",
        address: "Rue Algiers",
        city: "Algiers",
        lat: 36.7,
        lng: 3.1,
        surface: "ARTIFICIAL_TURF",
        size: "FIVE_A_SIDE",
        priceAmountMinor: 400000,
      },
    });

    const team = await prisma.team.create({
      data: {
        name: `Migration FC ${Date.now()}`,
      },
    });

    const opponent = await prisma.team.create({
      data: {
        name: `Opponent FC ${Date.now()}`,
      },
    });

    const avail = await prisma.teamAvailability.create({
      data: {
        teamId: team.id,
        createdById: captain.id,
        startAt: new Date("2026-11-20T18:00:00Z"),
        endAt: new Date("2026-11-20T19:30:00Z"),
        format: "FIVE_A_SIDE",
        originLat: 36.7,
        originLng: 3.1,
        radiusKm: 10,
        eloTolerance: 150,
        expiresAt: new Date("2026-11-20T18:00:00Z"),
        status: "MATCHED",
      },
    });

    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerTeamId: team.id,
        opponentTeamId: opponent.id,
        challengerAvailabilityId: avail.id,
        opponentAvailabilityId: avail.id,
        organizerUserId: captain.id,
        format: "FIVE_A_SIDE",
        startAt: new Date("2026-11-20T18:00:00Z"),
        endAt: new Date("2026-11-20T19:30:00Z"),
        originLat: 36.7,
        originLng: 3.1,
        radiusKm: 10,
        responseDeadline: new Date(Date.now() + 86400000),
        bookingDeadline: new Date(Date.now() + 86400000),
        status: "ACCEPTED",
      },
    });

    const booking = await prisma.booking.create({
      data: {
        pitchId: pitch.id,
        challengeId: challenge.id,
        organizerUserId: captain.id,
        challengerTeamId: team.id,
        opponentTeamId: opponent.id,
        startAt: new Date("2026-11-20T18:00:00Z"),
        endAt: new Date("2026-11-20T19:30:00Z"),
        priceAmountMinor: 400000,
        currency: "DZD",
        status: "CONFIRMED",
        paymentStatus: "UNPAID",
        ownerResponseDeadline: new Date(Date.now() + 86400000),
        confirmedAt: new Date(),
      },
    });

    // 3. Create outcome report and team outcome
    const report = await prisma.bookingOutcomeReport.create({
      data: {
        bookingId: booking.id,
        ownerId: owner.id,
        notes: "Played cleanly",
      },
    });

    const teamOutcome = await prisma.bookingTeamOutcome.create({
      data: {
        reportId: report.id,
        bookingId: booking.id,
        teamId: team.id,
        type: "COMPLETED",
        state: "PENDING_RESPONSE",
        responseDeadline: new Date(Date.now() + 86400000),
      },
    });

    // 4. Create dispute
    const dispute = await prisma.bookingOutcomeDispute.create({
      data: {
        teamOutcomeId: teamOutcome.id,
        captainId: captain.id,
        reason: "Captain dispute test reason",
      },
    });

    // 5. Create team reliability
    const reliability = await prisma.teamReliability.create({
      data: {
        teamId: team.id,
        completed: 1,
        lateCancellations: 0,
        noShows: 0,
        resolvedCount: 1,
        earnedQuarterPoints: 4,
        percentage: 100,
      },
    });
    expect(reliability.percentage).toBe(100);

    // 6. Delete booking -> cascades to report, team outcomes, and dispute
    await prisma.booking.delete({ where: { id: booking.id } });

    const reportAfterDelete = await prisma.bookingOutcomeReport.findUnique({
      where: { id: report.id },
    });
    expect(reportAfterDelete).toBeNull();

    const outcomeAfterDelete = await prisma.bookingTeamOutcome.findUnique({
      where: { id: teamOutcome.id },
    });
    expect(outcomeAfterDelete).toBeNull();

    const disputeAfterDelete = await prisma.bookingOutcomeDispute.findUnique({
      where: { id: dispute.id },
    });
    expect(disputeAfterDelete).toBeNull();

    // 7. Delete team -> cascades to team_reliabilities
    await prisma.team.delete({ where: { id: team.id } });

    const relAfterDelete = await prisma.teamReliability.findUnique({
      where: { teamId: team.id },
    });
    expect(relAfterDelete).toBeNull();

    // Teardown
    await prisma.team.delete({ where: { id: opponent.id } });
    await prisma.pitch.delete({ where: { id: pitch.id } });
    await prisma.user.deleteMany({ where: { id: { in: [owner.id, captain.id] } } });
  });
});
