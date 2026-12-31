import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hostedTournamentSchema, insightsSchema, type TournamentEntry } from "@footconnect/shared";
import { createApp } from "../../../app";
import { dayOf } from "../../../lib/algiers-day";
import { prisma } from "../../../lib/prisma";
import {
  authHeader,
  createTestUserWithRoles,
  disconnectTestDependencies,
} from "../../../test/integration-helpers";
import {
  clearMatchWorld,
  createTestMatch,
  createTestPlayers,
  createTestTeam,
  type TestTeam,
} from "../../../test/match-world";
import {
  algiersTime,
  closeTestEntries,
  createTestTournament,
  enterTestTeams,
  FIRST_DAY,
} from "../../../test/tournament-world";
import { drawGroups } from "../draw";

const app = createApp();
const DAY_MS = 24 * 3_600_000;
const BASE = "/api/v1/tournaments";
interface Captain {
  token: string;
  team: TestTeam;
}

describe("Entries and the draw (#364)", { timeout: 60_000 }, () => {
  let ownerId: string;
  let owner: string;
  let otherOwner: string;
  let admin: string;

  beforeAll(async () => {
    const accounts = await Promise.all(
      (["PITCH_OWNER", "PITCH_OWNER", "ADMIN"] as const).map((role) => createTestUserWithRoles(app, [role])),
    );
    ownerId = accounts[0]!.user.id;
    [owner, otherOwner, admin] = accounts.map((a) => a.accessToken) as [string, string, string];
  });

  afterAll(async () => {
    await prisma.pitch.deleteMany({ where: { ownerId } });
    await prisma.tournament.deleteMany({ where: { hostId: ownerId } });
    await clearMatchWorld();
    await disconnectTestDependencies();
  });

  const post = (path: string, token = owner, body: object = {}, key: string = randomUUID()) =>
    request(app).post(`${BASE}/${path}`).set(authHeader(token)).set("Idempotency-Key", key).send(body);
  const patch = (path: string, body: object, token = owner) =>
    request(app).patch(`${BASE}/${path}`).set(authHeader(token)).send(body);
  const get = (path: string, token = owner) => request(app).get(`${BASE}/${path}`).set(authHeader(token));

  async function createCaptain(): Promise<Captain> {
    const { user, accessToken } = await createTestUserWithRoles(app, ["PLAYER"]);
    return { token: accessToken, team: await createTestTeam([user.id]) };
  }
  const createTeams = async (count: number) =>
    Promise.all((await createTestPlayers(count)).map((playerId) => createTestTeam([playerId])));

  const createTournament = (options?: Parameters<typeof createTestTournament>[1]) =>
    createTestTournament(ownerId, options);
  const entriesOf = async (id: string): Promise<TournamentEntry[]> => (await get(`${id}/entries`)).body;
  const groupsOf = async (id: string) =>
    (await entriesOf(id))
      .filter((entry) => entry.group)
      .map(({ team, group, place }) => `${group}${place} ${team.id}`)
      .sort();

  it("a Captain asks, the Host sees the Team and answers, and the Team can withdraw until the draw", async () => {
    const tournament = await createTournament();
    const playerIds = await createTestPlayers(5, { elo: 1200, ratedMatches: 6, division: 3 });
    const team = await createTestTeam(playerIds, { elo: 1100, matchesPlayed: 4, division: 3 });
    await prisma.teamReliability.create({
      data: { teamId: team.id, completed: 9, noShows: 1, resolvedCount: 10, earnedQuarterPoints: 36, percentage: 90 },
    });
    const captain = await createCaptain();
    const [entryId] = await enterTestTeams(tournament.id, [team], "ASKED");
    const asked = await post(`${tournament.id}/entries`, captain.token, { teamId: captain.team.id });
    expect(asked.status, JSON.stringify(asked.body)).toBe(201);
    expect(asked.body).toMatchObject({ state: "ASKED", paymentStatus: "UNPAID", group: null, place: null });

    const [first, second] = await entriesOf(tournament.id);
    expect(first).toMatchObject({
      id: entryId,
      team: { id: team.id, division: 3, strength: 1200, reliability: { percentage: 90, label: "RELIABLE" } },
    });
    expect(second).toMatchObject({
      id: asked.body.id,
      team: { id: captain.team.id, division: null, strength: 1000, reliability: { label: "NEW" } },
    });

    const entry = `${tournament.id}/entries/${asked.body.id}`;
    expect((await post(`${entry}/accept`)).body.state).toBe("ACCEPTED");
    expect((await post(`${entry}/decline`)).status).toBe(409);
    expect((await post(`${tournament.id}/entries/${entryId}/decline`)).body.state).toBe("DECLINED");
    expect((await post(`${tournament.id}/entries/${entryId}/accept`)).status).toBe(409);

    expect((await post(`${entry}/withdraw`, captain.token, { status: "OPEN" })).body.state).toBe("WITHDRAWN");
    expect((await post(`${entry}/accept`)).status).toBe(409);
    const again = await post(`${tournament.id}/entries`, captain.token, { teamId: captain.team.id });
    expect(again.body).toMatchObject({ id: asked.body.id, state: "ASKED" });
    // Declined for good.
    await post(`${entry}/decline`);
    expect((await post(`${tournament.id}/entries`, captain.token, { teamId: captain.team.id })).status).toBe(409);
  });

  it("lists a Host's own tournaments with the Teams that wait, are in and have paid", async () => {
    const tournament = await createTournament();
    const [paidThenGone] = await enterTestTeams(tournament.id, await createTeams(3));
    await enterTestTeams(tournament.id, await createTeams(2), "ASKED");
    await patch(`${tournament.id}/entries/${paidThenGone}/payment`, { paymentStatus: "PAID_AT_VENUE" });
    await prisma.tournamentEntry.update({ where: { id: paidThenGone }, data: { state: "WITHDRAWN" } });

    const list = await get("hosted");
    expect(list.status, JSON.stringify(list.body)).toBe(200);
    const [newest] = hostedTournamentSchema.array().parse(list.body);
    expect(newest).toMatchObject({ id: tournament.id, places: 8, status: "OPEN", waiting: 2, accepted: 2, paid: 1 });
    expect(newest!.startAt).toBe(algiersTime(FIRST_DAY, 18).toISOString());
    expect(newest!.endAt).toBe(tournament.matches.at(-1)!.endAt.toISOString());

    expect((await get("hosted", otherOwner)).body).toEqual([]);
    expect((await get("hosted", admin)).status).toBe(403);
    expect((await get("hosted", (await createCaptain()).token)).status).toBe(403);
  });

  it("adds up the Entry Fees in Insights on the day of the first match, apart from what was taken", async () => {
    const [firstDay, secondDay] = [40, 41].map((days) => dayOf(algiersTime(days, 18))) as [string, string];
    const mark = async (tournamentId: string, entryIds: string[], paymentStatus: string) => {
      for (const id of entryIds) await patch(`${tournamentId}/entries/${id}/payment`, { paymentStatus });
    };
    // 5 000 DZD each: two have paid and one of those left, one was let off, and two owe it.
    const played = await createTournament({ firstDay: 40 });
    const [paid, left, waived] = await enterTestTeams(played.id, await createTeams(5));
    await enterTestTeams(played.id, await createTeams(1), "ASKED");
    await mark(played.id, [paid!, left!], "PAID_AT_VENUE");
    await mark(played.id, [waived!], "WAIVED");
    await prisma.tournamentEntry.update({ where: { id: left }, data: { state: "WITHDRAWN" } });
    // Nobody owes the fee of a cancelled one, but what was taken stays until the Host gives it back.
    const cancelled = await createTournament({ firstDay: 40 });
    const [kept] = await enterTestTeams(cancelled.id, await createTeams(2));
    await mark(cancelled.id, [kept!], "PAID_AT_VENUE");
    await post(`${cancelled.id}/cancel`, owner, { reason: "The floodlights are out" });

    const insightsOf = async (query: Record<string, string>, token = owner) => {
      const res = await request(app).get("/api/v1/bookings/owner/insights").query(query).set(authHeader(token));
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      return insightsSchema.parse(res.body);
    };
    const nothing = { takenAmountMinor: 0, unpaidAmountMinor: 0, unpaidCount: 0 };
    const { tournaments, money } = await insightsOf({ startDay: firstDay, endDay: firstDay });
    expect(tournaments).toEqual({ takenAmountMinor: 1_500_000, unpaidAmountMinor: 1_000_000, unpaidCount: 2 });
    expect(money).toMatchObject({ takenAmountMinor: 0, unpaidAmountMinor: 0, stillToComeAmountMinor: 0 });
    // Both still have matches on the next day.
    expect((await insightsOf({ startDay: secondDay, endDay: secondDay })).tournaments).toEqual(nothing);
    expect((await insightsOf({ startDay: firstDay, endDay: firstDay }, otherOwner)).tournaments).toEqual(nothing);
    // A fee is for the tournament, which can be on several Pitches.
    const onePitch = await insightsOf({ startDay: firstDay, endDay: firstDay, pitchId: played.pitchId });
    expect(onePitch.tournaments).toBeNull();
  });

  it("refuses a Team that can't enter, and anything once entries close", async () => {
    const tournament = await createTournament();
    const captain = await createCaptain();
    const ask = (token = captain.token) => post(`${tournament.id}/entries`, token, { teamId: captain.team.id });

    expect((await ask((await createCaptain()).token)).status).toBe(403);
    await prisma.team.update({ where: { id: captain.team.id }, data: { city: "ORAN" } });
    expect((await ask()).body).toMatchObject({ code: "CONDITIONS_VIOLATION" });
    await prisma.team.update({ where: { id: captain.team.id }, data: { city: "ALGIERS" } });

    const [waiting] = await enterTestTeams(tournament.id, await createTeams(1), "ASKED");
    await closeTestEntries(tournament.id);
    expect((await ask()).body.message).toBe("Entries are closed");
    expect((await post(`${tournament.id}/entries/${waiting}/accept`)).body.message).toBe("Entries are closed");
    // The Host can open them again.
    expect((await patch(tournament.id, { closesAt: algiersTime(FIRST_DAY - 2, 18) })).status).toBe(200);
    expect((await ask()).status).toBe(201);

    await post(`${tournament.id}/cancel`, owner, { reason: "The floodlights are out" });
    expect((await post(`${tournament.id}/entries/${waiting}/accept`)).body.message).toBe("This tournament is cancelled");
  });

  it("tells a Captain which matches the Team already has on the tournament's days", async () => {
    const tournament = await createTournament();
    const captain = await createCaptain();
    const [opponent] = await createTeams(1);
    const at = (days: number, hour: number, home = captain.team, away = opponent!) =>
      createTestMatch(home, away, { startAt: algiersTime(days, hour), status: "SCHEDULED" });
    // After midnight, the first counts with the evening before the tournament.
    await at(FIRST_DAY, 2);
    const sameDay = await at(FIRST_DAY, 10);
    const lastNight = await at(FIRST_DAY + 5, 1, opponent!, captain.team);
    await at(FIRST_DAY + 5, 20);

    const check = `${tournament.id}/entries/check?teamId=${captain.team.id}`;
    const res = await get(check, captain.token);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const { name: opponentName } = await prisma.team.findUniqueOrThrow({ where: { id: opponent!.id } });
    expect(res.body.matches).toEqual([
      {
        id: sameDay,
        startAt: algiersTime(FIRST_DAY, 10).toISOString(),
        endAt: algiersTime(FIRST_DAY, 11).toISOString(),
        opponentName,
      },
      expect.objectContaining({ id: lastNight, opponentName }),
    ]);
    expect((await get(check, (await createCaptain()).token)).status).toBe(403);
    expect(res.body.schedule).toHaveLength(15);
    expect(res.body.schedule[0]).toEqual({
      number: 1,
      stage: "GROUP",
      startAt: algiersTime(FIRST_DAY, 18).toISOString(),
      endAt: algiersTime(FIRST_DAY, 19).toISOString(),
    });

    // At 05:30 it counts with the evening before the tournament, but it's still on when the first match starts.
    await prisma.tournamentMatch.updateMany({
      where: { tournamentId: tournament.id, number: 1 },
      data: { startAt: algiersTime(FIRST_DAY, 6), endAt: algiersTime(FIRST_DAY, 7) },
    });
    const early = await at(FIRST_DAY, 5.5);
    expect((await get(check, captain.token)).body.matches.map((match: { id: string }) => match.id)).toEqual([
      early,
      sameDay,
      lastNight,
    ]);
  });

  it("locks the Entry Fee, prize and Format once a Team is accepted, or has paid", async () => {
    const tournament = await createTournament();
    const teams = await createTeams(1);
    const [entryId] = await enterTestTeams(tournament.id, teams, "ASKED");
    const terms = { entryFeeAmountMinor: 600_000, prize: "A trophy", format: "SEVEN_A_SIDE" };
    expect((await patch(tournament.id, terms)).body).toMatchObject(terms);

    const expectLocked = async () => {
      for (const change of [{ entryFeeAmountMinor: 0 }, { prize: "Nothing" }, { format: "FIVE_A_SIDE" }]) {
        const refused = await patch(tournament.id, change);
        expect(refused.status).toBe(409);
      }
      expect((await get(tournament.id)).body).toMatchObject(terms);
    };
    const pay = (paymentStatus: string) =>
      patch(`${tournament.id}/entries/${entryId}/payment`, { paymentStatus });
    expect((await pay("PAID_AT_VENUE")).body.paymentStatus).toBe("PAID_AT_VENUE");
    await expectLocked();
    expect((await pay("UNPAID")).body.paymentStatus).toBe("UNPAID");
    expect((await patch(tournament.id, { prize: "A trophy" })).status).toBe(200);

    await post(`${tournament.id}/entries/${entryId}/accept`);
    await expectLocked();
    // Also when that Team has withdrawn since.
    await prisma.tournamentEntry.update({ where: { id: entryId! }, data: { state: "WITHDRAWN" } });
    await expectLocked();
    for (const fixed of [{ places: 16 }, { durationMinutes: 90 }]) {
      expect((await patch(tournament.id, fixed)).status).toBe(400);
    }

    const closesAt = algiersTime(FIRST_DAY - 2, 18).toISOString();
    const changed = { ...terms, name: "Hydra Ramadan Cup", note: "Bring bibs", closesAt };
    expect((await patch(tournament.id, changed)).body).toMatchObject(changed);
    expect((await patch(tournament.id, { note: null })).body.note).toBeNull();
    const tooLate = await patch(tournament.id, { closesAt: algiersTime(FIRST_DAY - 2, 19).toISOString() });
    expect(tooLate.body.message).toContain("at least 48 hours");
  });

  it("two requests for the last place never both succeed", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, async () => {
        const tournament = await createTournament();
        const teams = await createTeams(9);
        await enterTestTeams(tournament.id, teams.slice(0, 7));
        const waiting = await enterTestTeams(tournament.id, teams.slice(7), "ASKED");
        const answers = await Promise.all(waiting.map((id) => post(`${tournament.id}/entries/${id}/accept`)));
        const accepted = (await entriesOf(tournament.id)).filter((entry) => entry.state === "ACCEPTED");
        return [accepted.length, ...answers.map((res) => res.status).sort()];
      }),
    );
    for (const result of results) expect(result).toEqual([8, 200, 409]);
  });

  it("a Team is never in two tournaments with dates in common", async () => {
    const [cup, sameWeek, nextDay] = await Promise.all([
      createTournament({ name: "Hydra Cup" }),
      // Its first day is the last day of the other.
      createTournament({ firstDay: FIRST_DAY + 4 }),
      createTournament({ firstDay: FIRST_DAY + 5 }),
    ]);
    const captain = await createCaptain();
    const teamId = captain.team.id;
    const ask = async (id: string) => post(`${id}/entries`, captain.token, { teamId });
    const waiting = await ask(sameWeek.id);
    const { body: entry } = await ask(cup.id);
    expect((await post(`${cup.id}/entries/${entry.id}/accept`)).status).toBe(200);

    const refused = await post(`${sameWeek.id}/entries/${waiting.body.id}/accept`);
    expect(refused.status).toBe(409);
    expect(refused.body.message).toBe("This Team is already in Hydra Cup, which has dates in common");
    expect((await ask(nextDay.id)).status).toBe(201);
    await post(`${sameWeek.id}/entries/${waiting.body.id}/withdraw`, captain.token, { status: "OPEN" });
    expect((await ask(sameWeek.id)).status).toBe(409);
    await post(`${cup.id}/cancel`, owner, { reason: "The floodlights are out" });
    expect((await ask(sameWeek.id)).status).toBe(201);

    // Accepted by two at the same moment.
    const results = await Promise.all(
      Array.from({ length: 10 }, async () => {
        const pair = await Promise.all([createTournament(), createTournament()]);
        const teams = await createTeams(1);
        const paths = await Promise.all(
          pair.map(async ({ id }) => `${id}/entries/${(await enterTestTeams(id, teams, "ASKED"))[0]}/accept`),
        );
        return Promise.all(paths.map((path) => post(path)));
      }),
    );
    for (const pair of results) expect(pair.map((res) => res.status).sort()).toEqual([200, 409]);
  });

  it("draws a short tournament once, and gives back the times of the empty place", async () => {
    const tournament = await createTournament();
    const teams = await createTeams(8);
    const strongest = teams.slice(0, 2);
    await prisma.playerRating.createMany({
      data: strongest.map((team) => ({ userId: team.captainId, rating: 1800, matchesPlayed: 9 })),
    });
    // Seven play: the eighth archives its Team after being accepted. A ninth never got an answer.
    const entryIds = await enterTestTeams(tournament.id, teams);
    const [waiting] = await enterTestTeams(tournament.id, await createTeams(1), "ASKED");
    await prisma.team.update({ where: { id: teams[7]!.id }, data: { status: "ARCHIVED" } });
    expect((await post(`${tournament.id}/draw`)).body.message).toBe("The draw takes place after entries close");
    await closeTestEntries(tournament.id);

    const draws = await Promise.all(Array.from({ length: 5 }, () => post(`${tournament.id}/draw`)));
    expect(draws.map((res) => res.status)).toEqual([200, 200, 200, 200, 200]);
    const { body: drawn } = draws[0]!;
    for (const { body } of draws) expect(body).toEqual(drawn);
    expect(drawn.status).toBe("DRAWN");
    const groups = await groupsOf(tournament.id);
    expect(groups).toHaveLength(7);
    expect((await post(`${tournament.id}/draw`)).body).toEqual(drawn);
    expect(await groupsOf(tournament.id)).toEqual(groups);

    const entries = await entriesOf(tournament.id);
    const entryOf = (id: string) => entries.find((entry) => entry.id === id)!;
    expect(strongest.map((_, i) => entryOf(entryIds[i]!).group).sort()).toEqual(["A", "B"]);
    expect(entryOf(entryIds[7]!)).toMatchObject({ state: "WITHDRAWN", group: null });
    expect(entryOf(waiting!).state).toBe("DECLINED");

    // Anyone can check it from what is stored.
    const stored = await prisma.tournament.findUniqueOrThrow({
      where: { id: tournament.id },
      include: { entries: { where: { group: { not: null } } } },
    });
    const replayed = drawGroups(
      8,
      stored.entries.map((entry) => ({ id: entry.teamId, strength: entry.drawStrength! })),
      stored.drawSeed!,
    );
    expect(replayed.map(({ teamId, group, place }) => `${group}${place} ${teamId}`).sort()).toEqual(groups);

    // The fourth place of one group is empty, and so are its three matches.
    const short = groups.some((place) => place.startsWith("A4")) ? "B4" : "A4";
    const dropped = tournament.matches.filter((match) => [match.home, match.away].includes(short));
    expect(dropped).toHaveLength(3);
    const left = tournament.matches.filter((match) => !dropped.includes(match));
    expect(drawn.matches.map((match: { number: number }) => match.number)).toEqual(left.map((match) => match.number));
    const slots = await request(app)
      .get(`/api/v1/pitches/${tournament.pitchId}/available-slots`)
      .query({
        from: algiersTime(FIRST_DAY, 0).toISOString(),
        to: new Date(algiersTime(FIRST_DAY, 0).getTime() + DAY_MS).toISOString(),
        gameOptionId: tournament.gameOptionId,
      });
    const starts = slots.body.map((slot: { startAt: string }) => slot.startAt);
    const firstEvening = tournament.matches.filter((match) => match.startAt < algiersTime(FIRST_DAY + 1, 0));
    expect(firstEvening).toHaveLength(4);
    for (const match of firstEvening) {
      expect(starts.includes(match.startAt.toISOString())).toBe(dropped.includes(match));
    }

    // Nobody changes the draw afterwards.
    const after = await Promise.all([
      patch(tournament.id, { closesAt: algiersTime(FIRST_DAY - 2, 18) }),
      post(`${tournament.id}/entries/${waiting}/accept`),
    ]);
    expect(after.map((res) => res.status)).toEqual([409, 409]);
    const cancelled = await post(`${tournament.id}/cancel`, owner, { reason: "The floodlights are out" });
    expect(cancelled.body.status).toBe("CANCELLED");
    expect(await prisma.tournamentMatch.count({ where: { tournamentId: tournament.id, holdsTime: true } })).toBe(0);
  });

  it("draws 16 places with 12 Teams or more, and never with fewer", async () => {
    const tournament = await createTournament({ places: 16 });
    const teams = await createTeams(12);
    await enterTestTeams(tournament.id, teams.slice(0, 11));
    await closeTestEntries(tournament.id);
    const refused = await post(`${tournament.id}/draw`);
    expect(refused.status).toBe(422);
    expect(refused.body.message).toBe("The draw needs at least 12 Teams, and there are 11");

    await enterTestTeams(tournament.id, teams.slice(11));
    const drawn = await post(`${tournament.id}/draw`);
    // Four groups of 3 play 12 matches, then the 7 of the knockout.
    expect(drawn.body.matches).toHaveLength(19);
    const places = (await groupsOf(tournament.id)).map((place) => place.slice(0, 2));
    expect(places).toEqual(["A", "B", "C", "D"].flatMap((group) => [1, 2, 3].map((place) => `${group}${place}`)));
  });

  it("a repeated request does nothing the second time, even after something else happened", async () => {
    const tournament = await createTournament();
    const captain = await createCaptain();
    const body = { teamId: captain.team.id };
    const [askKey, withdrawKey] = [randomUUID(), randomUUID()];
    const { body: entry } = await post(`${tournament.id}/entries`, captain.token, body, askKey);
    const path = `${tournament.id}/entries/${entry.id}`;
    await post(`${path}/withdraw`, captain.token, { status: "OPEN" }, withdrawKey);
    expect((await post(`${tournament.id}/entries`, captain.token, body, askKey)).body.state).toBe("WITHDRAWN");
    await post(`${tournament.id}/entries`, captain.token, body);
    expect((await post(`${path}/withdraw`, captain.token, { status: "OPEN" }, withdrawKey)).body.state).toBe("ASKED");
    expect(await prisma.tournamentEntry.count({ where: { tournamentId: tournament.id } })).toBe(1);

    // Once someone else is Captain, a repeat shows nothing.
    await prisma.teamMembership.updateMany({ where: { teamId: captain.team.id }, data: { role: "MEMBER" } });
    const repeated = await Promise.all([
      post(`${tournament.id}/entries`, captain.token, body, askKey),
      post(`${path}/withdraw`, captain.token, { status: "OPEN" }, withdrawKey),
    ]);
    expect(repeated.map((res) => res.status)).toEqual([403, 403]);
  });

  it("only the Host answers, marks fees and draws, and only the Team's Captain withdraws", async () => {
    const [tournament, another] = await Promise.all([createTournament(), createTournament()]);
    const captain = await createCaptain();
    const [entryId] = await enterTestTeams(tournament.id, [captain.team], "ASKED");
    const entry = `${tournament.id}/entries/${entryId}`;
    for (const token of [otherOwner, captain.token, admin]) {
      const refused = await Promise.all([
        get(`${tournament.id}/entries`, token),
        patch(tournament.id, { name: "Mine now" }, token),
        post(`${entry}/accept`, token),
        post(`${entry}/decline`, token),
        patch(`${entry}/payment`, { paymentStatus: "WAIVED" }, token),
        post(`${tournament.id}/draw`, token),
      ]);
      expect(refused.map((res) => res.status)).toEqual([403, 403, 403, 403, 403, 403]);
    }
    for (const token of [owner, admin, (await createCaptain()).token]) {
      expect((await post(`${entry}/withdraw`, token, { status: "OPEN" })).status).toBe(403);
    }
    // Under another tournament, it isn't found.
    expect((await post(`${another.id}/entries/${entryId}/accept`)).status).toBe(404);
    expect((await entriesOf(tournament.id))[0]).toMatchObject({ state: "ASKED", paymentStatus: "UNPAID" });
  });
});
