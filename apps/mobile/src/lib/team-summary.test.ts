import { describe, expect, it } from "vitest";
import {
  activeTeam,
  countPendingInvitations,
  orderTeamMembers,
  summarizeTeamDetail,
  summarizeTeamForList,
  teamsCaptainedBy,
  teamTitleDetails,
} from "./team-summary";

const member = (userId: string, displayName: string, teamRole: "CAPTAIN" | "MEMBER", joinedAt: string) => ({
  userId,
  displayName,
  teamRole,
  joinedAt,
});

describe("orderTeamMembers", () => {
  it("lists the Captain first, then members by position, then name", () => {
    const at = (m: ReturnType<typeof member>, primaryPosition: "GK" | "DEF" | "FWD" | null) => ({
      ...m,
      primaryPosition,
    });
    const ordered = orderTeamMembers([
      at(member("n", "Nadir", "MEMBER", "2026-01-01"), null),
      at(member("f", "Farid", "MEMBER", "2026-01-02"), "FWD"),
      at(member("z", "Zinedine", "MEMBER", "2026-01-03"), "DEF"),
      at(member("b", "Bilal", "MEMBER", "2026-01-04"), "DEF"),
      at(member("g", "Ghani", "MEMBER", "2026-01-05"), "GK"),
      at(member("c", "Cherif", "CAPTAIN", "2026-03-01"), "FWD"),
    ]);
    expect(ordered.map((m) => m.userId)).toEqual(["c", "g", "b", "z", "f", "n"]);
  });

  it("falls back to the legacy role field and does not mutate its input", () => {
    const input = [
      { userId: "x", displayName: "X", role: "MEMBER" as const, joinedAt: "2026-01-01" },
      { userId: "y", displayName: "Y", role: "CAPTAIN" as const, joinedAt: "2026-02-01" },
    ];
    const ordered = orderTeamMembers(input);
    expect(ordered[0].userId).toBe("y");
    expect(input[0].userId).toBe("x");
  });
});

describe("summarizeTeamForList", () => {
  const team = (over: Record<string, unknown> = {}) => ({
    id: "t1",
    name: "El Khelij FC",
    logoUrl: null,
    memberCount: 9,
    competitive: { rating: 1316.4, matchesPlayed: 4, wins: 3, draws: 0, losses: 1 },
    members: [
      member("a", "Amine", "MEMBER", "2026-01-15"),
      member("c", "Cherif", "CAPTAIN", "2026-03-01"),
    ],
    ...over,
  });

  it("marks the viewer as Captain and shows the real rating", () => {
    const s = summarizeTeamForList(team(), "c");
    expect(s.viewerIsCaptain).toBe(true);
    expect(s.positionLabel).toBe("Captain");
    expect(s.rating).toMatchObject({ isRated: true, label: "1316" });
    expect(s.record).toBe("3W 0D 1L");
    expect(s.playersLabel).toBe("9 players");
  });

  it("shows Member and Unranked for a plain member of a team with no verified matches", () => {
    const s = summarizeTeamForList(
      team({ memberCount: 1, competitive: { rating: 1000, matchesPlayed: 0, wins: 0, draws: 0, losses: 0 } }),
      "a",
    );
    expect(s.viewerIsCaptain).toBe(false);
    expect(s.positionLabel).toBe("Member");
    expect(s.rating.label).toBe("Unranked");
    expect(s.playersLabel).toBe("1 player");
  });
});

describe("viewer-is-Captain for a non-member", () => {
  const team = {
    memberCount: 2,
    competitive: { rating: 1000, matchesPlayed: 0, wins: 0, draws: 0, losses: 0 },
    members: [member("a", "Amine", "MEMBER", "2026-01-15"), member("c", "Cherif", "CAPTAIN", "2026-03-01")],
  };

  it("is false for a viewer outside the roster and for a signed-out viewer", () => {
    expect(summarizeTeamForList(team, "stranger").viewerIsCaptain).toBe(false);
    expect(summarizeTeamForList(team, undefined).viewerIsCaptain).toBe(false);
    expect(summarizeTeamDetail({ ...team, status: "ACTIVE", reliability: null }, "stranger").canManage).toBe(
      false,
    );
  });
});

