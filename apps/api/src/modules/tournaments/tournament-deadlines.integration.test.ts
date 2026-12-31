import type { Queue } from "bullmq";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { HostedTournament, MatchResultViewerState, Tournament } from "@footconnect/shared";
import { prisma } from "../../lib/prisma";
import type { LifecycleJobData } from "../../lib/queue";
import { disconnectTestDependencies } from "../../test/integration-helpers";
import { clearMatchWorld } from "../../test/match-world";
import {
  createAccount,
  createCaptains,
  drawTestTournament,
  finishMatch,
  HOUR_MS,
  matchOf,
  playGroups,
  readTournament,
  runJob,
  send,
  tellEveryone,
  type Account,
  type Captain,
} from "../../test/tournament-play";
import { algiersTime, createTestTournament, enterTestTeams, FIRST_DAY } from "../../test/tournament-world";
import { reconcileLifecycleDeadlines } from "../../workers/lifecycle.worker";
import { processResultDeadlines } from "../matches/matches.service";

const MATCHES = "/api/v1/matches";
const hoursAgo = (hours: number) => new Date(Date.now() - hours * HOUR_MS);

describe("The deadlines of a tournament (#366)", { timeout: 60_000 }, () => {
  let owner: Account;
  let admin: Account;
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
  const read = (id: string) => readTournament(id, owner.token);
  const setClosing = (id: string, closesAt: Date) => prisma.tournament.update({ where: { id }, data: { closesAt } });
  /** What the worker queues when it starts, as after the API slept. */
  const queuedAtStart = async (resourceId: string) => {
    const add = vi.fn(async (_name: string, _data: unknown, options: { jobId: string }) => ({ id: options.jobId }));
    const queue = { add } as unknown as Queue<LifecycleJobData>;
    const { deadlines } = await reconcileLifecycleDeadlines(new Date(), queue);
    return deadlines.filter((job) => job.resourceId === resourceId).map((job) => job.jobName).sort();
  };

  /** Open for entries, with `accepted` Teams in and the others waiting for an answer. */
  async function openTournament(accepted: number, asked = 0) {
    const { id } = await createTestTournament(owner.id);
    const teams = captains.map((captain) => captain.team);
    const [entered, waiting] = [teams.slice(0, accepted), teams.slice(accepted, accepted + asked)];
    await enterTestTeams(id, entered);
    await enterTestTeams(id, waiting, "ASKED");
    const stateOf = async (teamId: string) =>
      (await prisma.tournamentEntry.findFirstOrThrow({ where: { tournamentId: id, teamId } })).state;
    return { id, statesOfWaiting: () => Promise.all(waiting.map((team) => stateOf(team.id))) };
  }

  it("declines the Teams nobody answered once entries close, and they wait again if entries reopen", async () => {
    const { id, statesOfWaiting } = await openTournament(4, 2);
    expect(await runJob("tournament-entries-close", id)).toEqual({ declinedCount: 0 }); // not closed yet
    expect(await statesOfWaiting()).toEqual(["ASKED", "ASKED"]);

    await setClosing(id, hoursAgo(9));
    expect(await queuedAtStart(id)).toEqual(["tournament-draw", "tournament-entries-close"]);
    expect(await runJob("tournament-entries-close", id, hoursAgo(9))).toEqual({ declinedCount: 2 });
    expect(await runJob("tournament-entries-close", id, hoursAgo(9))).toEqual({ declinedCount: 0 });
    expect(await statesOfWaiting()).toEqual(["DECLINED", "DECLINED"]);

    // Closing exactly 48 hours before the first match is still allowed, and no later.
    const move = (closesAt: Date) =>
      send("patch", `/api/v1/tournaments/${id}`, owner.token, { closesAt: closesAt.toISOString() });
    expect((await move(algiersTime(FIRST_DAY - 1, 12))).status).toBe(422);
    const reopened = await move(algiersTime(FIRST_DAY - 2, 12));
    expect(reopened.status, JSON.stringify(reopened.body)).toBe(200);
    expect(await statesOfWaiting()).toEqual(["ASKED", "ASKED"]);
    // The jobs of the old closing date do nothing.
    expect(await runJob("tournament-entries-close", id, hoursAgo(9))).toEqual({ declinedCount: 0 });
    expect(await runJob("tournament-draw", id, new Date())).toEqual({ outcome: null });
  });

  it("makes the draw 12 hours after entries close, once", async () => {
    const { id } = await openTournament(6);
    await setClosing(id, hoursAgo(11));
    expect(await runJob("tournament-draw", id)).toEqual({ outcome: null });
    await setClosing(id, hoursAgo(30));
    // Two workers at once, as after a restart.
    const outcomes = await Promise.all([runJob("tournament-draw", id), runJob("tournament-draw", id)]);
    expect(outcomes).toEqual(expect.arrayContaining([{ outcome: "drawn" }, { outcome: null }]));
    const drawn = await read(id);
    expect(drawn.status).toBe("DRAWN");
    expect(await runJob("tournament-draw", id)).toEqual({ outcome: null });
    expect(await read(id)).toEqual(drawn);
    // Two groups of three.
    expect(await prisma.booking.count({ where: { tournamentMatch: { tournamentId: id } } })).toBe(6);
    expect(await queuedAtStart(id)).toEqual([]);
    expect(await queuedAtStart(drawn.matches.find((match) => match.matchId)!.matchId!)).toContain("score-request");
  });

  it("cancels a tournament that too few Teams entered, or that nobody drew before its first match", async () => {
    const [few, late] = [await openTournament(5), await openTournament(6)];
    await setClosing(few.id, hoursAgo(13));
    await setClosing(late.id, hoursAgo(80));
    const { id } = await prisma.tournamentMatch.findFirstOrThrow({ where: { tournamentId: late.id, number: 1 } });
    await prisma.tournamentMatch.update({ where: { id }, data: { startAt: hoursAgo(2), endAt: hoursAgo(1) } });
    for (const [tournamentId, cancellationReason] of [
      [few.id, "Too few Teams entered"],
      [late.id, "The draw wasn't made before the first match"],
    ] as const) {
      expect(await runJob("tournament-draw", tournamentId)).toEqual({ outcome: "cancelled" });
      expect(await runJob("tournament-draw", tournamentId)).toEqual({ outcome: null });
      expect(await prisma.tournament.findUniqueOrThrow({ where: { id: tournamentId } })).toMatchObject({
        status: "CANCELLED",
        cancellationReason,
      });
    }
  });

  describe("A score the Pitch Owner forgot", () => {
    /** The first match of a drawn tournament, ended `hours` ago. */
    async function forgotten(hours: number, number = 1, tournament?: Tournament) {
      const { id, ...drawn } = tournament ?? (await drawTestTournament(owner, captains));
      const match = matchOf({ id, ...drawn }, number);
      await finishMatch(match, hoursAgo(hours + 1));
      const [home, away] = [captainOf(match.homeTeam!.id), captainOf(match.awayTeam!.id)];
      const matchId = match.matchId!;
      return {
        match,
        matchId,
        home,
        away,
        askCaptains: () => runJob("score-request", matchId),
        endTime: () => runJob("captain-score-deadline", matchId),
        /** Their 12 hours began `ago` hours ago. */
        askedAgo: (ago: number) =>
          prisma.match.update({ where: { id: matchId }, data: { scoreRequestedAt: hoursAgo(ago) } }),
        give: ({ token }: Captain, score: object) =>
          send("post", `${MATCHES}/${matchId}/result-submissions`, token, score),
        enter: (score: object) =>
          send("post", `/api/v1/tournaments/${id}/matches/${match.id}/score`, owner.token, score, randomUUID()),
        seenBy: async ({ token }: { token: string }): Promise<MatchResultViewerState> =>
          (await send("get", `${MATCHES}/${matchId}/results`, token)).body,
        actionsOf: async ({ token }: Captain) =>
          (await send("get", `${MATCHES}/${matchId}`, token)).body.viewerActions,
        row: () => prisma.match.findUniqueOrThrow({ where: { id: matchId } }),
        score: async () => matchOf(await read(id), number).score,
      };
    }

    it("asks both Captains after 12 hours, and gives them 12 hours however late it asks", async () => {
      const { match, matchId, home, away, askCaptains, give, row, seenBy, actionsOf, askedAgo } = await forgotten(11);
      const score = { homeScore: 2, awayScore: 1 };
      await askCaptains();
      expect(await row()).toMatchObject({ status: "SCHEDULED", scoreRequestedAt: null });
      expect((await give(home, score)).status).toBe(409);

      // The worker was down for two days.
      await finishMatch(match, hoursAgo(61));
      const before = Date.now();
      await askCaptains();
      const asked = await row();
      expect(asked.status).toBe("AWAITING_RESULTS");
      expect(asked.scoreRequestedAt!.getTime()).toBeGreaterThanOrEqual(before);
      await askCaptains();
      expect(await row()).toEqual(asked);
      expect(await queuedAtStart(matchId)).toContain("captain-score-deadline");
      await tellEveryone();
      for (const { team } of [home, away]) {
        const told = { recipientUserId: team.captainId, resourceId: matchId, type: "SCORE_REQUESTED" as const };
        expect(await prisma.notification.count({ where: told })).toBe(1);
      }
      expect(await actionsOf(home)).toMatchObject({
        canSubmitResult: true,
        canDispute: false,
        resultDeadline: new Date(asked.scoreRequestedAt!.getTime() + 12 * HOUR_MS).toISOString(),
      });
      const { items } = (await send("get", "/api/v1/bookings/action-queue", home.token)).body;
      expect(JSON.stringify(items)).toContain(matchId);

      // One score alone counts for nothing, and stays hidden from the other Captain.
      expect((await give(home, score)).status).toBe(200);
      expect((await give(home, score)).status).toBe(200);
      expect((await give(home, { homeScore: 3, awayScore: 1 })).status).toBe(409);
      expect((await seenBy(away)).allSubmissions ?? []).toEqual([]);
      // Nor do the deadlines of an ordinary match apply.
      await processResultDeadlines(new Date(Date.now() + 100 * HOUR_MS));
      expect((await row()).status).toBe("AWAITING_RESULTS");
      await askedAgo(13);
      expect((await give(away, score)).status).toBe(409);
    });

    it("tells the Host who gives the score, until when, and how many it's still time to enter", async () => {
      const drawn = await drawTestTournament(owner, captains);
      const seenByHost = async () => {
        const list: HostedTournament[] = (await send("get", "/api/v1/tournaments/hosted", owner.token)).body;
        return [
          matchOf(await read(drawn.id), 1).missingScore,
          list.find((tournament) => tournament.id === drawn.id)!.scoresToEnter,
        ];
      };
      const inHours = (from: string, hours: number) => new Date(new Date(from).getTime() + hours * HOUR_MS).toISOString();
      const toCome = matchOf(drawn, 1);
      expect(await seenByHost()).toEqual([{ from: "PITCH_OWNER", by: inHours(toCome.endAt, 12) }, 0]);

      const { askCaptains, askedAgo, endTime } = await forgotten(13, 1, drawn);
      const { endAt } = matchOf(await read(drawn.id), 1);
      expect(await seenByHost()).toEqual([{ from: "PITCH_OWNER", by: inHours(endAt, 12) }, 1]);
      await askCaptains();
      const { scoreRequestedAt } = await askedAgo(2);
      expect(await seenByHost()).toEqual([{ from: "CAPTAINS", by: inHours(scoreRequestedAt!.toISOString(), 12) }, 1]);
      await askedAgo(13);
      await endTime();
      expect(await seenByHost()).toEqual([{ from: "ADMIN", by: null }, 0]);

      const { enter } = await forgotten(1, 2, drawn);
      expect((await seenByHost())[1]).toBe(1);
      expect((await enter({ homeScore: 1, awayScore: 0 })).status).toBe(200);
      expect((await seenByHost())[1]).toBe(0);
      expect(matchOf(await read(drawn.id), 2).missingScore).toBeNull();
    });

    it("counts the score both Captains give, at once and for good", async () => {
      const { matchId, home, away, askCaptains, give, enter, seenBy, score, endTime } = await forgotten(12.5);
      await askCaptains();
      // Sent at the same moment.
      const given = await Promise.all([home, away].map((captain) => give(captain, { homeScore: 0, awayScore: 2 })));
      expect(given.map(({ status }) => status)).toEqual([200, 200]);
      expect(await score()).toEqual({ homeScore: 0, awayScore: 2, shootout: null, walkover: false });
      expect(await seenBy(owner)).toMatchObject({
        status: "VERIFIED",
        result: { homeScore: 0, awayScore: 2, verificationMethod: "CAPTAINS_AGREED" },
      });
      expect(await prisma.ratingHistory.count({ where: { matchId } })).toBe(2);
      expect((await enter({ homeScore: 1, awayScore: 0 })).status).toBe(409);
      await endTime();
      expect((await seenBy(owner)).status).toBe("VERIFIED");
      const reliability = await prisma.teamReliability.findUniqueOrThrow({ where: { teamId: home.team.id } });
      expect(reliability.completed).toBe(1);
    });

    it("needs the same shootout from both in the knockout", async () => {
      const tournament = await playGroups(await drawTestTournament(owner, captains), owner);
      const { home, away, askCaptains, give, score } = await forgotten(13, 13, tournament);
      await askCaptains();
      const level = { homeScore: 1, awayScore: 1 };
      expect((await give(home, level)).status).toBe(422);
      expect((await give(home, { ...level, shootout: { homeScore: 4, awayScore: 5 } })).status).toBe(200);
      expect((await give(away, { ...level, shootout: { homeScore: 4, awayScore: 5 } })).status).toBe(200);
      expect(await score()).toMatchObject({ ...level, shootout: { homeScore: 4, awayScore: 5 } });
      const { homeTeam, awayTeam } = matchOf(await read(tournament.id), 15);
      expect([homeTeam?.id, awayTeam]).toEqual([away.team.id, null]);
    });

    it("the Pitch Owner can still enter it until they agree, and each Captain can dispute that", async () => {
      const { home, away, askCaptains, give, enter, seenBy, score, endTime, actionsOf } = await forgotten(13);
      await askCaptains();
      expect((await give(home, { homeScore: 1, awayScore: 0 })).status).toBe(200);
      const entered = await enter({ homeScore: 2, awayScore: 2 });
      expect(entered.status, JSON.stringify(entered.body)).toBe(200);
      expect(await score()).toMatchObject({ homeScore: 2, awayScore: 2 });
      expect((await give(away, { homeScore: 1, awayScore: 0 })).status).toBe(409);
      await endTime();
      expect(await seenBy(away)).toMatchObject({ status: "CONSENSUS_PENDING" });
      expect(await actionsOf(home)).toMatchObject({ canDispute: true, canSubmitResult: false });
    });

    it("goes to an Admin when they don't agree in time, once", async () => {
      const { matchId, home, away, askCaptains, give, askedAgo, endTime, row, score } = await forgotten(13);
      await askCaptains();
      await give(home, { homeScore: 1, awayScore: 0 });
      await give(away, { homeScore: 0, awayScore: 1 });
      await endTime();
      expect((await row()).status).toBe("AWAITING_RESULTS"); // their time isn't up
      expect(await score()).toBeNull();

      await askedAgo(20);
      await Promise.all([endTime(), endTime()]);
      expect((await row()).status).toBe("DISPUTED");
      const [dispute, ...others] = await prisma.matchResultDispute.findMany({ where: { matchId } });
      expect(others).toEqual([]);
      const path = `/api/v1/admin/match-result-disputes/${dispute!.id}/resolve`;
      const decision = { homeScore: 1, awayScore: 0, reason: "Photo of the scoreboard" };
      const resolved = await send("post", path, admin.token, decision);
      expect(resolved.status, JSON.stringify(resolved.body)).toBe(200);
      expect(await score()).toMatchObject({ homeScore: 1, awayScore: 0 });
      expect((await row()).status).toBe("VERIFIED");
      const reliability = await prisma.teamReliability.findUniqueOrThrow({ where: { teamId: away.team.id } });
      expect(reliability.completed).toBe(1);
    });
  });

  it("queues an archived Team's withdrawal again when the worker starts", async () => {
    const [leaving] = captains;
    const { id } = await openTournament(6);
    const archived = await send("post", `/api/v1/teams/${leaving!.team.id}/archive`, leaving!.token);
    expect(archived.status, JSON.stringify(archived.body)).toBeLessThan(300);
    expect(await queuedAtStart(leaving!.team.id)).toEqual(["tournament-withdrawal"]);
    expect(await runJob("tournament-withdrawal", leaving!.team.id)).toEqual({ withdrawnCount: 1 });
    expect(await queuedAtStart(leaving!.team.id)).toEqual([]);
    const entry = await prisma.tournamentEntry.findFirstOrThrow({ where: { tournamentId: id, teamId: leaving!.team.id } });
    expect(entry.state).toBe("WITHDRAWN");
    // Before the draw, leaving costs nothing.
    expect(await prisma.teamReliability.findUnique({ where: { teamId: leaving!.team.id } })).toBeNull();
  });
});
