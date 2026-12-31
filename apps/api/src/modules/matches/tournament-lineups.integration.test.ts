import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Tournament, TournamentMatch } from "@footconnect/shared";
import { prisma } from "../../lib/prisma";
import { disconnectTestDependencies } from "../../test/integration-helpers";
import { clearMatchWorld, createTestPlayers, createTestTeam, saveTestLineup } from "../../test/match-world";
import {
  command,
  createAccount,
  createCaptains,
  drawTestTournament,
  finishMatch,
  HOUR_MS,
  matchesOf,
  runJob,
  send,
  type Account,
  type Captain,
} from "../../test/tournament-play";
import { SUPPORTED_FORMATIONS } from "../teams/lineup-rules";

const { formationCode, positions } = SUPPORTED_FORMATIONS.FIVE_A_SIDE;

/** A Player plays for one Team per tournament: the one whose Lineup had them first (Spec 26). */
describe("Lineups in a tournament (#366)", { timeout: 60_000 }, () => {
  let owner: Account;
  /** Two Teams of six that share four Players. Neither shared Player is a Captain. */
  let one: Captain;
  let two: Captain;
  let shared: string[];
  let tournament: Tournament;
  /** The first match each of them plays against someone else, Team one's first. */
  let ofOne: TournamentMatch;
  let ofTwo: TournamentMatch;

  beforeAll(async () => {
    owner = await createAccount("PITCH_OWNER");
  });
  beforeEach(async () => {
    const [first, second] = await Promise.all([createAccount("PLAYER"), createAccount("PLAYER")]);
    shared = await createTestPlayers(4);
    const others = await createTestPlayers(2);
    one = { token: first!.token, team: await createTestTeam([first!.id, ...shared, others[0]!]) };
    two = { token: second!.token, team: await createTestTeam([second!.id, ...shared, others[1]!]) };
    tournament = await drawTestTournament(owner, [one, two, ...(await createCaptains(6))]);
    const against = (team: Captain, other: Captain) =>
      matchesOf(tournament, team.team.id).find((m) => ![m.homeTeam!.id, m.awayTeam!.id].includes(other.team.id))!;
    [ofOne, ofTwo] = [against(one, two), against(two, one)];
  });
  afterAll(async () => {
    await prisma.pitch.deleteMany({ where: { ownerId: owner.id } });
    await prisma.tournament.deleteMany({ where: { hostId: owner.id } });
    await clearMatchWorld();
    await disconnectTestDependencies();
  });

  const hoursAgo = (hours: number) => new Date(Date.now() - hours * HOUR_MS);
  /** The Lineup saved long before, its first five Players. */
  const saveLineups = () => Promise.all([one, two].map(({ team }) => saveTestLineup(team, hoursAgo(200))));
  /** With its real deadline, which a late job still has: the kick-off of the match. */
  const keepLineups = async ({ matchId }: TournamentMatch) => {
    const { startAt } = await prisma.match.findUniqueOrThrow({ where: { id: matchId! } });
    return runJob("lineup-lock", matchId!, startAt);
  };
  const submit = ({ token, team }: Captain, { matchId }: TournamentMatch, userIds = team.playerIds.slice(0, 5)) =>
    send("put", `/api/v1/matches/${matchId}/lineups/${team.id}`, token, {
      formationCode,
      slots: userIds.map((userId, sortOrder) => ({ userId, positionCode: positions[sortOrder]!, sortOrder })),
    }, randomUUID());
  const lineupOf = async ({ team }: Captain, { matchId }: TournamentMatch) => {
    const lineup = await prisma.matchLineupSnapshot.findFirst({
      where: { matchId: matchId!, teamId: team.id, isCurrent: true },
      include: { players: { orderBy: { sortOrder: "asc" } } },
    });
    return lineup?.players.map((player) => player.userId);
  };

  it("refuses a Player who has played for another Team, and keeps the saved Lineup without them", async () => {
    await saveLineups();
    // Until a match has started, a Player can be in both Lineups.
    expect((await submit(one, ofOne)).status).toBe(200);
    await finishMatch(ofOne, hoursAgo(3));

    const refused = await submit(two, ofTwo);
    expect(refused.status, JSON.stringify(refused.body)).toBe(422);
    expect(refused.body.message).toMatch(/ has already played for another Team in this tournament$/);
    // Someone who left Team one's Lineup out of it is free to play. The Captain of two was never in it.
    expect(await lineupOf(two, ofTwo)).toBeUndefined();

    await finishMatch(ofTwo, hoursAgo(1));
    await keepLineups(ofTwo);
    await keepLineups(ofTwo);
    expect(await lineupOf(two, ofTwo)).toEqual([two.team.captainId]);
    expect(await lineupOf(one, ofOne)).toEqual(one.team.playerIds.slice(0, 5));
  });

  it("goes by kick-off, also when the later match kept its Lineups first", async () => {
    await saveLineups();
    await finishMatch(ofOne, hoursAgo(3));
    await finishMatch(ofTwo, hoursAgo(1));
    // The worker was down at both, and takes them in the wrong order.
    await keepLineups(ofTwo);
    expect(await lineupOf(two, ofTwo)).toEqual(two.team.playerIds.slice(0, 5));
    await keepLineups(ofOne);
    expect(await lineupOf(one, ofOne)).toEqual(one.team.playerIds.slice(0, 5));
    expect(await lineupOf(two, ofTwo)).toEqual([two.team.captainId]);
  });

  it("takes them out of a Lineup submitted before the other match started", async () => {
    await saveLineups();
    expect((await submit(two, ofTwo)).status).toBe(200);
    await finishMatch(ofOne, hoursAgo(3));
    await finishMatch(ofTwo, hoursAgo(1));
    // At the same moment, as when the worker starts.
    await Promise.all([keepLineups(ofOne), keepLineups(ofTwo)]);
    expect(await lineupOf(one, ofOne)).toEqual(one.team.playerIds.slice(0, 5));
    expect(await lineupOf(two, ofTwo)).toEqual([two.team.captainId]);
  });

  it("in a match between both Teams, keeps them with the one whose Captain submitted first", async () => {
    // Wherever the draw put Team two, it's now Team one's opponent.
    const isHome = ofOne.homeTeam!.id === one.team.id;
    await prisma.match.update({
      where: { id: ofOne.matchId! },
      data: isHome
        ? { awayTeamId: two.team.id, awayCaptainId: two.team.captainId }
        : { homeTeamId: two.team.id, homeCaptainId: two.team.captainId },
    });
    await saveLineups();
    expect((await submit(two, ofOne)).status).toBe(200);
    expect((await submit(one, ofOne)).status).toBe(200);
    await finishMatch(ofOne, hoursAgo(3));
    await finishMatch(ofTwo, hoursAgo(1));
    // Team two's next match comes first after the worker was down, and already keeps them with Team two.
    for (const match of [ofTwo, ofOne, ofOne]) await keepLineups(match);
    for (const match of [ofOne, ofTwo]) expect(await lineupOf(two, match)).toEqual(two.team.playerIds.slice(0, 5));
    expect(await lineupOf(one, ofOne)).toEqual([one.team.captainId]);
  });

  it("decides once the Pitch Owner enters the score, when a match's Teams were only known after its time", async () => {
    await saveLineups();
    await finishMatch(ofOne, hoursAgo(3));
    // So nothing kept its Lineups at kick-off.
    await prisma.match.update({ where: { id: ofOne.matchId! }, data: { createdAt: hoursAgo(1) } });
    await command(`${tournament.id}/matches/${ofOne.id}/score`, owner.token, { homeScore: 1, awayScore: 0 });
    expect((await submit(two, ofTwo)).status).toBe(422);
  });

  it("a match that wasn't played doesn't decide it, nor does another tournament", async () => {
    await saveLineups();
    await finishMatch(ofOne, hoursAgo(3));
    await keepLineups(ofOne);
    await prisma.match.update({ where: { id: ofOne.matchId! }, data: { status: "NO_SHOW" } });
    expect((await submit(two, ofTwo)).status).toBe(200);
    await prisma.match.update({ where: { id: ofOne.matchId! }, data: { status: "SCHEDULED" } });

    const other = await drawTestTournament(owner, [two, ...(await createCaptains(7))], { firstDay: 40 });
    expect((await submit(two, matchesOf(other, two.team.id)[0]!)).status).toBe(200);
  });
});
