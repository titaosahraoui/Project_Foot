import { randomUUID } from "node:crypto";
import type { BookingStatus, ChallengeStatus, MatchStatus } from "@prisma/client";
import request from "supertest";
import { afterAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../../../app";
import { prisma } from "../../../lib/prisma";
import {
  authHeader,
  createTestSession,
  createTestUserWithRoles,
  disconnectTestDependencies,
  drainOutbox,
  registerTestUser,
  uniqueEmail,
} from "../../../test/integration-helpers";
import { SUPPORTED_FORMATIONS } from "../../teams/lineup-rules";
import * as authService from "../../auth/auth.service";
import * as notificationsService from "../../notifications/notifications.service";

const HOUR = 3_600_000;
const FIVE = SUPPORTED_FORMATIONS.FIVE_A_SIDE;
/** Saved near the city's edge: far enough from the centre to tell the two apart. */
const HOME = { lat: 36.71, lng: 3.18 };
const ALGIERS_AREA = { originLat: 36.75, originLng: 3.06 };

type Account = Awaited<ReturnType<typeof registerTestUser>>;
interface TestTeam {
  id: string;
  name: string;
  members: Account[];
}

describe("Delete account (integration, #297)", { timeout: 60_000 }, () => {
  const app = createApp();

  afterAll(async () => {
    await disconnectTestDependencies();
  });

  // ---- the world ----

  const player = (overrides = {}) => registerTestUser(app, overrides);

  async function newTeam(...members: Account[]): Promise<TestTeam> {
    const team = await prisma.team.create({
      data: {
        name: `Team ${randomUUID().slice(0, 8)}`,
        rating: { create: {} },
        members: {
          create: members.map(({ user }, i) => ({
            userId: user.id,
            role: i === 0 ? ("CAPTAIN" as const) : ("MEMBER" as const),
          })),
        },
      },
    });
    return { id: team.id, name: team.name, members };
  }

  const players = (count: number) => Promise.all(Array.from({ length: count }, () => player()));

  async function newWindow(
    team: TestTeam,
    startAt: Date,
    overrides: { status?: "OPEN" | "MATCHED"; message?: string; createdById?: string } = {},
  ) {
    return prisma.teamAvailability.create({
      data: {
        teamId: team.id,
        createdById: team.members[0]!.user.id,
        startAt,
        endAt: new Date(startAt.getTime() + 2 * HOUR),
        format: "FIVE_A_SIDE",
        city: "ALGIERS",
        originLat: HOME.lat,
        originLng: HOME.lng,
        radiusKm: 25,
        expiresAt: startAt,
        ...overrides,
      },
    });
  }

  async function newChallenge(
    challenger: TestTeam,
    opponent: TestTeam,
    {
      startAt = new Date(Date.now() + 48 * HOUR),
      status = "ACCEPTED" as ChallengeStatus,
      message = null as string | null,
    } = {},
  ) {
    const windowStatus = status === "PENDING" ? "OPEN" : "MATCHED";
    const [mine, theirs] = await Promise.all([
      newWindow(challenger, startAt, { status: windowStatus }),
      newWindow(opponent, startAt, { status: windowStatus }),
    ]);
    return prisma.matchChallenge.create({
      data: {
        challengerTeamId: challenger.id,
        opponentTeamId: opponent.id,
        challengerAvailabilityId: mine.id,
        opponentAvailabilityId: theirs.id,
        organizerUserId: challenger.members[0]!.user.id,
        format: "FIVE_A_SIDE",
        startAt,
        endAt: new Date(startAt.getTime() + 2 * HOUR),
        ...ALGIERS_AREA,
        radiusKm: 25,
        responseDeadline: new Date(startAt.getTime() - HOUR),
        bookingDeadline: status === "ACCEPTED" ? new Date(startAt.getTime() - HOUR) : null,
        status,
        message,
      },
    });
  }

  async function newPitch() {
    const owner = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
    const pitch = await prisma.pitch.create({
      data: {
        ownerId: owner.user.id,
        name: `Pitch ${randomUUID().slice(0, 8)}`,
        address: "Hydra",
        city: "Algiers",
        lat: 36.75,
        lng: 3.05,
        surface: "ARTIFICIAL_TURF",
        gameOptions: {
          create: { format: "FIVE_A_SIDE", durationMinutes: 60, priceAmountMinor: 400000 },
        },
        availabilityRules: {
          create: Array.from({ length: 7 }, (_, dayOfWeek) => ({
            dayOfWeek,
            startMinute: 0,
            endMinute: 1440,
          })),
        },
      },
      include: { gameOptions: true },
    });
    return { owner, id: pitch.id, gameOptionId: pitch.gameOptions[0]!.id };
  }

  /** A Booking between two Teams, with its match unless it still waits for the Pitch Owner. */
  async function newMatch(
    home: TestTeam,
    away: TestTeam,
    {
      startAt = new Date(Date.now() + 48 * HOUR),
      status = "SCHEDULED" as MatchStatus,
      bookingStatus = "CONFIRMED" as BookingStatus,
    } = {},
  ) {
    const pitch = await newPitch();
    const challenge = await newChallenge(home, away, { startAt });
    const endAt = new Date(startAt.getTime() + HOUR);
    const [homeCaptainId, awayCaptainId] = [home.members[0]!.user.id, away.members[0]!.user.id];
    const booking = await prisma.booking.create({
      data: {
        pitchId: pitch.id,
        challengeId: challenge.id,
        organizerUserId: homeCaptainId,
        challengerTeamId: home.id,
        opponentTeamId: away.id,
        startAt,
        endAt,
        priceAmountMinor: 400000,
        status: bookingStatus,
        ownerResponseDeadline: startAt,
      },
    });
    const match =
      bookingStatus === "CONFIRMED"
        ? await prisma.match.create({
            data: {
              bookingId: booking.id,
              homeTeamId: home.id,
              awayTeamId: away.id,
              homeCaptainId,
              awayCaptainId,
              pitchOwnerId: pitch.owner.user.id,
              startAt,
              endAt,
              format: "FIVE_A_SIDE",
              status,
              participants: {
                create: [
                  { teamId: home.id, captainId: homeCaptainId, role: "HOME" },
                  { teamId: away.id, captainId: awayCaptainId, role: "AWAY" },
                ],
              },
            },
          })
        : null;
    return { bookingId: booking.id, challengeId: challenge.id, matchId: match?.id ?? "", pitch };
  }

  async function reportOutcomes(bookingId: string, ownerId: string, teams: TestTeam[]) {
    const report = await prisma.bookingOutcomeReport.create({
      data: {
        bookingId,
        ownerId,
        teamOutcomes: {
          create: teams.map((team) => ({
            bookingId,
            teamId: team.id,
            type: "COMPLETED" as const,
            responseDeadline: new Date(Date.now() + 24 * HOUR),
          })),
        },
      },
      include: { teamOutcomes: true },
    });
    return new Map(report.teamOutcomes.map((outcome) => [outcome.teamId, outcome.id]));
  }

  async function submitLineup(matchId: string, team: TestTeam, submittedBy = team.members[0]!) {
    await prisma.matchLineupSnapshot.create({
      data: {
        matchId,
        teamId: team.id,
        formationCode: FIVE.formationCode,
        submittedById: submittedBy.user.id,
        players: {
          create: team.members.map(({ user }, i) => ({
            userId: user.id,
            displayName: user.displayName,
            avatarUrl: user.avatarUrl,
            primaryPosition: "MID" as const,
            positionCode: FIVE.positions[i]!,
            sortOrder: i,
          })),
        },
      },
    });
  }

  // ---- requests ----

  const deleteAccount = (
    account: Account,
    newCaptains: { teamId: string; userId: string }[] = [],
    password = "password123",
  ) =>
    request(app)
      .post("/api/v1/users/me/deletion")
      .set(authHeader(account.accessToken))
      .send({ password, newCaptains });

  const get = (account: Account, path: string) =>
    request(app).get(`/api/v1${path}`).set(authHeader(account.accessToken));
  const post = (account: Account, path: string, body: object = {}) =>
    request(app)
      .post(`/api/v1${path}`)
      .set(authHeader(account.accessToken))
      .set("Idempotency-Key", randomUUID())
      .send(body);

  const notificationsOf = (account: Account, type?: string) =>
    prisma.notification.findMany({ where: { recipientUserId: account.user.id, type } });

  /** Every table with a row that contains one of these texts, anywhere. */
  async function tablesContaining(texts: string[]): Promise<string[]> {
    const tables = await prisma.$queryRaw<{ name: string }[]>`
      SELECT table_name AS name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`;
    const found: string[] = [];
    for (const { name } of tables) {
      for (const text of texts) {
        const rows = await prisma.$queryRawUnsafe<unknown[]>(
          `SELECT 1 FROM "${name}" AS r WHERE strpos(r::text, $1) > 0 LIMIT 1`,
          text,
        );
        if (rows.length > 0) found.push(`${name}: ${text}`);
      }
    }
    return found;
  }

  // ---- the person ----

  it("ends every session at once, and frees the email for a new account with nothing restored", async () => {
    const email = uniqueEmail("leaver");
    const leaver = await player({ email, displayName: "Lila Leaver" });
    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: "password123", surface: "mobile" });
    expect(login.status).toBe(200);
    await prisma.playerRating.create({ data: { userId: leaver.user.id, rating: 1300, matchesPlayed: 9 } });

    expect((await deleteAccount(leaver)).status).toBe(204);

    for (const token of [leaver.accessToken, login.body.accessToken as string]) {
      const me = await request(app).get("/api/v1/users/me").set(authHeader(token));
      expect(me.status).toBe(401);
    }
    const again = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: "password123", surface: "mobile" });
    expect(again.status).toBe(401);

    const registered = await request(app)
      .post("/api/v1/auth/register")
      .send({ email, password: "password456", displayName: "Someone New", surface: "mobile" });
    expect(registered.status).toBe(201);
    expect(registered.body.user.id).not.toBe(leaver.user.id);
    const teams = await request(app)
      .get("/api/v1/teams/mine")
      .set(authHeader(registered.body.accessToken));
    expect(teams.body).toEqual([]);
  });

  it("refuses the sessions of a deleted account even if one was opened at the same moment", async () => {
    const leaver = await player();
    await deleteAccount(leaver).expect(204);
    expect(await prisma.refreshSession.count({ where: { userId: leaver.user.id } })).toBe(0);
    // What a sign-in that passed the password check just before would leave behind.
    const token = await createTestSession(leaver.user.id);
    const me = await request(app).get("/api/v1/users/me").set(authHeader(token));
    expect(me.status).toBe(401);
  });

  it("keeps a verified match, and leaves no trace of who the Player was in any table", async () => {
    const marker = randomUUID().slice(0, 8);
    const leaver = await player({ email: `trace-${marker}@test.com`, displayName: `Trace ${marker}` });
    await prisma.user.update({
      where: { id: leaver.user.id },
      data: {
        ...HOME,
        bio: `bio ${marker}`,
        avatarUrl: `https://pictures.test/${marker}.png`,
        cities: ["ALGIERS"],
        position: "MID",
        skillLevel: "PRO",
      },
    });
    leaver.user.avatarUrl = `https://pictures.test/${marker}.png`;
    const [mate, ...others] = await players(4);
    const team = await newTeam(leaver, mate!, ...others);
    const opponent = await newTeam(...(await players(5)));

    // A verified match, in both the Lineup in use and the one it replaced.
    const played = await newMatch(team, opponent, {
      startAt: new Date(Date.now() - 72 * HOUR),
      status: "VERIFIED",
    });
    await submitLineup(played.matchId, team);
    await prisma.matchLineupSnapshot.updateMany({
      where: { matchId: played.matchId },
      data: { replacedById: leaver.user.id, replacementReason: `because ${marker}` },
    });
    await prisma.matchResult.create({
      data: { matchId: played.matchId, homeScore: 3, awayScore: 1, verificationMethod: "UNANIMOUS" },
    });
    await prisma.playerRatingHistory.create({
      data: {
        userId: leaver.user.id,
        teamId: team.id,
        matchId: played.matchId,
        ratingBefore: 1000,
        expectedScore: 0.5,
        actualScore: 1,
        kFactor: 40,
        ratingChange: 20,
        ratingAfter: 1020,
        matchNumber: 1,
      },
    });
    await prisma.matchResultDispute.create({
      data: {
        matchId: played.matchId,
        openedById: leaver.user.id,
        reason: `dispute ${marker}`,
        status: "RESOLVED",
      },
    });
    const outcomes = await reportOutcomes(played.bookingId, played.pitch.owner.user.id, [team, opponent]);
    await prisma.bookingOutcomeDispute.create({
      data: {
        teamOutcomeId: outcomes.get(team.id)!,
        captainId: leaver.user.id,
        reason: `outcome ${marker}`,
        status: "RESOLVED",
      },
    });

    // What they wrote and was sent elsewhere.
    await newWindow(team, new Date(Date.now() + 30 * HOUR), { message: `window ${marker}` });
    const sent = await newChallenge(team, opponent, { status: "PENDING", message: `hello ${marker}` });
    await prisma.booking.update({
      where: { id: played.bookingId },
      data: { cancelledByUserId: leaver.user.id, cancellationReason: `cancel ${marker}` },
    });
    await prisma.idempotencyRecord.create({
      data: {
        actorId: leaver.user.id,
        scope: "test",
        key: marker,
        requestHash: "hash",
        resourceType: "MatchChallenge",
        resourceId: sent.id,
        responseStatus: 201,
        responseBody: { message: `hello ${marker}` },
        expiresAt: new Date(Date.now() + HOUR),
      },
    });
    const device = await prisma.pushDevice.create({
      data: {
        userId: leaver.user.id,
        token: `ExponentPushToken[${marker}]`,
        platform: "ios",
        lastSeenAt: new Date(),
      },
    });
    await prisma.notification.create({
      data: {
        recipientUserId: leaver.user.id,
        type: "T",
        title: "t",
        body: "b",
        eventKey: marker,
        pushDeliveries: { create: { deviceId: device.id, ticketId: `ticket ${marker}`, expiresAt: new Date() } },
      },
    });
    await prisma.user.update({ where: { id: leaver.user.id }, data: { pushResults: false, pushTeams: false } });

    expect((await tablesContaining([marker])).length).toBeGreaterThan(8);
    await deleteAccount(leaver, [{ teamId: team.id, userId: mate!.user.id }]).expect(204);
    expect(await tablesContaining([marker])).toEqual([]);

    const row = await prisma.user.findUniqueOrThrow({ where: { id: leaver.user.id } });
    expect(row).toMatchObject({
      displayName: "Deleted player",
      lat: null,
      lng: null,
      cities: [],
      position: null,
      skillLevel: null,
      pushResults: true,
      pushTeams: true,
    });
    expect(row.deletedAt).toBeInstanceOf(Date);
    expect(await notificationsOf(leaver)).toEqual([]);
    // Their windows and challenges no longer say where they searched from.
    expect(
      await prisma.teamAvailability.count({ where: { teamId: team.id, originLat: HOME.lat } }),
    ).toBe(0);
    expect(await prisma.matchChallenge.findUniqueOrThrow({ where: { id: sent.id } })).toMatchObject(
      ALGIERS_AREA,
    );

    // The match as others see it: everything but the name.
    const detail = await get(mate!, `/matches/${played.matchId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.homeTeam.name).toBe(team.name);
    const lineups = await get(mate!, `/matches/${played.matchId}/lineups`);
    const names = lineups.body.homeTeam.current.players.map((p: { displayName: string }) => p.displayName);
    expect(names).toHaveLength(5);
    expect(names[0]).toBe("Deleted player");
    expect(await prisma.matchResult.findUnique({ where: { matchId: played.matchId } })).toMatchObject({
      homeScore: 3,
      awayScore: 1,
    });
    expect(await prisma.playerRatingHistory.count({ where: { userId: leaver.user.id } })).toBe(1);
  });

  it("removes the Player's Replies, and keeps those they gave for others as Captain", async () => {
    const team = await newTeam(...(await players(3)));
    const { matchId } = await newMatch(team, await newTeam(await player()));
    const [leaver, mate, other] = team.members as [Account, Account, Account];
    const answer = (by: Account, of: Account) =>
      request(app)
        .put(`/api/v1/matches/${matchId}/replies/${team.id}/${of.user.id}`)
        .set(authHeader(by.accessToken))
        .send({ answer: "IN" });
    await answer(leaver, leaver).expect(200);
    await answer(leaver, mate).expect(200);
    await answer(other, other).expect(200);

    await deleteAccount(leaver, [{ teamId: team.id, userId: mate.user.id }]).expect(204);

    const left = await prisma.matchReply.findMany({ where: { matchId } });
    expect(left.map((reply) => reply.userId).sort()).toEqual([mate.user.id, other.user.id].sort());
  });

  it("leaves no Reply behind when one is being saved at the same moment", async () => {
    const team = await newTeam(...(await players(2)));
    const { matchId } = await newMatch(team, await newTeam(await player()));
    const [leaver, mate] = team.members as [Account, Account];
    const pause = () => new Promise((resolve) => setTimeout(resolve, 300));

    // The Reply has checked its Player and waits for the match when the deletion arrives.
    const [replying, deleting] = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM matches WHERE id = ${matchId} FOR UPDATE`;
      const replied = request(app)
        .put(`/api/v1/matches/${matchId}/replies/${team.id}/${leaver.user.id}`)
        .set(authHeader(leaver.accessToken))
        .send({ answer: "IN" })
        .then(({ status }) => status);
      await pause();
      const deleted = deleteAccount(leaver, [{ teamId: team.id, userId: mate.user.id }]).then(
        ({ status }) => status,
      );
      await pause();
      return [{ replied }, { deleted }] as const;
    });

    expect([await replying.replied, await deleting.deleted]).toEqual([200, 204]);
    expect(await prisma.matchReply.count({ where: { matchId } })).toBe(0);
  });

  it("takes the Player out of a Lineup that hasn't kicked off", async () => {
    const team = await newTeam(...(await players(5)));
    const opponent = await newTeam(await player());
    const { matchId } = await newMatch(team, opponent);
    await submitLineup(matchId, team);
    const leaver = team.members[4]!;

    await deleteAccount(leaver).expect(204);

    const left = await prisma.matchLineupPlayer.findMany({ where: { snapshot: { matchId } } });
    expect(left.map((p) => p.userId).sort()).toEqual(
      team.members.slice(0, 4).map((m) => m.user.id).sort(),
    );
    const detail = await get(team.members[0]!, `/teams/${team.id}`);
    expect(detail.body.memberCount).toBe(4);
  });

  // ---- refusals ----

  it("changes nothing when the password was removed after it was checked", async () => {
    const ada = await player();
    vi.spyOn(authService, "assertCurrentPassword").mockResolvedValue("the hash it had");
    const refused = await request(app)
      .post("/api/v1/users/me/deletion")
      .set(authHeader(ada.accessToken))
      .send({ password: "password123" });
    expect(refused.status).toBe(409);
    expect(await prisma.user.count({ where: { id: ada.user.id, deletedAt: null } })).toBe(1);
  });

  it("refuses a wrong password, staff accounts and a Captain who chose nobody, changing nothing", async () => {
    const [captain, mate, stranger] = await players(3);
    const team = await newTeam(captain!, mate!);
    const unchanged = async () => {
      const me = await get(captain!, "/users/me");
      expect(me.body.email).toBe(captain!.user.email);
      const membership = await prisma.teamMembership.findMany({ where: { teamId: team.id } });
      expect(membership.map((m) => [m.userId, m.role, m.status]).sort()).toEqual(
        [
          [captain!.user.id, "CAPTAIN", "ACTIVE"],
          [mate!.user.id, "MEMBER", "ACTIVE"],
        ].sort(),
      );
    };

    const wrong = await deleteAccount(captain!, [{ teamId: team.id, userId: mate!.user.id }], "nope");
    // Not a 401: the app would take it for an ended session.
    expect(wrong.status).toBe(400);
    await unchanged();

    const noChoice = await deleteAccount(captain!);
    expect(noChoice.status).toBe(409);
    expect(noChoice.body.message).toContain(team.name);
    expect(noChoice.body.details).toEqual({ teamId: team.id });
    await unchanged();

    const outsider = await deleteAccount(captain!, [{ teamId: team.id, userId: stranger!.user.id }]);
    expect(outsider.status).toBe(409);
    await unchanged();

    for (const role of ["PITCH_OWNER", "ADMIN"] as const) {
      const staff = await createTestUserWithRoles(app, [role]);
      expect((await deleteAccount(staff)).status).toBe(403);
    }
  });

  it("refuses a choice for a Team everyone else has left since, instead of archiving it unasked", async () => {
    const [captain, mate] = await players(2);
    const team = await newTeam(captain!, mate!);
    await prisma.teamMembership.updateMany({
      where: { teamId: team.id, userId: mate!.user.id },
      data: { status: "LEFT" },
    });
    const res = await deleteAccount(captain!, [{ teamId: team.id, userId: mate!.user.id }]);
    expect(res.status).toBe(409);
    expect((await prisma.team.findUniqueOrThrow({ where: { id: team.id } })).status).toBe("ACTIVE");
  });

  it("changes nothing when it fails half-way", async () => {
    const [captain, mate] = await players(2);
    const team = await newTeam(captain!, mate!);
    const window = await newWindow(team, new Date(Date.now() + 30 * HOUR), { message: "Friendly" });
    vi.spyOn(notificationsService, "deleteNotificationsOf").mockRejectedValueOnce(new Error("down"));

    const res = await deleteAccount(captain!, [{ teamId: team.id, userId: mate!.user.id }]);
    expect(res.status).toBe(500);

    expect((await get(captain!, "/users/me")).body.email).toBe(captain!.user.email);
    expect(
      await prisma.teamMembership.findFirst({ where: { teamId: team.id, role: "CAPTAIN" } }),
    ).toMatchObject({ userId: captain!.user.id, status: "ACTIVE" });
    expect(await prisma.teamAvailability.findUnique({ where: { id: window.id } })).toMatchObject({
      message: "Friendly",
      createdById: captain!.user.id,
    });
  });

  it("treats two requests at once as one", async () => {
    const leaver = await player();
    const statuses = (await Promise.all([deleteAccount(leaver), deleteAccount(leaver)])).map(
      (res) => res.status,
    );
    expect(statuses.sort()).toEqual([204, 401]);
  });

  // ---- a new Captain ----

  it("lets the new Captain answer, book, field a Lineup, score and answer an outcome", async () => {
    const team = await newTeam(...(await players(6)));
    const [captain, next] = team.members;
    const opponent = await newTeam(...(await players(5)));

    const received = await newChallenge(opponent, team, { status: "PENDING" });
    // On a full hour, so the Pitch has a Slot there.
    const bookable = new Date(Math.ceil((Date.now() + 72 * HOUR) / HOUR) * HOUR);
    const accepted = await newChallenge(team, opponent, { startAt: bookable });
    const upcoming = await newMatch(team, opponent, { startAt: new Date(Date.now() + 96 * HOUR) });
    const toScore = await newMatch(team, opponent, {
      startAt: new Date(Date.now() - 3 * HOUR),
      status: "AWAITING_RESULTS",
    });
    const outcomes = await reportOutcomes(toScore.bookingId, toScore.pitch.owner.user.id, [team, opponent]);

    await deleteAccount(captain!, [{ teamId: team.id, userId: next!.user.id }]).expect(204);

    const queue = await get(next!, "/bookings/action-queue");
    expect(queue.body.items.length).toBeGreaterThanOrEqual(4);

    const accept = await post(next!, `/matchmaking/challenges/${received.id}/accept`);
    expect(accept.status).toBe(200);

    const pitch = await newPitch();
    const booked = await post(next!, "/bookings", {
      challengeId: accepted.id,
      pitchId: pitch.id,
      gameOptionId: pitch.gameOptionId,
      startAt: bookable.toISOString(),
    });
    expect(booked.body).toMatchObject({ status: "PENDING_OWNER_CONFIRMATION" });

    const lineup = await request(app)
      .put(`/api/v1/matches/${upcoming.matchId}/lineups/${team.id}`)
      .set(authHeader(next!.accessToken))
      .send({
        formationCode: FIVE.formationCode,
        slots: team.members.slice(1).map(({ user }, i) => ({
          userId: user.id,
          positionCode: FIVE.positions[i]!,
          sortOrder: i,
        })),
      });
    expect(lineup.status).toBeLessThan(300);

    const score = await post(next!, `/matches/${toScore.matchId}/results`, { homeScore: 2, awayScore: 0 });
    expect(score.status).toBeLessThan(300);

    const answer = await post(next!, `/bookings/team-outcomes/${outcomes.get(team.id)!}/accept`);
    expect(answer.status).toBe(200);

    // The other side is as it was.
    const match = await prisma.match.findUniqueOrThrow({ where: { id: upcoming.matchId } });
    expect(match.awayCaptainId).toBe(opponent.members[0]!.user.id);
  });

  it("lets the new Captain answer a late cancellation reported after the change", async () => {
    const team = await newTeam(...(await players(2)));
    const [captain, next] = team.members;
    const opponent = await newTeam(await player());
    const { bookingId, matchId, pitch } = await newMatch(opponent, team, {
      startAt: new Date(Date.now() + 2 * HOUR),
      status: "CANCELLED",
    });
    await prisma.booking.update({
      where: { id: bookingId },
      data: { status: "CANCELLED_BY_TEAM", responsibleTeamId: team.id, isLateCancellation: true },
    });
    await deleteAccount(captain!, [{ teamId: team.id, userId: next!.user.id }]).expect(204);
    expect(await prisma.match.findUnique({ where: { id: matchId } })).toMatchObject({
      awayCaptainId: next!.user.id,
    });
    const outcomes = await reportOutcomes(bookingId, pitch.owner.user.id, [team, opponent]);
    const answer = await post(next!, `/bookings/team-outcomes/${outcomes.get(team.id)!}/accept`);
    expect(answer.status).toBe(200);
  });

  it("hands a match over to the Team's Captain when its designated Captain had already stepped down", async () => {
    const team = await newTeam(...(await players(2)));
    const [former, current] = team.members;
    const opponent = await newTeam(await player());
    const { matchId, bookingId } = await newMatch(team, opponent);
    await post(former!, `/teams/${team.id}/captain-transfer`, {
      newCaptainUserId: current!.user.id,
    }).expect(200);
    // An ordinary transfer leaves the match with the Captain it was scheduled with.
    expect((await prisma.match.findUniqueOrThrow({ where: { id: matchId } })).homeCaptainId).toBe(
      former!.user.id,
    );

    await deleteAccount(former!).expect(204);

    expect(await prisma.match.findUnique({ where: { id: matchId } })).toMatchObject({
      homeCaptainId: current!.user.id,
      status: "SCHEDULED",
    });
    expect(await prisma.booking.findUnique({ where: { id: bookingId } })).toMatchObject({
      organizerUserId: current!.user.id,
    });
    expect(
      await prisma.matchParticipant.findFirst({ where: { matchId, teamId: team.id } }),
    ).toMatchObject({ captainId: current!.user.id });
  });

  it("erases a window's message with the account of whoever wrote it, after a transfer and an edit", async () => {
    const team = await newTeam(...(await players(2)));
    const [former, current] = team.members;
    const startAt = Date.now() + 30 * HOUR;
    const [kept, rewritten] = await Promise.all([
      newWindow(team, new Date(startAt), { message: "Call me on 0550" }),
      newWindow(team, new Date(startAt + 24 * HOUR), { message: "Call me on 0550" }),
    ]);
    const home = { lat: 36.78, lng: 3.02 };
    await prisma.user.update({ where: { id: current!.user.id }, data: home });
    await post(former!, `/teams/${team.id}/captain-transfer`, {
      newCaptainUserId: current!.user.id,
    }).expect(200);
    const edit = (id: string, body: object) =>
      request(app)
        .patch(`/api/v1/matchmaking/availability/${id}`)
        .set(authHeader(current!.accessToken))
        .send(body)
        .expect(200);
    const stored = ({ id }: { id: string }) =>
      prisma.teamAvailability.findUniqueOrThrow({ where: { id } });

    // Older apps send the message back with every edit.
    await edit(kept.id, { message: "Call me on 0550", radiusKm: 20 });
    await edit(rewritten.id, { message: "Call the new Captain" });
    expect(await stored(kept)).toMatchObject({ message: "Call me on 0550", radiusKm: 20 });
    expect(await stored(rewritten)).toMatchObject({ originLat: home.lat, originLng: home.lng });

    await deleteAccount(former!).expect(204);
    expect(await stored(kept)).toMatchObject({ message: null, ...ALGIERS_AREA });
    expect(await stored(rewritten)).toMatchObject({ message: "Call the new Captain" });

    await deleteAccount(current!).expect(204);
    expect(await stored(rewritten)).toMatchObject({ message: null, ...ALGIERS_AREA });
  });

  it("gives pending invitations to the new Captain and drops the ones the Player received", async () => {
    const team = await newTeam(...(await players(2)));
    const [captain, next] = team.members;
    const guest = await player();
    const other = await newTeam(await player());
    await prisma.invitation.createMany({
      data: [
        { teamId: team.id, inviteeId: guest.user.id, inviterId: captain!.user.id },
        { teamId: other.id, inviteeId: captain!.user.id, inviterId: other.members[0]!.user.id },
      ],
    });
    await deleteAccount(captain!, [{ teamId: team.id, userId: next!.user.id }]).expect(204);

    const invitations = await get(guest, "/teams/invitations");
    expect(invitations.body[0].inviter.displayName).toBe(next!.user.displayName);
    expect(await prisma.invitation.count({ where: { inviteeId: captain!.user.id } })).toBe(0);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: captain!.user.id } });
    await post(next!, `/teams/${team.id}/invitations`, { email: row.email }).expect(404);
    await post(next!, `/teams/${team.id}/invitations`, { playerCode: captain!.user.playerCode }).expect(404);
    expect(row.playerCode).toBe(captain!.user.playerCode); // so nobody else can be given it
  });

  // ---- a Team left empty ----

  it("takes back what told a Captain that the Player joined, sent or not", async () => {
    const [captain, leaver] = [await player(), await player({ displayName: `Joins ${randomUUID()}` })];
    const [first, second] = [await newTeam(captain), await newTeam(captain)];
    const join = async (team: TestTeam) => {
      const { body: link } = await post(captain, `/teams/${team.id}/link`).expect(200);
      await post(leaver, "/teams/links/join", { code: link.code }).expect(200);
    };
    await join(first);
    await drainOutbox();
    expect(await notificationsOf(captain, "TEAM_PLAYER_JOINED")).toHaveLength(1);
    await join(second);

    await deleteAccount(leaver).expect(204);
    await drainOutbox();
    expect(await notificationsOf(captain, "TEAM_PLAYER_JOINED")).toEqual([]);
    expect(await tablesContaining([leaver.user.displayName])).toEqual([]);
  });

  it("takes it back too when it is being sent at the same moment", async () => {
    const [captain, leaver] = [await player(), await player()];
    const team = await newTeam(captain);
    const { body: link } = await post(captain, `/teams/${team.id}/link`).expect(200);
    await post(leaver, "/teams/links/join", { code: link.code }).expect(200);

    // The worker's transaction: it has claimed the event, and commits once the deletion is under way.
    const { deleting } = await prisma.$transaction(async (tx) => {
      const event = { startsWith: notificationsService.playerJoinedKey(leaver.user.id) };
      await tx.notificationOutbox.updateMany({ where: { eventKey: event }, data: { processedAt: new Date() } });
      const deleting = deleteAccount(leaver).then((res) => res.status);
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const { eventKey } = await tx.notificationOutbox.findFirstOrThrow({ where: { eventKey: event } });
      await notificationsService.createNotification(
        { recipientUserId: captain.user.id, type: "TEAM_PLAYER_JOINED", title: "t", body: "b", eventKey },
        tx,
      );
      return { deleting };
    });
    expect(await deleting).toBe(204);
    expect(await notificationsOf(captain, "TEAM_PLAYER_JOINED")).toEqual([]);
  });

  it("never leaves a Player who joins at the same moment in an archived Team", async () => {
    for (let round = 0; round < 5; round++) {
      const [captain, joiner] = [await player(), await player()];
      const team = await newTeam(captain);
      const { body: link } = await post(captain, `/teams/${team.id}/link`).expect(200);
      const [deleted, joined] = await Promise.all([
        deleteAccount(captain).then((res) => res.status),
        post(joiner, "/teams/links/join", { code: link.code }).then((res) => res.status),
      ]);
      // Whoever comes second is refused: the Captain must now choose who takes over.
      expect([[204, 404], [409, 200]]).toContainEqual([deleted, joined]);
      const { status, members } = await prisma.team.findUniqueOrThrow({
        where: { id: team.id },
        include: { members: { where: { status: "ACTIVE" } } },
      });
      expect([status, members.length]).toEqual(joined === 200 ? ["ACTIVE", 2] : ["ARCHIVED", 0]);
    }
  });

  it("archives a Team left empty, cancels what it had coming and tells the others once per match", async () => {
    const alone = await player();
    const team = await newTeam(alone);
    const opponents = await Promise.all(Array.from({ length: 5 }, async () => newTeam(await player())));
    const [a, b, c, d, e] = opponents as [TestTeam, TestTeam, TestTeam, TestTeam, TestTeam];

    const window = await newWindow(team, new Date(Date.now() + 20 * HOUR));
    const asHome = await newMatch(team, a); // confirmed, they booked
    const asAway = await newMatch(b, team, { startAt: new Date(Date.now() + 3 * HOUR) }); // confirmed, late
    const waiting = await newMatch(c, team, { bookingStatus: "PENDING_OWNER_CONFIRMATION" });
    const received = await newChallenge(d, team, { status: "PENDING" });
    const agreed = await newChallenge(e, team);
    const underWay = await newMatch(a, team, { startAt: new Date(Date.now() - HOUR / 2) });
    const done = await newMatch(team, b, { startAt: new Date(Date.now() - 72 * HOUR), status: "VERIFIED" });
    const guest = await player();
    await prisma.invitation.create({
      data: { teamId: team.id, inviteeId: guest.user.id, inviterId: alone.user.id },
    });

    await deleteAccount(alone).expect(204);

    expect((await prisma.team.findUniqueOrThrow({ where: { id: team.id } })).status).toBe("ARCHIVED");
    expect((await prisma.teamAvailability.findUniqueOrThrow({ where: { id: window.id } })).status).toBe(
      "CANCELLED",
    );
    for (const { bookingId, late } of [
      { bookingId: asHome.bookingId, late: false },
      { bookingId: asAway.bookingId, late: true },
      { bookingId: waiting.bookingId, late: false },
    ]) {
      expect(await prisma.booking.findUnique({ where: { id: bookingId } })).toMatchObject({
        status: "CANCELLED_BY_TEAM",
        responsibleTeamId: team.id,
        isLateCancellation: late,
      });
    }
    const matchStatus = async (id: string) =>
      (await prisma.match.findUniqueOrThrow({ where: { id } })).status;
    expect(await matchStatus(asHome.matchId)).toBe("CANCELLED");
    expect(await matchStatus(asAway.matchId)).toBe("CANCELLED");
    expect(await matchStatus(underWay.matchId)).toBe("SCHEDULED");
    expect(await matchStatus(done.matchId)).toBe("VERIFIED");
    const challengeStatus = async (id: string) =>
      (await prisma.matchChallenge.findUniqueOrThrow({ where: { id } })).status;
    expect(await challengeStatus(received.id)).toBe("DECLINED");
    expect(await challengeStatus(agreed.id)).toBe("CANCELLED");
    expect(await challengeStatus(asHome.challengeId)).toBe("CANCELLED");
    expect(await challengeStatus(underWay.challengeId)).toBe("ACCEPTED");
    expect(await challengeStatus(done.challengeId)).toBe("ACCEPTED");
    expect((await get(guest, "/teams/invitations")).body).toEqual([]);

    await drainOutbox();
    const told = async (account: Account) =>
      (await notificationsOf(account)).map((n) => n.type).sort();
    expect(await told(a.members[0]!)).toEqual(["BOOKING_CANCELLED"]);
    expect(await told(b.members[0]!)).toEqual(["BOOKING_CANCELLED"]);
    expect(await told(c.members[0]!)).toEqual(["BOOKING_CANCELLED"]);
    expect(await told(d.members[0]!)).toEqual(["CHALLENGE_DECLINED"]);
    expect(await told(e.members[0]!)).toEqual(["CHALLENGE_CANCELLED"]);
    for (const { pitch } of [asHome, asAway, waiting]) {
      expect(await told(pitch.owner)).toEqual(["BOOKING_CANCELLED"]);
    }
    expect(await notificationsOf(alone)).toEqual([]);
  });

  it("settles events for a deleted Player without telling anyone or failing for ever", async () => {
    const alone = await player();
    const team = await newTeam(alone);
    const [byTeam, byCaptain] = [`test:${randomUUID()}`, `test:${randomUUID()}`];
    await notificationsService.recordOutboxEvent(byTeam, "challenge.received", {
      challengeId: randomUUID(),
      opponentTeamId: team.id,
    });
    await notificationsService.recordOutboxEvent(byCaptain, "challenge.accepted", {
      challengeId: randomUUID(),
      organizerUserId: alone.user.id,
    });
    await deleteAccount(alone).expect(204);
    await drainOutbox();
    const events = await prisma.notificationOutbox.findMany({
      where: { eventKey: { in: [byTeam, byCaptain] } },
    });
    expect(events.map((event) => event.processedAt !== null)).toEqual([true, true]);
    expect(await notificationsOf(alone)).toEqual([]);
  });

  // ---- disputes ----

  it("keeps what they wrote in open disputes until an Admin resolves them", async () => {
    const team = await newTeam(...(await players(2)));
    const [captain, next] = team.members;
    const opponent = await newTeam(await player());
    const admin = await createTestUserWithRoles(app, ["ADMIN"]);
    const played = await newMatch(team, opponent, {
      startAt: new Date(Date.now() - 5 * HOUR),
      status: "DISPUTED",
    });
    const outcomes = await reportOutcomes(played.bookingId, played.pitch.owner.user.id, [team, opponent]);
    await post(opponent.members[0]!, `/bookings/team-outcomes/${outcomes.get(opponent.id)!}/accept`);
    await post(captain!, `/bookings/team-outcomes/${outcomes.get(team.id)!}/dispute`, {
      reason: "We were there on time",
    }).expect(200);
    const outcomeDispute = await prisma.bookingOutcomeDispute.findFirstOrThrow({
      where: { captainId: captain!.user.id },
    });
    const resultDispute = await prisma.matchResultDispute.create({
      data: { matchId: played.matchId, openedById: captain!.user.id, reason: "It was 3-1" },
    });

    await deleteAccount(captain!, [{ teamId: team.id, userId: next!.user.id }]).expect(204);

    const open = await get(admin, "/admin/booking-outcome-disputes?status=OPEN");
    const mine = open.body.find((d: { id: string }) => d.id === outcomeDispute.id);
    expect(mine).toMatchObject({
      reason: "We were there on time",
      captain: { displayName: "Deleted player" },
    });

    await post(admin, `/admin/booking-outcome-disputes/${outcomeDispute.id}/resolve`, {
      outcome: "COMPLETED",
      reason: "Checked with the Pitch Owner",
    }).expect(200);
    await post(admin, `/admin/match-result-disputes/${resultDispute.id}/resolve`, {
      homeScore: 3,
      awayScore: 1,
      reason: "Checked with the Pitch Owner",
    }).expect(200);

    const erased = "Removed because the account was deleted.";
    expect(
      (await prisma.bookingOutcomeDispute.findUniqueOrThrow({ where: { id: outcomeDispute.id } })).reason,
    ).toBe(erased);
    expect(
      (await prisma.matchResultDispute.findUniqueOrThrow({ where: { id: resultDispute.id } })).reason,
    ).toBe(erased);
    // The Team's Captain now hears the outcome.
    await drainOutbox();
    expect(await notificationsOf(next!, "OUTCOME_RESOLVED")).toHaveLength(1);
    expect(await notificationsOf(captain!)).toEqual([]);
  });

  it("tells the challenger when the opponent's Captain cancels a confirmed Booking", async () => {
    const [home, away] = [await newTeam(await player()), await newTeam(await player())];
    const { bookingId } = await newMatch(home, away);
    await post(away.members[0]!, `/bookings/${bookingId}/cancel`, { reason: "Not enough players" }).expect(200);
    await drainOutbox();
    expect(await notificationsOf(home.members[0]!, "BOOKING_CANCELLED")).toHaveLength(1);
    expect(await notificationsOf(away.members[0]!, "BOOKING_CANCELLED")).toEqual([]);
  });
});
