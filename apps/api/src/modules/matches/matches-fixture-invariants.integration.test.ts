import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "../../lib/prisma";
import { withTransaction } from "../../lib/transaction";
import { HttpError } from "../../middleware/error-handler";
import * as bookingsService from "../bookings/bookings.service";
import * as teamsService from "../teams/teams.service";
import * as matchesService from "./matches.service";

describe("matches fixture snapshot invariants (integration - M09-T05)", () => {
  const runId = randomUUID();
  const password = "password123";

  // Fixed schedule (a Wednesday), now in the past. Every service call that checks the clock gets
  // baseTime as `now`, so the lineup window (open until kickoff) stays open whatever today is.
  const baseTime = new Date("2026-11-25T10:00:00.000Z");
  const slotStart = new Date("2026-11-25T18:00:00.000Z");
  const slotEnd = new Date("2026-11-25T19:30:00.000Z");

  // Users
  let pitchOwnerId: string;
  let homeCaptainId: string;
  let newHomeCaptainId: string;
  let awayCaptainId: string;
  let newAwayCaptainId: string;
  let outsiderUserId: string;
  let formerPlayerId: string;

  const homePlayerIds: string[] = [];
  const awayPlayerIds: string[] = [];

  // Entities
  let pitchId: string;
  let homeTeamId: string;
  let awayTeamId: string;
  let challengeId: string;
  let homeAvailId: string;
  let awayAvailId: string;

  let confirmedBookingId: string;
  let confirmedMatchId: string;

  const extraChallengeIds: string[] = [];
  const extraAvailIds: string[] = [];
  const extraBookingIds: string[] = [];

  // Helper to create a new challenge and pending booking for subsequent tests
  async function createChallengeAndPendingBooking(startAt: Date, endAt: Date) {
    const hAvail = await prisma.teamAvailability.create({
      data: {
        teamId: homeTeamId,
        createdById: homeCaptainId,
        startAt,
        endAt,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        eloTolerance: 150,
        expiresAt: startAt,
        status: "MATCHED",
      },
    });
    extraAvailIds.push(hAvail.id);

    const aAvail = await prisma.teamAvailability.create({
      data: {
        teamId: awayTeamId,
        createdById: awayCaptainId,
        startAt,
        endAt,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        eloTolerance: 150,
        expiresAt: startAt,
        status: "MATCHED",
      },
    });
    extraAvailIds.push(aAvail.id);

    const ch = await prisma.matchChallenge.create({
      data: {
        challengerTeamId: homeTeamId,
        opponentTeamId: awayTeamId,
        challengerAvailabilityId: hAvail.id,
        opponentAvailabilityId: aAvail.id,
        organizerUserId: homeCaptainId,
        format: "FIVE_A_SIDE",
        startAt,
        endAt,
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        responseDeadline: new Date(Date.now() + 86400000),
        bookingDeadline: new Date(Date.now() + 86400000),
        status: "ACCEPTED",
      },
    });
    extraChallengeIds.push(ch.id);

    const bk = await prisma.booking.create({
      data: {
        pitchId,
        challengeId: ch.id,
        organizerUserId: homeCaptainId,
        challengerTeamId: homeTeamId,
        opponentTeamId: awayTeamId,
        startAt,
        endAt,
        priceAmountMinor: 400000,
        currency: "DZD",
        status: "PENDING_OWNER_CONFIRMATION",
        paymentStatus: "UNPAID",
        ownerResponseDeadline: new Date(baseTime.getTime() + 24 * 3600 * 1000),
      },
    });
    extraBookingIds.push(bk.id);

    return bk;
  }

  beforeAll(async () => {
    // 1. Create pitch owner
    const owner = await prisma.user.create({
      data: {
        email: `owner_${runId}@example.com`,
        passwordHash: password,
        displayName: `Pitch Owner ${runId}`,
        roles: ["PITCH_OWNER"],
      },
    });
    pitchOwnerId = owner.id;

    // 2. Create home captain and new captain candidate
    const hCap = await prisma.user.create({
      data: {
        email: `hcap_${runId}@example.com`,
        passwordHash: password,
        displayName: `Home Captain ${runId}`,
        roles: ["PLAYER"],
      },
    });
    homeCaptainId = hCap.id;

    const newHCap = await prisma.user.create({
      data: {
        email: `newhcap_${runId}@example.com`,
        passwordHash: password,
        displayName: `New Home Captain ${runId}`,
        roles: ["PLAYER"],
      },
    });
    newHomeCaptainId = newHCap.id;

    // 3. Create away captain and new captain candidate
    const aCap = await prisma.user.create({
      data: {
        email: `acap_${runId}@example.com`,
        passwordHash: password,
        displayName: `Away Captain ${runId}`,
        roles: ["PLAYER"],
      },
    });
    awayCaptainId = aCap.id;

    const newACap = await prisma.user.create({
      data: {
        email: `newacap_${runId}@example.com`,
        passwordHash: password,
        displayName: `New Away Captain ${runId}`,
        roles: ["PLAYER"],
      },
    });
    newAwayCaptainId = newACap.id;

    // 4. Create outsider and former player
    const outsider = await prisma.user.create({
      data: {
        email: `outsider_${runId}@example.com`,
        passwordHash: password,
        displayName: `Outsider User ${runId}`,
        roles: ["PLAYER"],
      },
    });
    outsiderUserId = outsider.id;

    const former = await prisma.user.create({
      data: {
        email: `former_${runId}@example.com`,
        passwordHash: password,
        displayName: `Former Player ${runId}`,
        roles: ["PLAYER"],
      },
    });
    formerPlayerId = former.id;

    // 5. Create 4 extra roster players for home team
    for (let i = 1; i <= 4; i++) {
      const u = await prisma.user.create({
        data: {
          email: `hp_${i}_${runId}@example.com`,
          passwordHash: password,
          displayName: `Home Member ${i} ${runId}`,
          position: "DEF",
          roles: ["PLAYER"],
        },
      });
      homePlayerIds.push(u.id);
    }

    // 6. Create 4 extra roster players for away team
    for (let i = 1; i <= 4; i++) {
      const u = await prisma.user.create({
        data: {
          email: `ap_${i}_${runId}@example.com`,
          passwordHash: password,
          displayName: `Away Member ${i} ${runId}`,
          position: "DEF",
          roles: ["PLAYER"],
        },
      });
      awayPlayerIds.push(u.id);
    }

    // 7. Create home team with roster
    const hTeam = await prisma.team.create({
      data: {
        name: `Home Invariants FC ${runId}`,
        members: {
          create: [
            { userId: homeCaptainId, role: "CAPTAIN", status: "ACTIVE" },
            { userId: newHomeCaptainId, role: "MEMBER", status: "ACTIVE" },
            { userId: homePlayerIds[0]!, role: "MEMBER", status: "ACTIVE" },
            { userId: homePlayerIds[1]!, role: "MEMBER", status: "ACTIVE" },
            { userId: homePlayerIds[2]!, role: "MEMBER", status: "ACTIVE" },
            { userId: homePlayerIds[3]!, role: "MEMBER", status: "ACTIVE" },
          ],
        },
      },
    });
    homeTeamId = hTeam.id;

    // 8. Create away team with roster
    const aTeam = await prisma.team.create({
      data: {
        name: `Away Invariants FC ${runId}`,
        members: {
          create: [
            { userId: awayCaptainId, role: "CAPTAIN", status: "ACTIVE" },
            { userId: newAwayCaptainId, role: "MEMBER", status: "ACTIVE" },
            { userId: awayPlayerIds[0]!, role: "MEMBER", status: "ACTIVE" },
            { userId: awayPlayerIds[1]!, role: "MEMBER", status: "ACTIVE" },
            { userId: awayPlayerIds[2]!, role: "MEMBER", status: "ACTIVE" },
            { userId: awayPlayerIds[3]!, role: "MEMBER", status: "ACTIVE" },
          ],
        },
      },
    });
    awayTeamId = aTeam.id;

    // 9. Create Pitch with availability rule (Wednesday is day 3, 10:00 to 22:00 = 600..1320)
    const pitch = await prisma.pitch.create({
      data: {
        ownerId: pitchOwnerId,
        name: `Invariants Arena ${runId}`,
        address: "789 Boulevard Algiers",
        city: "Algiers",
        lat: 36.75,
        lng: 3.05,
        surface: "ARTIFICIAL_TURF",
        currency: "DZD",
        isActive: true,
      },
    });
    pitchId = pitch.id;

    await prisma.pitchAvailabilityRule.create({
      data: {
        pitchId,
        dayOfWeek: 3,
        startMinute: 600,
        endMinute: 1320,
        timezone: "Africa/Algiers",
        isActive: true,
      },
    });

    // 10. Create team availabilities
    const hAvail = await prisma.teamAvailability.create({
      data: {
        teamId: homeTeamId,
        createdById: homeCaptainId,
        startAt: slotStart,
        endAt: slotEnd,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        eloTolerance: 150,
        expiresAt: slotStart,
        status: "MATCHED",
      },
    });
    homeAvailId = hAvail.id;

    const aAvail = await prisma.teamAvailability.create({
      data: {
        teamId: awayTeamId,
        createdById: awayCaptainId,
        startAt: slotStart,
        endAt: slotEnd,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        eloTolerance: 150,
        expiresAt: slotStart,
        status: "MATCHED",
      },
    });
    awayAvailId = aAvail.id;

    // 11. Create match challenge
    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerTeamId: homeTeamId,
        opponentTeamId: awayTeamId,
        challengerAvailabilityId: homeAvailId,
        opponentAvailabilityId: awayAvailId,
        organizerUserId: homeCaptainId,
        format: "FIVE_A_SIDE",
        startAt: slotStart,
        endAt: slotEnd,
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        responseDeadline: new Date(Date.now() + 86400000),
        bookingDeadline: new Date(Date.now() + 86400000),
        status: "ACCEPTED",
      },
    });
    challengeId = challenge.id;
  });

  afterAll(async () => {
    try {
      if (confirmedMatchId) {
        await prisma.matchLineupPlayer.deleteMany({
          where: { snapshot: { matchId: confirmedMatchId } },
        });
        await prisma.matchLineupSnapshot.deleteMany({
          where: { matchId: confirmedMatchId },
        });
      }
      if (homeTeamId && awayTeamId) {
        await prisma.matchParticipant.deleteMany({
          where: { teamId: { in: [homeTeamId, awayTeamId] } },
        });
        await prisma.match.deleteMany({
          where: {
            OR: [
              { homeTeamId: { in: [homeTeamId, awayTeamId] } },
              { awayTeamId: { in: [homeTeamId, awayTeamId] } },
            ],
          },
        });
      }
      if (pitchId) {
        await prisma.booking.deleteMany({ where: { pitchId } });
        await prisma.pitchBlock.deleteMany({ where: { pitchId } });
        await prisma.pitchAvailabilityRule.deleteMany({ where: { pitchId } });
        await prisma.pitch.deleteMany({ where: { id: pitchId } });
      }
      const allChallengeIds = [challengeId, ...extraChallengeIds].filter(Boolean);
      if (allChallengeIds.length > 0) {
        await prisma.matchChallenge.deleteMany({ where: { id: { in: allChallengeIds } } });
      }
      const allAvailIds = [homeAvailId, awayAvailId, ...extraAvailIds].filter(Boolean);
      if (allAvailIds.length > 0) {
        await prisma.teamAvailability.deleteMany({
          where: { id: { in: allAvailIds } },
        });
      }
      if (homeTeamId || awayTeamId) {
        await prisma.teamMembership.deleteMany({
          where: { teamId: { in: [homeTeamId, awayTeamId].filter(Boolean) } },
        });
        await prisma.team.deleteMany({
          where: { id: { in: [homeTeamId, awayTeamId].filter(Boolean) } },
        });
      }
      const allUserIds = [
        pitchOwnerId,
        homeCaptainId,
        newHomeCaptainId,
        awayCaptainId,
        newAwayCaptainId,
        outsiderUserId,
        formerPlayerId,
        ...homePlayerIds,
        ...awayPlayerIds,
      ].filter(Boolean);
      if (allUserIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: allUserIds } } });
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  // ---------------------------------------------------------------------------
  // Invariant 1: One confirmed booking creates one match and two participants
  // ---------------------------------------------------------------------------
  it("enforces invariant 1: one confirmed booking creates exactly one match with two participants and is idempotent", async () => {
    // Create pending booking
    const booking = await prisma.booking.create({
      data: {
        pitchId,
        challengeId,
        organizerUserId: homeCaptainId,
        challengerTeamId: homeTeamId,
        opponentTeamId: awayTeamId,
        startAt: slotStart,
        endAt: slotEnd,
        priceAmountMinor: 400000,
        currency: "DZD",
        status: "PENDING_OWNER_CONFIRMATION",
        paymentStatus: "UNPAID",
        ownerResponseDeadline: new Date(baseTime.getTime() + 24 * 3600 * 1000),
      },
    });
    confirmedBookingId = booking.id;

    // Confirm booking via owner
    const confirmed = await bookingsService.confirmBooking(
      pitchOwnerId,
      booking.id,
      baseTime,
    );
    expect(confirmed.status).toBe("CONFIRMED");
    expect(confirmed.confirmedAt).toBeDefined();
    expect(confirmedBookingId).toBe(booking.id);

    // Invariant check: exactly one match created in database
    const matchesInDb = await prisma.match.findMany({
      where: { bookingId: booking.id },
    });
    expect(matchesInDb).toHaveLength(1);

    const match = matchesInDb[0]!;
    confirmedMatchId = match.id;
    expect(match.homeTeamId).toBe(homeTeamId);
    expect(match.awayTeamId).toBe(awayTeamId);
    expect(match.homeCaptainId).toBe(homeCaptainId);
    expect(match.awayCaptainId).toBe(awayCaptainId);
    expect(match.status).toBe("SCHEDULED");
    expect(match.format).toBe("FIVE_A_SIDE");

    // Invariant check: exactly two participants created
    const participantsInDb = await prisma.matchParticipant.findMany({
      where: { matchId: match.id },
      orderBy: { role: "asc" },
    });
    expect(participantsInDb).toHaveLength(2);

    const homePart = participantsInDb.find((p) => p.role === "HOME");
    const awayPart = participantsInDb.find((p) => p.role === "AWAY");
    expect(homePart).toBeDefined();
    expect(awayPart).toBeDefined();
    expect(homePart!.teamId).toBe(homeTeamId);
    expect(homePart!.captainId).toBe(homeCaptainId);
    expect(awayPart!.teamId).toBe(awayTeamId);
    expect(awayPart!.captainId).toBe(awayCaptainId);

    // Invariant check: idempotent schedule call does not duplicate rows
    const retryResult = await matchesService.scheduleFromConfirmedBooking({
      bookingId: booking.id,
      homeTeamId,
      awayTeamId,
      pitchOwnerId,
      startAt: slotStart,
      endAt: slotEnd,
      format: "FIVE_A_SIDE",
    });
    expect(retryResult.id).toBe(match.id);

    const matchCountAfterRetry = await prisma.match.count({
      where: { bookingId: booking.id },
    });
    expect(matchCountAfterRetry).toBe(1);

    const participantCountAfterRetry = await prisma.matchParticipant.count({
      where: { matchId: match.id },
    });
    expect(participantCountAfterRetry).toBe(2);
  });

  // ---------------------------------------------------------------------------
  // Invariant 2: Participant and captain snapshots do not change after team edits
  // ---------------------------------------------------------------------------
  it("enforces invariant 2: participant and captain snapshots remain immutable after subsequent team captaincy transfers and team edits", async () => {
    // Verify initial match state before team changes
    const initialMatch = await prisma.match.findUniqueOrThrow({
      where: { id: confirmedMatchId },
      include: { participants: true },
    });
    expect(initialMatch.homeCaptainId).toBe(homeCaptainId);
    expect(initialMatch.awayCaptainId).toBe(awayCaptainId);

    // 1. Mutate Home Team: transfer captaincy to newHomeCaptainId and edit name
    await teamsService.transferCaptain(homeTeamId, homeCaptainId, {
      newCaptainUserId: newHomeCaptainId,
    });
    await teamsService.updateTeam(homeTeamId, newHomeCaptainId, {
      name: `Renamed Home FC ${runId}`,
    });

    // Verify home team's active captain has changed in teams domain
    const activeHomeCap = await teamsService.getActiveCaptainId(homeTeamId);
    expect(activeHomeCap).toBe(newHomeCaptainId);

    // 2. Mutate Away Team: transfer captaincy to newAwayCaptainId and edit name
    await teamsService.transferCaptain(awayTeamId, awayCaptainId, {
      newCaptainUserId: newAwayCaptainId,
    });
    await teamsService.updateTeam(awayTeamId, newAwayCaptainId, {
      name: `Renamed Away FC ${runId}`,
    });

    // Verify away team's active captain has changed in teams domain
    const activeAwayCap = await teamsService.getActiveCaptainId(awayTeamId);
    expect(activeAwayCap).toBe(newAwayCaptainId);

    // Invariant assertion: Match captain snapshot MUST remain unchanged!
    const matchAfterMutations = await prisma.match.findUniqueOrThrow({
      where: { id: confirmedMatchId },
      include: { participants: true },
    });
    expect(matchAfterMutations.homeCaptainId).toBe(homeCaptainId);
    expect(matchAfterMutations.awayCaptainId).toBe(awayCaptainId);

    // Invariant assertion: Participant records MUST remain unchanged!
    const homePart = matchAfterMutations.participants.find((p) => p.role === "HOME");
    const awayPart = matchAfterMutations.participants.find((p) => p.role === "AWAY");

    expect(homePart!.captainId).toBe(homeCaptainId);
    expect(awayPart!.captainId).toBe(awayCaptainId);
  });

  // ---------------------------------------------------------------------------
  // Invariant 3: Lineup members were active at submission
  // ---------------------------------------------------------------------------
  it("enforces invariant 3: lineup submission requires all members to be active team members at time of submission", async () => {
    // 3A. Outsider user not on team roster is rejected
    const slotsWithOutsider = [
      { userId: homeCaptainId, positionCode: "GK", sortOrder: 0 },
      { userId: homePlayerIds[0]!, positionCode: "LB", sortOrder: 1 },
      { userId: homePlayerIds[1]!, positionCode: "RB", sortOrder: 2 },
      { userId: homePlayerIds[2]!, positionCode: "CM", sortOrder: 3 },
      { userId: outsiderUserId, positionCode: "ST", sortOrder: 4 }, // Outsider!
    ];

    await expect(
      matchesService.submitMatchLineup(
        homeCaptainId,
        confirmedMatchId,
        homeTeamId,
        { formationCode: "1-2-1", slots: slotsWithOutsider },
        undefined,
        baseTime,
      ),
    ).rejects.toThrow(HttpError);

    // 3B. Member who has LEFT or is INACTIVE is rejected
    // Add former player to home team, then update status to LEFT
    await prisma.teamMembership.create({
      data: {
        teamId: homeTeamId,
        userId: formerPlayerId,
        role: "MEMBER",
        status: "LEFT",
      },
    });

    const slotsWithFormerMember = [
      { userId: homeCaptainId, positionCode: "GK", sortOrder: 0 },
      { userId: homePlayerIds[0]!, positionCode: "LB", sortOrder: 1 },
      { userId: homePlayerIds[1]!, positionCode: "RB", sortOrder: 2 },
      { userId: homePlayerIds[2]!, positionCode: "CM", sortOrder: 3 },
      { userId: formerPlayerId, positionCode: "ST", sortOrder: 4 }, // Inactive/Left member!
    ];

    await expect(
      matchesService.submitMatchLineup(
        homeCaptainId,
        confirmedMatchId,
        homeTeamId,
        { formationCode: "1-2-1", slots: slotsWithFormerMember },
        undefined,
        baseTime,
      ),
    ).rejects.toThrow(HttpError);

    // 3C. Valid active members submission succeeds and records version 1 snapshot
    const validActiveSlots = [
      { userId: homeCaptainId, positionCode: "GK", sortOrder: 0 },
      { userId: homePlayerIds[0]!, positionCode: "LB", sortOrder: 1 },
      { userId: homePlayerIds[1]!, positionCode: "RB", sortOrder: 2 },
      { userId: homePlayerIds[2]!, positionCode: "CM", sortOrder: 3 },
      { userId: homePlayerIds[3]!, positionCode: "ST", sortOrder: 4 },
    ];

    const snapshot = await matchesService.submitMatchLineup(
      homeCaptainId,
      confirmedMatchId,
      homeTeamId,
      { formationCode: "1-2-1", slots: validActiveSlots },
      undefined,
      baseTime,
    );

    expect(snapshot.version).toBe(1);
    expect(snapshot.isCurrent).toBe(true);
    expect(snapshot.players).toHaveLength(5);
    expect(snapshot.formationCode).toBe("1-2-1");
    expect(snapshot.submittedById).toBe(homeCaptainId);

    // Check database snapshot player rows
    const snapshotInDb = await prisma.matchLineupSnapshot.findUniqueOrThrow({
      where: { id: snapshot.id },
      include: { players: true },
    });
    expect(snapshotInDb.players).toHaveLength(5);
    const playerUserIds = snapshotInDb.players.map((p) => p.userId);
    expect(playerUserIds).toContain(homeCaptainId);
    expect(playerUserIds).toContain(homePlayerIds[0]);
    expect(playerUserIds).toContain(homePlayerIds[1]);
    expect(playerUserIds).toContain(homePlayerIds[2]);
    expect(playerUserIds).toContain(homePlayerIds[3]);
  });

  // ---------------------------------------------------------------------------
  // Invariant 4: Two teams cannot write each other's lineup
  // ---------------------------------------------------------------------------
  it("enforces invariant 4: two teams cannot write each other's lineup", async () => {
    const validAwaySlots = [
      { userId: awayCaptainId, positionCode: "GK", sortOrder: 0 },
      { userId: awayPlayerIds[0]!, positionCode: "LB", sortOrder: 1 },
      { userId: awayPlayerIds[1]!, positionCode: "RB", sortOrder: 2 },
      { userId: awayPlayerIds[2]!, positionCode: "CM", sortOrder: 3 },
      { userId: awayPlayerIds[3]!, positionCode: "ST", sortOrder: 4 },
    ];

    const validHomeSlots = [
      { userId: homeCaptainId, positionCode: "GK", sortOrder: 0 },
      { userId: homePlayerIds[0]!, positionCode: "LB", sortOrder: 1 },
      { userId: homePlayerIds[1]!, positionCode: "RB", sortOrder: 2 },
      { userId: homePlayerIds[2]!, positionCode: "CM", sortOrder: 3 },
      { userId: homePlayerIds[3]!, positionCode: "ST", sortOrder: 4 },
    ];

    // 4A. Away captain attempts to submit lineup for homeTeam -> 403 Forbidden
    await expect(
      matchesService.submitMatchLineup(
        awayCaptainId,
        confirmedMatchId,
        homeTeamId,
        { formationCode: "1-2-1", slots: validHomeSlots },
        undefined,
        baseTime,
      ),
    ).rejects.toMatchObject({
      status: 403,
    });

    // 4B. Home captain attempts to submit lineup for awayTeam -> 403 Forbidden
    await expect(
      matchesService.submitMatchLineup(
        homeCaptainId,
        confirmedMatchId,
        awayTeamId,
        { formationCode: "1-2-1", slots: validAwaySlots },
        undefined,
        baseTime,
      ),
    ).rejects.toMatchObject({
      status: 403,
    });

    // Invariant check: No away team snapshot was created by home captain
    const awaySnapshots = await prisma.matchLineupSnapshot.findMany({
      where: { matchId: confirmedMatchId, teamId: awayTeamId },
    });
    expect(awaySnapshots).toHaveLength(0);

    // 4C. Away captain submitting own team's lineup succeeds
    const awaySnapshot = await matchesService.submitMatchLineup(
      awayCaptainId,
      confirmedMatchId,
      awayTeamId,
      { formationCode: "1-2-1", slots: validAwaySlots },
      undefined,
      baseTime,
    );
    expect(awaySnapshot.version).toBe(1);
    expect(awaySnapshot.teamId).toBe(awayTeamId);
    expect(awaySnapshot.submittedById).toBe(awayCaptainId);
  });

  // ---------------------------------------------------------------------------
  // Invariant 5: Booking confirmation rollback leaves no orphan match/snapshot
  // ---------------------------------------------------------------------------
  it("enforces invariant 5: booking confirmation rollback leaves no orphan match, participants, or snapshots", async () => {
    // Create new challenge and pending booking for a separate slot
    const slotRollbackStart = new Date("2026-11-26T18:00:00.000Z");
    const slotRollbackEnd = new Date("2026-11-26T19:30:00.000Z");

    const bookingRollback = await createChallengeAndPendingBooking(
      slotRollbackStart,
      slotRollbackEnd,
    );

    // 5A. Simulate failure during booking confirmation transaction
    const scheduleSpy = vi
      .spyOn(matchesService, "scheduleFromConfirmedBooking")
      .mockImplementationOnce(async () => {
        throw new Error("TRANSACTION_SIMULATED_MATCH_FAILURE");
      });

    await expect(
      bookingsService.confirmBooking(
        pitchOwnerId,
        bookingRollback.id,
        baseTime,
      ),
    ).rejects.toThrow("TRANSACTION_SIMULATED_MATCH_FAILURE");
    scheduleSpy.mockRestore();

    // Invariant check on DB: Booking remains unconfirmed and NO match or snapshot exists
    const bookingAfterRollback = await prisma.booking.findUniqueOrThrow({
      where: { id: bookingRollback.id },
    });
    expect(bookingAfterRollback.status).toBe("PENDING_OWNER_CONFIRMATION");
    expect(bookingAfterRollback.confirmedAt).toBeNull();

    const orphanMatch = await prisma.match.findUnique({
      where: { bookingId: bookingRollback.id },
    });
    expect(orphanMatch).toBeNull();

    const orphanParticipants = await prisma.matchParticipant.findMany({
      where: { match: { bookingId: bookingRollback.id } },
    });
    expect(orphanParticipants).toHaveLength(0);

    const orphanSnapshots = await prisma.matchLineupSnapshot.findMany({
      where: { match: { bookingId: bookingRollback.id } },
    });
    expect(orphanSnapshots).toHaveLength(0);

    // 5B. Test direct transactional rollback with withTransaction
    const slotRollback2Start = new Date("2026-11-27T18:00:00.000Z");
    const slotRollback2End = new Date("2026-11-27T19:30:00.000Z");

    const bookingRollback2 = await createChallengeAndPendingBooking(
      slotRollback2Start,
      slotRollback2End,
    );

    await expect(
      withTransaction(async (tx) => {
        await tx.booking.update({
          where: { id: bookingRollback2.id },
          data: { status: "CONFIRMED", confirmedAt: new Date() },
        });

        await matchesService.scheduleFromConfirmedBooking(
          {
            bookingId: bookingRollback2.id,
            homeTeamId,
            awayTeamId,
            pitchOwnerId,
            startAt: bookingRollback2.startAt,
            endAt: bookingRollback2.endAt,
            format: "FIVE_A_SIDE",
          },
          tx,
        );

        // Abort the transaction
        throw new Error("EXPLICIT_ABORT_TRANSACTION");
      }),
    ).rejects.toThrow("EXPLICIT_ABORT_TRANSACTION");

    // Invariant check on DB: No orphan match, participant, or snapshot exists
    const orphanMatch2 = await prisma.match.findUnique({
      where: { bookingId: bookingRollback2.id },
    });
    expect(orphanMatch2).toBeNull();

    const orphanParticipants2 = await prisma.matchParticipant.findMany({
      where: { match: { bookingId: bookingRollback2.id } },
    });
    expect(orphanParticipants2).toHaveLength(0);

    const orphanBooking2 = await prisma.booking.findUniqueOrThrow({
      where: { id: bookingRollback2.id },
    });
    expect(orphanBooking2.status).toBe("PENDING_OWNER_CONFIRMATION");
  });
});