describe("countPendingInvitations", () => {
  it("counts only pending invitations", () => {
    expect(
      countPendingInvitations([{ status: "PENDING" }, { status: "DECLINED" }, { status: "PENDING" }]),
    ).toBe(2);
    expect(countPendingInvitations(undefined)).toBe(0);
  });
});

describe("summarizeTeamDetail", () => {
  const detail = (status: "ACTIVE" | "ARCHIVED" = "ACTIVE") => ({
    memberCount: 2,
    status,
    competitive: { rating: 1000, matchesPlayed: 0, wins: 0, draws: 0, losses: 0 },
    reliability: null,
    members: [
      member("a", "Amine", "MEMBER", "2026-01-15"),
      member("c", "Cherif", "CAPTAIN", "2026-03-01"),
    ],
  });

  it("leads with standing: Unranked and NEW for a team with no verified matches", () => {
    const s = summarizeTeamDetail(detail(), "a");
    expect(s.rating.label).toBe("Unranked");
    expect(s.reliability.label).toBe("NEW");
    expect(s.members.map((m) => m.userId)).toEqual(["c", "a"]);
  });

  it("gives a Captain management controls and a member none", () => {
    expect(summarizeTeamDetail(detail(), "c").canManage).toBe(true);
    expect(summarizeTeamDetail(detail(), "a").canManage).toBe(false);
  });

  it("blocks lineup editing for an archived team even for the Captain", () => {
    const s = summarizeTeamDetail(detail("ARCHIVED"), "c");
    expect(s.canEditLineup).toBe(false);
    expect(s.canManage).toBe(true);
  });
});

describe("teamsCaptainedBy", () => {
  const team = (id: string, members: { userId: string; teamRole: "CAPTAIN" | "MEMBER" }[]) => ({
    id,
    members: members.map((m) => ({ ...m, displayName: m.userId })),
  });
  it("keeps the Teams the viewer captains, in order", () => {
    const a = team("a", [{ userId: "me", teamRole: "CAPTAIN" }]);
    const b = team("b", [{ userId: "me", teamRole: "MEMBER" }, { userId: "you", teamRole: "CAPTAIN" }]);
    const c = team("c", [{ userId: "me", teamRole: "CAPTAIN" }]);
    expect(teamsCaptainedBy([a, b, c], "me")).toEqual([a, c]);
    expect(teamsCaptainedBy([a, b, c], undefined)).toEqual([]);
  });
});

describe("activeTeam", () => {
  const playing = { id: "t1", members: [member("me", "Me", "MEMBER", "2026-01-01"), member("x", "X", "CAPTAIN", "2026-01-01")] };
  const leading = { id: "t2", members: [member("me", "Me", "CAPTAIN", "2026-01-01")] };

  it("shows the first Team the viewer captains", () => {
    expect(activeTeam([playing, leading], "me")?.id).toBe("t2");
  });

  it("otherwise shows the viewer's first Team", () => {
    expect(activeTeam([playing], "me")?.id).toBe("t1");
    expect(activeTeam([], "me")).toBeUndefined();
  });

  it("shows the Team the viewer chose in Your Teams while they're still in it", () => {
    expect(activeTeam([playing, leading], "me", "t1")?.id).toBe("t1");
    expect(activeTeam([playing, leading], "me", "gone")?.id).toBe("t2");
  });
});

describe("teamTitleDetails", () => {
  it("counts the Players and tells the Captain it's their Team", () => {
    expect(teamTitleDetails(8, true)).toEqual(["8 Players", "You're the Captain"]);
    expect(teamTitleDetails(1, false)).toEqual(["1 Player"]);
  });
});
