/**
 * Integration tests for Captain Outcome Response and Automatic Finalization (M10-T04).
 *
 * Tests:
 * - acceptTeamOutcome(captainId, teamOutcomeId, now)
 * - disputeTeamOutcome(captainId, teamOutcomeId, reason, now)
 * - finalizeDueTeamOutcomes(now, tx?)
 *
 * Verifies:
 * - Only the designated match captain for that team responds.
 * - Acceptance or undisputed deadline atomically finalizes the outcome and recomputes TeamReliability.
 * - Dispute creates one immutable dispute and does not change reliability.
 * - Commands are idempotent; opposite/stale transitions return 409.
 * - Covers:
 *   1. Acceptance and reliability calculation
 *   2. Dispute creation and immutability (reliability unchanged)
 *   3. Captain transfer after the match (match snapshot preserves designated captain)
 *   4. Deadline boundaries (before vs after deadline)
 *   5. Duplicate commands and conflict handling
 *   6. Automatic finalization of due outcomes (finalizeDueTeamOutcomes)
 *   7. Independent finalization for each team
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "../../lib/prisma";
import * as bookingsService from "./bookings.service";
import * as matchesService from "../matches/matches.service";

describe("team outcome lifecycle (integration - M10-T04)", { timeout: 60000 }, () => {
  const baseTime = new Date("2026-11-28T10:00:00.000Z");
  const slotStart = new Date("2026-11-28T18:00:00.000Z");
  const slotEnd = new Date("2026-11-28T19:30:00.000Z");

  let pitchOwnerId: string;
  let challengerCaptainId: string;
  let opponentCaptainId: string;
  let newCaptainCandidateId: string;
  let _unrelatedUserId: string;

  let pitchId: string;
  let challengerTeamId: string;
  let opponentTeamId: string;
  let challengerAvailId: string;
  let opponentAvailId: string;

  const createdBookingIds: string[] = [];
  const createdChallengeIds: string[] = [];
  const createdReportIds: string[] = [];
  let testSlotCounter = 0;

  beforeAll(async () => {
    const runId = `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    // 1. Seed users
    const [pOwner, chCap, oppCap, newCap, other] = await Promise.all([
      prisma.user.create({
        data: {
          email: `owner_${runId}@example.com`,
          passwordHash: "hash",
          displayName: "Pitch Owner M10T04",
          roles: ["PITCH_OWNER"],
        },
      }),
      prisma.user.create({
        data: {
          email: `ch_cap_${runId}@example.com`,
          passwordHash: "hash",
          displayName: "Challenger Captain",
          roles: ["PLAYER"],
        },
      }),
      prisma.user.create({
        data: {
          email: `opp_cap_${runId}@example.com`,
          passwordHash: "hash",
          displayName: "Opponent Captain",
          roles: ["PLAYER"],
        },
      }),
      prisma.user.create({
        data: {
          email: `new_cap_${runId}@example.com`,
          passwordHash: "hash",
          displayName: "New Captain Candidate",
          roles: ["PLAYER"],
        },
      }),
      prisma.user.create({
        data: {
          email: `other_${runId}@example.com`,
          passwordHash: "hash",
          displayName: "Unrelated User M10T04",
          roles: ["PLAYER"],
        },
      }),
    ]);
    pitchOwnerId = pOwner.id;
    challengerCaptainId = chCap.id;
    opponentCaptainId = oppCap.id;
    newCaptainCandidateId = newCap.id;
    _unrelatedUserId = other.id;

    // 2. Pitch
    const pitch = await prisma.pitch.create({
      data: {
        ownerId: pitchOwnerId,
        name: `M10-T04 Arena ${runId}`,
        address: "707 Lifecycle Blvd",
        city: "Oran",
        lat: 35.69,
        lng: -0.63,
        surface: "ARTIFICIAL_TURF",
        size: "FIVE_A_SIDE",
        priceAmountMinor: 300000,
        currency: "DZD",
        isActive: true,
      },
    });
    pitchId = pitch.id;

    // 3. Teams
    const [cTeam, oTeam] = await Promise.all([
      prisma.team.create({
        data: {
          name: `Challengers M10T04 ${runId}`,
          lat: 35.69,
          lng: -0.63,
        },
      }),
      prisma.team.create({
        data: {
          name: `Opponents M10T04 ${runId}`,
          lat: 35.69,
          lng: -0.63,
        },
      }),
    ]);
    challengerTeamId = cTeam.id;
    opponentTeamId = oTeam.id;

    // 4. Team Memberships
    await Promise.all([
      prisma.teamMembership.create({
        data: {
          teamId: challengerTeamId,
          userId: challengerCaptainId,
          role: "CAPTAIN",
          status: "ACTIVE",
        },
      }),
      prisma.teamMembership.create({
        data: {
          teamId: challengerTeamId,
          userId: newCaptainCandidateId,
          role: "MEMBER",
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

    // 5. Availabilities
    const [cAvail, oAvail] = await Promise.all([
      prisma.teamAvailability.create({
        data: {
          teamId: challengerTeamId,
          createdById: challengerCaptainId,
          format: "FIVE_A_SIDE",
          originLat: 35.69,
          originLng: -0.63,
          radiusKm: 10,
          eloTolerance: 150,
          startAt: slotStart,
          endAt: slotEnd,
          expiresAt: slotStart,
        },
      }),
      prisma.teamAvailability.create({
        data: {
          teamId: opponentTeamId,
          createdById: opponentCaptainId,
          format: "FIVE_A_SIDE",
          originLat: 35.69,
          originLng: -0.63,
          radiusKm: 10,
          eloTolerance: 150,
          startAt: slotStart,
          endAt: slotEnd,
          expiresAt: slotStart,
        },
      }),
    ]);
    challengerAvailId = cAvail.id;
    opponentAvailId = oAvail.id;
  });

  afterAll(async () => {
    try {
      for (const bId of createdBookingIds) {
        await prisma.matchLineupSnapshot.deleteMany({
          where: { match: { bookingId: bId } },
        });
        await prisma.matchParticipant.deleteMany({
          where: { match: { bookingId: bId } },
        });
        await prisma.match.deleteMany({
          where: { bookingId: bId },
        });
        await prisma.bookingOutcomeDispute.deleteMany({
          where: { teamOutcome: { bookingId: bId } },
        });
        await prisma.bookingTeamOutcome.deleteMany({
          where: { bookingId: bId },
        });
        await prisma.bookingOutcomeReport.deleteMany({
          where: { bookingId: bId },
        });
        await prisma.booking.deleteMany({
          where: { id: bId },
        });
      }
      for (const chId of createdChallengeIds) {
        await prisma.matchChallenge.deleteMany({
          where: { id: chId },
        });
      }
      if (challengerTeamId) {
        await prisma.teamReliability.deleteMany({
          where: { teamId: challengerTeamId },
        });
      }
      if (opponentTeamId) {
        await prisma.teamReliability.deleteMany({
          where: { teamId: opponentTeamId },
        });
      }
    } catch {
      // best effort cleanup
    }
  });

  async function createFixtureWithOutcomeReport(opts: {
    challengerType?: "COMPLETED" | "LATE_CANCELLATION" | "NO_SHOW" | "EXCLUDED_OWNER_CANCELLATION";
    opponentType?: "COMPLETED" | "LATE_CANCELLATION" | "NO_SHOW" | "EXCLUDED_OWNER_CANCELLATION";
    responseDeadlineOffsetHours?: number;
  } = {}) {
    testSlotCounter += 1;
    const bStart = new Date(slotStart.getTime() + testSlotCounter * 86400000);
    const bEnd = new Date(slotEnd.getTime() + testSlotCounter * 86400000);

    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerTeamId,
        opponentTeamId,
        challengerAvailabilityId: challengerAvailId,
        opponentAvailabilityId: opponentAvailId,
        organizerUserId: challengerCaptainId,
        format: "FIVE_A_SIDE",
        originLat: 35.69,
        originLng: -0.63,
        radiusKm: 10,
        status: "ACCEPTED",
        startAt: bStart,
        endAt: bEnd,
        responseDeadline: new Date(baseTime.getTime() + 2 * 3600 * 1000),
        bookingDeadline: new Date(baseTime.getTime() + 4 * 3600 * 1000),
      },
    });
    createdChallengeIds.push(challenge.id);

    const booking = await prisma.booking.create({
      data: {
        pitchId,
        challengeId: challenge.id,
        organizerUserId: challengerCaptainId,
        challengerTeamId,
        opponentTeamId,
        startAt: bStart,
        endAt: bEnd,
        priceAmountMinor: 300000,
        currency: "DZD",
        status: "CONFIRMED",
        paymentStatus: "UNPAID",
        ownerResponseDeadline: new Date(baseTime.getTime() + 2 * 3600 * 1000),
        confirmedAt: baseTime,
      },
    });
    createdBookingIds.push(booking.id);

    // Schedule Match with participants (preserving captain snapshots)
    await matchesService.scheduleFromConfirmedBooking({
      bookingId: booking.id,
      homeTeamId: challengerTeamId,
      awayTeamId: opponentTeamId,
      homeCaptainId: challengerCaptainId,
      awayCaptainId: opponentCaptainId,
      pitchOwnerId,
      startAt: bStart,
      endAt: bEnd,
      format: "FIVE_A_SIDE",
    });

    // Pitch owner reports outcome (e.g. 1 hour after match end)
    const reportTime = new Date(bEnd.getTime() + 3600 * 1000);
    const report = await bookingsService.reportBookingOutcome(
      pitchOwnerId,
      booking.id,
      {
        notes: "Match completed smoothly",
        outcomes: [
          { teamId: challengerTeamId, type: opts.challengerType ?? "COMPLETED" },
          { teamId: opponentTeamId, type: opts.opponentType ?? "COMPLETED" },
        ],
      },
      reportTime,
    );
    createdReportIds.push(report.id);

    const outcomes = report.teamOutcomes ?? [];
    const challengerOutcome = outcomes.find((o) => o.teamId === challengerTeamId);
    const opponentOutcome = outcomes.find((o) => o.teamId === opponentTeamId);
    if (!challengerOutcome || !opponentOutcome) {
      throw new Error("Missing expected fixture outcomes");
    }

    if (opts.responseDeadlineOffsetHours !== undefined) {
      const adjustedDeadline = new Date(
        reportTime.getTime() + opts.responseDeadlineOffsetHours * 3600 * 1000,
      );
      await prisma.bookingTeamOutcome.updateMany({
        where: { reportId: report.id },
        data: { responseDeadline: adjustedDeadline },
      });
      challengerOutcome.responseDeadline = adjustedDeadline.toISOString();
      opponentOutcome.responseDeadline = adjustedDeadline.toISOString();
    }

    return {
      booking,
      report,
      challengerOutcome,
      opponentOutcome,
      reportTime,
      bStart,
      bEnd,
    };
  }

  it("1. allows designated captain to accept outcome, sets finalizedAt, and recomputes TeamReliability", async () => {
    const { challengerOutcome, opponentOutcome, reportTime } =
      await createFixtureWithOutcomeReport({
        challengerType: "COMPLETED",
        opponentType: "NO_SHOW",
      });

    const acceptTime = new Date(reportTime.getTime() + 2 * 3600 * 1000);
    const accepted = await bookingsService.acceptTeamOutcome(
      challengerCaptainId,
      challengerOutcome.id,
      acceptTime,
    );

    expect(accepted.id).toBe(challengerOutcome.id);
    expect(accepted.state).toBe("ACCEPTED");
    expect(accepted.finalizedAt).toBe(acceptTime.toISOString());

    // Verify TeamReliability for challenger
    const rel = await prisma.teamReliability.findUnique({
      where: { teamId: challengerTeamId },
    });
    expect(rel).not.toBeNull();
    expect(rel!.completed).toBeGreaterThanOrEqual(1);
    expect(rel!.resolvedCount).toBeGreaterThanOrEqual(1);

    // Opponent outcome must remain PENDING_RESPONSE (independent finalization)
    const oppOutcomeDb = await prisma.bookingTeamOutcome.findUnique({
      where: { id: opponentOutcome.id },
    });
    expect(oppOutcomeDb?.state).toBe("PENDING_RESPONSE");
    expect(oppOutcomeDb?.finalizedAt).toBeNull();
  });

  it("2. allows designated captain to dispute outcome, creates immutable dispute record, and does NOT change reliability", async () => {
    const { opponentOutcome, reportTime } =
      await createFixtureWithOutcomeReport({
        challengerType: "COMPLETED",
        opponentType: "NO_SHOW",
      });

    const disputeTime = new Date(reportTime.getTime() + 3 * 3600 * 1000);
    const disputed = await bookingsService.disputeTeamOutcome(
      opponentCaptainId,
      opponentOutcome.id,
      "We were at the pitch on time, owner misidentified our team",
      disputeTime,
    );

    expect(disputed.state).toBe("DISPUTED");
    expect(disputed.finalizedAt).toBeNull();
    expect(disputed.dispute).toBeDefined();
    expect(disputed.dispute?.reason).toBe(
      "We were at the pitch on time, owner misidentified our team",
    );
    expect(disputed.dispute?.status).toBe("OPEN");
    expect(disputed.dispute?.captainId).toBe(opponentCaptainId);

    // Verify dispute row exists in DB
    const disputeRow = await prisma.bookingOutcomeDispute.findUnique({
      where: { teamOutcomeId: opponentOutcome.id },
    });
    expect(disputeRow).not.toBeNull();
    expect(disputeRow?.reason).toBe("We were at the pitch on time, owner misidentified our team");

    // Reliability for opponent must NOT exist or must not count the disputed row
    const oppRel = await prisma.teamReliability.findUnique({
      where: { teamId: opponentTeamId },
    });
    // Since this is opponent's only outcome and it is DISPUTED, no completed/resolved count should be added
    if (oppRel) {
      expect(oppRel.noShows).toBe(0);
      expect(oppRel.resolvedCount).toBe(0);
    }
  });

  it("3. respects designated match captain snapshot after team captaincy transfer", async () => {
    const { challengerOutcome, reportTime } =
      await createFixtureWithOutcomeReport({ challengerType: "COMPLETED" });

    // Mutate Challenger Team: transfer captaincy to newCaptainCandidateId in TeamMembership
    await prisma.$transaction([
      prisma.teamMembership.updateMany({
        where: { teamId: challengerTeamId, role: "CAPTAIN" },
        data: { role: "MEMBER" },
      }),
      prisma.teamMembership.updateMany({
        where: { teamId: challengerTeamId, userId: newCaptainCandidateId },
        data: { role: "CAPTAIN" },
      }),
    ]);

    // 1. New team captain attempts to accept -> 403 Forbidden because they were not designated match captain!
    await expect(
      bookingsService.acceptTeamOutcome(
        newCaptainCandidateId,
        challengerOutcome.id,
        new Date(reportTime.getTime() + 3600 * 1000),
      ),
    ).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });

    // 2. Original designated match captain (challengerCaptainId) accepts -> Succeeds!
    const accepted = await bookingsService.acceptTeamOutcome(
      challengerCaptainId,
      challengerOutcome.id,
      new Date(reportTime.getTime() + 3600 * 1000),
    );
    expect(accepted.state).toBe("ACCEPTED");

    // Restore captaincy in membership
    await prisma.$transaction([
      prisma.teamMembership.updateMany({
        where: { teamId: challengerTeamId, userId: newCaptainCandidateId },
        data: { role: "MEMBER" },
      }),
      prisma.teamMembership.updateMany({
        where: { teamId: challengerTeamId, userId: challengerCaptainId },
        data: { role: "CAPTAIN" },
      }),
    ]);
  });

  it("4. rejects captain acceptance and dispute after deadline has expired (409 STATE_CONFLICT)", async () => {
    const { challengerOutcome, opponentOutcome, reportTime } =
      await createFixtureWithOutcomeReport({
        responseDeadlineOffsetHours: 24, // 24 hours window
      });

    // Time is 24 hours + 1 minute after report
    const expiredTime = new Date(reportTime.getTime() + 24 * 3600 * 1000 + 60 * 1000);

    // Accept after deadline -> 409
    await expect(
      bookingsService.acceptTeamOutcome(
        challengerCaptainId,
        challengerOutcome.id,
        expiredTime,
      ),
    ).rejects.toMatchObject({
      status: 409,
      code: "STATE_CONFLICT",
    });

    // Dispute after deadline -> 409
    await expect(
      bookingsService.disputeTeamOutcome(
        opponentCaptainId,
        opponentOutcome.id,
        "Disputing too late",
        expiredTime,
      ),
    ).rejects.toMatchObject({
      status: 409,
      code: "STATE_CONFLICT",
    });
  });

  it("5. supports idempotent duplicate commands and rejects conflicting/opposite transitions with 409", async () => {
    const { challengerOutcome, reportTime } =
      await createFixtureWithOutcomeReport({ challengerType: "COMPLETED" });

    const time1 = new Date(reportTime.getTime() + 3600 * 1000);

    // 1. Accept outcome
    const accepted = await bookingsService.acceptTeamOutcome(
      challengerCaptainId,
      challengerOutcome.id,
      time1,
    );
    expect(accepted.state).toBe("ACCEPTED");

    // 2. Duplicate accept returns existing outcome (idempotency)
    const retryAccepted = await bookingsService.acceptTeamOutcome(
      challengerCaptainId,
      challengerOutcome.id,
      time1,
    );
    expect(retryAccepted.state).toBe("ACCEPTED");
    expect(retryAccepted.id).toBe(accepted.id);

    // 3. Attempting to dispute after acceptance -> 409 STATE_CONFLICT
    await expect(
      bookingsService.disputeTeamOutcome(
        challengerCaptainId,
        challengerOutcome.id,
        "Changed mind",
        time1,
      ),
    ).rejects.toMatchObject({
      status: 409,
      code: "STATE_CONFLICT",
    });

    // Fresh outcome for dispute testing
    const { opponentOutcome: disputeTestOutcome, reportTime: disputeReportTime } =
      await createFixtureWithOutcomeReport({ opponentType: "NO_SHOW" });

    const dispTime = new Date(disputeReportTime.getTime() + 3600 * 1000);

    // 4. Dispute outcome
    const disputed = await bookingsService.disputeTeamOutcome(
      opponentCaptainId,
      disputeTestOutcome.id,
      "First valid dispute reason",
      dispTime,
    );
    expect(disputed.state).toBe("DISPUTED");

    // 5. Duplicate dispute with same reason returns existing outcome (idempotent)
    const retryDisputed = await bookingsService.disputeTeamOutcome(
      opponentCaptainId,
      disputeTestOutcome.id,
      "First valid dispute reason",
      dispTime,
    );
    expect(retryDisputed.state).toBe("DISPUTED");
    expect(retryDisputed.dispute?.reason).toBe("First valid dispute reason");

    // 6. Dispute retry with changed reason -> 409 STATE_CONFLICT
    await expect(
      bookingsService.disputeTeamOutcome(
        opponentCaptainId,
        disputeTestOutcome.id,
        "A different dispute reason",
        dispTime,
      ),
    ).rejects.toMatchObject({
      status: 409,
      code: "STATE_CONFLICT",
    });

    // 7. Attempting to accept after dispute -> 409 STATE_CONFLICT
    await expect(
      bookingsService.acceptTeamOutcome(
        opponentCaptainId,
        disputeTestOutcome.id,
        dispTime,
      ),
    ).rejects.toMatchObject({
      status: 409,
      code: "STATE_CONFLICT",
    });
  });

  it("6. finalizeDueTeamOutcomes automatically finalizes due outcomes and recomputes TeamReliability", async () => {
    // Create fixture with responseDeadline already passed (offset -1 hour from reportTime)
    const { challengerOutcome, opponentOutcome, reportTime } =
      await createFixtureWithOutcomeReport({
        challengerType: "COMPLETED",
        opponentType: "COMPLETED",
        responseDeadlineOffsetHours: -1, // deadline is 1 hour before reportTime
      });

    const runTime = new Date(reportTime.getTime() + 3600 * 1000);
    const result = await bookingsService.finalizeDueTeamOutcomes(runTime);

    expect(result.finalizedCount).toBeGreaterThanOrEqual(2);

    // Verify both outcomes are now ACCEPTED and finalizedAt is populated
    const [cDb, oDb] = await Promise.all([
      prisma.bookingTeamOutcome.findUnique({ where: { id: challengerOutcome.id } }),
      prisma.bookingTeamOutcome.findUnique({ where: { id: opponentOutcome.id } }),
    ]);
    expect(cDb?.state).toBe("ACCEPTED");
    expect(cDb?.finalizedAt).not.toBeNull();
    expect(oDb?.state).toBe("ACCEPTED");
    expect(oDb?.finalizedAt).not.toBeNull();

    // Verify reliability was recomputed for both teams
    const [cRel, oRel] = await Promise.all([
      prisma.teamReliability.findUnique({ where: { teamId: challengerTeamId } }),
      prisma.teamReliability.findUnique({ where: { teamId: opponentTeamId } }),
    ]);
    expect(cRel).not.toBeNull();
    expect(oRel).not.toBeNull();
  });

  it("7. independently finalizes outcomes when one team disputes and the other team auto-finalizes", async () => {
    const { challengerOutcome, opponentOutcome, reportTime } =
      await createFixtureWithOutcomeReport({
        challengerType: "COMPLETED",
        opponentType: "NO_SHOW",
        responseDeadlineOffsetHours: 2, // 2 hours deadline
      });

    // 1. Opponent captain disputes within deadline
    const disputeTime = new Date(reportTime.getTime() + 3600 * 1000);
    await bookingsService.disputeTeamOutcome(
      opponentCaptainId,
      opponentOutcome.id,
      "Pitch lights went off after 10 minutes",
      disputeTime,
    );

    // 2. Challenger captain does not respond. Time passes beyond deadline (3 hours)
    const autoFinalizeTime = new Date(reportTime.getTime() + 3 * 3600 * 1000);
    await bookingsService.finalizeDueTeamOutcomes(autoFinalizeTime);

    // Verify challenger outcome was auto-finalized
    const cDb = await prisma.bookingTeamOutcome.findUnique({
      where: { id: challengerOutcome.id },
    });
    expect(cDb?.state).toBe("ACCEPTED");
    expect(cDb?.finalizedAt).not.toBeNull();

    // Verify opponent outcome remains DISPUTED and was NOT finalized
    const oDb = await prisma.bookingTeamOutcome.findUnique({
      where: { id: opponentOutcome.id },
    });
    expect(oDb?.state).toBe("DISPUTED");
    expect(oDb?.finalizedAt).toBeNull();
  });
});
