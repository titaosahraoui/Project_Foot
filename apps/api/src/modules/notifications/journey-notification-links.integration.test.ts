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
import * as notificationsService from "./notifications.service";

const app = createApp();

describe("Competitive Journey Notification Links Integration (M13-T07)", { timeout: 60000 }, () => {
  const runId = randomUUID().slice(0, 8);
  const now = new Date();

  let captainAId: string;
  let captainAToken: string;
  let captainBId: string;
  let captainBToken: string;
  let pitchOwnerId: string;
  let pitchOwnerToken: string;
  let unrelatedUserId: string;
  let unrelatedUserToken: string;

  let teamAId: string;
  let teamBId: string;
  let unrelatedTeamId: string;
  let pitchId: string;
  let challengeId: string;
  let bookingId: string;
  let matchId: string;
  let outcomeId: string;
  let teamOutcomeBId: string;

  const createdUserIds: string[] = [];
  const createdTeamIds: string[] = [];
  const createdOutboxKeys: string[] = [];

  beforeAll(async () => {
    // 1. Create test users
    const [userA, userB, owner, unrelated] = await Promise.all([
      prisma.user.create({
        data: {
          email: uniqueEmail(`capt_a_${runId}`),
          passwordHash: "hash-pwd",
          displayName: `Captain Alpha ${runId}`,
          roles: ["PLAYER"],
        },
      }),
      prisma.user.create({
        data: {
          email: uniqueEmail(`capt_b_${runId}`),
          passwordHash: "hash-pwd",
          displayName: `Captain Beta ${runId}`,
          roles: ["PLAYER"],
        },
      }),
      prisma.user.create({
        data: {
          email: uniqueEmail(`owner_${runId}`),
          passwordHash: "hash-pwd",
          displayName: `Pitch Owner ${runId}`,
          roles: ["PITCH_OWNER"],
        },
      }),
      prisma.user.create({
        data: {
          email: uniqueEmail(`unrelated_${runId}`),
          passwordHash: "hash-pwd",
          displayName: `Unrelated Player ${runId}`,
          roles: ["PLAYER"],
        },
      }),
    ]);

    captainAId = userA.id;
    captainBId = userB.id;
    pitchOwnerId = owner.id;
    unrelatedUserId = unrelated.id;
    createdUserIds.push(captainAId, captainBId, pitchOwnerId, unrelatedUserId);

    captainAToken = signAccessToken({ userId: captainAId, roles: ["PLAYER"] });
    captainBToken = signAccessToken({ userId: captainBId, roles: ["PLAYER"] });
    pitchOwnerToken = signAccessToken({ userId: pitchOwnerId, roles: ["PITCH_OWNER"] });
    unrelatedUserToken = signAccessToken({ userId: unrelatedUserId, roles: ["PLAYER"] });

    // 2. Create teams and memberships
    const [teamA, teamB, teamU] = await Promise.all([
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
      prisma.team.create({
        data: {
          name: `Unrelated Squad ${runId}`,
          members: {
            create: [{ userId: unrelatedUserId, role: "CAPTAIN", status: "ACTIVE" }],
          },
        },
      }),
    ]);

    teamAId = teamA.id;
    teamBId = teamB.id;
    unrelatedTeamId = teamU.id;
    createdTeamIds.push(teamAId, teamBId, unrelatedTeamId);

    // 3. Create pitch
    const pitch = await prisma.pitch.create({
      data: {
        ownerId: pitchOwnerId,
        name: `Arena Algiers ${runId}`,
        address: "Hydra",
        city: "Algiers",
        lat: 36.75,
        lng: 3.05,
        surface: "ARTIFICIAL_TURF",
        size: "FIVE_A_SIDE",
        priceAmountMinor: 400000,
        currency: "DZD",
      },
    });
    pitchId = pitch.id;

    // 4. Create MatchChallenge
    const futureStart = new Date(now.getTime() + 24 * 3600 * 1000);
    const futureEnd = new Date(now.getTime() + 26 * 3600 * 1000);

    const [cAvail, oAvail] = await Promise.all([
      prisma.teamAvailability.create({
        data: {
          teamId: teamAId,
          createdById: captainAId,
          format: "FIVE_A_SIDE",
          startAt: futureStart,
          endAt: futureEnd,
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 10,
          status: "MATCHED",
          expiresAt: futureEnd,
        },
      }),
      prisma.teamAvailability.create({
        data: {
          teamId: teamBId,
          createdById: captainBId,
          format: "FIVE_A_SIDE",
          startAt: futureStart,
          endAt: futureEnd,
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 10,
          status: "MATCHED",
          expiresAt: futureEnd,
        },
      }),
    ]);

    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerTeamId: teamAId,
        opponentTeamId: teamBId,
        organizerUserId: captainAId,
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        format: "FIVE_A_SIDE",
        status: "ACCEPTED",
        startAt: futureStart,
        endAt: futureEnd,
        challengerAvailabilityId: cAvail.id,
        opponentAvailabilityId: oAvail.id,
        responseDeadline: new Date(now.getTime() + 6 * 3600 * 1000),
        bookingDeadline: new Date(now.getTime() + 12 * 3600 * 1000),
      },
    });
    challengeId = challenge.id;

    // 5. Create Booking
    const booking = await prisma.booking.create({
      data: {
        pitchId,
        challengeId,
        organizerUserId: captainAId,
        challengerTeamId: teamAId,
        opponentTeamId: teamBId,
        startAt: futureStart,
        endAt: futureEnd,
        priceAmountMinor: 400000,
        status: "CONFIRMED",
        ownerResponseDeadline: new Date(now.getTime() + 12 * 3600 * 1000),
      },
    });
    bookingId = booking.id;

    // 6. Create Match Fixture
    const match = await prisma.match.create({
      data: {
        bookingId,
        homeTeamId: teamAId,
        awayTeamId: teamBId,
        homeCaptainId: captainAId,
        awayCaptainId: captainBId,
        pitchOwnerId,
        format: "FIVE_A_SIDE",
        status: "SCHEDULED",
        startAt: futureStart,
        endAt: futureEnd,
      },
    });
    matchId = match.id;

    // 7. Create Outcome Report & Team Outcomes
    const outcomeReport = await prisma.bookingOutcomeReport.create({
      data: {
        bookingId,
        ownerId: pitchOwnerId,
        notes: "Match verified by owner",
      },
    });
    outcomeId = outcomeReport.id;

    const teamOutcomeB = await prisma.bookingTeamOutcome.create({
      data: {
        reportId: outcomeId,
        bookingId,
        teamId: teamBId,
        type: "COMPLETED",
        state: "PENDING_RESPONSE",
        responseDeadline: new Date(now.getTime() + 24 * 3600 * 1000),
      },
    });
    teamOutcomeBId = teamOutcomeB.id;
  });

  afterAll(async () => {
    // Cleanup created records
    await prisma.notification.deleteMany({
      where: { recipientUserId: { in: createdUserIds } },
    });
    if (createdOutboxKeys.length > 0) {
      await prisma.notificationOutbox.deleteMany({
        where: { eventKey: { in: createdOutboxKeys } },
      });
    }
    await prisma.bookingTeamOutcome.deleteMany({
      where: { reportId: outcomeId },
    });
    await prisma.bookingOutcomeReport.deleteMany({
      where: { id: outcomeId },
    });
    await prisma.match.deleteMany({
      where: { id: matchId },
    });
    await prisma.booking.deleteMany({
      where: { id: bookingId },
    });
    await prisma.matchChallenge.deleteMany({
      where: { id: challengeId },
    });
    await prisma.teamAvailability.deleteMany({
      where: { teamId: { in: createdTeamIds } },
    });
    await prisma.pitch.deleteMany({
      where: { id: pitchId },
    });
    await prisma.teamMembership.deleteMany({
      where: { teamId: { in: createdTeamIds } },
    });
    await prisma.team.deleteMany({
      where: { id: { in: createdTeamIds } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: createdUserIds } },
    });
    await disconnectTestDependencies();
  });

  it("proves challenge notification link references challenge visible to recipient and forbidden to unrelated player", async () => {
    const key = `challenge:recvd:link-${runId}`;
    createdOutboxKeys.push(key);

    await notificationsService.recordOutboxEvent(
      key,
      "challenge.received",
      {
        challengeId,
        challengerTeamId: teamAId,
        opponentTeamId: teamBId,
        challengerCaptainId: captainAId,
        opponentCaptainId: captainBId,
      },
    );
    await notificationsService.processOutbox(50, new Date());

    // 1. Recipient (Captain Beta) fetches notifications
    const res = await request(app)
      .get("/api/v1/notifications")
      .set(authHeader(captainBToken))
      .expect(200);

    const challengeNotif = res.body.items.find((n: any) => n.eventKey === `${key}:${captainBId}`);
    expect(challengeNotif).toBeDefined();
    expect(challengeNotif.resourceType).toBe("challenge");
    expect(challengeNotif.resourceId).toBe(challengeId);

    // 2. Recipient follows deep link: GET /api/v1/matchmaking/challenges/:id
    const resourceRes = await request(app)
      .get(`/api/v1/matchmaking/challenges/${challengeNotif.resourceId}`)
      .set(authHeader(captainBToken))
      .expect(200);

    expect(resourceRes.body.id).toBe(challengeId);
    expect(resourceRes.body.opponentTeamId).toBe(teamBId);
    expect(resourceRes.body.status).toBe("ACCEPTED");

    // 3. Unrelated player attempting to fetch this challenge is rejected (403 Forbidden)
    await request(app)
      .get(`/api/v1/matchmaking/challenges/${challengeNotif.resourceId}`)
      .set(authHeader(unrelatedUserToken))
      .expect(403);
  });

  it("proves booking notification link references booking visible to pitch owner and client actions", async () => {
    const key = `booking:req:link-${runId}`;
    createdOutboxKeys.push(key);

    await notificationsService.recordOutboxEvent(
      key,
      "booking.requested",
      {
        bookingId,
        pitchOwnerId,
        challengerCaptainId: captainAId,
      },
    );
    await notificationsService.processOutbox(50, new Date());

    // 1. Pitch Owner fetches notifications
    const notifsRes = await request(app)
      .get("/api/v1/notifications")
      .set(authHeader(pitchOwnerToken))
      .expect(200);

    const bookingNotif = notifsRes.body.items.find((n: any) => n.eventKey === `${key}:${pitchOwnerId}`);
    expect(bookingNotif).toBeDefined();
    expect(bookingNotif.resourceType).toBe("booking");
    expect(bookingNotif.resourceId).toBe(bookingId);

    // 2. Pitch Owner queries booking details and owner actions queue
    const bookingRes = await request(app)
      .get(`/api/v1/bookings/${bookingNotif.resourceId}`)
      .set(authHeader(pitchOwnerToken))
      .expect(200);

    expect(bookingRes.body.id).toBe(bookingId);
    expect(bookingRes.body.pitchId).toBe(pitchId);

    const actionsRes = await request(app)
      .get("/api/v1/bookings/owner/actions")
      .set(authHeader(pitchOwnerToken))
      .expect(200);

    expect(actionsRes.body).toBeDefined();
    expect(actionsRes.body.counts).toBeDefined();

    // 3. Regular unrelated player attempting to view this booking is rejected (403 Forbidden)
    await request(app)
      .get(`/api/v1/bookings/${bookingNotif.resourceId}`)
      .set(authHeader(unrelatedUserToken))
      .expect(403);
  });

  it("proves match notification link references fixture with appropriate viewerActions for recipient captain", async () => {
    const key = `score:req:link-${runId}`;
    createdOutboxKeys.push(key);

    await notificationsService.recordOutboxEvent(
      key,
      "score.requested",
      {
        matchId,
        homeCaptainId: captainAId,
        awayCaptainId: captainBId,
      },
    );
    await notificationsService.processOutbox(50, new Date());

    // 1. Captain Alpha fetches notifications
    const notifsRes = await request(app)
      .get("/api/v1/notifications")
      .set(authHeader(captainAToken))
      .expect(200);

    const matchNotif = notifsRes.body.items.find((n: any) => n.eventKey === `${key}:${captainAId}`);
    expect(matchNotif).toBeDefined();
    expect(matchNotif.resourceType).toBe("match");
    expect(matchNotif.resourceId).toBe(matchId);

    // 2. Captain Alpha follows deep link: GET /api/v1/matches/:id
    const matchRes = await request(app)
      .get(`/api/v1/matches/${matchNotif.resourceId}`)
      .set(authHeader(captainAToken))
      .expect(200);

    expect(matchRes.body.id).toBe(matchId);
    expect(matchRes.body.viewerActions.role).toBe("HOME_CAPTAIN");
    expect(matchRes.body.viewerActions.canSubmitLineup).toBe(true);

    // 3. Unrelated player attempting to access this match is rejected (403 Forbidden)
    await request(app)
      .get(`/api/v1/matches/${matchNotif.resourceId}`)
      .set(authHeader(unrelatedUserToken))
      .expect(403);
  });

  it("proves outcome notification link references team outcome visible to recipient captain", async () => {
    const key = `outcome:rep:link-${runId}`;
    createdOutboxKeys.push(key);

    await notificationsService.recordOutboxEvent(
      key,
      "outcome.reported",
      {
        outcomeId: teamOutcomeBId,
        challengerCaptainId: captainAId,
        opponentCaptainId: captainBId,
      },
    );
    await notificationsService.processOutbox(50, new Date());

    // 1. Captain Beta fetches notifications
    const notifsRes = await request(app)
      .get("/api/v1/notifications")
      .set(authHeader(captainBToken))
      .expect(200);

    const outcomeNotif = notifsRes.body.items.find((n: any) => n.eventKey === `${key}:${captainBId}`);
    expect(outcomeNotif).toBeDefined();
    expect(outcomeNotif.resourceType).toBe("outcome");
    expect(outcomeNotif.resourceId).toBe(teamOutcomeBId);

    // 2. Captain Beta follows deep link: GET /api/v1/bookings/team-outcomes/:id
    const outcomeRes = await request(app)
      .get(`/api/v1/bookings/team-outcomes/${outcomeNotif.resourceId}`)
      .set(authHeader(captainBToken))
      .expect(200);

    expect(outcomeRes.body.id).toBe(teamOutcomeBId);
    expect(outcomeRes.body.teamId).toBe(teamBId);
    expect(outcomeRes.body.state).toBe("PENDING_RESPONSE");
  });

  it("proves missing or deleted notification resources return 404 enabling client safe recovery", async () => {
    const fakeId = randomUUID();

    // Challenge missing
    await request(app)
      .get(`/api/v1/matchmaking/challenges/${fakeId}`)
      .set(authHeader(captainAToken))
      .expect(404);

    // Match missing
    await request(app)
      .get(`/api/v1/matches/${fakeId}`)
      .set(authHeader(captainAToken))
      .expect(404);

    // Outcome missing
    await request(app)
      .get(`/api/v1/bookings/team-outcomes/${fakeId}`)
      .set(authHeader(captainAToken))
      .expect(404);
  });
});
