import type { TournamentPlaces } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import { drawGroups, type DrawTeam } from "./draw";

/** T1 is the strongest. */
const teams = (count: number): DrawTeam[] =>
  Array.from({ length: count }, (_, i) => ({ id: `T${i + 1}`, strength: 1500 - i * 10 }));
const SEEDS = Array.from({ length: 200 }, (_, i) => `seed ${i}`);
const groupsOf = (drawn: ReturnType<typeof drawGroups>) => {
  const groups = new Map<string, string[]>();
  for (const { teamId, group } of drawn) groups.set(group, [...(groups.get(group) ?? []), teamId]);
  return groups;
};

describe("the draw", () => {
  const sizes: [TournamentPlaces, number][] = [
    ...[6, 7, 8].map((count): [TournamentPlaces, number] => [8, count]),
    ...[12, 13, 14, 15, 16].map((count): [TournamentPlaces, number] => [16, count]),
  ];
  it.each(sizes)("with %i places and %i Teams, every group has 3 or 4 and spreads each step", (places, count) => {
    const groupCount = places / 4;
    for (const seed of SEEDS.slice(0, 10)) {
      const drawn = drawGroups(places, teams(count), seed);
      expect(drawn.map((team) => team.teamId).sort()).toEqual(teams(count).map((team) => team.id).sort());
      const groups = groupsOf(drawn);
      expect([...groups.keys()].sort()).toEqual(["A", "B", "C", "D"].slice(0, groupCount));
      for (const [group, members] of groups) {
        expect([3, 4]).toContain(members.length);
        // One Team of each step: of the strongest, of the next strongest, and so on.
        const steps = members.map((id) => Math.floor((Number(id.slice(1)) - 1) / groupCount));
        expect(steps).toEqual(members.map((_, i) => i));
        const inGroup = drawn.filter((team) => team.group === group);
        expect(inGroup.map((team) => team.place)).toEqual(members.map((_, i) => i + 1));
      }
    }
  });

  it("gives every Team of a step the same chance of each group", () => {
    const inA = new Map<string, number>();
    for (const seed of SEEDS) {
      for (const { teamId, group } of drawGroups(8, teams(7), seed)) {
        if (group === "A") inA.set(teamId, (inA.get(teamId) ?? 0) + 1);
      }
    }
    // Also T7, alone in the last step. Half of 200, give or take four standard deviations.
    expect(inA.size).toBe(7);
    for (const times of inA.values()) expect(Math.abs(times - 100)).toBeLessThan(29);
  });

  it("doesn't favour a Team by the order they entered in when Strengths are equal", () => {
    const equal = teams(8).map((team) => ({ ...team, strength: 1000 }));
    const first = new Set(SEEDS.map((seed) => drawGroups(8, equal, seed).find((team) => team.place === 1)!.teamId));
    expect(first.size).toBe(8);
  });

  it("can be repeated from its seed, whatever order the Teams come in", () => {
    expect(drawGroups(16, teams(14).reverse(), "a")).toEqual(drawGroups(16, teams(14), "a"));
    expect(drawGroups(16, teams(14), "b")).not.toEqual(drawGroups(16, teams(14), "a"));
  });
});
