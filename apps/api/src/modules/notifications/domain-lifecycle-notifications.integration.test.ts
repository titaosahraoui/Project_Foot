/**
 * Integration Test Suite for Domain Lifecycle Notifications (M13-T04)
 *
 * Verifies:
 * 1. Rollback emits nothing: uncommitted domain transactions rollback the outbox row and emit 0 notifications.
 * 2. Retries create one notification: duplicate/retry processing is strictly idempotent.
 * 3. Role-based notification delivery: each role receives only its required action.
 * 4. Failure and bounded exponential backoff: failure increments attempt count and delays next retry.
 */

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CreateBookingInput } from "@footconnect/shared";
import { prisma } from "../../lib/prisma";
import { withTransaction } from "../../lib/transaction";
import * as bookingsService from "../bookings/bookings.service";
import * as notificationsService from "./notifications.service";
import { drainOutbox } from "../../test/integration-helpers";

describe("Domain Lifecycle Notifications & Transactional Outbox (integration - M13-T04)", { timeout: 60000 }, () => {
  const runId = randomUUID().slice(0, 8);
  const now = new Date();

  let captainAId: string;
  let captainBId: string;
  let pitchOwnerId: string;
  let teamAId: string;
  let teamBId: string;
  let pitchId: string;
  let gameOptionId: string;
  let challengeId: string;

  const createdUserIds: string[] = [];
  const createdTeamIds: string[] = [];
  const createdOutboxKeys: string[] = [];
  const createdBookingIds: string[] = [];
  const createdChallengeIds: string[] = [];
  const createdAvailabilityIds: string[] = [];

  const baseNow = new Date("2026-10-22T10:00:00.000Z");
  const matchWindowStart = new Date("2026-10-22T17:00:00.000Z");
  const matchWindowEnd = new Date("2026-10-22T21:00:00.000Z");
  const slotStart = new Date("2026-10-22T18:00:00.000Z");

  beforeAll(async () => {
    // Flush stale outbox records from prior test files
    await prisma.notificationOutbox.deleteMany({
      where: { processedAt: null },
    });

    // 1. Users
    const [userA, userB, owner] = await Promise.all([
      prisma.user.create({
        data: {
          email: `capt-a-${runId}@example.test`,
          passwordHash: "hash-placeholder",
          displayName: `Captain Alpha ${runId}`,
          roles: ["PLAYER"],
        },
      }),
      prisma.user.create({
        data: {
          email: `capt-b-${runId}@example.test`,
          passwordHash: "hash-placeholder",
          displayName: `Captain Beta ${runId}`,
          roles: ["PLAYER"],
        },
      }),
      prisma.user.create({
        data: {
          email: `owner-${runId}@example.test`,
          passwordHash: "hash-placeholder",
          displayName: `Pitch Owner ${runId}`,
          roles: ["PITCH_OWNER"],
        },
      }),
    ]);

    captainAId = userA.id;
    captainBId = userB.id;
    pitchOwnerId = owner.id;
    createdUserIds.push(captainAId, captainBId, pitchOwnerId);

    // 2. Teams
    const [teamA, teamB] = await Promise.all([
      prisma.team.create({
        data: {
          name: `Team Alpha ${runId}`,
          members: {
            create: [{ userId: captainAId, role: "CAPTAIN", status: "ACTIVE" }],
          },
        },
      }),
      prisma.team.create({
        data: {
          name: `Team Beta ${runId}`,
          members: {
            create: [{ userId: captainBId, role: "CAPTAIN", status: "ACTIVE" }],
          },
        },
      }),
    ]);

    teamAId = teamA.id;
    teamBId = teamB.id;
    createdTeamIds.push(teamAId, teamBId);

    // 3. Pitch
    const pitch = await prisma.pitch.create({
      data: {
        ownerId: pitchOwnerId,
        name: `Santiago Bernabéu Algiers ${runId}`,
        address: "Algiers",
        city: "Algiers",
        lat: 36.75,
        lng: 3.05,
        surface: "ARTIFICIAL_TURF",
        currency: "DZD",
      },
    });
    pitchId = pitch.id;

    const gameOption = await prisma.gameOption.create({
      data: {
        pitchId,
        format: "FIVE_A_SIDE",
        durationMinutes: 90,
        priceAmountMinor: 400000,
        currency: "DZD",
      },
    });
    gameOptionId = gameOption.id;

    await prisma.pitchAvailabilityRule.create({
      data: {
        pitchId,
        dayOfWeek: 4, // Thursday
        startMinute: 600,
        endMinute: 1380,
      },
    });

    const [cAvail, oAvail] = await Promise.all([
      prisma.teamAvailability.create({
        data: {
          teamId: teamAId,
          createdById: captainAId,
          format: "FIVE_A_SIDE",
          startAt: matchWindowStart,
          endAt: matchWindowEnd,
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 15,
          status: "MATCHED",
          expiresAt: matchWindowEnd,
        },
      }),
      prisma.teamAvailability.create({
        data: {
          teamId: teamBId,
          createdById: captainBId,
          format: "FIVE_A_SIDE",
          startAt: matchWindowStart,
          endAt: matchWindowEnd,
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 15,
          status: "MATCHED",
          expiresAt: matchWindowEnd,
        },
      }),
    ]);
    createdAvailabilityIds.push(cAvail.id, oAvail.id);

    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerAvailabilityId: cAvail.id,
        opponentAvailabilityId: oAvail.id,
        challengerTeamId: teamAId,
        opponentTeamId: teamBId,
        organizerUserId: captainAId,
        format: "FIVE_A_SIDE",
        startAt: matchWindowStart,
        endAt: matchWindowEnd,
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        responseDeadline: new Date(baseNow.getTime() + 6 * 3600 * 1000),
        bookingDeadline: new Date(baseNow.getTime() + 18 * 3600 * 1000),
        status: "ACCEPTED",
      },
    });
    challengeId = challenge.id;
    createdChallengeIds.push(challenge.id);
  });

  afterAll(async () => {
    try {
      if (createdOutboxKeys.length > 0) {
        await prisma.notificationOutbox.deleteMany({
          where: { eventKey: { in: createdOutboxKeys } },
        });
      }
      if (createdUserIds.length > 0) {
        await prisma.notification.deleteMany({
          where: { recipientUserId: { in: createdUserIds } },
        });
      }
      if (createdBookingIds.length > 0) {
        await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } });
      }
      if (createdChallengeIds.length > 0) {
        await prisma.matchChallenge.deleteMany({ where: { id: { in: createdChallengeIds } } });
      }
      if (createdAvailabilityIds.length > 0) {
        await prisma.teamAvailability.deleteMany({ where: { id: { in: createdAvailabilityIds } } });
      }
      if (pitchId) {
        await prisma.pitchAvailabilityRule.deleteMany({ where: { pitchId } });
        await prisma.gameOption.deleteMany({ where: { pitchId } });
        await prisma.pitch.deleteMany({ where: { id: pitchId } });
      }
      if (createdTeamIds.length > 0) {
        await prisma.teamMembership.deleteMany({ where: { teamId: { in: createdTeamIds } } });
        await prisma.team.deleteMany({ where: { id: { in: createdTeamIds } } });
      }
      if (createdUserIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
    } catch {
      // Best-effort cleanup
    }
  });

  // ---------------------------------------------------------------------------
  // 1. Rollback Emits Nothing
  // ---------------------------------------------------------------------------

  describe("1. Rollback Emits Nothing", () => {
    it("rolls back the outbox record on transaction abort and emits zero notifications", async () => {
      const rollbackKey = `challenge:received:rollback-${runId}`;
      createdOutboxKeys.push(rollbackKey);

      let caught = false;
      try {
        await withTransaction(async (tx) => {
          await notificationsService.recordOutboxEvent(
            rollbackKey,
            "challenge.received",
            {
              challengeId: randomUUID(),
              challengerTeamId: teamAId,
              challengerTeamName: "Team Alpha",
              opponentTeamId: teamBId,
              opponentCaptainId: captainBId,
              organizerUserId: captainAId,
            },
            tx,
          );

          // Force rollback
          throw new Error("Simulated domain transaction failure!");
        });
      } catch (err: any) {
        if (err.message === "Simulated domain transaction failure!") {
          caught = true;
        }
      }

      expect(caught).toBe(true);

      // Verify no outbox row exists in DB
      const outboxRow = await prisma.notificationOutbox.findUnique({
        where: { eventKey: rollbackKey },
      });
      expect(outboxRow).toBeNull();

      // Process any outstanding outbox rows
      await drainOutbox();

      // Verify zero notifications were emitted for captain B
      const notifications = await notificationsService.listNotifications(captainBId);
      const matching = notifications.items.filter((n) => n.eventKey.includes(rollbackKey));
      expect(matching).toHaveLength(0);
    });
  });

  // ---------------------------------------------------------------------------
  // 2. Retries Create One Notification (Idempotency)
  // ---------------------------------------------------------------------------

  describe("2. Retries Create One Notification", () => {
    it("creates exactly one notification per recipient across multiple outbox processing attempts", async () => {
      const retryKey = `challenge:received:retry-${runId}`;
      const challengeId = randomUUID();
      createdOutboxKeys.push(retryKey);

      await withTransaction(async (tx) => {
        await notificationsService.recordOutboxEvent(
          retryKey,
          "challenge.received",
          {
            challengeId,
            challengerTeamId: teamAId,
            challengerTeamName: "Team Alpha",
            opponentTeamId: teamBId,
            opponentCaptainId: captainBId,
            organizerUserId: captainAId,
          },
          tx,
        );
      });

      // 1. First execution processes outbox row
      const firstRun = await notificationsService.processOutbox(10_000, new Date()); // the whole backlog, not just the oldest 50
      expect(firstRun.processedCount).toBeGreaterThanOrEqual(1);

      // Verify notification created
      const notifs1 = await notificationsService.listNotifications(captainBId);
      const matching1 = notifs1.items.filter((n) => n.eventKey.startsWith(retryKey));
      expect(matching1).toHaveLength(1);
      expect(matching1[0]!.type).toBe("CHALLENGE_RECEIVED");
      expect(matching1[0]!.resourceId).toBe(challengeId);

      // 2. Simulate worker retry or re-execution by resetting processedAt
      await prisma.notificationOutbox.update({
        where: { eventKey: retryKey },
        data: { processedAt: null, nextAttemptAt: now },
      });

      // 3. Second execution re-processes the row
      const secondRun = await notificationsService.processOutbox(10_000, new Date()); // the whole backlog, not just the oldest 50
      expect(secondRun.processedCount).toBeGreaterThanOrEqual(1);

      // Verify STILL exactly 1 notification exists in DB (idempotent upsert)
      const notifs2 = await notificationsService.listNotifications(captainBId);
      const matching2 = notifs2.items.filter((n) => n.eventKey.startsWith(retryKey));
      expect(matching2).toHaveLength(1);
      expect(matching2[0]!.id).toBe(matching1[0]!.id);
    });
  });

  // ---------------------------------------------------------------------------
  // 3. Role-Based Notification Delivery
  // ---------------------------------------------------------------------------

  describe("3. Role-Based Notification Delivery", () => {
    it("delivers challenge received only to the opponent captain, not challenger", async () => {
      const key = `challenge:received:role-${runId}`;
      const challengeId = randomUUID();
      createdOutboxKeys.push(key);

      await notificationsService.recordOutboxEvent(
        key,
        "challenge.received",
        {
          challengeId,
          challengerTeamId: teamAId,
          challengerTeamName: "Team Alpha",
          opponentTeamId: teamBId,
          opponentCaptainId: captainBId,
          organizerUserId: captainAId,
        },
      );

      await drainOutbox();

      // Opponent captain receives notification
      const bNotifs = await notificationsService.listNotifications(captainBId);
      expect(bNotifs.items.some((n) => n.eventKey === `${key}:${captainBId}`)).toBe(true);

      // Challenger organizer does NOT receive CHALLENGE_RECEIVED
      const aNotifs = await notificationsService.listNotifications(captainAId);
      expect(aNotifs.items.some((n) => n.eventKey === `${key}:${captainAId}`)).toBe(false);
    });

    it("delivers booking requested only to the pitch owner", async () => {
      const key = `booking:requested:role-${runId}`;
      const bookingId = randomUUID();
      createdOutboxKeys.push(key);

      await notificationsService.recordOutboxEvent(
        key,
        "booking.requested",
        {
          bookingId,
          pitchId,
          pitchName: "Santiago Bernabéu Algiers",
          pitchOwnerId,
          challengerCaptainId: captainAId,
          opponentCaptainId: captainBId,
        },
      );

      await drainOutbox();

      // Pitch owner receives notification
      const ownerNotifs = await notificationsService.listNotifications(pitchOwnerId);
      expect(ownerNotifs.items.some((n) => n.eventKey === `${key}:${pitchOwnerId}`)).toBe(true);

      // Neither captain receives BOOKING_REQUESTED
      const aNotifs = await notificationsService.listNotifications(captainAId);
      const bNotifs = await notificationsService.listNotifications(captainBId);
      expect(aNotifs.items.some((n) => n.eventKey.startsWith(key))).toBe(false);
      expect(bNotifs.items.some((n) => n.eventKey.startsWith(key))).toBe(false);
    });

    it("after a Booking is requested, one outbox pass delivers exactly one notification per recipient, and a second pass adds none", async () => {
      const input: CreateBookingInput = {
        challengeId,
        pitchId,
        gameOptionId,
        startAt: slotStart.toISOString(),
      };
      const key = `key-booking-notif-pass-${runId}`;

      const booking = await bookingsService.createBooking(captainAId, input, key, baseNow);
      createdBookingIds.push(booking.id);
      createdOutboxKeys.push(`booking:requested:${booking.id}`);

      // Pass 1: processes outbox event and delivers exactly 1 notification to pitch owner
      const firstPass = await notificationsService.processOutbox(10_000, new Date());
      expect(firstPass.processedCount).toBeGreaterThanOrEqual(1);

      const ownerNotifs1 = await notificationsService.listNotifications(pitchOwnerId);
      const matching1 = ownerNotifs1.items.filter(
        (n) => n.eventKey === `booking:requested:${booking.id}:${pitchOwnerId}`,
      );
      expect(matching1).toHaveLength(1);
      expect(matching1[0]!.type).toBe("BOOKING_REQUESTED");
      expect(matching1[0]!.resourceId).toBe(booking.id);

      // Neither captain receives BOOKING_REQUESTED
      const aNotifs = await notificationsService.listNotifications(captainAId);
      const bNotifs = await notificationsService.listNotifications(captainBId);
      expect(aNotifs.items.some((n) => n.eventKey.includes(booking.id))).toBe(false);
      expect(bNotifs.items.some((n) => n.eventKey.includes(booking.id))).toBe(false);

      // Pass 2: no pending outbox records, adds none
      const secondPass = await notificationsService.processOutbox(10_000, new Date());
      expect(secondPass.processedCount).toBe(0);

      const ownerNotifs2 = await notificationsService.listNotifications(pitchOwnerId);
      const matching2 = ownerNotifs2.items.filter(
        (n) => n.eventKey === `booking:requested:${booking.id}:${pitchOwnerId}`,
      );
      expect(matching2).toHaveLength(1);
      expect(matching2[0]!.id).toBe(matching1[0]!.id);
    });

    it("delivers booking confirmed to both challenger and opponent captains", async () => {
      const key = `booking:confirmed:role-${runId}`;
      const bookingId = randomUUID();
      createdOutboxKeys.push(key);

      await notificationsService.recordOutboxEvent(
        key,
        "booking.confirmed",
        {
          bookingId,
          pitchId,
          pitchName: "Santiago Bernabéu Algiers",
          challengerCaptainId: captainAId,
          opponentCaptainId: captainBId,
        },
      );

      await drainOutbox();

      const aNotifs = await notificationsService.listNotifications(captainAId);
      const bNotifs = await notificationsService.listNotifications(captainBId);

      expect(aNotifs.items.some((n) => n.eventKey === `${key}:${captainAId}`)).toBe(true);
      expect(bNotifs.items.some((n) => n.eventKey === `${key}:${captainBId}`)).toBe(true);
    });

    it("delivers score submitted only to the opposing captain", async () => {
      const key = `score:submitted:role-${runId}`;
      const matchId = randomUUID();
      createdOutboxKeys.push(key);

      // Home captain submitted score
      await notificationsService.recordOutboxEvent(
        key,
        "score.submitted",
        {
          matchId,
          submitterRole: "HOME",
          homeCaptainId: captainAId,
          awayCaptainId: captainBId,
          homeScore: 3,
          awayScore: 1,
        },
      );

      await drainOutbox();

      // Away captain receives notification
      const bNotifs = await notificationsService.listNotifications(captainBId);
      expect(bNotifs.items.some((n) => n.eventKey === `${key}:${captainBId}`)).toBe(true);

      // Submitter (home captain) does NOT receive notification
      const aNotifs = await notificationsService.listNotifications(captainAId);
      expect(aNotifs.items.some((n) => n.eventKey === `${key}:${captainAId}`)).toBe(false);
    });

    // An event recorded before the score was taken out of it can still be waiting to be sent.
    it.each([
      { submitterRole: "HOME", told: ["B"], body: "Your opponent submitted a score." },
      { submitterRole: "AWAY", told: ["A"], body: "Your opponent submitted a score." },
      { submitterRole: "OWNER", told: ["A", "B"], body: "The Pitch Owner submitted a score." },
    ])("never says the score that $submitterRole submitted", async ({ submitterRole, told, body }) => {
      const key = `score:submitted:hidden-${submitterRole}-${runId}`;
      createdOutboxKeys.push(key);

      await notificationsService.recordOutboxEvent(key, "score.submitted", {
        matchId: randomUUID(),
        submitterRole,
        homeCaptainId: captainAId,
        awayCaptainId: captainBId,
        homeScore: 3,
        awayScore: 1,
      });
      await drainOutbox();

      const sent = await prisma.notification.findMany({ where: { eventKey: { startsWith: key } } });
      const recipients = told.map((captain) => (captain === "A" ? captainAId : captainBId));
      expect(sent.map((n) => n.recipientUserId).sort()).toEqual(recipients.sort());
      for (const notification of sent) expect(notification.body).toBe(body);
    });

    it("tells the other Captain their deadline while they still have a score to submit", async () => {
      const matchId = randomUUID();
      const payload = {
        matchId,
        submitterRole: "HOME",
        homeCaptainId: captainAId,
        awayCaptainId: captainBId,
        submitBy: "2027-03-07T20:30:00.000Z",
      };
      const bodies = async (now: string) =>
        (await notificationsService.resolveEventNotifications("score.submitted", payload, "key", new Date(now))).map(
          (n) => [n.recipientUserId, n.body],
        );

      const withDeadline = "Your opponent submitted a score. Submit yours by Sunday 21:30.";
      expect(await bodies("2027-03-07T20:29:00.000Z")).toEqual([[captainBId, withDeadline]]);
      expect(await bodies("2027-03-07T20:30:00.000Z")).toEqual([[captainBId, "Your opponent submitted a score."]]);

      // Both Captains submitted before either message was sent.
      const theirs = `score:submitted:${matchId}:AWAY_CAPTAIN`;
      createdOutboxKeys.push(theirs);
      await notificationsService.recordOutboxEvent(theirs, "score.submitted", { ...payload, submitterRole: "AWAY" });
      expect(await bodies("2027-03-07T20:29:00.000Z")).toEqual([[captainBId, "Your opponent submitted a score."]]);
    });

    it("delivers Elo applied notifications with individual rating movements to both captains", async () => {
      const key = `elo:applied:role-${runId}`;
      const matchId = randomUUID();
      createdOutboxKeys.push(key);

      await notificationsService.recordOutboxEvent(
        key,
        "elo.applied",
        {
          matchId,
          homeCaptainId: captainAId,
          awayCaptainId: captainBId,
          homeRatingChange: 18,
          awayRatingChange: -18,
        },
      );

      await drainOutbox();

      const aNotifs = await notificationsService.listNotifications(captainAId);
      const bNotifs = await notificationsService.listNotifications(captainBId);

      const aMatch = aNotifs.items.find((n) => n.eventKey === `${key}:${captainAId}`);
      const bMatch = bNotifs.items.find((n) => n.eventKey === `${key}:${captainBId}`);

      expect(aMatch).toBeDefined();
      expect(aMatch?.type).toBe("ELO_APPLIED");
      expect(aMatch?.body).toContain("+18");

      expect(bMatch).toBeDefined();
      expect(bMatch?.type).toBe("ELO_APPLIED");
      expect(bMatch?.body).toContain("-18");
    });

    it("delivers outcome reported to captains and outcome resolved to both pitch owner and captain", async () => {
      const reportKey = `outcome:reported:role-${runId}`;
      const resolveKey = `outcome:resolved:role-${runId}`;
      const outcomeId = randomUUID();
      createdOutboxKeys.push(reportKey, resolveKey);

      // Outcome reported
      await notificationsService.recordOutboxEvent(
        reportKey,
        "outcome.reported",
        {
          outcomeId,
          challengerCaptainId: captainAId,
          opponentCaptainId: captainBId,
        },
      );

      // Outcome resolved
      await notificationsService.recordOutboxEvent(
        resolveKey,
        "outcome.resolved",
        {
          outcomeId,
          pitchOwnerId,
          captainId: captainAId,
        },
      );

      await drainOutbox();

      const aNotifs = await notificationsService.listNotifications(captainAId);
      const bNotifs = await notificationsService.listNotifications(captainBId);
      const ownerNotifs = await notificationsService.listNotifications(pitchOwnerId);

      expect(aNotifs.items.some((n) => n.eventKey === `${reportKey}:${captainAId}`)).toBe(true);
      expect(bNotifs.items.some((n) => n.eventKey === `${reportKey}:${captainBId}`)).toBe(true);

      expect(ownerNotifs.items.some((n) => n.eventKey === `${resolveKey}:${pitchOwnerId}`)).toBe(true);
      expect(aNotifs.items.some((n) => n.eventKey === `${resolveKey}:${captainAId}`)).toBe(true);
      expect(bNotifs.items.some((n) => n.eventKey === `${resolveKey}:${captainBId}`)).toBe(false);
    });

    it("delivers majority pending to dissenting captain and result disputed to both captains", async () => {
      const majorityKey = `majority:pending:role-${runId}`;
      const disputeKey = `result:disputed:role-${runId}`;
      const matchId = randomUUID();
      createdOutboxKeys.push(majorityKey, disputeKey);

      // Majority pending with AWAY dissenting
      await notificationsService.recordOutboxEvent(
        majorityKey,
        "majority.pending",
        {
          matchId,
          dissentingRole: "AWAY",
          homeCaptainId: captainAId,
          awayCaptainId: captainBId,
        },
      );

      // Result disputed
      await notificationsService.recordOutboxEvent(
        disputeKey,
        "result.disputed",
        {
          matchId,
          homeCaptainId: captainAId,
          awayCaptainId: captainBId,
        },
      );

      await drainOutbox();

      const aNotifs = await notificationsService.listNotifications(captainAId);
      const bNotifs = await notificationsService.listNotifications(captainBId);

      // Dissenting captain B receives majority pending, home captain A does not
      expect(bNotifs.items.some((n) => n.eventKey === `${majorityKey}:${captainBId}`)).toBe(true);
      expect(aNotifs.items.some((n) => n.eventKey === `${majorityKey}:${captainAId}`)).toBe(false);

      // Both captains receive result disputed
      expect(aNotifs.items.some((n) => n.eventKey === `${disputeKey}:${captainAId}`)).toBe(true);
      expect(bNotifs.items.some((n) => n.eventKey === `${disputeKey}:${captainBId}`)).toBe(true);
    });

    it("delivers match reminder to both captains", async () => {
      const reminderKey = `match:reminder:role-${runId}`;
      const matchId = randomUUID();
      createdOutboxKeys.push(reminderKey);

      await notificationsService.recordOutboxEvent(
        reminderKey,
        "match.reminder",
        {
          matchId,
          homeCaptainId: captainAId,
          awayCaptainId: captainBId,
          pitchName: "Camp Nou Algiers",
        },
      );

      await drainOutbox();

      const aNotifs = await notificationsService.listNotifications(captainAId);
      const bNotifs = await notificationsService.listNotifications(captainBId);

      expect(aNotifs.items.some((n) => n.eventKey === `${reminderKey}:${captainAId}`)).toBe(true);
      expect(bNotifs.items.some((n) => n.eventKey === `${reminderKey}:${captainBId}`)).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // 4. Failure & Bounded Exponential Backoff
  // ---------------------------------------------------------------------------

  describe("4. Failure and Bounded Exponential Backoff", () => {
    it("increments attemptCount, records error, and delays nextAttemptAt on recipient delivery failure", async () => {
      const failKey = `custom:failure:test-${runId}`;
      createdOutboxKeys.push(failKey);

      // Create an outbox row with an unresolvable eventType that throws an error
      await notificationsService.recordOutboxEvent(
        failKey,
        "invalid.event.type",
        { invalid: true },
      );

      const run = await notificationsService.processOutbox(10_000, new Date()); // the whole backlog, not just the oldest 50
      expect(run.failedCount).toBeGreaterThanOrEqual(1);

      const row = await prisma.notificationOutbox.findUniqueOrThrow({
        where: { eventKey: failKey },
      });

      expect(row.processedAt).toBeNull();
      expect(row.attemptCount).toBe(1);
      expect(row.lastError).toContain("Unhandled event type");
      expect(row.nextAttemptAt.getTime()).toBeGreaterThan(now.getTime());
    });
  });
});
