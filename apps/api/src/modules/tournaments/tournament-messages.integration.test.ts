import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { MatchFormat } from "@prisma/client";
import type { Tournament } from "@footconnect/shared";
import { prisma } from "../../lib/prisma";
import { disconnectTestDependencies } from "../../test/integration-helpers";
import { clearMatchWorld, createTestPlayers, saveTestLineup } from "../../test/match-world";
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
  runJob,
  send,
  teamAt,
  tellEveryone,
  type Account,
  type Captain,
} from "../../test/tournament-play";
import { algiersTime, closeTestEntries, createTestTournament, enterTestTeams, FIRST_DAY } from "../../test/tournament-world";

const BASE = "/api/v1/tournaments";

describe("Who is told about a tournament (#370)", { timeout: 60_000 }, () => {
  let host: Account;
  /** Eight Captains. The first one's Team has another Player, who is also in the second Team. */
  let captains: Captain[];
  let playerId: string;

  beforeAll(async () => {
    host = await createAccount("PITCH_OWNER");
    captains = await createCaptains(8);
    [playerId] = (await createTestPlayers(1)) as [string];
    await prisma.teamMembership.createMany({
      data: captains.slice(0, 2).map(({ team }) => ({ teamId: team.id, userId: playerId, role: "MEMBER" as const })),
    });
  });

  afterAll(async () => {
    await prisma.pitch.deleteMany({ where: { ownerId: host.id } });
    await prisma.tournament.deleteMany({ where: { hostId: host.id } });
    await clearMatchWorld();
    await disconnectTestDependencies();
  });

  const nameOf = async (teamId: string) => (await prisma.team.findUniqueOrThrow({ where: { id: teamId } })).name;
  /** What someone was told about a tournament and its matches, in order, once every message is sent. */
  async function told(userId: string, tournament: Pick<Tournament, "id"> & Partial<Tournament>) {
    await tellEveryone();
    const matchIds = (tournament.matches ?? []).flatMap(({ matchId }) => (matchId ? [matchId] : []));
    return prisma.notification.findMany({
      where: { recipientUserId: userId, resourceId: { in: [tournament.id, ...matchIds] } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { type: true, title: true, body: true, resourceType: true, resourceId: true },
    });
  }
  const typesTold = async (...args: Parameters<typeof told>) => (await told(...args)).map(({ type }) => type);

  it("the draw sends each Player one message, with their Team's group matches", async () => {
    const tournament = await drawTestTournament(host, captains);
    const { team } = captains[2]!;
    const [first, ...others] = matchesOf(tournament, team.id);
    expect(others).toHaveLength(2);

    const messages = await told(team.captainId, tournament);
    expect(messages).toMatchObject([{ type: "TOURNAMENT_DRAWN", resourceType: "tournament", resourceId: tournament.id }]);
    const { body } = messages[0]!;
    expect(body).toContain(`Hydra Cup. Group ${first!.group}: `);
    for (const { homeTeam, awayTeam } of [first!, ...others]) {
      expect(body).toContain(homeTeam!.id === team.id ? awayTeam!.name : homeTeam!.name);
    }
    expect(body.match(/18:00|19:00|20:00|21:00/g)).toHaveLength(3);
    // Someone in two of its Teams hears about both at once.
    const [both, ...more] = await told(playerId, tournament);
    expect(both!.body.match(/Group [AB]: /g)).toHaveLength(2);
    expect(more).toEqual([]);
  });

  it("tells the Captains of the City when one opens, unless their Team only plays another Format", async () => {
    const [sevens, both, elsewhere] = (await createCaptains(3)) as [Captain, Captain, Captain];
    const lineup = (captain: Captain, format: MatchFormat) => saveTestLineup(captain.team, new Date(), { format });
    await lineup(sevens, "SEVEN_A_SIDE");
    await lineup(both, "SEVEN_A_SIDE");
    await lineup(both, "FIVE_A_SIDE");
    await prisma.team.update({ where: { id: elsewhere.team.id }, data: { city: "ORAN" } });

    // The Pitch and the times of one that exists already, once it has given them back.
    const { id, pitchId, matches } = await createTestTournament(host.id, { firstDay: FIRST_DAY + 60 });
    await command(`${id}/cancel`, host.token, { reason: "Another one takes its place" });
    const opened = {
      name: "Casbah Night Cup",
      places: 8,
      durationMinutes: 60,
      format: "SEVEN_A_SIDE",
      entryFeeAmountMinor: 500_000,
      prize: "50 000 DZD",
      closesAt: algiersTime(FIRST_DAY + 55, 12).toISOString(),
      matches: matches.map(({ number, startAt }) => ({ number, pitchId, startAt })),
    };
    const key = randomUUID();
    const publish = () => send("post", BASE, host.token, opened, key);
    const { status, body } = await publish();
    expect(status, JSON.stringify(body)).toBe(201);
    expect((await publish()).body.id).toBe(body.id);
    // The Host corrects it before the message goes out.
    expect((await send("patch", `${BASE}/${body.id}`, host.token, { format: "FIVE_A_SIDE" })).status).toBe(200);

    expect(await told(both.team.captainId, body)).toMatchObject([
      { type: "TOURNAMENT_OPENED", body: expect.stringContaining("Casbah Night Cup"), resourceType: "tournament", resourceId: body.id },
    ]);
    // No Lineup yet, so nothing says which Formats this Team plays.
    expect(await typesTold(captains[7]!.team.captainId, body)).toEqual(["TOURNAMENT_OPENED"]);
    for (const userId of [sevens.team.captainId, elsewhere.team.captainId, playerId]) {
      expect(await told(userId, body)).toEqual([]);
    }
  });

  it("tells the Captain each answer to the Team's Entry, and why it was removed", async () => {
    const { team, token } = captains[0]!;
    const { id } = await createTestTournament(host.id, { firstDay: FIRST_DAY + 20 });
    const ask = async (): Promise<string> =>
      (await send("post", `${BASE}/${id}/entries`, token, { teamId: team.id }, randomUUID())).body.id;
    const entry = await ask();
    await command(`${id}/entries/${entry}/accept`, host.token);
    await command(`${id}/entries/${entry}/withdraw`, token, { status: "OPEN" });
    await ask();
    await command(`${id}/entries/${entry}/accept`, host.token);
    await command(`${id}/entries/${entry}/remove`, host.token, { reason: "Two Players are suspended" });

    const name = await nameOf(team.id);
    expect(await told(team.captainId, { id })).toMatchObject([
      { type: "TOURNAMENT_ENTRY_ACCEPTED", body: expect.stringContaining(name), resourceId: id },
      { type: "TOURNAMENT_ENTRY_ACCEPTED" },
      { type: "TOURNAMENT_ENTRY_REMOVED", body: expect.stringContaining("Two Players are suspended") },
    ]);
    expect(await told(playerId, { id })).toEqual([]);
  });

  it("tells a Captain whose Entry was declined, by the Host or because nobody answered", async () => {
    const [byHost, unanswered, atTheDraw, ...others] = captains;
    const { id } = await createTestTournament(host.id, { firstDay: FIRST_DAY + 40 });
    const [first] = await enterTestTeams(id, [byHost!.team, unanswered!.team], "ASKED");
    await command(`${id}/entries/${first}/decline`, host.token);
    await closeTestEntries(id);
    await runJob("tournament-entries-close", id);
    await runJob("tournament-entries-close", id);
    // Still waiting when the draw is made, because the worker didn't get to it.
    await enterTestTeams(id, [atTheDraw!.team], "ASKED");
    await enterTestTeams(id, [...others.map(({ team }) => team), (await createCaptains(1))[0]!.team]);
    await command(`${id}/draw`, host.token);

    for (const { team } of [byHost!, unanswered!, atTheDraw!]) {
      expect(await typesTold(team.captainId, { id })).toEqual(["TOURNAMENT_ENTRY_DECLINED"]);
    }
  });

  it("tells a Captain whose unanswered Entry waits again, once the Host moves the closing date", async () => {
    const [byHost, unanswered] = captains;
    const { id } = await createTestTournament(host.id, { firstDay: FIRST_DAY + 45 });
    const [first] = await enterTestTeams(id, [byHost!.team, unanswered!.team], "ASKED");
    await command(`${id}/entries/${first}/decline`, host.token);
    await closeTestEntries(id);
    await runJob("tournament-entries-close", id);
    const closesAt = algiersTime(FIRST_DAY + 40, 12).toISOString();
    for (let i = 0; i < 2; i += 1) {
      const { status, body } = await send("patch", `${BASE}/${id}`, host.token, { closesAt });
      expect(status, JSON.stringify(body)).toBe(200);
    }

    expect(await told(unanswered!.team.captainId, { id })).toMatchObject([
      { type: "TOURNAMENT_ENTRY_DECLINED" },
      {
        type: "TOURNAMENT_ENTRY_REOPENED",
        body: expect.stringContaining(await nameOf(unanswered!.team.id)),
        resourceType: "tournament",
        resourceId: id,
      },
    ]);
    expect(await typesTold(byHost!.team.captainId, { id })).toEqual(["TOURNAMENT_ENTRY_DECLINED"]);
  });

  const answer = (matchId: string, teamId: string, userId: string, reply: "IN" | "OUT") =>
    prisma.matchReply.create({ data: { matchId, teamId, userId, setById: userId, answer: reply } });
  const cancel = (id: string) => command(`${id}/cancel`, host.token, { reason: "The floodlights are out" });
  const count = (types: string[], type: string) => types.filter((t) => t === type).length;
  const moveEarlier = ({ id }: Tournament, match: Tournament["matches"][number], hours: number) =>
    command(`${id}/matches/${match.id}/move`, host.token, {
      pitchId: match.pitchId,
      startAt: new Date(new Date(match.startAt).getTime() - hours * HOUR_MS).toISOString(),
      reason: "The Pitch is flooded",
    });

  describe("that is cancelled", () => {
    it("tells the Captains once, and the other Players of each match they had heard of", async () => {
      const tournament = await drawTestTournament(host, captains, { firstDay: FIRST_DAY + 80 });
      const [{ team }, other] = captains as [Captain, Captain];
      const theirs = tournament.matches.filter(({ homeTeam, awayTeam }) =>
        [homeTeam?.id, awayTeam?.id].some((id) => id === team.id || id === other.team.id),
      );
      expect(await typesTold(playerId, tournament)).toEqual(["TOURNAMENT_DRAWN"]);
      await cancel(tournament.id);

      const heard = await told(team.captainId, tournament);
      expect(heard.map(({ type }) => type)).toEqual(["TOURNAMENT_DRAWN", "TOURNAMENT_CANCELLED"]);
      expect(heard[1]!.body).toContain("The floodlights are out");
      const player = await typesTold(playerId, tournament);
      expect(count(player, "MATCH_CANCELLED")).toBe(theirs.length);
      expect(player).not.toContain("TOURNAMENT_CANCELLED");
    });

    it("before the messages about the draw and a move were sent, doesn't tell the Players of matches they never had", async () => {
      const tournament = await drawTestTournament(host, captains, { firstDay: FIRST_DAY + 80 });
      await moveEarlier(tournament, matchesOf(tournament, captains[0]!.team.id)[0]!, 8);
      await cancel(tournament.id);
      expect(await typesTold(captains[0]!.team.captainId, tournament)).toEqual(["TOURNAMENT_CANCELLED"]);
      expect(await told(playerId, tournament)).toEqual([]);
    });

    it("by FootConnect, tells the Captains too", async () => {
      const { id } = await createTestTournament(host.id, { firstDay: FIRST_DAY + 100 });
      await enterTestTeams(id, captains.slice(0, 5).map(({ team }) => team));
      const closesAt = new Date(Date.now() - 13 * HOUR_MS);
      await prisma.tournament.update({ where: { id }, data: { closesAt } });
      await runJob("tournament-draw", id);
      expect(await told(captains[4]!.team.captainId, { id })).toMatchObject([
        { type: "TOURNAMENT_CANCELLED", body: expect.stringContaining("Too few Teams entered") },
      ]);
    });
  });

  it("a Team that goes right after the draw: its opponents hear about the draw, then that the match is off", async () => {
    const tournament = await drawTestTournament(host, captains, { firstDay: FIRST_DAY + 80 });
    const { team } = captains[0]!;
    const { id } = await prisma.tournamentEntry.findFirstOrThrow({ where: { tournamentId: tournament.id, teamId: team.id } });
    await command(`${tournament.id}/entries/${id}/remove`, host.token, { reason: "Its fee wasn't paid" });
    const player = await typesTold(playerId, tournament);
    expect(player[0]).toBe("TOURNAMENT_DRAWN");
    expect(count(player, "MATCH_CANCELLED")).toBe(3);
    // The Team's own Captain hears it once, as the removal.
    expect((await typesTold(team.captainId, tournament)).sort()).toEqual(["TOURNAMENT_DRAWN", "TOURNAMENT_ENTRY_REMOVED"]);
  });

  it("tells the Captains and everyone who isn't Out when a match is moved, each time", async () => {
    const tournament = await drawTestTournament(host, captains, { firstDay: FIRST_DAY + 120 });
    const { team } = captains[0]!;
    const [match, other] = matchesOf(tournament, team.id) as [Tournament["matches"][number], Tournament["matches"][number]];
    for (const userId of [team.captainId, playerId]) await answer(match.matchId!, team.id, userId, "OUT");
    await tellEveryone();
    await moveEarlier(tournament, match, 8);
    await moveEarlier(tournament, match, 7);
    await moveEarlier(tournament, other, 8);

    const moved = (await told(team.captainId, tournament)).filter(({ type }) => type === "MATCH_MOVED");
    expect(moved.map(({ resourceId }) => resourceId)).toEqual([match.matchId, match.matchId, other.matchId]);
    const at = (startAt: string, hours: number) => `${String(new Date(startAt).getUTCHours() + 1 - hours).padStart(2, "0")}:00`;
    expect(moved[1]!.body).toContain(at(match.startAt, 7));
    expect(moved[1]!.body).toContain("The Pitch is flooded");
    const opponentId = (match.homeTeam!.id === team.id ? match.awayTeam : match.homeTeam)!.id;
    const opponent = captains.find((captain) => captain.team.id === opponentId)!;
    expect(count(await typesTold(opponent.team.captainId, tournament), "MATCH_MOVED")).toBeGreaterThanOrEqual(2);
    const player = (await told(playerId, tournament)).filter(({ type }) => type === "MATCH_MOVED");
    // Out of the first match for one Team, and maybe its opponent in the other.
    const isOpponent = opponentId === captains[1]!.team.id;
    expect(player.map(({ resourceId }) => resourceId)).toEqual([...(isOpponent ? [match.matchId, match.matchId] : []), other.matchId]);
  });

  it("tells a Player who joined after the draw that a match is cancelled, once they heard it was moved", async () => {
    const tournament = await drawTestTournament(host, captains, { firstDay: FIRST_DAY + 160 });
    const { team } = captains[2]!;
    await tellEveryone();
    const [joinerId] = (await createTestPlayers(1)) as [string];
    await prisma.teamMembership.create({ data: { teamId: team.id, userId: joinerId, role: "MEMBER" } });
    const [match] = matchesOf(tournament, team.id) as [Tournament["matches"][number]];
    await moveEarlier(tournament, match, 8);
    await tellEveryone();
    await cancel(tournament.id);

    expect(await told(joinerId, tournament)).toMatchObject([
      { type: "MATCH_MOVED", resourceId: match.matchId },
      { type: "MATCH_CANCELLED", resourceId: match.matchId },
    ]);
  });

  it("tells both Captains the score the Pitch Owner entered, and until when they can dispute it", async () => {
    const tournament = await drawTestTournament(host, captains, { firstDay: FIRST_DAY + 80 });
    const match = matchOf(tournament, 1);
    await finishMatch(match);
    await command(`${tournament.id}/matches/${match.id}/score`, host.token, { homeScore: 3, awayScore: 1 });
    for (const team of [match.homeTeam!, match.awayTeam!]) {
      const { captainId } = captains.find((captain) => captain.team.id === team.id)!.team;
      const [score] = (await told(captainId, tournament)).filter(({ type }) => type.startsWith("SCORE"));
      expect(score).toMatchObject({ type: "SCORE_ENTERED", resourceType: "match", resourceId: match.matchId });
      expect(score!.body).toContain(`${match.homeTeam!.name} 3, ${match.awayTeam!.name} 1`);
      expect(score!.body).toMatch(/You can dispute it until \w+day \d\d:\d\d\./);
    }
    expect(count(await typesTold(playerId, tournament), "SCORE_ENTERED")).toBe(0);
  });

  it("asks every Player of the two Teams of a knockout match, and names the tournament and its stage", async () => {
    const tournament = await playGroups(await drawTestTournament(host, captains), host);
    const { matchId } = matchOf(tournament, 13);
    const first = captains.find((captain) => captain.team.id === teamAt(tournament, "A1").id)!;
    const asked = (await told(first.team.captainId, tournament)).filter(({ resourceId }) => resourceId === matchId);
    expect(asked).toMatchObject([{ type: "MATCH_SCHEDULED", body: expect.stringMatching(/^Hydra Cup, semi-final: .+ Are you in\?$/) }]);
  });
});
