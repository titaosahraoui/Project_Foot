/** The test Promotions command (Spec 18, #264). */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../lib/prisma";
import { getWaitingPromotion, markMatchesSeen } from "../modules/ratings/ratings.service";
import { clearMatchWorld, createTestPlayers, createTestTeam } from "../test/match-world";
import { playTestPromotion } from "./test-promotion";

let email: string;
let userId: string;

beforeAll(async () => {
  const players = await createTestPlayers(5);
  userId = players[2]!;
  email = (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).email;
  await createTestTeam(players);
  await createTestTeam(await createTestPlayers(5));
});

afterAll(clearMatchWorld);

describe("a test Promotion", () => {
  // In order, on one Player, the way the owner runs them. The first starts from no rated match.
  it.each([
    ["up", { kind: "PROMOTION", divisionFrom: 3, divisionTo: 4, eloFrom: 995 }],
    ["up-two", { kind: "PROMOTION", divisionFrom: 3, divisionTo: 5, eloFrom: 995 }],
    ["first", { kind: "FIRST_DIVISION", divisionFrom: null, divisionTo: 4, eloFrom: null }],
    ["diamond", { kind: "PROMOTION", divisionFrom: 5, divisionTo: 6, eloFrom: 1195 }],
    ["drop", null],
    ["up-and-down", null],
    ["up", { kind: "PROMOTION", divisionFrom: 3, divisionTo: 4, eloFrom: 995 }],
  ] as const)("%s", async (name, expected) => {
    const { matchIds } = await playTestPromotion(email, name);

    const { promotion, matchNumber } = await getWaitingPromotion(userId);
    if (!expected) expect(promotion).toBeNull();
    else expect(promotion).toMatchObject({ ...expected, match: { id: matchIds.at(-1) } });
    const last = await prisma.match.findUniqueOrThrow({ where: { id: matchIds.at(-1) } });
    expect(last.status).toBe("VERIFIED");
    await markMatchesSeen(userId, matchNumber);
  });

  it("refuses an unknown Player", async () => {
    await expect(playTestPromotion("nobody@test.com", "up")).rejects.toThrow("Nothing was changed");
  });
});
