import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  playerTournamentSchema,
  playerTournamentsSchema,
  tournamentWonSchema,
  type City,
  type PlayerTournament,
} from "@footconnect/shared";
import { createApp } from "../../../app";
import { prisma } from "../../../lib/prisma";
import {
  authHeader,
  createTestUserWithRoles,
  disconnectTestDependencies,
} from "../../../test/integration-helpers";
import { clearMatchWorld, createTestPlayers, createTestTeam, type TestTeam } from "../../../test/match-world";
import { algiersTime, closeTestEntries, createTestTournament, enterTestTeams, FIRST_DAY } from "../../../test/tournament-world";

const app = createApp();
const DAY_MS = 24 * 3_600_000;
const BASE = "/api/v1/tournaments";

describe("What a Player sees of tournaments (#369)", { timeout: 60_000 }, () => {
  let ownerId: string;
  let owner: string;
  let admin: string;

  beforeAll(async () => {
    const accounts = await Promise.all(
      (["PITCH_OWNER", "ADMIN"] as const).map((role) => createTestUserWithRoles(app, [role])),
    );
    ownerId = accounts[0]!.user.id;
    [owner, admin] = accounts.map((a) => a.accessToken) as [string, string];
  });

  afterAll(async () => {
    await prisma.pitch.deleteMany({ where: { ownerId } });
    await prisma.tournament.deleteMany({ where: { hostId: ownerId } });
    await clearMatchWorld();
    await disconnectTestDependencies();
  });

  const get = (path: string, token: string) => request(app).get(`${BASE}${path}`).set(authHeader(token));
  const post = (path: string, token = owner, body: object = {}) =>
    request(app).post(`${BASE}${path}`).set(authHeader(token)).set("Idempotency-Key", randomUUID()).send(body);

  /** A Player who isn't the Captain, unless they lead the Team. */
  async function createPlayer({ cities = ["ALGIERS"] as City[], leads = false } = {}) {
    const { user, accessToken } = await createTestUserWithRoles(app, ["PLAYER"]);
    await prisma.user.update({ where: { id: user.id }, data: { cities } });
    const [other] = await createTestPlayers(1);
    return { token: accessToken, team: await createTestTeam(leads ? [user.id, other!] : [other!, user.id]) };
  }
  const createTeams = async (count: number) =>
    Promise.all((await createTestPlayers(count)).map((playerId) => createTestTeam([playerId])));
  const createTournament = (options?: Parameters<typeof createTestTournament>[1]) => createTestTournament(ownerId, options);
  const moveDays = async (id: string, days: number) => {
    for (const match of await prisma.tournamentMatch.findMany({ where: { tournamentId: id } })) {
      const shift = (time: Date) => new Date(time.getTime() + days * DAY_MS);
      await prisma.tournamentMatch.update({ where: { id: match.id }, data: { startAt: shift(match.startAt), endAt: shift(match.endAt) } });
    }
  };
  const viewOf = async (id: string, token: string): Promise<PlayerTournament> => {
    const res = await get(`/${id}/player-view`, token);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return playerTournamentSchema.parse(res.body);
  };

  it("lists the Player's own first, then those open for entries in their Cities", async () => {
    const [asked, accepted, open, closed, underWay, over, oran, declined, longOver, cancelled] = await Promise.all([
      createTournament({ firstDay: 9 }),
      createTournament({ firstDay: 6 }),
      createTournament({ firstDay: 8 }),
      createTournament({ firstDay: 7 }),
      createTournament({ firstDay: 7 }),
      createTournament(),
      createTournament(),
      createTournament({ firstDay: 12 }),
      createTournament(),
      createTournament(),
    ]);
    const player = await createPlayer();
    const others = await createTeams(2);
    await enterTestTeams(asked.id, [player.team], "ASKED");
    await enterTestTeams(accepted.id, [player.team, ...others]);
    await enterTestTeams(longOver.id, [player.team]);
    await enterTestTeams(over.id, [player.team]);
    await enterTestTeams(cancelled.id, [player.team]);
    const [entryId] = await enterTestTeams(declined.id, [player.team], "ASKED");
    await prisma.tournamentEntry.update({ where: { id: entryId }, data: { state: "DECLINED" } });
    await closeTestEntries(closed.id);
    await prisma.tournament.update({ where: { id: underWay.id }, data: { status: "DRAWN", drawnAt: new Date() } });
    await prisma.tournament.update({ where: { id: oran.id }, data: { city: "ORAN" } });
    await prisma.tournament.updateMany({ where: { id: { in: [over.id, longOver.id] } }, data: { status: "DRAWN" } });
    await moveDays(over.id, -20);
    await moveDays(longOver.id, -60);
    await post(`/${cancelled.id}/cancel`, owner, { reason: "The floodlights are out" });

    const res = await get("", player.token);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const { yours, inYourCities } = playerTournamentsSchema.parse(res.body);
    // The current ones by first match, then the ones that ended in the last 30 days.
    expect(yours.map((t) => t.id)).toEqual([accepted.id, asked.id, cancelled.id, over.id]);
    expect(yours[0]).toMatchObject({
      name: "Hydra Cup",
      host: { displayName: expect.stringMatching(/./) },
      city: "ALGIERS",
      places: 8,
      accepted: 3,
      startAt: algiersTime(6, 18).toISOString(),
      entries: [{ teamId: player.team.id, state: "ACCEPTED" }],
    });
    // Other tests publish in Algiers too.
    const mine = [asked, accepted, open, closed, underWay, over, oran, declined, longOver, cancelled].map((t) => t.id);
    const nearby = inYourCities.filter((t) => mine.includes(t.id));
    expect(nearby.map((t) => t.id)).toEqual([open.id, declined.id]);
    expect(nearby.map((t) => t.entries.map((entry) => entry.state))).toEqual([[], ["DECLINED"]]);

    const elsewhere = await createPlayer({ cities: ["ORAN"] });
    const inOran = (await get("", elsewhere.token)).body;
    expect(inOran.yours).toEqual([]);
    expect(inOran.inYourCities.map((t: { id: string }) => t.id)).toContain(oran.id);
    expect(inOran.inYourCities.map((t: { id: string }) => t.id)).not.toContain(open.id);
    expect((await get("", owner)).status).toBe(403);
  });

  it("lists the tournament a Player hosts, without a Team in it, also after they cancel it", async () => {
    const host = await createPlayer({ cities: ["ORAN"], leads: true });
    const { id } = await createTournament();
    const offered = await createTournament();
    await prisma.tournament.updateMany({ where: { id: { in: [id, offered.id] } }, data: { hostId: host.team.captainId } });
    await prisma.tournament.update({ where: { id: offered.id }, data: { status: "OFFERED" } });
    const listed = async () => {
      const { yours } = playerTournamentsSchema.parse((await get("", host.token)).body);
      return yours.map((t) => [t.id, t.status, t.entries.length]);
    };
    expect(await listed()).toEqual([[id, "OPEN", 0]]);
    await post(`/${id}/cancel`, host.token, { reason: "Too few Teams" });
    expect(await listed()).toEqual([[id, "CANCELLED", 0]]);
  });

  it("shows any Player the whole tournament, and their own Team's Entry", async () => {
    const tournament = await createTournament();
    const player = await createPlayer();
    const [other, waiting] = await createTeams(2);
    await enterTestTeams(tournament.id, [player.team, other!]);
    await enterTestTeams(tournament.id, [waiting!], "ASKED");
    await prisma.tournamentEntry.updateMany({ where: { teamId: other!.id }, data: { askedAt: new Date(Date.now() - 60_000) } });

    const view = await viewOf(tournament.id, player.token);
    const host = await prisma.user.findUniqueOrThrow({ where: { id: ownerId } });
    expect(view).toMatchObject({
      id: tournament.id,
      host: { displayName: host.displayName },
      pitches: [{ id: tournament.pitchId, address: "Hydra" }],
      groups: [],
      winner: null,
    });
    expect(view.matches).toHaveLength(15);
    // Who waits for an answer is between that Team and the Host.
    expect(view.teams.map((team) => team.id)).toEqual([other!.id, player.team.id]);
    expect(view.entries).toEqual([
      expect.objectContaining({ teamId: player.team.id, state: "ACCEPTED", paymentStatus: "UNPAID", canWithdraw: true }),
    ]);

    const stranger = await createPlayer({ cities: ["ORAN"] });
    expect((await viewOf(tournament.id, stranger.token)).entries).toEqual([]);
    for (const token of [owner, admin]) expect((await get(`/${tournament.id}/player-view`, token)).status).toBe(403);
    expect((await get(`/${randomUUID()}/player-view`, player.token)).status).toBe(404);
  });

  it("says whether a Team can still withdraw, and why it was removed", async () => {
    const tournament = await createTournament();
    const captain = await createPlayer({ leads: true });
    const teams = [captain.team, ...(await createTeams(5))];
    const [entryId] = await enterTestTeams(tournament.id, teams);
    await closeTestEntries(tournament.id);
    expect((await post(`/${tournament.id}/draw`)).status).toBe(200);
    const entryOf = async () => (await viewOf(tournament.id, captain.token)).entries[0]!;
    expect(await entryOf()).toMatchObject({ state: "ACCEPTED", canWithdraw: true });

    // Its group is over, and it finished last.
    const { group } = await prisma.tournamentEntry.findUniqueOrThrow({ where: { id: entryId } });
    const played = await prisma.tournamentMatch.findMany({ where: { tournamentId: tournament.id, group } });
    for (const { id, homeTeamId } of played) {
      const score = homeTeamId === captain.team.id ? { homeScore: 0, awayScore: 1 } : { homeScore: 1, awayScore: 0 };
      await prisma.tournamentMatch.update({ where: { id }, data: score });
    }
    expect(await entryOf()).toMatchObject({ state: "ACCEPTED", canWithdraw: false });

    const removal = { state: "REMOVED" as const, removalReason: "Never paid" };
    await prisma.tournamentEntry.update({ where: { id: entryId }, data: removal });
    expect(await entryOf()).toMatchObject({ ...removal, canWithdraw: false });
  });

  it("tells a Captain before asking which tournament has dates in common", async () => {
    const [cup, sameWeek] = await Promise.all([
      createTournament({ name: "Hydra Cup" }),
      createTournament({ firstDay: FIRST_DAY + 4 }),
    ]);
    const captain = await createPlayer({ leads: true });
    const check = async () =>
      (await get(`/${sameWeek.id}/entries/check?teamId=${captain.team.id}`, captain.token)).body.overlapping;
    const [entryId] = await enterTestTeams(cup.id, [captain.team], "ASKED");
    expect(await check()).toBeNull();
    await prisma.tournamentEntry.update({ where: { id: entryId }, data: { state: "ACCEPTED" } });
    expect(await check()).toEqual({ id: cup.id, name: "Hydra Cup" });
  });

  it("lists what a Team has won, the latest first", async () => {
    const [team, runnerUp] = (await createTeams(2)) as [TestTeam, TestTeam];
    const playFinal = async (
      name: string,
      firstDay: number,
      final: { homeScore: number; awayScore: number; homeShootout?: number; awayShootout?: number } | null,
    ) => {
      const { id, matches } = await createTournament({ name, firstDay });
      const teams = { homeTeamId: runnerUp.id, awayTeamId: team.id };
      await prisma.tournament.update({ where: { id }, data: { status: "DRAWN", drawSeed: "seed" } });
      await prisma.tournamentMatch.updateMany({ where: { tournamentId: id, number: matches.at(-1)!.number }, data: { ...teams, ...final } });
      return { id, name };
    };
    const first = await playFinal("Autumn Cup", 5, { homeScore: 0, awayScore: 1 });
    const onPenalties = await playFinal("Winter Cup", 15, { homeScore: 1, awayScore: 1, homeShootout: 2, awayShootout: 3 });
    const lost = await playFinal("Spring Cup", 25, { homeScore: 2, awayScore: 0 });
    await playFinal("Summer Cup", 35, null);
    const cancelled = await playFinal("Night Cup", 45, { homeScore: 0, awayScore: 4 });
    await prisma.tournament.update({ where: { id: cancelled.id }, data: { status: "CANCELLED" } });

    const { token } = await createPlayer();
    const wonBy = async (teamId: string) => tournamentWonSchema.array().parse((await get(`/won?teamId=${teamId}`, token)).body);
    expect(await wonBy(team.id)).toEqual([onPenalties, first]);
    expect(await wonBy(runnerUp.id)).toEqual([lost]);
    expect((await get("/won", token)).status).toBe(400);
  });
});
