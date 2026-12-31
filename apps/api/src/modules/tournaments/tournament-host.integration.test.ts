import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DELETED_PLAYER_NAME, playerTournamentSchema, type Tournament, type TournamentEntry } from "@footconnect/shared";
import { prisma } from "../../lib/prisma";
import { disconnectTestDependencies } from "../../test/integration-helpers";
import { clearMatchWorld } from "../../test/match-world";
import {
  command,
  createAccount,
  createCaptains,
  drawTestTournament,
  finishMatch,
  matchOf,
  runJob,
  send,
  tellEveryone,
  untilSomethingWaits,
  type Account,
  type Captain,
} from "../../test/tournament-play";
import { updateTournament } from "./tournaments.service";
import { createHost, createOffer, createProposal, createTestPitch, type Host } from "../../test/tournament-proposals";
import { algiersTime, closeTestEntries, createTestTournament, enterTestTeams } from "../../test/tournament-world";

describe("The Player who hosts a tournament (#380)", { timeout: 60_000 }, () => {
  let owner: Account;
  /** Each is in every tournament here that needs its Team. */
  let captains: Captain[];

  beforeAll(async () => {
    [owner, captains] = await Promise.all([createAccount("PITCH_OWNER"), createCaptains(7)]);
  });
  afterAll(async () => {
    await prisma.pitch.deleteMany({ where: { ownerId: owner.id } });
    await prisma.tournament.deleteMany({ where: { pitchOwnerId: owner.id } });
    await clearMatchWorld();
    await disconnectTestDependencies();
  });

  /** One that a Player hosts, with these Teams in it. */
  async function hostedBy(host: Host, entered: Captain[], name = `Cup ${randomUUID().slice(0, 8)}`) {
    const { id } = await createTestTournament(owner.id, { name });
    const data = { hostId: host.id, hostTeamId: host.team.id, priceAmountMinor: 6_000_000 };
    await prisma.tournament.update({ where: { id }, data: { ...data, note: "Call me on 0550 00 00 00" } });
    const entryIds = await enterTestTeams(id, entered.map((captain) => captain.team));
    return { id, name, entryIds };
  }
  const captainId = (captain: Captain) => captain.team.captainId;
  /** What someone was told about a tournament, in order, once every message is sent. */
  async function told(userId: string, resourceId: string) {
    await tellEveryone();
    const messages = await prisma.notification.findMany({
      where: { recipientUserId: userId, resourceId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    return messages.map(({ type, body, resourceType }) => ({ type, body, resourceType }));
  }
  const typesTold = async (userId: string, id: string) => (await told(userId, id)).map(({ type }) => type);
  const ask = (id: string, { token, team }: { token: string; team: { id: string } }) =>
    send("post", `/api/v1/tournaments/${id}/entries`, token, { teamId: team.id }, randomUUID());

  describe("is told", () => {
    it("that a Team asks to enter, but not their own", async () => {
      const host = await createHost();
      const { id, name } = await hostedBy(host, []);
      const [captain] = captains;
      expect((await ask(id, captain!)).status).toBe(201);
      expect((await ask(id, host)).status).toBe(201);
      const team = await prisma.team.findUniqueOrThrow({ where: { id: captain!.team.id } });
      expect(await told(host.id, id)).toEqual([
        {
          type: "TOURNAMENT_ENTRY_ASKED",
          body: `${team.name} asks to enter ${name}. Answer before entries close.`,
          resourceType: "tournament",
        },
      ]);
      // A Pitch Owner who hosts sees it in the dashboard.
      const own = await createTestTournament(owner.id);
      expect((await ask(own.id, captain!)).status).toBe(201);
      expect(await told(owner.id, own.id)).toEqual([]);
    });

    it("once, when entries close, to make the draw or that too few Teams entered", async () => {
      const [host, other] = [await createHost(), await createHost()];
      const enough = await hostedBy(host, captains.slice(0, 6));
      const tooFew = await hostedBy(other, captains.slice(0, 1));
      for (const { id } of [enough, tooFew]) {
        expect(await runJob("tournament-entries-close", id)).toEqual({ declinedCount: 0 }); // too early
        await closeTestEntries(id);
        await runJob("tournament-entries-close", id);
        await runJob("tournament-entries-close", id);
      }
      const [first, ...others] = await told(host.id, enough.id);
      expect(others).toEqual([]);
      expect(first).toMatchObject({ type: "TOURNAMENT_ENTRIES_CLOSED", resourceType: "tournament" });
      expect(first!.body).toMatch(new RegExp(`^${enough.name} has 6 Teams\\. Make the draw by .+, or FootConnect makes it\\.$`));
      expect((await told(other.id, tooFew.id)).map(({ body }) => body)).toEqual([
        expect.stringMatching(new RegExp(`^${tooFew.name} has 1 Team and needs 6\\. Without a later closing date, it's cancelled on `)),
      ]);
    });

    it("that it is cancelled, like the Pitch Owner, unless they did it", async () => {
      const host = await createHost();
      const byHost = await hostedBy(host, captains.slice(0, 1));
      await command(`${byHost.id}/cancel`, host.token, { reason: "I moved away" });
      const byOwner = await hostedBy(host, captains.slice(0, 1));
      await command(`${byOwner.id}/cancel`, owner.token, { reason: "The Pitch is flooded" });
      const byNobody = await hostedBy(host, captains.slice(0, 1));
      await prisma.tournament.update({ where: { id: byNobody.id }, data: { closesAt: new Date(Date.now() - 13 * 3_600_000) } });
      await runJob("tournament-draw", byNobody.id);

      const heard = async ({ id }: { id: string }) =>
        Promise.all([host.id, owner.id, captainId(captains[0]!)].map(async (userId) => (await typesTold(userId, id)).length));
      expect([await heard(byHost), await heard(byOwner), await heard(byNobody)]).toEqual([
        [0, 1, 1],
        [1, 0, 1],
        [1, 1, 1],
      ]);
      expect(await told(owner.id, byHost.id)).toEqual([
        { type: "TOURNAMENT_CANCELLED", body: `${byHost.name} is cancelled: “I moved away”`, resourceType: "tournament" },
      ]);
    });
  });

  describe("deletes their account", () => {
    const deleteAccount = async (host: Host, newCaptains: { teamId: string; userId: string }[] = []) => {
      const res = await send("post", "/api/v1/users/me/deletion", host.token, { password: "password123", newCaptains });
      expect(res.status, JSON.stringify(res.body)).toBe(204);
    };
    const read = (id: string) => prisma.tournament.findUniqueOrThrow({ where: { id }, include: { entries: true, matches: true } });

    it("the Pitch Owner takes over an open tournament, and can bring it to its end", async () => {
      const host = await createHost();
      const heir = await createAccount("PLAYER");
      await prisma.teamMembership.create({ data: { teamId: host.team.id, userId: heir.id, role: "MEMBER" } });
      const { id, name, entryIds } = await hostedBy(host, captains.slice(0, 6));
      await command(`${id}/entries/${entryIds[5]}/remove`, host.token, { reason: "Their Captain is rude" });
      await enterTestTeams(id, [host.team]);
      expect((await ask(id, captains[6]!)).status).toBe(201);

      await deleteAccount(host, [{ teamId: host.team.id, userId: heir.id }]);
      const after = await read(id);
      // What they wrote is gone, but for what the Teams entered for.
      expect(after).toMatchObject({ hostId: owner.id, status: "OPEN", name, prize: "50 000 DZD", note: null });
      expect(after.entries.find((entry) => entry.id === entryIds[5])).toMatchObject({ state: "REMOVED", removalReason: null });

      expect(await told(owner.id, id)).toEqual([
        {
          type: "TOURNAMENT_HOST_LEFT",
          body: `The Player who hosted ${name} deleted their account. Its Teams, Entry Fee and prize are up to you now.`,
          resourceType: "tournament",
        },
      ]);
      // The Captains of the Teams in it, also the one who has just become it.
      for (const userId of [captainId(captains[0]!), heir.id]) {
        expect((await told(userId, id)).at(-1)).toEqual({
          type: "TOURNAMENT_HOST_CHANGED",
          body: `The Pitch Owner hosts ${name} now, so they collect the Entry Fee and give the prize.`,
          resourceType: "tournament",
        });
      }
      expect(await typesTold(captainId(captains[6]!), id)).toEqual([]);

      const entries: TournamentEntry[] = (await send("get", `/api/v1/tournaments/${id}/entries`, owner.token)).body;
      const waiting = entries.find((entry) => entry.state === "ASKED")!;
      expect((await command<TournamentEntry>(`${id}/entries/${waiting.id}/accept`, owner.token)).state).toBe("ACCEPTED");
      await closeTestEntries(id);
      const drawn = await command<Tournament>(`${id}/draw`, owner.token);
      await finishMatch(matchOf(drawn, 1));
      const played = await command<Tournament>(`${id}/matches/${matchOf(drawn, 1).id}/score`, owner.token, { homeScore: 2, awayScore: 1 });
      expect(matchOf(played, 1).score).toMatchObject({ homeScore: 2, awayScore: 1 });
    });

    it("the Pitch Owner takes over one after the draw, but not one that is over", async () => {
      const [host, past] = [await createHost(), await createHost()];
      const drawn = async ({ id: hostId }: Host) => {
        const { id } = await drawTestTournament(owner, captains);
        await prisma.tournament.update({ where: { id }, data: { hostId, priceAmountMinor: 6_000_000 } });
        return id;
      };
      const [current, over] = [await drawn(host), await drawn(past)];
      const yesterday = { startAt: algiersTime(-1, 18), endAt: algiersTime(-1, 19) };
      await prisma.tournamentMatch.updateMany({ where: { tournamentId: over }, data: { ...yesterday, holdsTime: false } });
      await Promise.all([deleteAccount(host), deleteAccount(past)]);
      expect([(await read(current)).hostId, (await read(over)).hostId]).toEqual([owner.id, past.id]);
      const page = await send("get", `/api/v1/tournaments/${over}/player-view`, captains[0]!.token);
      expect(playerTournamentSchema.parse(page.body).host).toEqual({ displayName: DELETED_PLAYER_NAME });
    });

    it("a proposal and an offer end, and the times of the offer are free", async () => {
      const [asking, offered] = [await createHost(), await createHost()];
      const pitch = await createTestPitch(owner.id);
      const proposal = await createProposal(asking, pitch, { message: "I'm Yacine, from the shop" });
      const offer = await createOffer(offered, owner, pitch);
      expect(await typesTold(owner.id, proposal.id)).toEqual(["TOURNAMENT_PROPOSED"]);
      await Promise.all([deleteAccount(asking), deleteAccount(offered)]);

      expect(await read(proposal.id)).toMatchObject({ status: "REFUSED", message: null, respondBy: null });
      expect(await read(offer.id)).toMatchObject({ status: "REFUSED", matches: [] });
      const list = await send("get", "/api/v1/tournaments/proposals", owner.token);
      expect(list.body).toEqual([]);
      expect(await typesTold(owner.id, proposal.id)).toEqual(["TOURNAMENT_PROPOSED"]);
      expect(await typesTold(owner.id, offer.id)).toEqual(["TOURNAMENT_PROPOSED", "TOURNAMENT_OFFER_REFUSED"]);
    });

    it("the reasons they gave are erased, also in what others were told, and the Pitch Owner's stay", async () => {
      const host = await createHost();
      const [captain] = captains;
      const byHost = await hostedBy(host, [captain!], "Cup: “Final”");
      const byOwner = await hostedBy(host, [captain!]);
      const removing = await hostedBy(host, [captain!]);
      await command(`${byHost.id}/cancel`, host.token, { reason: "Ask me on 0550 00 00 00" });
      await command(`${byOwner.id}/cancel`, owner.token, { reason: "The Pitch is flooded" });
      const said = async ({ id }: { id: string }) => (await told(captainId(captain!), id)).map(({ body }) => body);
      expect(await said(byHost)).toEqual([`${byHost.name} is cancelled: “Ask me on 0550 00 00 00”`]);
      // This one waits to be sent when the account goes.
      await command(`${removing.id}/entries/${removing.entryIds[0]}/remove`, host.token, { reason: "Ask me on 0550 00 00 00" });
      await deleteAccount(host);

      expect(await read(byHost.id)).toMatchObject({ hostId: host.id, cancellationReason: null });
      expect(await read(byOwner.id)).toMatchObject({ cancellationReason: "The Pitch is flooded" });
      const team = await prisma.team.findUniqueOrThrow({ where: { id: captain!.team.id } });
      expect(await said(byHost)).toEqual([`${byHost.name} is cancelled.`]);
      expect(await said(removing)).toEqual([`${team.name} was removed from ${removing.name}.`]);
      expect(await said(byOwner)).toEqual([`${byOwner.name} is cancelled: “The Pitch is flooded”`]);
    });

    it("a message on its way while the account goes has no reason either", async () => {
      const host = await createHost();
      const [captain] = captains;
      const { id, name } = await hostedBy(host, [captain!]);
      await command(`${id}/cancel`, host.token, { reason: "Ask me on 0550 00 00 00" });
      let sending: Promise<void> | undefined;
      await prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT 1 FROM "users" WHERE "id" = ${captainId(captain!)} FOR UPDATE`;
          sending = tellEveryone(); // has read the message, and waits for the Captain's account
          await untilSomethingWaits();
          await deleteAccount(host);
        },
        { timeout: 20_000 },
      );
      await sending;
      expect((await told(captainId(captain!), id)).map(({ body }) => body)).toEqual([`${name} is cancelled.`]);
    });

    it("an edit that waited for the deletion writes nothing", async () => {
      const host = await createHost();
      const { id } = await hostedBy(host, []);
      await prisma.tournament.update({ where: { id }, data: { status: "DRAWN" } }); // over, so it stays theirs
      await prisma.tournamentMatch.updateMany({ where: { tournamentId: id }, data: { startAt: algiersTime(-1, 18), endAt: algiersTime(-1, 19), holdsTime: false } });
      await deleteAccount(host);
      await expect(updateTournament(host.id, id, { note: "Call me on 0550 00 00 00" })).rejects.toMatchObject({ status: 401 });
      expect(await read(id)).toMatchObject({ hostId: host.id, note: null });
    });
  });
});
