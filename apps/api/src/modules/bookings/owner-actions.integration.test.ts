import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { signAccessToken } from "../../lib/jwt";
import { prisma } from "../../lib/prisma";
import {
  authHeader,
  disconnectTestDependencies,
  uniqueEmail,
} from "../../test/integration-helpers";

const app = createApp();

describe("Owner Actions Queue API (integration - M13-T06)", { timeout: 60000 }, () => {
  const runId = randomUUID();
  const password = "password123";

  let pitchOwnerId: string;
  let pitchOwnerToken: string;
  let zeroPitchOwnerId: string;
  let zeroPitchOwnerToken: string;
  let adminId: string;
  let adminToken: string;
  let organizerId: string;
  let _organizerToken: string;
  let opponentCaptainId: string;

  let pitchId: string;
  let challengerTeamId: string;
  let opponentTeamId: string;
  let challengeId: string;

  const baseNow = new Date();
  const futureStart = new Date(baseNow.getTime() + 24 * 3600 * 1000);
  const futureEnd = new Date(baseNow.getTime() + 26 * 3600 * 1000);
  const pastStart = new Date(baseNow.getTime() - 4 * 3600 * 1000);
  const pastEnd = new Date(baseNow.getTime() - 2 * 3600 * 1000);

  beforeAll(async () => {
    // 1. Create users
    const [pOwner, zeroOwner, admin, orgUser, oCap] = await Promise.all([
      prisma.user.create({
        data: {
          email: uniqueEmail(`owner_act_${runId}`),
          passwordHash: password,
          displayName: "Active Pitch Owner",
          roles: ["PITCH_OWNER"],
        },
      }),
      prisma.user.create({
        data: {
          email: uniqueEmail(`zero_owner_${runId}`),
          passwordHash: password,
          displayName: "Zero Pitch Owner",
          roles: ["PITCH_OWNER"],
        },
      }),
      prisma.user.create({
        data: {
          email: uniqueEmail(`admin_act_${runId}`),
          passwordHash: password,
          displayName: "Admin Operator",
          roles: ["ADMIN"],
        },
      }),
      prisma.user.create({
        data: {
          email: uniqueEmail(`org_act_${runId}`),
          passwordHash: password,
          displayName: "Organizer Captain",
          roles: ["PLAYER"],
        },
      }),
      prisma.user.create({
        data: {
          email: uniqueEmail(`ocap_act_${runId}`),
          passwordHash: password,
          displayName: "Opponent Captain",
          roles: ["PLAYER"],
        },
      }),
    ]);

    pitchOwnerId = pOwner.id;
    pitchOwnerToken = signAccessToken({ userId: pitchOwnerId, roles: ["PITCH_OWNER"] });
    zeroPitchOwnerId = zeroOwner.id;
    zeroPitchOwnerToken = signAccessToken({ userId: zeroPitchOwnerId, roles: ["PITCH_OWNER"] });
    adminId = admin.id;
    adminToken = signAccessToken({ userId: adminId, roles: ["ADMIN"] });
    organizerId = orgUser.id;
    _organizerToken = signAccessToken({ userId: organizerId, roles: ["PLAYER"] });
    opponentCaptainId = oCap.id;

    // 2. Create pitch for active owner
    const pitch = await prisma.pitch.create({
      data: {
        ownerId: pitchOwnerId,
        name: `Arena Action Hub ${runId}`,
        description: "Official turf facility",
        address: "77 Boulevard des Martyrs",
        city: "Algiers",
        lat: 36.75,
        lng: 3.05,
        surface: "ARTIFICIAL_TURF",
        size: "FIVE_A_SIDE",
        priceAmountMinor: 300000,
        currency: "DZD",
        amenities: ["LIGHTING"],
      },
    });
    pitchId = pitch.id;

    // 3. Create teams
    const [cTeam, oTeam] = await Promise.all([
      prisma.team.create({
        data: {
          name: `Challengers ${runId}`,
          lat: 36.75,
          lng: 3.05,
        },
      }),
      prisma.team.create({
        data: {
          name: `Opponents ${runId}`,
          lat: 36.75,
          lng: 3.05,
        },
      }),
    ]);
    challengerTeamId = cTeam.id;
    opponentTeamId = oTeam.id;

    // Memberships
    await Promise.all([
      prisma.teamMembership.create({
        data: {
          teamId: challengerTeamId,
          userId: organizerId,
          role: "CAPTAIN",
          status: "ACTIVE",
        },
      }),
      prisma.teamMembership.create({
        data: {
          teamId: opponentTeamId,
          userId: opponentCaptainId,
          role: "CAPTAIN",
          status: "ACTIVE",
        },
      }),
    ]);

    // Challenge
    const cAvail = await prisma.teamAvailability.create({
      data: {
        teamId: challengerTeamId,
        createdById: organizerId,
        format: "FIVE_A_SIDE",
        startAt: futureStart,
        endAt: futureEnd,
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        status: "MATCHED",
        expiresAt: futureEnd,
      },
    });
    const oAvail = await prisma.teamAvailability.create({
      data: {
        teamId: opponentTeamId,
        createdById: opponentCaptainId,
        format: "FIVE_A_SIDE",
        startAt: futureStart,
        endAt: futureEnd,
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        status: "MATCHED",
        expiresAt: futureEnd,
      },
    });

    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerTeamId,
        opponentTeamId,
        organizerUserId: organizerId,
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        format: "FIVE_A_SIDE",
        status: "ACCEPTED",
        startAt: futureStart,
        endAt: futureEnd,
        challengerAvailabilityId: cAvail.id,
        opponentAvailabilityId: oAvail.id,
        responseDeadline: new Date(baseNow.getTime() + 6 * 3600 * 1000),
        bookingDeadline: new Date(baseNow.getTime() + 12 * 3600 * 1000),
      },
    });
    challengeId = challenge.id;
  });

  afterAll(async () => {
    await prisma.bookingOutcomeDispute.deleteMany({
      where: { captainId: opponentCaptainId },
    });
    await prisma.bookingTeamOutcome.deleteMany({
      where: { teamId: { in: [challengerTeamId, opponentTeamId] } },
    });
    await prisma.bookingOutcomeReport.deleteMany({
      where: { ownerId: pitchOwnerId },
    });
    await prisma.matchResultSubmission.deleteMany({
      where: { submitterUserId: { in: [pitchOwnerId, organizerId, opponentCaptainId] } },
    });
    await prisma.matchResultDispute.deleteMany({
      where: { match: { pitchOwnerId } },
    });
    await prisma.matchResult.deleteMany({
      where: { match: { pitchOwnerId } },
    });
    await prisma.match.deleteMany({
      where: { pitchOwnerId },
    });
    await prisma.booking.deleteMany({
      where: { pitchId },
    });
    await prisma.matchChallenge.deleteMany({
      where: { challengerTeamId },
    });
    await prisma.teamAvailability.deleteMany({
      where: { teamId: { in: [challengerTeamId, opponentTeamId] } },
    });
    await prisma.teamMembership.deleteMany({
      where: { teamId: { in: [challengerTeamId, opponentTeamId] } },
    });
    await prisma.team.deleteMany({
      where: { id: { in: [challengerTeamId, opponentTeamId] } },
    });
    await prisma.pitch.deleteMany({
      where: { id: pitchId },
    });
    await prisma.user.deleteMany({
      where: {
        id: { in: [pitchOwnerId, zeroPitchOwnerId, adminId, organizerId, opponentCaptainId] },
      },
    });
    await disconnectTestDependencies();
  });

  it("requires authentication for GET /api/v1/bookings/owner/actions", async () => {
    const res = await request(app).get("/api/v1/bookings/owner/actions");
    expect(res.status).toBe(401);
  });

  it("returns empty queues and zero counts for owner with zero pitches", async () => {
    const res = await request(app)
      .get("/api/v1/bookings/owner/actions")
      .set(authHeader(zeroPitchOwnerToken));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      pendingBookings: [],
      outcomeReportsDue: [],
      scoreSubmissionsDue: [],
      activeDisputes: [],
      counts: {
        pendingBookings: 0,
        outcomeReportsDue: 0,
        scoreSubmissionsDue: 0,
        activeDisputes: 0,
        total: 0,
      },
    });
  });

  it("returns batched action rows when items exist across queues", async () => {
    // 1. Create a pending booking request
    const pendingBooking = await prisma.booking.create({
      data: {
        pitchId,
        challengeId,
        organizerUserId: organizerId,
        challengerTeamId,
        opponentTeamId,
        startAt: futureStart,
        endAt: futureEnd,
        priceAmountMinor: 300000,
        status: "PENDING_OWNER_CONFIRMATION",
        ownerResponseDeadline: new Date(baseNow.getTime() + 12 * 3600 * 1000),
      },
    });

    // 2. Create a concluded booking requiring outcome report
    const cAvail2 = await prisma.teamAvailability.create({
      data: {
        teamId: challengerTeamId,
        createdById: organizerId,
        format: "FIVE_A_SIDE",
        startAt: pastStart,
        endAt: pastEnd,
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        status: "MATCHED",
        expiresAt: pastEnd,
      },
    });
    const oAvail2 = await prisma.teamAvailability.create({
      data: {
        teamId: opponentTeamId,
        createdById: opponentCaptainId,
        format: "FIVE_A_SIDE",
        startAt: pastStart,
        endAt: pastEnd,
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        status: "MATCHED",
        expiresAt: pastEnd,
      },
    });
    const challenge2 = await prisma.matchChallenge.create({
      data: {
        challengerTeamId,
        opponentTeamId,
        organizerUserId: organizerId,
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        format: "FIVE_A_SIDE",
        status: "ACCEPTED",
        startAt: pastStart,
        endAt: pastEnd,
        challengerAvailabilityId: cAvail2.id,
        opponentAvailabilityId: oAvail2.id,
        responseDeadline: pastStart,
        bookingDeadline: pastStart,
      },
    });

    const outcomeBooking = await prisma.booking.create({
      data: {
        pitchId,
        challengeId: challenge2.id,
        organizerUserId: organizerId,
        challengerTeamId,
        opponentTeamId,
        startAt: pastStart,
        endAt: pastEnd,
        priceAmountMinor: 300000,
        status: "CONFIRMED",
        ownerResponseDeadline: pastStart,
      },
    });

    // 3. Create a concluded match requiring owner score submission
    const scoreMatch = await prisma.match.create({
      data: {
        bookingId: outcomeBooking.id,
        homeTeamId: challengerTeamId,
        awayTeamId: opponentTeamId,
        homeCaptainId: organizerId,
        awayCaptainId: opponentCaptainId,
        pitchOwnerId,
        startAt: pastStart,
        endAt: pastEnd,
        format: "FIVE_A_SIDE",
        status: "AWAITING_RESULTS",
      },
    });

    // Home captain submits score, owner hasn't submitted yet
    await prisma.matchResultSubmission.create({
      data: {
        matchId: scoreMatch.id,
        submitterUserId: organizerId,
        role: "HOME_CAPTAIN",
        homeScore: 3,
        awayScore: 1,
      },
    });

    // 4. Create an open dispute on owner's pitch
    const disputeReport = await prisma.bookingOutcomeReport.create({
      data: {
        bookingId: pendingBooking.id,
        ownerId: pitchOwnerId,
        notes: "Initial test outcome report",
      },
    });

    const teamOutcome = await prisma.bookingTeamOutcome.create({
      data: {
        reportId: disputeReport.id,
        bookingId: pendingBooking.id,
        teamId: opponentTeamId,
        type: "NO_SHOW",
        state: "DISPUTED",
        responseDeadline: pastEnd,
      },
    });

    const dispute = await prisma.bookingOutcomeDispute.create({
      data: {
        teamOutcomeId: teamOutcome.id,
        captainId: opponentCaptainId,
        reason: "Captain dispute: we arrived on time.",
        status: "OPEN",
      },
    });

    // Fetch owner actions
    const res = await request(app)
      .get("/api/v1/bookings/owner/actions")
      .set(authHeader(pitchOwnerToken));

    expect(res.status).toBe(200);

    // Verify Pending Bookings
    expect(res.body.pendingBookings.length).toBeGreaterThanOrEqual(1);
    const pb = res.body.pendingBookings.find((b: any) => b.id === pendingBooking.id);
    expect(pb).toBeDefined();
    expect(pb.pitchName).toContain("Arena Action Hub");
    expect(pb.challengerTeamName).toContain("Challengers");
    expect(pb.opponentTeamName).toContain("Opponents");
    expect(pb.status).toBe("PENDING_OWNER_CONFIRMATION");
    expect(pb.deadline).toBeDefined();

    // Verify Outcome Reports Due
    expect(res.body.outcomeReportsDue.length).toBeGreaterThanOrEqual(1);
    const oc = res.body.outcomeReportsDue.find((o: any) => o.bookingId === outcomeBooking.id);
    expect(oc).toBeDefined();
    expect(oc.pitchName).toContain("Arena Action Hub");
    expect(oc.deadline).toBeDefined();

    // Verify Score Submissions Due
    expect(res.body.scoreSubmissionsDue.length).toBeGreaterThanOrEqual(1);
    const sc = res.body.scoreSubmissionsDue.find((s: any) => s.matchId === scoreMatch.id);
    expect(sc).toBeDefined();
    expect(sc.pitchName).toContain("Arena Action Hub");
    expect(sc.submittedRoles).toContain("HOME_CAPTAIN");
    expect(sc.deadline).toBeDefined();

    // Verify Active Disputes
    expect(res.body.activeDisputes.length).toBeGreaterThanOrEqual(1);
    const disp = res.body.activeDisputes.find((d: any) => d.id === dispute.id);
    expect(disp).toBeDefined();
    expect(disp.disputeType).toBe("BOOKING_OUTCOME");
    expect(disp.reason).toBe("Captain dispute: we arrived on time.");
    expect(disp.pitchName).toContain("Arena Action Hub");

    // Verify Counts
    expect(res.body.counts.total).toBe(
      res.body.counts.pendingBookings +
        res.body.counts.outcomeReportsDue +
        res.body.counts.scoreSubmissionsDue +
        res.body.counts.activeDisputes,
    );
    expect(res.body.counts.total).toBeGreaterThanOrEqual(4);
  });

  it("returns items aggregated across multiple pitches for an owner with many pitches", async () => {
    // Create second pitch for active owner
    const secondPitch = await prisma.pitch.create({
      data: {
        ownerId: pitchOwnerId,
        name: `Arena Second Venue ${runId}`,
        description: "Second pitch facility",
        address: "100 Rue Didouche Mourad",
        city: "Algiers",
        lat: 36.76,
        lng: 3.06,
        surface: "NATURAL_GRASS",
        size: "SEVEN_A_SIDE",
        priceAmountMinor: 400000,
        currency: "DZD",
        amenities: ["LIGHTING", "LOCKERS"],
      },
    });

    const cAvail3 = await prisma.teamAvailability.create({
      data: {
        teamId: challengerTeamId,
        createdById: organizerId,
        format: "SEVEN_A_SIDE",
        startAt: futureStart,
        endAt: futureEnd,
        originLat: 36.76,
        originLng: 3.06,
        radiusKm: 15,
        status: "MATCHED",
        expiresAt: futureEnd,
      },
    });
    const oAvail3 = await prisma.teamAvailability.create({
      data: {
        teamId: opponentTeamId,
        createdById: opponentCaptainId,
        format: "SEVEN_A_SIDE",
        startAt: futureStart,
        endAt: futureEnd,
        originLat: 36.76,
        originLng: 3.06,
        radiusKm: 15,
        status: "MATCHED",
        expiresAt: futureEnd,
      },
    });
    const challenge3 = await prisma.matchChallenge.create({
      data: {
        challengerTeamId,
        opponentTeamId,
        organizerUserId: organizerId,
        originLat: 36.76,
        originLng: 3.06,
        radiusKm: 15,
        format: "SEVEN_A_SIDE",
        status: "ACCEPTED",
        startAt: futureStart,
        endAt: futureEnd,
        challengerAvailabilityId: cAvail3.id,
        opponentAvailabilityId: oAvail3.id,
        responseDeadline: futureStart,
        bookingDeadline: futureStart,
      },
    });

    // Create a pending booking on second pitch
    const secondBooking = await prisma.booking.create({
      data: {
        pitchId: secondPitch.id,
        challengeId: challenge3.id,
        organizerUserId: organizerId,
        challengerTeamId,
        opponentTeamId,
        startAt: futureStart,
        endAt: futureEnd,
        priceAmountMinor: 400000,
        status: "PENDING_OWNER_CONFIRMATION",
        ownerResponseDeadline: new Date(baseNow.getTime() + 10 * 3600 * 1000),
      },
    });

    const res = await request(app)
      .get("/api/v1/bookings/owner/actions")
      .set(authHeader(pitchOwnerToken));

    expect(res.status).toBe(200);

    // Verify both pitches appear in pending bookings
    const firstPitchItems = res.body.pendingBookings.filter((b: any) => b.pitchId === pitchId);
    const secondPitchItems = res.body.pendingBookings.filter(
      (b: any) => b.pitchId === secondPitch.id,
    );

    expect(firstPitchItems.length).toBeGreaterThanOrEqual(1);
    expect(secondPitchItems.length).toBeGreaterThanOrEqual(1);

    const b2 = secondPitchItems.find((b: any) => b.id === secondBooking.id);
    expect(b2).toBeDefined();
    expect(b2.pitchName).toContain("Arena Second Venue");
    expect(b2.priceAmountMinor).toBe(400000);
  });

  it("admin users can access admin dispute-list queues, while non-admin is forbidden", async () => {
    // Non-admin pitch owner tries to access admin booking outcome disputes
    const ownerRes = await request(app)
      .get("/api/v1/admin/booking-outcome-disputes")
      .set(authHeader(pitchOwnerToken));
    expect(ownerRes.status).toBe(403);

    // Non-admin pitch owner tries to access admin match result disputes
    const ownerMatchRes = await request(app)
      .get("/api/v1/admin/match-result-disputes")
      .set(authHeader(pitchOwnerToken));
    expect(ownerMatchRes.status).toBe(403);

    // Admin user accesses admin booking outcome disputes
    const adminRes = await request(app)
      .get("/api/v1/admin/booking-outcome-disputes")
      .set(authHeader(adminToken));
    expect(adminRes.status).toBe(200);
    expect(Array.isArray(adminRes.body)).toBe(true);

    // Admin user accesses admin match result disputes
    const adminMatchRes = await request(app)
      .get("/api/v1/admin/match-result-disputes")
      .set(authHeader(adminToken));
    expect(adminMatchRes.status).toBe(200);
    expect(Array.isArray(adminMatchRes.body)).toBe(true);
  });
});
