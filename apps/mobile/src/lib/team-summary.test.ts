import { describe, expect, it } from "vitest";
import { countPendingInvitations, orderTeamMembers, summarizeTeamDetail, summarizeTeamForList } from "./team-summary";

const member = (userId: string, displayName: string, teamRole: "CAPTAIN" | "MEMBER", joinedAt: string) => ({
  userId,
  displayName,
  teamRole,
  joinedAt,
});

describe("orderTeamMembers", () => {
  it("lists the Captain first, then members by join date", () => {
    const ordered = orderTeamMembers([
      member("b", "Bilal", "MEMBER", "2026-02-01"),
      member("a", "Amine", "MEMBER", "2026-01-15"),
      member("c", "Cherif", "CAPTAIN", "2026-03-01"),
    ]);
    expect(ordered.map((m) => m.userId)).toEqual(["c", "a", "b"]);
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
