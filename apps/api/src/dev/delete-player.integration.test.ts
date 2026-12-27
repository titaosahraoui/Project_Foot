import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../app";
import { prisma } from "../lib/prisma";
import {
  createTestUserWithRoles,
  disconnectTestDependencies,
  registerTestUser,
} from "../test/integration-helpers";
import { deletePlayer } from "./delete-player";

type Account = Awaited<ReturnType<typeof registerTestUser>>;

describe("delete-player (integration, #298)", () => {
  const app = createApp();

  afterAll(async () => {
    await disconnectTestDependencies();
  });

  async function newTeam(...members: Account[]) {
    return prisma.team.create({
      data: {
        name: `Team ${randomUUID().slice(0, 8)}`,
        rating: { create: {} },
        members: {
          create: members.map(({ user }, i) => ({
            userId: user.id,
            role: i === 0 ? ("CAPTAIN" as const) : ("MEMBER" as const),
          })),
        },
      },
    });
  }

  const account = (id: string) => prisma.user.findUniqueOrThrow({ where: { id } });
  const captainOf = async (teamId: string) =>
    (await prisma.teamMembership.findFirst({ where: { teamId, role: "CAPTAIN", status: "ACTIVE" } }))
      ?.userId;

  it("only reports without confirm, then deletes the account and archives the Team left empty", async () => {
    const leaver = await registerTestUser(app);
    const team = await newTeam(leaver);
    const before = await account(leaver.user.id);

    const report = await deletePlayer({ email: leaver.user.email, captains: [], confirm: false });

    expect(report).toMatchObject({ deleted: false, blocked: false });
    expect(report.lines.join("\n")).toContain(`${team.name} is archived`);
    expect(await account(leaver.user.id)).toEqual(before);
    expect(await prisma.team.findUnique({ where: { id: team.id } })).toMatchObject({ status: "ACTIVE" });

    // However the address is typed.
    const email = ` ${leaver.user.email.toUpperCase()} `;
    const done = await deletePlayer({ email, captains: [], confirm: true });

    expect(done.deleted).toBe(true);
    expect(await account(leaver.user.id)).toMatchObject({
      displayName: "Deleted player",
      deletedAt: expect.any(Date),
    });
    expect(await prisma.team.findUnique({ where: { id: team.id } })).toMatchObject({ status: "ARCHIVED" });
    await expect(
      deletePlayer({ email: leaver.user.email, captains: [], confirm: true }),
    ).rejects.toThrow(/No account/);
  });

  it("asks for a new Captain, and deletes nothing until one is chosen", async () => {
    const leaver = await registerTestUser(app);
    const mate = await registerTestUser(app, { displayName: "Mate Mansouri" });
    const team = await newTeam(leaver, mate);
    const email = leaver.user.email;

    const asked = await deletePlayer({ email, captains: [], confirm: true });

    expect(asked).toMatchObject({ deleted: false, blocked: true });
    expect(asked.lines.join("\n")).toContain("Mate Mansouri");
    expect(asked.lines.join("\n")).toContain(`--captain ${team.id}=${mate.user.id}`);
    expect((await account(leaver.user.id)).deletedAt).toBeNull();

    for (const captain of [
      `${team.id}=${leaver.user.id}`,
      `${team.id}=${randomUUID()}`,
      `${randomUUID()}=${mate.user.id}`,
      team.id,
    ]) {
      await expect(deletePlayer({ email, captains: [captain], confirm: true })).rejects.toThrow();
    }
    expect((await account(leaver.user.id)).deletedAt).toBeNull();

    const captains = [`${team.id}=${mate.user.id}`];
    expect(await deletePlayer({ email, captains, confirm: false })).toMatchObject({
      deleted: false,
      blocked: false,
    });
    expect(await captainOf(team.id)).toBe(leaver.user.id);

    expect((await deletePlayer({ email, captains, confirm: true })).deleted).toBe(true);
    expect(await captainOf(team.id)).toBe(mate.user.id);
  });

  it.each(["PITCH_OWNER", "ADMIN"] as const)("refuses a %s", async (role) => {
    const staff = await createTestUserWithRoles(app, [role]);

    await expect(
      deletePlayer({ email: staff.user.email, captains: [], confirm: true }),
    ).rejects.toThrow(/isn't a Player/);
    expect((await account(staff.user.id)).deletedAt).toBeNull();
  });
});
