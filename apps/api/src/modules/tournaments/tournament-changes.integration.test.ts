import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Tournament, TournamentEntry } from "@footconnect/shared";
import { prisma } from "../../lib/prisma";
import { disconnectTestDependencies } from "../../test/integration-helpers";
import { clearMatchWorld, createTestMatch } from "../../test/match-world";
import {
  command,
  createAccount,
  createCaptains,
  drawTestTournament,
  finishMatch,
  HOUR_MS,
  matchesOf,
  matchOf,
  playGroups,
  readTournament,
  refusal,
  runJob,
  send,
  teamAt,
  teamsOf,
  tellEveryone,
  type Account,
  type Captain,
} from "../../test/tournament-play";
import { algiersTime, createTestTournament, enterTestTeams, FIRST_DAY } from "../../test/tournament-world";
import { getActiveLineupLocks } from "../matches/matches.service";

const CLEAN = { completed: 0, lateCancellations: 0, noShows: 0 };

describe("Changes to a tournament (#366)", { timeout: 60_000 }, () => {
  let owner: Account;
  let admin: Account;
  /** Eight Captains for each test, each alone in a Team, so that its reliability starts from nothing. */
  let captains: Captain[];

  beforeAll(async () => {
    [owner, admin] = await Promise.all([createAccount("PITCH_OWNER"), createAccount("ADMIN")]);
  });
  beforeEach(async () => {
    captains = await createCaptains(8);
  });
  afterAll(async () => {
    await prisma.pitch.deleteMany({ where: { ownerId: owner.id } });
    await prisma.tournament.deleteMany({ where: { hostId: owner.id } });
    await clearMatchWorld();
    await disconnectTestDependencies();
  });

  const captainOf = (teamId: string) => captains.find((captain) => captain.team.id === teamId)!;
  const drawn = () => drawTestTournament(owner, captains);
  const read = (tournament: Tournament) => readTournament(tournament.id, owner.token);
  const matchPath = (tournament: Tournament, number: number) =>
    `${tournament.id}/matches/${matchOf(tournament, number).id}`;
  const enterScore = (tournament: Tournament, number: number, homeScore: number, awayScore: number) =>
    command(`${matchPath(tournament, number)}/score`, owner.token, { homeScore, awayScore });
  const reportNoShow = (tournament: Tournament, number: number, teamIds: string[]) =>
    command(`${matchPath(tournament, number)}/no-show`, owner.token, { teamIds });
  const entryPath = async (tournament: Tournament, teamId: string) => {
    const { id } = await prisma.tournamentEntry.findFirstOrThrow({ where: { tournamentId: tournament.id, teamId } });
    return `${tournament.id}/entries/${id}`;
  };
  const reliabilityOf = async (teamId: string) => {
    const found = await prisma.teamReliability.findUnique({ where: { teamId } });
    return found
      ? { completed: found.completed, lateCancellations: found.lateCancellations, noShows: found.noShows }
      : CLEAN;
  };
  const outcomeOf = (bookingId: string, teamId: string) =>
    prisma.bookingTeamOutcome.findFirstOrThrow({ where: { bookingId, teamId } });
  /** The day after, once nobody can dispute the no-shows of a match any more. */
  const endDisputes = async (bookingId: string) => {
    const absent = await prisma.bookingTeamOutcome.findMany({ where: { bookingId, type: "NO_SHOW" } });
    for (const { id } of absent) await runJob("outcome-finalization", id, new Date(Date.now() + 25 * HOUR_MS));
  };
  const standingOf = (tournament: Tournament, teamId: string) =>
    tournament.groups.flatMap(({ standings }) => standings).find((row) => row.team.id === teamId)!;
  /** Whether the Pitch Owner can give a time to a customer, which only works when nothing has it. */
  const book = async ({ pitchId, startAt }: { pitchId: string; startAt: string }) => {
    const input = { pitchId, startAt, durationMinutes: 60, priceAmountMinor: 0, customerName: "Karim" };
    return (await send("post", "/api/v1/bookings/owner/direct", owner.token, input, randomUUID())).status;
  };

  describe("A Team that doesn't come", () => {
    it("gives its opponent a Walkover at once, and has a no-show after 24 hours", async () => {
      let tournament = await drawn();
      const { homeTeam, awayTeam, bookingId, matchId } = matchOf(tournament, 1);
      const [absent, present] = [homeTeam!.id, awayTeam!.id];
      const path = `${matchPath(tournament, 1)}/no-show`;
      const body = { teamIds: [absent] };
      expect(await refusal(path, owner.token, body)).toEqual([409, "The score can be entered once the match has ended"]);

      await finishMatch(matchOf(tournament, 1));
      const elsewhere = matchOf(tournament, 2).homeTeam!.id;
      expect((await refusal(path, captainOf(present).token, body))[0]).toBe(403);
      expect(await refusal(path, owner.token, { teamIds: [elsewhere] })).toEqual([422, "This Team doesn't play this match"]);

      tournament = await reportNoShow(tournament, 1, [absent]);
      expect(matchOf(tournament, 1).score).toEqual({ homeScore: 0, awayScore: 3, shootout: null, walkover: true });
      expect(standingOf(tournament, present)).toMatchObject({ played: 1, won: 1, goalsFor: 3, points: 3 });
      expect(standingOf(tournament, absent)).toMatchObject({ played: 1, lost: 1, goalsAgainst: 3, points: 0 });
      // Once reported, it's a dispute that changes it. The same report again changes nothing.
      expect(await reportNoShow(tournament, 1, [absent])).toEqual(tournament);
      expect((await refusal(path, owner.token, { teamIds: [present] }))[0]).toBe(409);
      expect((await refusal(`${matchPath(tournament, 1)}/score`, owner.token, { homeScore: 1, awayScore: 0 }))[0]).toBe(409);

      expect(await reliabilityOf(present)).toEqual({ ...CLEAN, completed: 1 });
      expect(await reliabilityOf(absent)).toEqual(CLEAN);
      await endDisputes(bookingId!);
      await endDisputes(bookingId!);
      expect(await reliabilityOf(absent)).toEqual({ ...CLEAN, noShows: 1 });
      // Nobody played, so Elo doesn't move.
      expect(await prisma.ratingHistory.count({ where: { matchId: matchId! } })).toBe(0);
    });

    it("neither Team comes: both lose 0-3, and a no-show for each", async () => {
      let tournament = await drawn();
      const teams = teamsOf(tournament, 1).map((team) => team!.id);
      await finishMatch(matchOf(tournament, 1));
      tournament = await reportNoShow(tournament, 1, teams);
      await endDisputes(matchOf(tournament, 1).bookingId!);
      for (const teamId of teams) {
        expect(standingOf(tournament, teamId)).toMatchObject({ played: 1, lost: 1, goalsFor: 0, goalsAgainst: 3, points: 0 });
        expect(await reliabilityOf(teamId)).toEqual({ ...CLEAN, noShows: 1 });
      }
    });

    it("neither Team comes to a semi-final: the winner of the other one wins the tournament", async () => {
      let tournament = await playGroups(await drawn(), owner);
      const b1 = teamAt(tournament, "B1");
      const final = matchOf(tournament, 15);
      await finishMatch(matchOf(tournament, 13));
      tournament = await reportNoShow(tournament, 13, teamsOf(tournament, 13).map((team) => team!.id));
      expect(tournament.winner).toBeNull();
      // The final won't be played, whoever wins the other semi-final, so its time is free.
      expect(matchOf(tournament, 15)).toMatchObject({ homeTeam: null, awayTeam: null, score: null });
      expect(await book(final)).toBe(201);

      await finishMatch(matchOf(tournament, 14));
      tournament = await enterScore(tournament, 14, 2, 1);
      expect(matchOf(tournament, 15)).toMatchObject({ awayTeam: b1, bookingId: null, score: { awayScore: 3, walkover: true } });
      expect(tournament.winner).toEqual(b1);
    });

    it("neither Team comes to the final: nobody wins", async () => {
      let tournament = await playGroups(await drawn(), owner);
      for (const number of [13, 14]) {
        await finishMatch(matchOf(tournament, number));
        tournament = await enterScore(tournament, number, 1, 0);
      }
      await finishMatch(matchOf(tournament, 15));
      tournament = await reportNoShow(tournament, 15, teamsOf(tournament, 15).map((team) => team!.id));
      expect(matchOf(tournament, 15).score).toMatchObject({ walkover: true });
      expect(tournament.winner).toBeNull();
    });

    it("an Admin who decides that a Team came corrects the Walkover, and asks for the score", async () => {
      let tournament = await drawn();
      const match = matchOf(tournament, 1);
      const [home, away] = [captainOf(match.homeTeam!.id), captainOf(match.awayTeam!.id)];
      await finishMatch(match);
      tournament = await reportNoShow(tournament, 1, [home.team.id, away.team.id]);

      const overturn = async ({ token, team }: Captain) => {
        const { id } = await outcomeOf(match.bookingId!, team.id);
        const disputed = await send("post", `/api/v1/bookings/team-outcomes/${id}/dispute`, token, { reason: "We came" });
        expect(disputed.status, JSON.stringify(disputed.body)).toBe(200);
        const { id: disputeId } = await prisma.bookingOutcomeDispute.findFirstOrThrow({ where: { teamOutcomeId: id } });
        const decision = { outcome: "COMPLETED", reason: "They were there" };
        const path = `/api/v1/admin/booking-outcome-disputes/${disputeId}/resolve`;
        const resolved = await send("post", path, admin.token, decision);
        expect(resolved.status, JSON.stringify(resolved.body)).toBe(200);
        return read(tournament);
      };
      tournament = await overturn(home);
      expect(matchOf(tournament, 1).score).toMatchObject({ homeScore: 3, awayScore: 0, walkover: true });
      expect(await reliabilityOf(home.team.id)).toEqual({ ...CLEAN, completed: 1 });

      // Both came, so it was played, and nobody has said what the score was.
      tournament = await overturn(away);
      expect(matchOf(tournament, 1).score).toBeNull();
      expect(standingOf(tournament, home.team.id)).toMatchObject({ played: 0, points: 0 });
      const results = `/api/v1/matches/${match.matchId}/result-submissions`;
      for (const { token } of [home, away]) {
        const given = await send("post", results, token, { homeScore: 2, awayScore: 2 });
        expect(given.status, JSON.stringify(given.body)).toBe(200);
      }
      tournament = await read(tournament);
      expect(matchOf(tournament, 1).score).toEqual({ homeScore: 2, awayScore: 2, shootout: null, walkover: false });
      expect(await reliabilityOf(away.team.id)).toEqual({ ...CLEAN, completed: 1 });
      expect(await prisma.ratingHistory.count({ where: { matchId: match.matchId! } })).toBe(2);
    });
  });

  describe("A Team that leaves", () => {
    it("withdraws after the draw: its matches left are Walkovers, their times are free, and it counts once", async () => {
      let tournament = await drawn();
      const leaving = matchOf(tournament, 1).homeTeam!.id;
      const [played, ...left] = matchesOf(tournament, leaving);
      await finishMatch(played!);
      await enterScore(tournament, played!.number, 1, 1);
      const path = `${await entryPath(tournament, leaving)}/withdraw`;
      expect((await refusal(path, captainOf(matchOf(tournament, 1).awayTeam!.id).token, { status: "DRAWN" }))[0]).toBe(403);

      // The Captain read that it's free, then the draw was made.
      expect(await refusal(path, captainOf(leaving).token, { status: "OPEN" })).toEqual([
        409,
        "The draw has been made. Check what withdrawing costs now.",
      ]);
      expect(await reliabilityOf(leaving)).toEqual({ ...CLEAN, completed: 1 });

      const entry = await command<TournamentEntry>(path, captainOf(leaving).token, { status: "DRAWN" });
      expect(entry).toMatchObject({ state: "WITHDRAWN", team: { id: leaving } });
      tournament = await read(tournament);
      expect(matchOf(tournament, played!.number).score).toEqual({ homeScore: 1, awayScore: 1, shootout: null, walkover: false });
      expect(matchOf(tournament, played!.number)).toMatchObject({ hasTime: true, canMove: false });
      expect(left).toHaveLength(2);
      for (const match of left) {
        const isHome = match.homeTeam!.id === leaving;
        expect(matchOf(tournament, match.number)).toMatchObject({
          bookingId: null,
          hasTime: false,
          canMove: false,
          score: { homeScore: isHome ? 0 : 3, awayScore: isHome ? 3 : 0, walkover: true },
        });
        expect(await book(match)).toBe(201);
        expect(await reliabilityOf((isHome ? match.awayTeam : match.homeTeam)!.id)).toEqual(CLEAN);
      }
      expect(await reliabilityOf(leaving)).toEqual({ ...CLEAN, completed: 1, lateCancellations: 1 });

      // Again, with another key.
      expect(await command(path, captainOf(leaving).token, { status: "DRAWN" })).toEqual({ ...entry, team: expect.anything() });
      expect(await reliabilityOf(leaving)).toEqual({ ...CLEAN, completed: 1, lateCancellations: 1 });
    });

    it("withdraws from its semi-final: its opponent plays the final", async () => {
      let tournament = await playGroups(await drawn(), owner);
      const [a1, a4, b2] = ["A1", "A4", "B2"].map((place) => teamAt(tournament, place));
      // A Team that is out has nothing left to withdraw from.
      const out = `${await entryPath(tournament, a4!.id)}/withdraw`;
      expect(await refusal(out, captainOf(a4!.id).token, { status: "DRAWN" })).toEqual([409, "This Team has no match left in this tournament"]);

      await command(`${await entryPath(tournament, a1!.id)}/withdraw`, captainOf(a1!.id).token, { status: "DRAWN" });
      tournament = await read(tournament);
      expect(matchOf(tournament, 13)).toMatchObject({ bookingId: null, score: { homeScore: 0, awayScore: 3, walkover: true } });
      expect(teamsOf(tournament, 15)).toEqual([b2, null]);
    });

    it("is removed by the Host, with a reason: the same, and its reliability doesn't change", async () => {
      let tournament = await drawn();
      const removed = matchOf(tournament, 1).homeTeam!.id;
      const path = `${await entryPath(tournament, removed)}/remove`;
      const reason = { reason: "Never paid the Entry Fee" };
      expect((await refusal(path, owner.token))[0]).toBe(400);
      expect((await refusal(path, captainOf(removed).token, reason))[0]).toBe(403);
      expect(await command(path, owner.token, reason)).toMatchObject({ state: "REMOVED" });

      tournament = await read(tournament);
      for (const match of matchesOf(tournament, removed)) {
        expect(match).toMatchObject({ bookingId: null, score: { walkover: true } });
      }
      expect(standingOf(tournament, removed)).toMatchObject({ played: 3, lost: 3, goalsAgainst: 9, points: 0 });
      expect(await reliabilityOf(removed)).toEqual(CLEAN);
      expect((await refusal(`${await entryPath(tournament, removed)}/withdraw`, captainOf(removed).token, { status: "DRAWN" }))[0]).toBe(409);
    });

    it("is removed before the draw, and can't ask again", async () => {
      const { id } = await createTestTournament(owner.id);
      const [entryId] = await enterTestTeams(id, [captains[0]!.team]);
      await command(`${id}/entries/${entryId}/remove`, owner.token, { reason: "Never paid the Entry Fee" });
      const { token, team } = captains[0]!;
      expect(await refusal(`${id}/entries`, token, { teamId: team.id })).toEqual([409, "The Host removed this Team"]);
    });

    it("is archived between two rounds: the worker takes it out, once", async () => {
      let tournament = await drawn();
      const leaving = matchOf(tournament, 1).homeTeam!.id;
      const own = matchesOf(tournament, leaving);
      for (const match of own) {
        await finishMatch(match);
        // It wins its group, whatever the others do.
        const [homeScore, awayScore] = match.homeTeam!.id === leaving ? [9, 0] : [0, 9];
        tournament = await enterScore(tournament, match.number, homeScore, awayScore);
      }
      const { token } = captainOf(leaving);
      const archived = await send("post", `/api/v1/teams/${leaving}/archive`, token);
      expect(archived.status, JSON.stringify(archived.body)).toBeLessThan(300);

      expect(await runJob("tournament-withdrawal", leaving)).toEqual({ withdrawnCount: 1 });
      expect(await reliabilityOf(leaving)).toEqual({ ...CLEAN, completed: 3, lateCancellations: 1 });
      expect(await runJob("tournament-withdrawal", leaving)).toEqual({ withdrawnCount: 0 });

      // It has won its group, and its opponent in the semi-final goes through.
      const others = tournament.matches.filter((match) => match.stage === "GROUP" && !match.score);
      for (const match of others) {
        await finishMatch(match);
        tournament = await enterScore(tournament, match.number, 1, 0);
      }
      const semiFinal = tournament.matches.find(
        (match) => match.stage === "SEMI_FINAL" && [match.homeTeam?.id, match.awayTeam?.id].includes(leaving),
      )!;
      const opponent = semiFinal.homeTeam!.id === leaving ? semiFinal.awayTeam : semiFinal.homeTeam;
      expect(semiFinal).toMatchObject({ bookingId: null, score: { walkover: true } });
      expect(teamsOf(tournament, 15)).toContainEqual(opponent);
      expect(await reliabilityOf(leaving)).toEqual({ ...CLEAN, completed: 3, lateCancellations: 1 });
    });
  });

  describe("Moving a match", () => {
    const move = (tournament: Tournament, number: number, body: object) =>
      command(`${matchPath(tournament, number)}/move`, owner.token, { reason: "Flooded", ...body });
    const refusedMove = (tournament: Tournament, number: number, body: object, { token }: { token: string } = owner) =>
      refusal(`${matchPath(tournament, number)}/move`, token, { reason: "Flooded", ...body });
    /** In the morning, before any match of the tournament that day. */
    const morning = (days: number, hour = 10) => algiersTime(FIRST_DAY + days, hour).toISOString();

    it("takes its Booking to the new time, and frees the old one", async () => {
      const before = await drawn();
      const match = matchOf(before, 1);
      const { homeTeam, pitchId, matchId, bookingId } = match;
      await prisma.matchReply.create({
        data: {
          matchId: matchId!,
          teamId: homeTeam!.id,
          userId: captainOf(homeTeam!.id).team.captainId,
          setById: captainOf(homeTeam!.id).team.captainId,
          answer: "IN",
        },
      });
      await tellEveryone();
      const startAt = morning(0);
      const after = matchOf(await move(before, 1, { pitchId, startAt }), 1);
      const endAt = new Date(new Date(startAt).getTime() + HOUR_MS).toISOString();
      const by = new Date(new Date(endAt).getTime() + 12 * HOUR_MS).toISOString();
      expect(after).toEqual({ ...match, startAt, endAt, missingScore: { from: "PITCH_OWNER", by } });
      expect(after).toMatchObject({ hasTime: true, canMove: true });

      const { token } = captainOf(homeTeam!.id);
      expect((await send("get", `/api/v1/bookings/${bookingId}`, token)).body).toMatchObject({ status: "CONFIRMED", startAt, endAt });
      expect((await send("get", `/api/v1/matches/${matchId}`, token)).body).toMatchObject({ status: "SCHEDULED", startAt, endAt });
      expect(await prisma.matchReply.count({ where: { matchId: matchId! } })).toBe(1);
      expect(await book(match)).toBe(201);
      expect(await book({ pitchId, startAt })).toBe(409);
    });

    it("sends its reminders again for the new time", async () => {
      const tournament = await drawn();
      const { matchId, pitchId, homeTeam } = matchOf(tournament, 1);
      const remind = async () => {
        const { startAt } = await prisma.match.findUniqueOrThrow({ where: { id: matchId! } });
        await runJob("match-reminder", matchId!, new Date(startAt.getTime() - 2 * HOUR_MS));
        await tellEveryone();
        const { captainId } = captainOf(homeTeam!.id).team;
        const sent = { resourceId: matchId!, type: "MATCH_REMINDER" as const, recipientUserId: captainId };
        const ids = (await prisma.notification.findMany({ where: sent })).map((notification) => notification.id);
        expect(ids).toHaveLength(1);
        return ids;
      };
      const before = await remind();
      expect(await remind()).toEqual(before);
      // The one that names the old time goes.
      await move(tournament, 1, { pitchId, startAt: morning(0) });
      const after = await remind();
      expect(after).not.toEqual(before);
      expect(await remind()).toEqual(after);
    });

    it("checks the calendar, the order of the rounds and the Teams again", async () => {
      const tournament = await drawn();
      const match = matchOf(tournament, 1);
      const { pitchId } = match;
      const free = { pitchId, startAt: morning(0) };

      expect((await refusedMove(tournament, 1, free, captainOf(match.homeTeam!.id)))[0]).toBe(403);
      expect((await refusedMove(tournament, 1, { ...free, reason: " " }))[0]).toBe(400);
      expect(await refusedMove(tournament, 1, { pitchId, startAt: algiersTime(-1, 10).toISOString() })).toEqual([
        422,
        "Choose a time that hasn't passed",
      ]);
      // Another match of the tournament, a customer, and the final, which comes after this match.
      expect((await refusedMove(tournament, 1, { pitchId, startAt: matchOf(tournament, 12).startAt }))[0]).toBe(422);
      expect(await book({ pitchId, startAt: morning(0, 9) })).toBe(201);
      expect((await refusedMove(tournament, 1, { pitchId, startAt: morning(0, 9) }))[0]).toBe(409);
      expect((await refusedMove(tournament, 1, { pitchId, startAt: morning(20) }))[0]).toBe(422);
      // At night the Pitch is closed. The Host can go ahead.
      const night = { pitchId, startAt: morning(0, 6) };
      expect((await refusedMove(tournament, 1, night))[0]).toBe(422);
      expect(matchOf(await move(tournament, 1, { ...night, acceptWarnings: true }), 1).startAt).toBe(night.startAt);

      // One of its Teams plays an ordinary match somewhere else.
      const { homeTeam } = matchOf(tournament, 2);
      const [home, away] = [captainOf(homeTeam!.id).team, captainOf(match.homeTeam!.id).team];
      await createTestMatch(home, away, { startAt: new Date(morning(0, 12)), status: "SCHEDULED" });
      expect(await refusedMove(tournament, 2, { pitchId, startAt: morning(0, 12) })).toEqual([
        409,
        `${homeTeam!.name} has another match at this time`,
      ]);

      await finishMatch(match);
      expect(await refusedMove(tournament, 1, free)).toEqual([409, "This match has kicked off"]);
      await enterScore(tournament, 1, 1, 0);
      expect(await refusedMove(tournament, 1, free)).toEqual([409, "This match has a score"]);
    });

    it("to less than 24 hours away: a Team that can't come doesn't lose reliability", async () => {
      const tournament = await drawn();
      const { pitchId, homeTeam, bookingId } = matchOf(tournament, 1);
      const startAt = new Date(Math.ceil(Date.now() / HOUR_MS + 2) * HOUR_MS).toISOString();
      await move(tournament, 1, { pitchId, startAt, acceptWarnings: true });
      await finishMatch(matchOf(tournament, 1));
      const after = await reportNoShow(tournament, 1, [homeTeam!.id]);
      expect(matchOf(after, 1).score).toMatchObject({ homeScore: 0, awayScore: 3, walkover: true });
      await endDisputes(bookingId!);
      expect(await reliabilityOf(homeTeam!.id)).toEqual(CLEAN);
    });

    it("gives a time to a semi-final that has lost its own", async () => {
      let tournament = await drawn();
      const { id, pitchId } = matchOf(tournament, 13);
      await prisma.tournamentMatch.update({ where: { id }, data: { holdsTime: false } });
      expect(await book(matchOf(tournament, 13))).toBe(201);
      // The groups were the days before, and the knockout is still to come.
      tournament = await playGroups(tournament, owner, 10 * 24 * HOUR_MS);
      expect(matchOf(tournament, 13)).toMatchObject({ homeTeam: teamAt(tournament, "A1"), bookingId: null });
      expect(matchOf(tournament, 13)).toMatchObject({ hasTime: false, canMove: true, missingScore: null });

      const startAt = new Date(new Date(matchOf(tournament, 13).startAt).getTime() - 6 * HOUR_MS).toISOString();
      const moved = matchOf(await move(tournament, 13, { pitchId, startAt }), 13);
      expect(moved).toMatchObject({ startAt, bookingId: expect.any(String), matchId: expect.any(String), hasTime: true });
      expect(await book({ pitchId, startAt })).toBe(409);
    });

    it("moves a semi-final whose Teams were only known after its time", async () => {
      let tournament = await drawn();
      // The same days, but so long ago that the semi-final's time ended more than 12 hours ago.
      const planned = new Date(matchOf(tournament, 13).startAt).getTime();
      const earlierMs = (Math.ceil((planned - Date.now()) / (24 * HOUR_MS)) + 1) * 24 * HOUR_MS;
      await finishMatch(matchOf(tournament, 13), new Date(planned - earlierMs));
      tournament = await playGroups(tournament, owner, earlierMs);
      // It has a Booking, in case it was played and only the scores are late.
      const { matchId, pitchId, bookingId, canMove } = matchOf(tournament, 13);
      expect(bookingId).not.toBeNull();
      expect(canMove).toBe(true);
      const where = { id: matchId! };
      const isKeepingLineups = async () => (await getActiveLineupLocks()).some((lock) => lock.resourceId === matchId);
      expect(await isKeepingLineups()).toBe(false);
      await runJob("score-request", matchId!);
      expect(await prisma.match.findUnique({ where })).toMatchObject({ status: "SCHEDULED" });
      // The Captains are asked 12 hours after its Teams were known.
      await prisma.match.update({ where, data: { createdAt: new Date(Date.now() - 13 * HOUR_MS) } });
      await runJob("score-request", matchId!);
      expect(await prisma.match.findUnique({ where })).toMatchObject({ status: "AWAITING_RESULTS" });
      // Once one has given it, the match was played, so it stays where it is.
      const { token } = captainOf(matchOf(tournament, 13).homeTeam!.id);
      const given = await send("post", `/api/v1/matches/${matchId}/result-submissions`, token, { homeScore: 1, awayScore: 0 });
      expect(given.status, JSON.stringify(given.body)).toBeLessThan(300);
      expect(matchOf(await read(tournament), 13)).toMatchObject({ canMove: false, missingScore: { from: "CAPTAINS" } });
      await prisma.matchResultSubmission.deleteMany({ where: { matchId: matchId! } });
      // Neither gives it, so an Admin is asked.
      await prisma.match.update({ where, data: { scoreRequestedAt: new Date(Date.now() - 13 * HOUR_MS) } });
      await runJob("captain-score-deadline", matchId!);
      expect(await prisma.match.findUnique({ where })).toMatchObject({ status: "DISPUTED" });

      // It wasn't played.
      const startAt = new Date(new Date(matchOf(tournament, 14).startAt).getTime() - 6 * HOUR_MS);
      await move(tournament, 13, { pitchId, startAt: startAt.toISOString() });
      expect(await prisma.match.findUnique({ where, include: { resultDisputes: true } })).toMatchObject({
        status: "SCHEDULED",
        scoreRequestedAt: null,
        startAt,
        resultDisputes: [],
      });
      expect(await isKeepingLineups()).toBe(true);
    });

    it("never puts a Team in two tournaments at once, when both move a match at the same moment", async () => {
      const first = await drawn();
      const second = await drawTestTournament(owner, [captains[0]!, ...(await createCaptains(7))], { firstDay: FIRST_DAY + 20 });
      // Both to the same free day in between, each on its own Pitch.
      const to = (tournament: Tournament, number: number, hour: number) =>
        send("post", `/api/v1/tournaments/${matchPath(tournament, number)}/move`, owner.token, {
          pitchId: matchOf(tournament, number).pitchId,
          startAt: morning(12, hour),
          reason: "Flooded",
        }, randomUUID());
      const statuses = await Promise.all([to(first, 15, 10), to(second, 1, 12)]);
      expect(statuses.map((res) => res.status).sort(), JSON.stringify(statuses.map((r) => r.body.message))).toEqual([200, 409]);
    });

    it("is what a Closure over a booked match needs first", async () => {
      const tournament = await drawn();
      const { pitchId, startAt, endAt } = matchOf(tournament, 1);
      const close = () => send("post", `/api/v1/pitches/${pitchId}/blocks`, owner.token, { startAt, endAt, reason: "Works" });
      const refused = await close();
      expect(refused.status, JSON.stringify(refused.body)).toBe(409);
      expect(refused.body.message).toBe(
        "A tournament match has some of this time. Move the match first, or cancel the tournament",
      );
      await move(tournament, 1, { pitchId, startAt: morning(0) });
      expect((await close()).status).toBe(201);
    });
  });

  it("cancelling after the start frees every time to come, and no Team loses reliability", async () => {
    let tournament = await drawn();
    const [scored, unscored, ...left] = tournament.matches;
    await finishMatch(scored!);
    await finishMatch(unscored!);
    tournament = await enterScore(tournament, scored!.number, 2, 0);
    await command(`${tournament.id}/cancel`, owner.token, { reason: "Flooded" });
    const cancelled = await read(tournament);
    expect(cancelled).toMatchObject({ status: "CANCELLED", winner: null });
    // The score of a match played can still be entered.
    expect(cancelled.matches.filter((match) => match.hasTime).map((match) => match.number)).toEqual([1, 2]);
    expect(cancelled.matches.filter((match) => match.missingScore).map((match) => match.number)).toEqual([2]);
    expect(cancelled.matches.some((match) => match.canMove)).toBe(false);
    // Every time to come, also of the knockout, whose Teams weren't known.
    expect(left).toHaveLength(13);
    for (const match of left) expect(await book(match)).toBe(201);

    // Not even one reported absent from a match before that.
    const absent = unscored!.homeTeam!.id;
    await reportNoShow(tournament, unscored!.number, [absent]);
    await endDisputes(unscored!.bookingId!);
    const teams = captains.map((captain) => captain.team.id);
    const counts = await Promise.all(teams.map(reliabilityOf));
    for (const { lateCancellations, noShows } of counts) expect([lateCancellations, noShows]).toEqual([0, 0]);
    // The match played keeps its score, and moves Elo.
    await runJob("consensus-finalization", scored!.matchId!, new Date(Date.now() + 25 * HOUR_MS));
    expect(await prisma.ratingHistory.count({ where: { matchId: scored!.matchId! } })).toBe(2);
  });
});
