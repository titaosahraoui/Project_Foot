import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { MatchResultViewerState, Tournament, TournamentMatch } from "@footconnect/shared";
import { createApp } from "../../app";
import { dayOf } from "../../lib/algiers-day";
import { prisma } from "../../lib/prisma";
import { authHeader, createTestUserWithRoles, disconnectTestDependencies } from "../../test/integration-helpers";
import { clearMatchWorld, createAcceptedChallenge, createTestTeam, type TestTeam } from "../../test/match-world";
import { algiersTime, closeTestEntries, createTestTournament, enterTestTeams, FIRST_DAY } from "../../test/tournament-world";
import { finalizeConsensusWindows, processResultDeadlines } from "../matches/matches.service";
import { processOutbox } from "../notifications/notifications.service";

const app = createApp();
const BASE = "/api/v1/tournaments";
const INSIGHTS = "/api/v1/bookings/owner/insights";
const HOUR_MS = 3_600_000;

interface Captain {
  token: string;
  team: TestTeam;
}

describe("Playing a tournament (#365)", { timeout: 60_000 }, () => {
  let ownerId: string;
  let owner: string;
  let admin: string;
  let adminId: string;
  /** Eight Captains, each alone in a Team. Every test has a tournament of its own for them. */
  let captains: Captain[];

  beforeAll(async () => {
    const [ownerAccount, adminAccount] = await Promise.all(
      (["PITCH_OWNER", "ADMIN"] as const).map((role) => createTestUserWithRoles(app, [role])),
    );
    ownerId = ownerAccount!.user.id;
    owner = ownerAccount!.accessToken;
    admin = adminAccount!.accessToken;
    adminId = adminAccount!.user.id;
    captains = await Promise.all(
      Array.from({ length: 8 }, async () => {
        const { user, accessToken } = await createTestUserWithRoles(app, ["PLAYER"]);
        return { token: accessToken, team: await createTestTeam([user.id]) };
      }),
    );
  });

  afterAll(async () => {
    await prisma.pitch.deleteMany({ where: { ownerId } });
    await prisma.tournament.deleteMany({ where: { hostId: ownerId } });
    await clearMatchWorld();
    await disconnectTestDependencies();
  });

  const send = (method: "get" | "post" | "patch", path: string, token: string, body?: object, key?: string) => {
    const call = request(app)[method](path).set(authHeader(token));
    if (key) void call.set("Idempotency-Key", key);
    return body ? call.send(body) : call;
  };
  const captainOf = (teamId: string) => captains.find((captain) => captain.team.id === teamId)!;
  const read = async (id: string): Promise<Tournament> => (await send("get", `${BASE}/${id}`, owner)).body;
  const matchOf = (tournament: Tournament, number: number): TournamentMatch =>
    tournament.matches.find((match) => match.number === number)!;

  /** A tournament on a Pitch of its own, after the draw. */
  async function drawnTournament(firstDay = FIRST_DAY, entered = captains): Promise<Tournament> {
    const { id } = await createTestTournament(ownerId, { firstDay });
    await enterTestTeams(id, entered.map((captain) => captain.team));
    await closeTestEntries(id);
    const drawn = await send("post", `${BASE}/${id}/draw`, owner, {}, randomUUID());
    expect(drawn.status, JSON.stringify(drawn.body)).toBe(200);
    return drawn.body;
  }

  /** As if the match had been played, each at an hour of its own on the Pitch. */
  async function finish(
    { id, number }: TournamentMatch,
    startAt = new Date(Date.now() - (40 - 2 * number) * HOUR_MS),
  ): Promise<void> {
    const data = { startAt, endAt: new Date(startAt.getTime() + HOUR_MS) };
    await prisma.tournamentMatch.update({ where: { id }, data });
    await prisma.booking.updateMany({ where: { tournamentMatchId: id }, data });
    await prisma.match.updateMany({ where: { booking: { tournamentMatchId: id } }, data });
  }
  const enterScore = (tournament: Tournament, number: number, score: object, token = owner, key: string = randomUUID()) =>
    send("post", `${BASE}/${tournament.id}/matches/${matchOf(tournament, number).id}/score`, token, score, key);
  /** Plays a match, and returns the tournament with its score. */
  async function play(tournament: Tournament, number: number, homeScore: number, awayScore: number, shootout?: object) {
    await finish(matchOf(tournament, number));
    const res = await enterScore(tournament, number, { homeScore, awayScore, shootout });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body as Tournament;
  }
  /** Sends every message waiting, also those other test files left behind. */
  async function tellEveryone(): Promise<void> {
    while ((await processOutbox(200)).processedCount > 0);
  }
  const resultSeenBy = async (match: TournamentMatch, token: string): Promise<MatchResultViewerState> =>
    (await send("get", `/api/v1/matches/${match.matchId}/results`, token)).body;
  const ratingChanges = (match: TournamentMatch) =>
    prisma.ratingHistory.findMany({ where: { matchId: match.matchId! }, orderBy: { teamId: "asc" } });

  it("a drawn match has a Booking and a match like any other, and no challenge", async () => {
    const tournament = await drawnTournament();
    const groupMatches = tournament.matches.filter((match) => match.stage === "GROUP");
    expect(groupMatches).toHaveLength(12);
    const match = matchOf(tournament, 1);
    const [home, away] = [captainOf(match.homeTeam!.id), captainOf(match.awayTeam!.id)];

    const booking = await send("get", `/api/v1/bookings/${match.bookingId}`, home.token);
    expect(booking.body).toMatchObject({
      challengeId: null,
      organizerUserId: ownerId,
      status: "CONFIRMED",
      priceAmountMinor: 0,
      paymentStatus: "WAIVED",
      startAt: match.startAt,
      endAt: match.endAt,
      matchId: match.matchId,
    });
    const played = await send("get", `/api/v1/matches/${match.matchId}`, away.token);
    expect(played.body).toMatchObject({
      status: "SCHEDULED",
      homeTeamId: home.team.id,
      awayTeamId: away.team.id,
      format: "FIVE_A_SIDE",
      viewerActions: { canSubmitLineup: true },
    });
    // Its Booking holds the time now, and the knockout still holds its own.
    const holding = await prisma.tournamentMatch.findMany({ where: { tournamentId: tournament.id, holdsTime: true } });
    expect(holding.map((held) => held.number).sort()).toEqual([13, 14, 15]);
    expect(matchOf(tournament, 13)).toMatchObject({ homeTeam: null, awayTeam: null, bookingId: null, matchId: null });

    // Both Captains hear about it once, as "New match", and answer like any Player.
    await tellEveryone();
    for (const captain of [home, away]) {
      const told = await prisma.notification.findMany({
        where: { recipientUserId: captain.team.captainId, resourceId: { in: [match.matchId!, match.bookingId!] } },
      });
      expect(told.map((notification) => notification.type)).toEqual(["MATCH_SCHEDULED"]);
      const replies = `/api/v1/matches/${match.matchId}/replies/${captain.team.id}`;
      const reply = await request(app)
        .put(`${replies}/${captain.team.captainId}`)
        .set(authHeader(captain.token))
        .send({ answer: "IN" });
      expect(reply.status, JSON.stringify(reply.body)).toBe(200);
    }
  });

  it("refuses what an ordinary match allows, with a message an installed app can show", async () => {
    const tournament = await drawnTournament();
    const match = matchOf(tournament, 1);
    const { token } = captainOf(match.homeTeam!.id);
    const refused = async (res: request.Test | Promise<request.Response>, message: RegExp) => {
      const { status, body } = await res;
      expect(status, JSON.stringify(body)).toBe(409);
      expect(body.message).toMatch(message);
    };
    const booking = `/api/v1/bookings/${match.bookingId}`;
    await refused(send("post", `${booking}/cancel`, token, {}), /^This is a tournament match/);
    await refused(send("post", `${booking}/cancel`, owner, { reason: "Rain" }), /^This is a tournament match/);

    await finish(match);
    const submit = `/api/v1/matches/${match.matchId}/result-submissions`;
    const score = { homeScore: 2, awayScore: 1 };
    await refused(send("post", submit, token, score), /The Pitch Owner enters its score/);
    await refused(send("post", submit, owner, score), /The Pitch Owner enters its score/);
    await refused(send("patch", `${booking}/payment`, owner, { paymentStatus: "UNPAID" }), /^This is a tournament match/);
    const outcomes = [match.homeTeam, match.awayTeam].map((team) => ({ teamId: team!.id, type: "NO_SHOW" }));
    await refused(send("post", `${booking}/outcome-report`, owner, { outcomes }), /^This is a tournament match/);

    const none = { canCancel: false, canSubmitScore: false, canMarkPayment: false, canReportOutcome: false };
    for (const viewer of [token, owner]) {
      expect((await send("get", booking, viewer)).body.viewerPermissions).toMatchObject(none);
    }
    // So nobody is asked for any of it, and the match stays open for as long as the score takes.
    const about = (body: object) => JSON.stringify(body).includes(match.matchId!) || JSON.stringify(body).includes(match.bookingId!);
    expect(about((await send("get", "/api/v1/bookings/action-queue", token)).body)).toBe(false);
    expect(about((await send("get", "/api/v1/bookings/owner/actions", owner)).body)).toBe(false);
    await processResultDeadlines(new Date(Date.now() + 72 * HOUR_MS));
    expect((await enterScore(tournament, 1, score)).status).toBe(200);
  });

  it("a Team can't book an ordinary match over its tournament match", async () => {
    // On days of its own: these Teams play in the other tests' tournaments too.
    const tournament = await drawnTournament(FIRST_DAY + 20);
    const { startAt, endAt, homeTeam, awayTeam } = matchOf(tournament, 1);
    const playing = [homeTeam!, awayTeam!];
    const free = captains.filter((captain) => !playing.some((team) => team.id === captain.team.id));
    // Somewhere else, open at the same hours.
    const { pitchId, gameOptionId } = await createTestTournament(ownerId, { firstDay: FIRST_DAY + 40 });
    const challenge = (home: Captain, away: Captain) => createAcceptedChallenge(home.team, away.team, new Date(startAt));
    const request = async (home: Captain, away: Captain) => {
      const input = { challengeId: await challenge(home, away), pitchId, gameOptionId, startAt };
      return send("post", "/api/v1/bookings", home.token, input, randomUUID());
    };

    for (const team of playing) {
      const conflict = { code: "INVENTORY_CONFLICT", message: `${team.name} has a tournament match at this time` };
      const refused = await request(captainOf(team.id), free[0]!);
      expect(refused.status).toBe(409);
      expect(refused.body).toMatchObject(conflict);

      // Requested before the draw, and not answered yet.
      const waiting = await prisma.booking.create({
        data: {
          challengeId: await challenge(free[1]!, captainOf(team.id)),
          pitchId,
          gameOptionId,
          organizerUserId: free[1]!.team.captainId,
          challengerTeamId: free[1]!.team.id,
          opponentTeamId: team.id,
          startAt,
          endAt,
          priceAmountMinor: 400_000,
          status: "PENDING_OWNER_CONFIRMATION",
          ownerResponseDeadline: new Date(Date.now() + HOUR_MS),
        },
      });
      const unconfirmed = await send("post", `/api/v1/bookings/${waiting.id}/confirm`, owner, {}, randomUUID());
      expect(unconfirmed.status).toBe(409);
      expect(unconfirmed.body).toMatchObject(conflict);
      await prisma.booking.delete({ where: { id: waiting.id } });
    }
    expect((await request(free[2]!, free[3]!)).status).toBe(201);
  });

  it("changes nothing in Insights except how full the Pitches are", async () => {
    const match = matchOf(await drawnTournament(), 1);
    await finish(match, algiersTime(-1, 18));
    const yesterday = dayOf(algiersTime(-1, 18));
    const days = { pitchId: match.pitchId, startDay: yesterday, endDay: yesterday };
    const insights = await send("get", `${INSIGHTS}?${new URLSearchParams(days)}`, owner);
    expect(insights.status, JSON.stringify(insights.body)).toBe(200);
    expect(insights.body).toMatchObject({
      money: { takenAmountMinor: 0, waivedAmountMinor: 0, unpaidCount: 0, stillToComeAmountMinor: 0 },
      bookings: { total: 0, footConnect: 0, direct: 0 },
      requests: { received: 0 },
    });
    expect(insights.body.occupancy.bookedMinutes).toBe(60);
    const exported = await send("get", `${INSIGHTS}/bookings?${new URLSearchParams(days)}`, owner);
    expect(exported.body).toMatchObject({ items: [], total: 0 });
  });

  it("the Pitch Owner's score counts at once, and moves Elo once, 24 hours later", async () => {
    let tournament = await drawnTournament();
    const match = matchOf(tournament, 1);
    const [home, away] = [captainOf(match.homeTeam!.id), captainOf(match.awayTeam!.id)];

    expect((await enterScore(tournament, 1, { homeScore: 2, awayScore: 1 })).status).toBe(409); // not played yet
    await finish(match);
    expect((await enterScore(tournament, 1, { homeScore: 2, awayScore: 1 }, home.token)).status).toBe(403);
    const shootout = { homeScore: 4, awayScore: 3 };
    expect((await enterScore(tournament, 1, { homeScore: 1, awayScore: 1, shootout })).status).toBe(422);

    const before = Date.now();
    const entered = await enterScore(tournament, 1, { homeScore: 2, awayScore: 1 });
    expect(entered.status, JSON.stringify(entered.body)).toBe(200);
    tournament = entered.body;
    expect(matchOf(tournament, 1).score).toEqual({ homeScore: 2, awayScore: 1, shootout: null, walkover: false });
    const { standings } = tournament.groups.find(({ group }) => group === match.group)!;
    expect(standings[0]).toMatchObject({ team: match.homeTeam, played: 1, won: 1, goalsFor: 2, points: 3 });

    for (const [captain, role] of [[home, "HOME_CAPTAIN"], [away, "AWAY_CAPTAIN"]] as const) {
      const seen = await resultSeenBy(match, captain.token);
      expect(seen).toMatchObject({
        status: "CONSENSUS_PENDING",
        allSubmissions: [{ role: "PITCH_OWNER", homeScore: 2, awayScore: 1 }],
        consensusWindow: { status: "OPEN", dissentingRole: role },
      });
      expect(new Date(seen.consensusWindow!.closesAt).getTime()).toBeGreaterThanOrEqual(before + 24 * HOUR_MS);
      const { viewerActions } = (await send("get", `/api/v1/matches/${match.matchId}`, captain.token)).body;
      expect(viewerActions).toMatchObject({
        canDispute: true,
        canSubmitResult: false,
        canCancel: false,
        resultDeadline: seen.consensusWindow!.closesAt,
      });
    }

    // The same score again changes nothing. Another one has to go through a dispute.
    expect((await enterScore(tournament, 1, { homeScore: 2, awayScore: 1 })).status).toBe(200);
    expect((await enterScore(tournament, 1, { homeScore: 3, awayScore: 1 })).status).toBe(409);

    await finalizeConsensusWindows(new Date(Date.now() + 23 * HOUR_MS));
    expect(await ratingChanges(match)).toEqual([]);
    await finalizeConsensusWindows(new Date(Date.now() + 25 * HOUR_MS));
    await finalizeConsensusWindows(new Date(Date.now() + 25 * HOUR_MS));
    expect(await ratingChanges(match)).toHaveLength(2);
    expect(await resultSeenBy(match, home.token)).toMatchObject({
      status: "VERIFIED",
      result: { homeScore: 2, awayScore: 1, verificationMethod: "PITCH_OWNER" },
    });
  });

  /** Every group match, the lower place always winning 1-0: A1 and B1 are first, A2 and B2 second. */
  async function playGroups(tournament: Tournament): Promise<Tournament> {
    const numbers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    await Promise.all(numbers.map((number) => finish(matchOf(tournament, number))));
    for (const number of numbers.slice(0, 10)) {
      expect((await enterScore(tournament, number, { homeScore: 1, awayScore: 0 })).status).toBe(200);
    }
    // The last of each group, sent together.
    const last = await Promise.all([11, 12].map((number) => enterScore(tournament, number, { homeScore: 1, awayScore: 0 })));
    expect(last.map((res) => res.status)).toEqual([200, 200]);
    return read(tournament.id);
  }
  /** Who has a place of the draw: "A1" from the first match of its group. */
  const teamAt = (tournament: Tournament, place: string) => {
    const match = tournament.matches.find((m) => m.stage === "GROUP" && (m.home === place || m.away === place))!;
    return match.home === place ? match.homeTeam! : match.awayTeam!;
  };
  const teamsOf = (tournament: Tournament, number: number) => {
    const { homeTeam, awayTeam } = matchOf(tournament, number);
    return [homeTeam, awayTeam];
  };

  it("goes from the groups to the semi-finals, a shootout and a winner", async () => {
    let tournament = await playGroups(await drawnTournament());
    const [a1, a2, b1, b2] = ["A1", "A2", "B1", "B2"].map((place) => teamAt(tournament, place));
    expect(tournament.groups.map(({ group, standings }) => [group, standings.map((row) => row.points)])).toEqual([
      ["A", [9, 6, 3, 0]],
      ["B", [9, 6, 3, 0]],
    ]);
    expect(teamsOf(tournament, 13)).toEqual([a1, b2]);
    expect(teamsOf(tournament, 14)).toEqual([b1, a2]);
    const semiFinal = matchOf(tournament, 13);
    expect(await prisma.booking.count({ where: { tournamentMatchId: semiFinal.id } })).toBe(1);
    expect(matchOf(tournament, 15)).toMatchObject({ homeTeam: null, matchId: null });

    await finish(semiFinal);
    const level = { homeScore: 1, awayScore: 1 };
    const unfinished = await enterScore(tournament, 13, level);
    expect(unfinished.status).toBe(422);
    expect(unfinished.body.message).toBe("A knockout match that ended level needs its shootout score");
    tournament = await play(tournament, 13, 1, 1, { homeScore: 3, awayScore: 4 });
    expect(await resultSeenBy(semiFinal, captainOf(a1!.id).token)).toMatchObject({
      allSubmissions: [level],
      shootout: { homeScore: 3, awayScore: 4 },
    });
    expect(teamsOf(tournament, 15)).toEqual([b2, null]);

    tournament = await play(tournament, 14, 2, 0);
    expect(teamsOf(tournament, 15)).toEqual([b2, b1]);
    expect(tournament.winner).toBeNull();
    tournament = await play(tournament, 15, 0, 1);
    expect(tournament.winner).toEqual(b1);

    // The shootout decided who went on. For Elo the match is a draw.
    await finalizeConsensusWindows(new Date(Date.now() + 25 * HOUR_MS));
    expect((await ratingChanges(semiFinal)).map((change) => Number(change.actualScore))).toEqual([0.5, 0.5]);

    const cancelled = await send("post", `${BASE}/${tournament.id}/cancel`, owner, { reason: "Test" }, randomUUID());
    expect(cancelled.body).toMatchObject({ status: "CANCELLED", winner: null });
  });

  /** A2's Captain disputes the first match, which A1 won 1-0. An Admin gives it to A2, 3-0. */
  async function correctFirstMatch(tournament: Tournament) {
    const match = matchOf(tournament, 1);
    const captain = captainOf(match.awayTeam!.id);
    const dispute = () => send("post", `/api/v1/matches/${match.matchId}/disputes`, captain.token, { reason: "We won 3-0" });
    // Sent twice at once, as when the first answer is slow.
    const [disputed, again] = await Promise.all([dispute(), dispute()]);
    expect(disputed.status, JSON.stringify(disputed.body)).toBe(200);
    expect(again.body).toEqual(disputed.body);
    // Elo waits for the Admin, whatever the time.
    await finalizeConsensusWindows(new Date(Date.now() + 25 * HOUR_MS));
    expect(await ratingChanges(match)).toEqual([]);
    const resolution = { homeScore: 0, awayScore: 3, reason: "Both Captains agree" };
    const resolve = () => send("post", `/api/v1/admin/match-result-disputes/${disputed.body.id}/resolve`, admin, resolution);
    const resolved = await resolve();
    expect(resolved.status, JSON.stringify(resolved.body)).toBe(200);
    expect((await resolve()).status).toBe(200);
    expect(await ratingChanges(match)).toHaveLength(2);
    return read(tournament.id);
  }

  it("an Admin's correction sends the right Teams on, before their next match has started", async () => {
    const before = await playGroups(await drawnTournament());
    const [a1, a2, b1, b2] = ["A1", "A2", "B1", "B2"].map((place) => teamAt(before, place));
    await tellEveryone();

    // The other Captain and the Pitch Owner can't dispute it too.
    const after = await correctFirstMatch(before);
    const disputes = `/api/v1/matches/${matchOf(after, 1).matchId}/disputes`;
    expect((await send("post", disputes, captainOf(a1!.id).token, { reason: "No" })).status).toBe(409);
    expect((await send("post", disputes, owner, { reason: "No" })).status).toBe(403);

    expect(matchOf(after, 1).score).toMatchObject({ homeScore: 0, awayScore: 3 });
    expect(after.groups[0]!.standings.slice(0, 2).map((row) => row.team)).toEqual([a2, a1]);
    expect(teamsOf(after, 13)).toEqual([a2, b2]);
    expect(teamsOf(after, 14)).toEqual([b1, a1]);
    const [replaced, booked] = [matchOf(before, 13), matchOf(after, 13)];
    expect(booked.matchId).not.toBe(replaced.matchId);
    const old = await prisma.match.findUniqueOrThrow({ where: { id: replaced.matchId! }, include: { booking: true } });
    expect([old.status, old.booking.status]).toEqual(["CANCELLED", "CANCELLED_BY_OWNER"]);
    expect(old.booking.cancelledByUserId).toBe(adminId);

    // Both Teams are told.
    await tellEveryone();
    const told = async (teamId: string, matchId: string) =>
      (
        await prisma.notification.findMany({
          where: { recipientUserId: captainOf(teamId).team.captainId, resourceId: matchId },
          orderBy: { createdAt: "asc" },
        })
      ).map((notification) => notification.type);
    expect(await told(a1!.id, replaced.matchId!)).toEqual(["MATCH_SCHEDULED", "MATCH_CANCELLED"]);
    expect(await told(a2!.id, booked.matchId!)).toEqual(["MATCH_SCHEDULED"]);
  });

  it("an Admin's correction after the next match has started changes only the table", async () => {
    const before = await playGroups(await drawnTournament());
    await finish(matchOf(before, 13));
    const after = await correctFirstMatch(before);
    expect(after.groups[0]!.standings[0]!.team).toEqual(teamAt(before, "A2"));
    for (const number of [13, 14]) {
      expect(teamsOf(after, number)).toEqual(teamsOf(before, number));
      expect(matchOf(after, number).matchId).toBe(matchOf(before, number).matchId);
    }
  });

  it("an Admin's correction doesn't book a match whose time something else has taken since", async () => {
    const before = await playGroups(await drawnTournament());
    const [a1, a2, b1, b2] = ["A1", "A2", "B1", "B2"].map((place) => teamAt(before, place));
    // Its Booking was cancelled, as when a Team's last Player deletes their account.
    const { id, bookingId, matchId, pitchId, startAt } = matchOf(before, 13);
    await prisma.booking.update({ where: { id: bookingId! }, data: { status: "CANCELLED_BY_OWNER", cancelledAt: new Date() } });
    await prisma.match.update({ where: { id: matchId! }, data: { status: "CANCELLED" } });
    const direct = { pitchId, startAt, durationMinutes: 60, priceAmountMinor: 0, customerName: "Karim" };
    const taken = await send("post", "/api/v1/bookings/owner/direct", owner, direct, randomUUID());
    expect(taken.status, JSON.stringify(taken.body)).toBe(201);

    const after = await correctFirstMatch(before);
    expect(teamsOf(after, 13)).toEqual([a2, b2]);
    expect(matchOf(after, 13)).toMatchObject({ bookingId: null, matchId: null });
    expect((await prisma.tournamentMatch.findUniqueOrThrow({ where: { id } })).holdsTime).toBe(false);
    expect(teamsOf(after, 14)).toEqual([b1, a1]);
    expect(matchOf(after, 14).bookingId).not.toBeNull();
  });

  it("cancelling a drawn tournament cancels its matches to come, and keeps those that started", async () => {
    let tournament = await drawnTournament();
    await finish(matchOf(tournament, 1));
    const cancelled = await send("post", `${BASE}/${tournament.id}/cancel`, owner, { reason: "Flooded" }, randomUUID());
    expect(cancelled.status, JSON.stringify(cancelled.body)).toBe(200);
    const bookings = await prisma.booking.groupBy({
      by: ["status"],
      where: { tournamentMatch: { tournamentId: tournament.id } },
      _count: true,
    });
    expect(bookings.map(({ status, _count }) => [status, _count]).sort()).toEqual([
      ["CANCELLED_BY_OWNER", 11],
      ["CONFIRMED", 1],
    ]);
    expect(await prisma.match.count({
      where: { status: "CANCELLED", booking: { tournamentMatch: { tournamentId: tournament.id } } },
    })).toBe(11);

    // What was played can still have its score, and moves Elo.
    const scored = await enterScore(tournament, 1, { homeScore: 2, awayScore: 2 });
    expect(scored.status, JSON.stringify(scored.body)).toBe(200);
    tournament = scored.body;
    expect(matchOf(tournament, 1).score).toMatchObject({ homeScore: 2, awayScore: 2 });
    expect((await enterScore(tournament, 2, { homeScore: 2, awayScore: 2 })).status).toBe(409);
  });

  it("a Team whose last Player deletes their account leaves its matches, and each person hears it once", async () => {
    const { user, accessToken } = await createTestUserWithRoles(app, ["PLAYER"]);
    const leaving = { token: accessToken, team: await createTestTeam([user.id]) };
    const tournament = await drawnTournament(FIRST_DAY, [leaving, ...captains.slice(1)]);
    await tellEveryone();

    const deleted = await send("post", "/api/v1/users/me/deletion", leaving.token, { password: "password123" });
    expect(deleted.status, JSON.stringify(deleted.body)).toBe(204);
    await tellEveryone();
    const after = await read(tournament.id);
    const own = tournament.matches.filter((match) => [match.homeTeam?.id, match.awayTeam?.id].includes(leaving.team.id));
    expect(own).toHaveLength(3);
    for (const { number, matchId, bookingId, homeTeam, awayTeam } of own) {
      expect(matchOf(after, number)).toMatchObject({ homeTeam, awayTeam, bookingId: null, matchId: null });
      const opponent = captainOf(homeTeam!.id === leaving.team.id ? awayTeam!.id : homeTeam!.id);
      const told = async (recipientUserId: string) =>
        (
          await prisma.notification.findMany({
            where: { recipientUserId, resourceId: { in: [matchId!, bookingId!] }, type: { endsWith: "CANCELLED" } },
          })
        ).map((notification) => notification.type);
      expect(await told(opponent.team.captainId)).toEqual(["MATCH_CANCELLED"]);
      expect(await told(ownerId)).toEqual(["BOOKING_CANCELLED"]);
    }
  });
});
