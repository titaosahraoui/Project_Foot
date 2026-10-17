import { randomUUID } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { prisma } from "../../lib/prisma";
import {
  authHeader,
  createTestUserWithRoles,
  registerTestUser,
} from "../../test/integration-helpers";

describe("matches lineups API (integration - M09-T03)", () => {
  let app: Express;
  const runId = randomUUID();

  // Users
  let pitchOwnerToken = "";
  let pitchOwnerId = "";

  let homeCaptainToken = "";
  let homeCaptainId = "";

  let awayCaptainToken = "";
  let awayCaptainId = "";

  const homePlayerIds: string[] = [];
  const homePlayerTokens: string[] = [];

  const awayPlayerIds: string[] = [];
  const awayPlayerTokens: string[] = [];

  let adminToken = "";
  let adminId = "";

  let strangerToken = "";
  let strangerId = "";

  // Entities
  let homeTeamId = "";
  let awayTeamId = "";
  let otherTeamId = "";
  let pitchId = "";

  // Matches
  let upcomingMatchId1 = "";
  let upcomingMatchId2 = "";
  let pastMatchId = "";

  const now = new Date();
  const upcomingStart1 = new Date(now.getTime() + 1 * 86400000); // +1 day
  const upcomingEnd1 = new Date(upcomingStart1.getTime() + 90 * 60000);

  const upcomingStart2 = new Date(now.getTime() + 3 * 86400000); // +3 days
  const upcomingEnd2 = new Date(upcomingStart2.getTime() + 90 * 60000);

  const pastStart = new Date(now.getTime() - 2 * 86400000); // -2 days
  const pastEnd = new Date(pastStart.getTime() + 90 * 60000);

  // Helper to create booking and match fixture
  async function setupMatchFixture(startAt: Date, endAt: Date) {
    const avail = await prisma.teamAvailability.create({
      data: {
        teamId: homeTeamId,
        createdById: homeCaptainId,
        startAt,
        endAt,
        format: "FIVE_A_SIDE",
        originLat: 36.68,
        originLng: 3.09,
        radiusKm: 15,
        eloTolerance: 150,
        expiresAt: startAt,
        status: "MATCHED",
      },
    });

    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerTeamId: homeTeamId,
        opponentTeamId: awayTeamId,
        challengerAvailabilityId: avail.id,
        opponentAvailabilityId: avail.id,
        organizerUserId: homeCaptainId,
        format: "FIVE_A_SIDE",
        startAt,
        endAt,
        originLat: 36.68,
        originLng: 3.09,
        radiusKm: 15,
        responseDeadline: new Date(Date.now() + 86400000),
        bookingDeadline: new Date(Date.now() + 86400000),
        status: "ACCEPTED",
      },
    });

    const booking = await prisma.booking.create({
      data: {
        pitchId,
        challengeId: challenge.id,
        organizerUserId: homeCaptainId,
        challengerTeamId: homeTeamId,
        opponentTeamId: awayTeamId,
        startAt,
        endAt,
        priceAmountMinor: 450000,
        currency: "DZD",
        status: "CONFIRMED",
        paymentStatus: "UNPAID",
        ownerResponseDeadline: new Date(Date.now() + 86400000),
        confirmedAt: new Date(),
      },
    });

    const match = await prisma.match.create({
      data: {
        bookingId: booking.id,
        homeTeamId,
        awayTeamId,
        homeCaptainId,
        awayCaptainId,
        pitchOwnerId,
        startAt,
        endAt,
        format: "FIVE_A_SIDE",
        status: "SCHEDULED",
        participants: {
          create: [
            { teamId: homeTeamId, captainId: homeCaptainId, role: "HOME" },
            { teamId: awayTeamId, captainId: awayCaptainId, role: "AWAY" },
          ],
        },
      },
    });

    return { availId: avail.id, challengeId: challenge.id, bookingId: booking.id, matchId: match.id };
  }

  beforeAll(async () => {
    app = createApp();

    // 1. Create users
    const ownerRes = await createTestUserWithRoles(app, ["PITCH_OWNER"], {
      displayName: `Owner ${runId}`,
    });
    pitchOwnerToken = ownerRes.accessToken;
    pitchOwnerId = ownerRes.user.id;

    const hCapRes = await registerTestUser(app, { displayName: `HomeCap ${runId}` });
    homeCaptainToken = hCapRes.accessToken;
    homeCaptainId = hCapRes.user.id;

    const aCapRes = await registerTestUser(app, { displayName: `AwayCap ${runId}` });
    awayCaptainToken = aCapRes.accessToken;
    awayCaptainId = aCapRes.user.id;

    // Home players: homePlayer1 has token, 2..4 created in db
    const hp1Res = await registerTestUser(app, { displayName: `HomePlayer1 ${runId}` });
    homePlayerIds.push(hp1Res.user.id);
    homePlayerTokens.push(hp1Res.accessToken);

    for (let i = 2; i <= 4; i++) {
      const u = await prisma.user.create({
        data: {
          email: `hp_${i}_${runId}@test.com`,
          passwordHash: "dummy-hash",
          displayName: `HomePlayer${i} ${runId}`,
          position: "DEF",
        },
      });
      homePlayerIds.push(u.id);
    }

    // Away players: awayPlayer1 has token, 2..4 created in db
    const ap1Res = await registerTestUser(app, { displayName: `AwayPlayer1 ${runId}` });
    awayPlayerIds.push(ap1Res.user.id);
    awayPlayerTokens.push(ap1Res.accessToken);

    for (let i = 2; i <= 4; i++) {
      const u = await prisma.user.create({
        data: {
          email: `ap_${i}_${runId}@test.com`,
          passwordHash: "dummy-hash",
          displayName: `AwayPlayer${i} ${runId}`,
          position: "DEF",
        },
      });
      awayPlayerIds.push(u.id);
    }

    const adminRes = await createTestUserWithRoles(app, ["ADMIN"], {
      displayName: `Admin ${runId}`,
    });
    adminToken = adminRes.accessToken;
    adminId = adminRes.user.id;

    const strangerRes = await registerTestUser(app, { displayName: `Stranger ${runId}` });
    strangerToken = strangerRes.accessToken;
    strangerId = strangerRes.user.id;

    // 2. Create teams
    const homeTeam = await prisma.team.create({
      data: {
        name: `Home Lineup Stars ${runId}`,
        members: {
          create: [
            { userId: homeCaptainId, role: "CAPTAIN", status: "ACTIVE" },
            { userId: homePlayerIds[0]!, role: "MEMBER", status: "ACTIVE" },
            { userId: homePlayerIds[1]!, role: "MEMBER", status: "ACTIVE" },
            { userId: homePlayerIds[2]!, role: "MEMBER", status: "ACTIVE" },
            { userId: homePlayerIds[3]!, role: "MEMBER", status: "ACTIVE" },
          ],
        },
      },
    });
    homeTeamId = homeTeam.id;

    const awayTeam = await prisma.team.create({
      data: {
        name: `Away Lineup Warriors ${runId}`,
        members: {
          create: [
            { userId: awayCaptainId, role: "CAPTAIN", status: "ACTIVE" },
            { userId: awayPlayerIds[0]!, role: "MEMBER", status: "ACTIVE" },
            { userId: awayPlayerIds[1]!, role: "MEMBER", status: "ACTIVE" },
            { userId: awayPlayerIds[2]!, role: "MEMBER", status: "ACTIVE" },
            { userId: awayPlayerIds[3]!, role: "MEMBER", status: "ACTIVE" },
          ],
        },
      },
    });
    awayTeamId = awayTeam.id;

    const otherTeam = await prisma.team.create({
      data: {
        name: `Non-Participant Team ${runId}`,
        members: {
          create: [
            { userId: strangerId, role: "CAPTAIN", status: "ACTIVE" },
          ],
        },
      },
    });
    otherTeamId = otherTeam.id;

    // 3. Create pitch
    const pitch = await prisma.pitch.create({
      data: {
        name: `Arena Algiers ${runId}`,
        ownerId: pitchOwnerId,
        surface: "ARTIFICIAL_TURF",
        size: "FIVE_A_SIDE",
        priceAmountMinor: 450000,
        currency: "DZD",
        address: "Baraki District, Algiers",
        city: "Algiers",
        lat: 36.68,
        lng: 3.09,
      },
    });
    pitchId = pitch.id;

    // 4. Create matches
    const f1 = await setupMatchFixture(upcomingStart1, upcomingEnd1);
    upcomingMatchId1 = f1.matchId;

    const f2 = await setupMatchFixture(upcomingStart2, upcomingEnd2);
    upcomingMatchId2 = f2.matchId;

    const f3 = await setupMatchFixture(pastStart, pastEnd);
    pastMatchId = f3.matchId;
  });

  afterAll(async () => {
    await prisma.matchLineupPlayer.deleteMany({
      where: {
        snapshot: { matchId: { in: [upcomingMatchId1, upcomingMatchId2, pastMatchId] } },
      },
    });
    await prisma.matchLineupSnapshot.deleteMany({
      where: { matchId: { in: [upcomingMatchId1, upcomingMatchId2, pastMatchId] } },
    });
    await prisma.matchParticipant.deleteMany({
      where: { matchId: { in: [upcomingMatchId1, upcomingMatchId2, pastMatchId] } },
    });
    await prisma.match.deleteMany({
      where: { id: { in: [upcomingMatchId1, upcomingMatchId2, pastMatchId] } },
    });
    await prisma.booking.deleteMany({
      where: { pitchId },
    });
    await prisma.matchChallenge.deleteMany({
      where: { challengerTeamId: homeTeamId },
    });
    await prisma.teamAvailability.deleteMany({
      where: { teamId: homeTeamId },
    });
    await prisma.pitch.deleteMany({
      where: { id: pitchId },
    });
    await prisma.teamMembership.deleteMany({
      where: { teamId: { in: [homeTeamId, awayTeamId, otherTeamId] } },
    });
    await prisma.team.deleteMany({
      where: { id: { in: [homeTeamId, awayTeamId, otherTeamId] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [pitchOwnerId, homeCaptainId, awayCaptainId, ...homePlayerIds, ...awayPlayerIds, adminId, strangerId] } },
    });
  });

  // Payloads
  const validHomeSlotsV1 = () => [
    { userId: homeCaptainId, positionCode: "GK", sortOrder: 0 },
    { userId: homePlayerIds[0]!, positionCode: "LB", sortOrder: 1 },
    { userId: homePlayerIds[1]!, positionCode: "RB", sortOrder: 2 },
    { userId: homePlayerIds[2]!, positionCode: "CM", sortOrder: 3 },
    { userId: homePlayerIds[3]!, positionCode: "ST", sortOrder: 4 },
  ];

  const validHomeSlotsV2 = () => [
    { userId: homeCaptainId, positionCode: "GK", sortOrder: 0 },
    { userId: homePlayerIds[1]!, positionCode: "LB", sortOrder: 1 },
    { userId: homePlayerIds[0]!, positionCode: "RB", sortOrder: 2 },
    { userId: homePlayerIds[2]!, positionCode: "CM", sortOrder: 3 },
    { userId: homePlayerIds[3]!, positionCode: "ST", sortOrder: 4 },
  ];

  const validAwaySlotsV1 = () => [
    { userId: awayCaptainId, positionCode: "GK", sortOrder: 0 },
    { userId: awayPlayerIds[0]!, positionCode: "LB", sortOrder: 1 },
    { userId: awayPlayerIds[1]!, positionCode: "RB", sortOrder: 2 },
    { userId: awayPlayerIds[2]!, positionCode: "CM", sortOrder: 3 },
    { userId: awayPlayerIds[3]!, positionCode: "ST", sortOrder: 4 },
  ];

  // -------------------------------------------------------------------------
  // 1. Authorization
  // -------------------------------------------------------------------------
  describe("Authorization", () => {
    it("rejects unauthenticated GET /matches/:id/lineups with 401", async () => {
      const res = await request(app).get(`/api/v1/matches/${upcomingMatchId1}/lineups`);
      expect(res.status).toBe(401);
    });

    it("rejects unauthenticated PUT /matches/:id/lineups/:teamId with 401", async () => {
      const res = await request(app)
        .put(`/api/v1/matches/${upcomingMatchId1}/lineups/${homeTeamId}`)
        .send({ formationCode: "1-2-1", slots: validHomeSlotsV1() });
      expect(res.status).toBe(401);
    });

    it("rejects stranger GET /matches/:id/lineups with 403", async () => {
      const res = await request(app)
        .get(`/api/v1/matches/${upcomingMatchId1}/lineups`)
        .set(authHeader(strangerToken));
      expect(res.status).toBe(403);
    });

    it("rejects stranger PUT /matches/:id/lineups/:homeTeamId with 403", async () => {
      const res = await request(app)
        .put(`/api/v1/matches/${upcomingMatchId1}/lineups/${homeTeamId}`)
        .set(authHeader(strangerToken))
        .send({ formationCode: "1-2-1", slots: validHomeSlotsV1() });
      expect(res.status).toBe(403);
    });

    it("rejects away captain submitting home team lineup with 403", async () => {
      const res = await request(app)
        .put(`/api/v1/matches/${upcomingMatchId1}/lineups/${homeTeamId}`)
        .set(authHeader(awayCaptainToken))
        .send({ formationCode: "1-2-1", slots: validHomeSlotsV1() });
      expect(res.status).toBe(403);
    });

    it("rejects regular home player submitting home team lineup with 403", async () => {
      const res = await request(app)
        .put(`/api/v1/matches/${upcomingMatchId1}/lineups/${homeTeamId}`)
        .set(authHeader(homePlayerTokens[0]!))
        .send({ formationCode: "1-2-1", slots: validHomeSlotsV1() });
      expect(res.status).toBe(403);
    });

    it("rejects PUT for a non-participating team with 400", async () => {
      const res = await request(app)
        .put(`/api/v1/matches/${upcomingMatchId1}/lineups/${otherTeamId}`)
        .set(authHeader(homeCaptainToken))
        .send({ formationCode: "1-2-1", slots: validHomeSlotsV1() });
      expect(res.status).toBe(400);
    });

    it("returns 404 for non-existent match on GET and PUT", async () => {
      const nonExistentMatchId = randomUUID();
      const resGet = await request(app)
        .get(`/api/v1/matches/${nonExistentMatchId}/lineups`)
        .set(authHeader(homeCaptainToken));
      expect(resGet.status).toBe(404);

      const resPut = await request(app)
        .put(`/api/v1/matches/${nonExistentMatchId}/lineups/${homeTeamId}`)
        .set(authHeader(homeCaptainToken))
        .send({ formationCode: "1-2-1", slots: validHomeSlotsV1() });
      expect(resPut.status).toBe(404);
    });
  });

  // -------------------------------------------------------------------------
  // 2. Request Validation
  // -------------------------------------------------------------------------
  describe("Request Validation", () => {
    it("rejects empty slots array with 400", async () => {
      const res = await request(app)
        .put(`/api/v1/matches/${upcomingMatchId1}/lineups/${homeTeamId}`)
        .set(authHeader(homeCaptainToken))
        .send({ formationCode: "1-2-1", slots: [] });
      expect(res.status).toBe(400);
    });

    it("rejects missing formationCode with 400", async () => {
      const res = await request(app)
        .put(`/api/v1/matches/${upcomingMatchId1}/lineups/${homeTeamId}`)
        .set(authHeader(homeCaptainToken))
        .send({ slots: validHomeSlotsV1() });
      expect(res.status).toBe(400);
    });

    it("rejects wrong player count for format with 400", async () => {
      const res = await request(app)
        .put(`/api/v1/matches/${upcomingMatchId1}/lineups/${homeTeamId}`)
        .set(authHeader(homeCaptainToken))
        .send({
          formationCode: "1-2-1",
          slots: [
            { userId: homeCaptainId, positionCode: "GK", sortOrder: 0 },
            { userId: homePlayerIds[0]!, positionCode: "LB", sortOrder: 1 },
          ],
        });
      expect(res.status).toBe(400);
    });

    it("rejects player not in team with 400", async () => {
      const invalidSlots = validHomeSlotsV1();
      invalidSlots[4] = { userId: strangerId, positionCode: "ST", sortOrder: 4 };

      const res = await request(app)
        .put(`/api/v1/matches/${upcomingMatchId1}/lineups/${homeTeamId}`)
        .set(authHeader(homeCaptainToken))
        .send({ formationCode: "1-2-1", slots: invalidSlots });
      expect(res.status).toBe(400);
    });

    it("rejects duplicate player in slots with 400", async () => {
      const invalidSlots = validHomeSlotsV1();
      invalidSlots[4] = { userId: homeCaptainId, positionCode: "ST", sortOrder: 4 };

      const res = await request(app)
        .put(`/api/v1/matches/${upcomingMatchId1}/lineups/${homeTeamId}`)
        .set(authHeader(homeCaptainToken))
        .send({ formationCode: "1-2-1", slots: invalidSlots });
      expect(res.status).toBe(400);
    });

    it("rejects submission after match start with 409", async () => {
      const res = await request(app)
        .put(`/api/v1/matches/${pastMatchId}/lineups/${homeTeamId}`)
        .set(authHeader(homeCaptainToken))
        .send({ formationCode: "1-2-1", slots: validHomeSlotsV1() });
      expect(res.status).toBe(409);
    });
  });

  // -------------------------------------------------------------------------
  // 3. Match Detail viewerActions
  // -------------------------------------------------------------------------
  describe("Match Detail viewerActions (canSubmitLineup & lineupDeadline)", () => {
    it("includes canSubmitLineup=true and lineupDeadline for home captain before match start", async () => {
      const res = await request(app)
        .get(`/api/v1/matches/${upcomingMatchId1}`)
        .set(authHeader(homeCaptainToken));
      expect(res.status).toBe(200);
      expect(res.body.viewerActions.canSubmitLineup).toBe(true);
      expect(res.body.viewerActions.lineupDeadline).toBeDefined();
      expect(new Date(res.body.viewerActions.lineupDeadline).getTime()).toBe(upcomingStart1.getTime());
    });

    it("includes canSubmitLineup=true and lineupDeadline for away captain before match start", async () => {
      const res = await request(app)
        .get(`/api/v1/matches/${upcomingMatchId1}`)
        .set(authHeader(awayCaptainToken));
      expect(res.status).toBe(200);
      expect(res.body.viewerActions.canSubmitLineup).toBe(true);
      expect(res.body.viewerActions.lineupDeadline).toBeDefined();
    });

    it("includes canSubmitLineup=false for regular player", async () => {
      const res = await request(app)
        .get(`/api/v1/matches/${upcomingMatchId1}`)
        .set(authHeader(homePlayerTokens[0]!));
      expect(res.status).toBe(200);
      expect(res.body.viewerActions.canSubmitLineup).toBe(false);
      expect(res.body.viewerActions.lineupDeadline).toBeDefined();
    });

    it("includes canSubmitLineup=false for pitch owner", async () => {
      const res = await request(app)
        .get(`/api/v1/matches/${upcomingMatchId1}`)
        .set(authHeader(pitchOwnerToken));
      expect(res.status).toBe(200);
      expect(res.body.viewerActions.canSubmitLineup).toBe(false);
      expect(res.body.viewerActions.lineupDeadline).toBeDefined();
    });

    it("includes canSubmitLineup=false after match start", async () => {
      const res = await request(app)
        .get(`/api/v1/matches/${pastMatchId}`)
        .set(authHeader(homeCaptainToken));
      expect(res.status).toBe(200);
      expect(res.body.viewerActions.canSubmitLineup).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // 4. Lineup Workflow: Initial Submission, Replacement, and History
  // -------------------------------------------------------------------------
  describe("Lineup Workflow & Visibility", () => {
    it("returns null current and empty history when no lineup submitted", async () => {
      const res = await request(app)
        .get(`/api/v1/matches/${upcomingMatchId2}/lineups`)
        .set(authHeader(homeCaptainToken));

      expect(res.status).toBe(200);
      expect(res.body.matchId).toBe(upcomingMatchId2);
      expect(res.body.homeTeam.teamId).toBe(homeTeamId);
      expect(res.body.homeTeam.current).toBeNull();
      expect(res.body.homeTeam.history).toEqual([]);
      expect(res.body.awayTeam.teamId).toBe(awayTeamId);
      expect(res.body.awayTeam.current).toBeNull();
      expect(res.body.awayTeam.history).toBeUndefined(); // other team history hidden!
    });

    it("submits initial lineup for home team (version 1)", async () => {
      const res = await request(app)
        .put(`/api/v1/matches/${upcomingMatchId1}/lineups/${homeTeamId}`)
        .set(authHeader(homeCaptainToken))
        .send({ formationCode: "1-2-1", slots: validHomeSlotsV1() });

      expect(res.status).toBe(200);
      expect(res.body.version).toBe(1);
      expect(res.body.isCurrent).toBe(true);
      expect(res.body.formationCode).toBe("1-2-1");
      expect(res.body.players).toHaveLength(5);
      expect(res.body.submittedById).toBe(homeCaptainId);
    });

    it("submits initial lineup for away team (version 1)", async () => {
      const res = await request(app)
        .put(`/api/v1/matches/${upcomingMatchId1}/lineups/${awayTeamId}`)
        .set(authHeader(awayCaptainToken))
        .send({ formationCode: "1-2-1", slots: validAwaySlotsV1() });

      expect(res.status).toBe(200);
      expect(res.body.version).toBe(1);
      expect(res.body.isCurrent).toBe(true);
      expect(res.body.players).toHaveLength(5);
      expect(res.body.submittedById).toBe(awayCaptainId);
    });

    it("rejects duplicate initial submission without replacement flag with 409", async () => {
      const res = await request(app)
        .put(`/api/v1/matches/${upcomingMatchId1}/lineups/${homeTeamId}`)
        .set(authHeader(homeCaptainToken))
        .send({ formationCode: "1-2-1", slots: validHomeSlotsV1() });

      expect(res.status).toBe(409);
    });

    it("replaces existing lineup with audited replace flag, creating version 2", async () => {
      const res = await request(app)
        .put(`/api/v1/matches/${upcomingMatchId1}/lineups/${homeTeamId}`)
        .set(authHeader(homeCaptainToken))
        .send({
          formationCode: "1-2-1",
          slots: validHomeSlotsV2(),
          replace: true,
          reason: "Tactical adjustment by captain",
        });

      expect(res.status).toBe(200);
      expect(res.body.version).toBe(2);
      expect(res.body.isCurrent).toBe(true);
      expect(res.body.players).toHaveLength(5);
    });

    it("rejects replacement when no existing lineup snapshot exists with 404", async () => {
      const res = await request(app)
        .put(`/api/v1/matches/${upcomingMatchId2}/lineups/${homeTeamId}?replace=true`)
        .set(authHeader(homeCaptainToken))
        .send({
          formationCode: "1-2-1",
          slots: validHomeSlotsV1(),
          replace: true,
        });

      expect(res.status).toBe(404);
    });

    it("home captain sees own version history (v2 and v1) but away team history is hidden", async () => {
      const res = await request(app)
        .get(`/api/v1/matches/${upcomingMatchId1}/lineups`)
        .set(authHeader(homeCaptainToken));

      expect(res.status).toBe(200);
      const { homeTeam, awayTeam } = res.body;

      // Home team: owning captain sees latest snapshot AND full version history
      expect(homeTeam.current.version).toBe(2);
      expect(homeTeam.history).toHaveLength(2);
      expect(homeTeam.history[0].version).toBe(2);
      expect(homeTeam.history[1].version).toBe(1);
      expect(homeTeam.history[1].isCurrent).toBe(false);
      expect(homeTeam.history[1].replacementReason).toBe("Tactical adjustment by captain");

      // Away team: other viewer sees only current public lineup, NO history
      expect(awayTeam.current.version).toBe(1);
      expect(awayTeam.current.isCurrent).toBe(true);
      expect(awayTeam.history).toBeUndefined();
    });

    it("away captain sees own version history (v1) but home team history is hidden", async () => {
      const res = await request(app)
        .get(`/api/v1/matches/${upcomingMatchId1}/lineups`)
        .set(authHeader(awayCaptainToken));

      expect(res.status).toBe(200);
      const { homeTeam, awayTeam } = res.body;

      // Home team: other viewer sees current snapshot (v2), but history is HIDDEN
      expect(homeTeam.current.version).toBe(2);
      expect(homeTeam.history).toBeUndefined();

      // Away team: owning captain sees latest snapshot AND version history
      expect(awayTeam.current.version).toBe(1);
      expect(awayTeam.history).toHaveLength(1);
      expect(awayTeam.history[0].version).toBe(1);
    });

    it("regular players see current public lineups for both teams with history hidden for both", async () => {
      const res = await request(app)
        .get(`/api/v1/matches/${upcomingMatchId1}/lineups`)
        .set(authHeader(homePlayerTokens[0]!));

      expect(res.status).toBe(200);
      const { homeTeam, awayTeam } = res.body;

      expect(homeTeam.current.version).toBe(2);
      expect(homeTeam.history).toBeUndefined();

      expect(awayTeam.current.version).toBe(1);
      expect(awayTeam.history).toBeUndefined();
    });

    it("pitch owner sees current public lineups for both teams with history hidden for both", async () => {
      const res = await request(app)
        .get(`/api/v1/matches/${upcomingMatchId1}/lineups`)
        .set(authHeader(pitchOwnerToken));

      expect(res.status).toBe(200);
      const { homeTeam, awayTeam } = res.body;

      expect(homeTeam.current.version).toBe(2);
      expect(homeTeam.history).toBeUndefined();

      expect(awayTeam.current.version).toBe(1);
      expect(awayTeam.history).toBeUndefined();
    });

    it("admin sees version history for both home and away teams", async () => {
      const res = await request(app)
        .get(`/api/v1/matches/${upcomingMatchId1}/lineups`)
        .set(authHeader(adminToken));

      expect(res.status).toBe(200);
      const { homeTeam, awayTeam } = res.body;

      expect(homeTeam.current.version).toBe(2);
      expect(homeTeam.history).toHaveLength(2);

      expect(awayTeam.current.version).toBe(1);
      expect(awayTeam.history).toHaveLength(1);
    });
  });
});
