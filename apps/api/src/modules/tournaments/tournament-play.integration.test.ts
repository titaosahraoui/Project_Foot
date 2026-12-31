import { randomUUID } from "node:crypto";
import type request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { MatchResultViewerState, Tournament, TournamentMatch } from "@footconnect/shared";
import { dayOf } from "../../lib/algiers-day";
import { prisma } from "../../lib/prisma";
import { disconnectTestDependencies } from "../../test/integration-helpers";
import { clearMatchWorld, createAcceptedChallenge } from "../../test/match-world";
import {
  createAccount,
  createCaptains,
  drawTestTournament,
  finishMatch as finish,
  HOUR_MS,
  matchesOf,
  matchOf,
  playGroups as playGroupsOf,
  readTournament,
  runJob,
  send,
  teamAt,
  teamsOf,
  tellEveryone,
  untilSomethingWaits,
  type Account,
  type Captain,
} from "../../test/tournament-play";
import { algiersTime, createTestTournament, FIRST_DAY } from "../../test/tournament-world";
import { lockMatch, lockTournamentLineups } from "../matches/matches.repository";
import { finalizeConsensusWindows, processResultDeadlines } from "../matches/matches.service";

const BASE = "/api/v1/tournaments";
const INSIGHTS = "/api/v1/bookings/owner/insights";
describe("Playing a tournament (#365)", { timeout: 60_000 }, () => {
  let host: Account;
  let ownerId: string;
  let owner: string;
  let admin: string;
  let adminId: string;
  /** Eight Captains, each alone in a Team. Every test has a tournament of its own for them. */
  let captains: Captain[];

  beforeAll(async () => {
    host = await createAccount("PITCH_OWNER");
    ({ id: ownerId, token: owner } = host);
    ({ id: adminId, token: admin } = await createAccount("ADMIN"));
    captains = await createCaptains(8);
  });

  afterAll(async () => {
    await prisma.pitch.deleteMany({ where: { ownerId } });
    await prisma.tournament.deleteMany({ where: { hostId: ownerId } });
    await clearMatchWorld();
    await disconnectTestDependencies();
  });

  const captainOf = (teamId: string) => captains.find((captain) => captain.team.id === teamId)!;
  const read = (id: string) => readTournament(id, owner);
  const drawnTournament = (firstDay = FIRST_DAY, entered = captains) => drawTestTournament(host, entered, { firstDay });
  const playGroups = (tournament: Tournament) => playGroupsOf(tournament, host);
  const enterScore = (tournament: Tournament, number: number, score: object, token = owner, key: string = randomUUID()) =>
    send("post", `${BASE}/${tournament.id}/matches/${matchOf(tournament, number).id}/score`, token, score, key);
  /** Plays a match, and returns the tournament with its score. */
  async function play(tournament: Tournament, number: number, homeScore: number, awayScore: number, shootout?: object) {
    await finish(matchOf(tournament, number));
    const res = await enterScore(tournament, number, { homeScore, awayScore, shootout });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body as Tournament;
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
      tournament: { id: tournament.id, name: "Hydra Cup", stage: "GROUP", group: match.group },
    });
    // So it's named in both Captains' lists, and in the Pitch Owner's.
    for (const [path, token] of [["mine", home.token], ["mine", away.token], ["owner", owner]] as const) {
      const { items } = (await send("get", `/api/v1/matches/${path}?state=upcoming&pageSize=100`, token)).body;
      expect(items.find(({ id }: { id: string }) => id === match.matchId).tournament).toEqual(played.body.tournament);
    }
    // Its Booking holds the time now, and the knockout still holds its own.
    const holding = await prisma.tournamentMatch.findMany({ where: { tournamentId: tournament.id, holdsTime: true } });
    expect(holding.map((held) => held.number).sort()).toEqual([13, 14, 15]);
    expect(matchOf(tournament, 13)).toMatchObject({ homeTeam: null, awayTeam: null, bookingId: null, matchId: null });

    // Only the message about the draw tells them of it. They answer like any Player.
    await tellEveryone();
    for (const captain of [home, away]) {
      const told = await prisma.notification.findMany({
        where: { recipientUserId: captain.team.captainId, resourceId: { in: [match.matchId!, match.bookingId!] } },
      });
      expect(told).toEqual([]);
      const replies = `/api/v1/matches/${match.matchId}/replies/${captain.team.id}`;
      const reply = await send("put", `${replies}/${captain.team.captainId}`, captain.token, { answer: "IN" });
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
    const late = await send("post", `/api/v1/matches/${match.matchId}/disputes`, home.token, { reason: "We won 3-1" });
    expect(late.status).toBe(409);
    expect(late.body.message).toBe("This score can't be disputed any more");
  });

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

  it("an Admin's correction waits for a Captain who is setting the next match's Lineup, without a deadlock", async () => {
    const before = await playGroups(await drawnTournament());
    let correction!: Promise<Tournament>;
    // What setting a Lineup locks: the match, then who plays for whom in the tournament.
    await prisma.$transaction(
      async (tx) => {
        await lockMatch(matchOf(before, 13).matchId!, tx);
        correction = correctFirstMatch(before);
        await untilSomethingWaits();
        await lockTournamentLineups(before.id, tx);
      },
      { timeout: 20_000 },
    );
    expect(teamsOf(await correction, 13)).toEqual(["A2", "B2"].map((place) => teamAt(before, place)));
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
    const [leaving] = await createCaptains(1);
    const tournament = await drawnTournament(FIRST_DAY, [leaving!, ...captains.slice(1)]);
    await tellEveryone();

    const deleted = await send("post", "/api/v1/users/me/deletion", leaving!.token, { password: "password123" });
    expect(deleted.status, JSON.stringify(deleted.body)).toBe(204);
    // The worker takes the Team out of the tournament. A second time changes nothing.
    await runJob("tournament-withdrawal", leaving!.team.id);
    const after = await read(tournament.id);
    await runJob("tournament-withdrawal", leaving!.team.id);
    expect(await read(tournament.id)).toEqual(after);
    await tellEveryone();
    const own = matchesOf(tournament, leaving!.team.id);
    expect(own).toHaveLength(3);
    for (const { number, matchId, bookingId, homeTeam, awayTeam } of own) {
      const isHome = homeTeam!.id === leaving!.team.id;
      expect(matchOf(after, number)).toMatchObject({
        homeTeam,
        awayTeam,
        bookingId: null,
        matchId: null,
        score: { homeScore: isHome ? 0 : 3, awayScore: isHome ? 3 : 0, walkover: true },
      });
      const opponent = captainOf(isHome ? awayTeam!.id : homeTeam!.id);
      const told = async (recipientUserId: string) =>
        (
          await prisma.notification.findMany({
            where: { recipientUserId, resourceId: { in: [matchId!, bookingId!] }, type: { endsWith: "CANCELLED" } },
          })
        ).map((notification) => notification.type);
      expect(await told(opponent.team.captainId)).toEqual(["MATCH_CANCELLED"]);
      expect(await told(ownerId)).toEqual(["BOOKING_CANCELLED"]);
    }
    const reliability = await prisma.teamReliability.findUniqueOrThrow({ where: { teamId: leaving!.team.id } });
    expect(reliability).toMatchObject({ completed: 0, lateCancellations: 1, noShows: 0 });
  });
});
