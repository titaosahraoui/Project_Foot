import { describe, expect, it } from "vitest";
import { captainField, checkDeleteAccount, deletionPlan } from "./delete-account";

const me = { userId: "me", displayName: "Me", teamRole: "CAPTAIN" as const };
const sam = { userId: "sam", displayName: "Sam", teamRole: "MEMBER" as const };
const team = (id: string, members: Parameters<typeof deletionPlan>[0][number]["members"], status: "ACTIVE" | "ARCHIVED" = "ACTIVE") => ({
  id,
  name: `Team ${id}`,
  status,
  members,
});

describe("deletionPlan", () => {
  it("asks for a new Captain where there are other Players, and archives Teams with nobody else", () => {
    expect(deletionPlan([team("a", [me, sam]), team("b", [me])], "me")).toEqual({
      toHandOver: [{ teamId: "a", name: "Team a", players: [{ value: "sam", label: "Sam" }] }],
      toArchive: ["Team b"],
    });
  });

  it("leaves out Teams someone else captains", () => {
    const led = team("a", [{ ...sam, teamRole: "CAPTAIN" }, { ...me, teamRole: "MEMBER" }]);
    expect(deletionPlan([led], "me")).toEqual({ toHandOver: [], toArchive: [] });
  });

  it("still asks about an archived Team with other Players, but doesn't announce archiving one twice", () => {
    const plan = deletionPlan([team("a", [me, sam], "ARCHIVED"), team("b", [me], "ARCHIVED")], "me");
    expect(plan.toHandOver.map((t) => t.teamId)).toEqual(["a"]);
    expect(plan.toArchive).toEqual([]);
  });
});

describe("checkDeleteAccount", () => {
  const plan = deletionPlan([team("a", [me, sam])], "me");

  it("names every missing answer", () => {
    expect(checkDeleteAccount(plan, { password: "", newCaptains: {} })).toEqual({
      ok: false,
      problems: [
        { field: captainField("a"), message: "Choose the new Captain." },
        { field: "password", message: "Enter your password." },
      ],
    });
  });

  it("doesn't accept a Player who has left the Team since", () => {
    const check = checkDeleteAccount(plan, { password: "secret", newCaptains: { a: "gone" } });
    expect(check.ok).toBe(false);
  });

  it("asks a Player without a password for none", () => {
    expect(checkDeleteAccount(plan, { password: undefined, newCaptains: { a: "sam" } })).toEqual({
      ok: true,
      input: { newCaptains: [{ teamId: "a", userId: "sam" }] },
    });
  });

  it("sends one Captain for each Team, and nothing for a Team no longer in the plan", () => {
    expect(checkDeleteAccount(plan, { password: "secret", newCaptains: { a: "sam", old: "sam" } })).toEqual({
      ok: true,
      input: { password: "secret", newCaptains: [{ teamId: "a", userId: "sam" }] },
    });
  });
});
