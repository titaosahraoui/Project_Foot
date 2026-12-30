import { describe, expect, it, vi, beforeEach } from "vitest";
import { HttpError } from "../../middleware/error-handler";
import * as repo from "./matches.repository";
import * as matchesService from "./matches.service";
import * as ratingsService from "../ratings/ratings.service";
import * as teamsService from "../teams/teams.service";
import { prisma } from "../../lib/prisma";
import * as queue from "../../lib/queue";

vi.mock("../../lib/transaction", () => ({
  withTransaction: vi.fn((cb) => cb({})),
}));

describe("matches.service (unit)", () => {
  const dummyMatch = {
    id: "match-123",
    bookingId: "booking-123",
    homeTeamId: "team-home",
    awayTeamId: "team-away",
    homeCaptainId: "cap-home",
    awayCaptainId: "cap-away",
    pitchOwnerId: "owner-1",
    startAt: new Date("2026-11-20T18:00:00.000Z"),
    endAt: new Date("2026-11-20T19:30:00.000Z"),
    format: "FIVE_A_SIDE" as const,
    status: "SCHEDULED" as const,
    createdAt: new Date("2026-10-10T12:00:00.000Z"),
    updatedAt: new Date("2026-10-10T12:00:00.000Z"),
    scoreRequestedAt: null,
    participants: [
      {
        id: "part-1",
        matchId: "match-123",
        teamId: "team-home",
        captainId: "cap-home",
        role: "HOME" as const,
        createdAt: new Date("2026-10-10T12:00:00.000Z"),
      },
      {
        id: "part-2",
        matchId: "match-123",
        teamId: "team-away",
        captainId: "cap-away",
        role: "AWAY" as const,
        createdAt: new Date("2026-10-10T12:00:00.000Z"),
      },
    ],
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    // Unit tests need no Redis.
    vi.spyOn(queue, "tryEnqueueLifecycleJob").mockResolvedValue(null);
    // Nor what the messages about a match say.
    vi.spyOn(repo, "findMatchDetailById").mockResolvedValue(null);
  });

  it("queues a match's jobs together, so an unreachable Redis is waited for once", async () => {
    vi.spyOn(repo, "findMatchByBookingId").mockResolvedValueOnce(null);
    vi.spyOn(repo, "createScheduledMatch").mockResolvedValueOnce(dummyMatch);
    let giveUp!: () => void;
    const unreachable = new Promise<null>((resolve) => { giveUp = () => resolve(null); });
    const enqueue = vi.spyOn(queue, "tryEnqueueLifecycleJob").mockReturnValue(unreachable);

    const scheduling = matchesService.scheduleFromConfirmedBooking({
      bookingId: "booking-123",
      homeTeamId: "team-home",
      awayTeamId: "team-away",
      homeCaptainId: "cap-home",
      awayCaptainId: "cap-away",
      pitchOwnerId: "owner-1",
      startAt: dummyMatch.startAt,
      endAt: dummyMatch.endAt,
      format: "FIVE_A_SIDE",
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    const queued = enqueue.mock.calls.map(([name]) => name);
    giveUp();
    await scheduling;

    expect(queued.sort()).toEqual(["lineup-lock", "match-reminder", "reply-reminder", "result-deadline", "score-reminder"]);
  });

  it("limits result viewing to assigned roles, admins and active team members", async () => {
    vi.spyOn(repo, "findMatchWithConsensus").mockResolvedValue({
      ...dummyMatch, resultSubmissions: [], result: null, resultDisputes: [], consensusWindow: null,
      booking: { tournamentMatchId: null },
    } as any);
    const member = vi.spyOn(teamsService, "isActiveTeamMember").mockResolvedValue(false);
    vi.spyOn(ratingsService, "getRatedTeamId").mockResolvedValue(null);
    await expect(matchesService.getMatchResultViewerState("cap-home", "match-123")).resolves.toMatchObject({ viewerRole: "HOME_CAPTAIN" });
    await expect(matchesService.getMatchResultViewerState("owner-1", "match-123")).resolves.toMatchObject({ viewerRole: "PITCH_OWNER" });
    await expect(matchesService.getMatchResultViewerState("admin", "match-123", undefined, ["ADMIN"])).resolves.toMatchObject({ viewerRole: null });
    member.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await expect(matchesService.getMatchResultViewerState("player", "match-123")).resolves.toMatchObject({ viewerRole: null });
    await expect(matchesService.getMatchResultViewerState("stranger", "match-123")).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
    await expect(matchesService.getMatchResultViewerState(null, "match-123")).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
  });

  it("returns existing match on idempotent retry without calling createScheduledMatch", async () => {
    vi.spyOn(repo, "findMatchByBookingId").mockResolvedValueOnce(dummyMatch);
    const createSpy = vi.spyOn(repo, "createScheduledMatch");

    const result = await matchesService.scheduleFromConfirmedBooking({
      bookingId: "booking-123",
      homeTeamId: "team-home",
      awayTeamId: "team-away",
      pitchOwnerId: "owner-1",
      startAt: new Date("2026-11-20T18:00:00.000Z"),
      endAt: new Date("2026-11-20T19:30:00.000Z"),
      format: "FIVE_A_SIDE",
    });

    expect(result.id).toBe("match-123");
    expect(createSpy).not.toHaveBeenCalled();
  });

  it("snapshots active captain IDs from teamsService if captain IDs are not provided", async () => {
    vi.spyOn(repo, "findMatchByBookingId").mockResolvedValueOnce(null);
    vi.spyOn(teamsService, "getActiveCaptainId")
      .mockResolvedValueOnce("cap-home")
      .mockResolvedValueOnce("cap-away");
    const createSpy = vi
      .spyOn(repo, "createScheduledMatch")
      .mockResolvedValueOnce(dummyMatch);

    const result = await matchesService.scheduleFromConfirmedBooking({
      bookingId: "booking-123",
      homeTeamId: "team-home",
      awayTeamId: "team-away",
      pitchOwnerId: "owner-1",
      startAt: new Date("2026-11-20T18:00:00.000Z"),
      endAt: new Date("2026-11-20T19:30:00.000Z"),
      format: "FIVE_A_SIDE",
    });

    expect(teamsService.getActiveCaptainId).toHaveBeenCalledWith("team-home", undefined);
    expect(teamsService.getActiveCaptainId).toHaveBeenCalledWith("team-away", undefined);
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        homeCaptainId: "cap-home",
        awayCaptainId: "cap-away",
        participants: [
          { teamId: "team-home", captainId: "cap-home", role: "HOME" },
          { teamId: "team-away", captainId: "cap-away", role: "AWAY" },
        ],
      }),
      undefined,
    );
    expect(result.id).toBe("match-123");
  });

  it("uses explicitly provided captain IDs without calling teamsService", async () => {
    vi.spyOn(repo, "findMatchByBookingId").mockResolvedValueOnce(null);
    const getCapSpy = vi.spyOn(teamsService, "getActiveCaptainId");
    const createSpy = vi
      .spyOn(repo, "createScheduledMatch")
      .mockResolvedValueOnce(dummyMatch);

    await matchesService.scheduleFromConfirmedBooking({
      bookingId: "booking-123",
      homeTeamId: "team-home",
      awayTeamId: "team-away",
      homeCaptainId: "cap-custom-1",
      awayCaptainId: "cap-custom-2",
      pitchOwnerId: "owner-1",
      startAt: new Date("2026-11-20T18:00:00.000Z"),
      endAt: new Date("2026-11-20T19:30:00.000Z"),
      format: "FIVE_A_SIDE",
    });

    expect(getCapSpy).not.toHaveBeenCalled();
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        homeCaptainId: "cap-custom-1",
        awayCaptainId: "cap-custom-2",
      }),
      undefined,
    );
  });

  it("getMatchByBookingId returns null when no match exists", async () => {
    vi.spyOn(repo, "findMatchByBookingId").mockResolvedValueOnce(null);

    const result = await matchesService.getMatchByBookingId("unknown-booking");
    expect(result).toBeNull();
  });

  it("getMatchByBookingId returns mapped match summary when match exists", async () => {
    vi.spyOn(repo, "findMatchByBookingId").mockResolvedValueOnce(dummyMatch);

    const result = await matchesService.getMatchByBookingId("booking-123");
    expect(result).not.toBeNull();
    expect(result?.id).toBe("match-123");
    expect(result?.participants).toHaveLength(2);
  });
});

describe("submitMatchLineup & replaceMatchLineup (M09-T02 unit)", () => {
  const matchId = "match-456";
  const homeTeamId = "team-home";
  const awayTeamId = "team-away";
  const homeCaptainId = "cap-home";
  const awayCaptainId = "cap-away";
  const outsiderId = "user-outsider";

  const matchStartTime = new Date("2026-11-20T18:00:00.000Z");
  const beforeStart = new Date("2026-11-20T17:00:00.000Z");
  const afterStart = new Date("2026-11-20T18:05:00.000Z");

  const matchFixture = {
    id: matchId,
    bookingId: "booking-456",
    homeTeamId,
    awayTeamId,
    homeCaptainId,
    awayCaptainId,
    pitchOwnerId: "owner-1",
    startAt: matchStartTime,
    endAt: new Date("2026-11-20T19:30:00.000Z"),
    format: "FIVE_A_SIDE" as const,
    status: "SCHEDULED" as const,
    createdAt: new Date("2026-10-10T12:00:00.000Z"),
    updatedAt: new Date("2026-10-10T12:00:00.000Z"),
    scoreRequestedAt: null,
    participants: [
      { id: "p-1", matchId, teamId: homeTeamId, captainId: homeCaptainId, role: "HOME" as const, createdAt: new Date() },
      { id: "p-2", matchId, teamId: awayTeamId, captainId: awayCaptainId, role: "AWAY" as const, createdAt: new Date() },
    ],
  };

  const valid5Slots = [
    { userId: "player-1", positionCode: "GK", sortOrder: 0 },
    { userId: "player-2", positionCode: "DEF", sortOrder: 1 },
    { userId: "player-3", positionCode: "MID_L", sortOrder: 2 },
    { userId: "player-4", positionCode: "MID_R", sortOrder: 3 },
    { userId: "player-5", positionCode: "FWD", sortOrder: 4 },
  ];

  const validPlayerCardMap = new Map([
    ["player-1", { userId: "player-1", displayName: "Ali GK", avatarUrl: "https://example.com/gk.jpg", primaryPosition: "GK" as const, role: "MEMBER" as const, teamRole: "MEMBER" as const, joinedAt: "2026-01-01T00:00:00.000Z", verifiedAppearances: 0, cardTheme: "FOOTCONNECT_BASE" as const }],
    ["player-2", { userId: "player-2", displayName: "Brahim DEF", avatarUrl: null, primaryPosition: "DEF" as const, role: "MEMBER" as const, teamRole: "MEMBER" as const, joinedAt: "2026-01-01T00:00:00.000Z", verifiedAppearances: 0, cardTheme: "FOOTCONNECT_BASE" as const }],
    ["player-3", { userId: "player-3", displayName: "Chafik MID", avatarUrl: null, primaryPosition: "MID" as const, role: "MEMBER" as const, teamRole: "MEMBER" as const, joinedAt: "2026-01-01T00:00:00.000Z", verifiedAppearances: 0, cardTheme: "FOOTCONNECT_BASE" as const }],
    ["player-4", { userId: "player-4", displayName: "Djamel MID", avatarUrl: null, primaryPosition: "MID" as const, role: "MEMBER" as const, teamRole: "MEMBER" as const, joinedAt: "2026-01-01T00:00:00.000Z", verifiedAppearances: 0, cardTheme: "FOOTCONNECT_BASE" as const }],
    ["player-5", { userId: "player-5", displayName: "Elias FWD", avatarUrl: "https://example.com/fwd.jpg", primaryPosition: "FWD" as const, role: "CAPTAIN" as const, teamRole: "CAPTAIN" as const, joinedAt: "2026-01-01T00:00:00.000Z", verifiedAppearances: 0, cardTheme: "FOOTCONNECT_BASE" as const }],
  ]);

  const mockCreatedSnapshot = (teamId: string, submittedById: string, version: number = 1) => ({
    id: `snapshot-${teamId}-v${version}`,
    matchId,
    teamId,
    formationCode: "1-2-1",
    source: "CAPTAIN" as const,
    submittedById,
    submittedAt: beforeStart,
    version,
    isCurrent: true,
    replacedAt: null,
    replacedById: null,
    replacementReason: null,
    players: valid5Slots.map((s) => ({
      id: `p-${s.userId}`,
      snapshotId: `snapshot-${teamId}-v${version}`,
      userId: s.userId,
      displayName: validPlayerCardMap.get(s.userId)?.displayName ?? "Player",
      avatarUrl: validPlayerCardMap.get(s.userId)?.avatarUrl ?? null,
      primaryPosition: validPlayerCardMap.get(s.userId)?.primaryPosition ?? null,
      positionCode: s.positionCode,
      sortOrder: s.sortOrder,
    })),
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(repo, "lockMatch").mockResolvedValue();
    vi.spyOn(repo, "findTournamentMatchId").mockResolvedValue(null);
  });

  // 1. Both Teams: Home and Away captains can submit before match start
  it("allows designated HOME captain to submit lineup before match start", async () => {
    vi.spyOn(repo, "findMatchById").mockResolvedValueOnce(matchFixture);
    vi.spyOn(repo, "findLatestLineupSnapshot").mockResolvedValue(null);
    vi.spyOn(teamsService, "validateMatchLineup").mockResolvedValueOnce(validPlayerCardMap);
    const createSpy = vi.spyOn(repo, "createLineupSnapshot").mockResolvedValueOnce(
      mockCreatedSnapshot(homeTeamId, homeCaptainId, 1),
    );

    const snapshot = await matchesService.submitMatchLineup(
      homeCaptainId,
      matchId,
      homeTeamId,
      { formationCode: "1-2-1", slots: valid5Slots },
      undefined,
      beforeStart,
    );

    expect(teamsService.validateMatchLineup).toHaveBeenCalledWith(
      homeTeamId,
      "FIVE_A_SIDE",
      { formationCode: "1-2-1", slots: valid5Slots },
    );
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        matchId,
        teamId: homeTeamId,
        formationCode: "1-2-1",
        submittedById: homeCaptainId,
        version: 1,
        isCurrent: true,
      }),
      expect.anything(),
    );
    expect(snapshot.version).toBe(1);
    expect(snapshot.isCurrent).toBe(true);
    expect(snapshot.players).toHaveLength(5);
    expect(snapshot.players[0]?.displayName).toBe("Ali GK");
    expect(snapshot.players[0]?.avatarUrl).toBe("https://example.com/gk.jpg");
    expect(snapshot.players[0]?.primaryPosition).toBe("GK");
  });

  it("allows designated AWAY captain to submit lineup before match start", async () => {
    vi.spyOn(repo, "findMatchById").mockResolvedValueOnce(matchFixture);
    vi.spyOn(repo, "findLatestLineupSnapshot").mockResolvedValue(null);
    vi.spyOn(teamsService, "validateMatchLineup").mockResolvedValueOnce(validPlayerCardMap);
    const createSpy = vi.spyOn(repo, "createLineupSnapshot").mockResolvedValueOnce(
      mockCreatedSnapshot(awayTeamId, awayCaptainId, 1),
    );

    const snapshot = await matchesService.submitMatchLineup(
      awayCaptainId,
      matchId,
      awayTeamId,
      { formationCode: "1-2-1", slots: valid5Slots },
      undefined,
      beforeStart,
    );

    expect(teamsService.validateMatchLineup).toHaveBeenCalledWith(
      awayTeamId,
      "FIVE_A_SIDE",
      { formationCode: "1-2-1", slots: valid5Slots },
    );
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        matchId,
        teamId: awayTeamId,
        formationCode: "1-2-1",
        submittedById: awayCaptainId,
        version: 1,
        isCurrent: true,
      }),
      expect.anything(),
    );
    expect(snapshot.teamId).toBe(awayTeamId);
    expect(snapshot.version).toBe(1);
  });

  // 2. Wrong Captain: Rejects non-captain or cross-captain submissions with 403
  it("rejects non-captain member submitting for home team with 403", async () => {
    vi.spyOn(repo, "findMatchById").mockResolvedValueOnce(matchFixture);

    await expect(
      matchesService.submitMatchLineup(
        "member-not-captain",
        matchId,
        homeTeamId,
        { formationCode: "1-2-1", slots: valid5Slots },
        undefined,
        beforeStart,
      ),
    ).rejects.toThrow(expect.objectContaining({ status: 403 }));
  });

  it("rejects away captain submitting for home team with 403", async () => {
    vi.spyOn(repo, "findMatchById").mockResolvedValueOnce(matchFixture);

    await expect(
      matchesService.submitMatchLineup(
        awayCaptainId,
        matchId,
        homeTeamId,
        { formationCode: "1-2-1", slots: valid5Slots },
        undefined,
        beforeStart,
      ),
    ).rejects.toThrow(expect.objectContaining({ status: 403 }));
  });

  it("rejects home captain submitting for away team with 403", async () => {
    vi.spyOn(repo, "findMatchById").mockResolvedValueOnce(matchFixture);

    await expect(
      matchesService.submitMatchLineup(
        homeCaptainId,
        matchId,
        awayTeamId,
        { formationCode: "1-2-1", slots: valid5Slots },
        undefined,
        beforeStart,
      ),
    ).rejects.toThrow(expect.objectContaining({ status: 403 }));
  });

  it("rejects outsider user with 403", async () => {
    vi.spyOn(repo, "findMatchById").mockResolvedValueOnce(matchFixture);

    await expect(
      matchesService.submitMatchLineup(
        outsiderId,
        matchId,
        homeTeamId,
        { formationCode: "1-2-1", slots: valid5Slots },
        undefined,
        beforeStart,
      ),
    ).rejects.toThrow(expect.objectContaining({ status: 403 }));
  });

  it("rejects submission for non-participant team with 400", async () => {
    vi.spyOn(repo, "findMatchById").mockResolvedValueOnce(matchFixture);

    await expect(
      matchesService.submitMatchLineup(
        homeCaptainId,
        matchId,
        "team-other",
        { formationCode: "1-2-1", slots: valid5Slots },
        undefined,
        beforeStart,
      ),
    ).rejects.toThrow(expect.objectContaining({ status: 400 }));
  });

  // 3. Wrong format / count
  it("rejects submission when teamsService rejects wrong player count or formation with 400", async () => {
    vi.spyOn(repo, "findMatchById").mockResolvedValueOnce(matchFixture);
    vi.spyOn(repo, "findLatestLineupSnapshot").mockResolvedValueOnce(null);
    vi.spyOn(teamsService, "validateMatchLineup").mockRejectedValueOnce(
      new HttpError(400, "Lineup for format FIVE_A_SIDE requires exactly 5 players, but received 4."),
    );

    const badSlots = valid5Slots.slice(0, 4);

    await expect(
      matchesService.submitMatchLineup(
        homeCaptainId,
        matchId,
        homeTeamId,
        { formationCode: "1-2-1", slots: badSlots },
        undefined,
        beforeStart,
      ),
    ).rejects.toThrow(expect.objectContaining({ status: 400 }));
  });

  // 4. Inactive player
  it("rejects submission when player is not an active team member with 400", async () => {
    vi.spyOn(repo, "findMatchById").mockResolvedValueOnce(matchFixture);
    vi.spyOn(repo, "findLatestLineupSnapshot").mockResolvedValueOnce(null);
    vi.spyOn(teamsService, "validateMatchLineup").mockRejectedValueOnce(
      new HttpError(400, "User 'inactive-user' is not an active member of this team."),
    );

    await expect(
      matchesService.submitMatchLineup(
        homeCaptainId,
        matchId,
        homeTeamId,
        { formationCode: "1-2-1", slots: valid5Slots },
        undefined,
        beforeStart,
      ),
    ).rejects.toThrow(expect.objectContaining({ status: 400 }));
  });

  // 5. Duplicate
  it("rejects submission when duplicate players or sort orders are detected in slots with 400", async () => {
    vi.spyOn(repo, "findMatchById").mockResolvedValueOnce(matchFixture);
    vi.spyOn(repo, "findLatestLineupSnapshot").mockResolvedValueOnce(null);
    vi.spyOn(teamsService, "validateMatchLineup").mockRejectedValueOnce(
      new HttpError(400, "Duplicate player in lineup: player-1"),
    );

    await expect(
      matchesService.submitMatchLineup(
        homeCaptainId,
        matchId,
        homeTeamId,
        { formationCode: "1-2-1", slots: valid5Slots },
        undefined,
        beforeStart,
      ),
    ).rejects.toThrow(expect.objectContaining({ status: 400 }));
  });

  it("rejects duplicate initial submission without replacement flag with 409", async () => {
    vi.spyOn(repo, "findMatchById").mockResolvedValueOnce(matchFixture);
    vi.spyOn(repo, "findLatestLineupSnapshot").mockResolvedValueOnce(
      mockCreatedSnapshot(homeTeamId, homeCaptainId, 1),
    );

    await expect(
      matchesService.submitMatchLineup(
        homeCaptainId,
        matchId,
        homeTeamId,
        { formationCode: "1-2-1", slots: valid5Slots },
        undefined,
        beforeStart,
      ),
    ).rejects.toThrow(expect.objectContaining({ status: 409 }));
  });

  // 6. Replacement
  it("allows replacement before deadline retaining previous snapshot version and incrementing version to 2", async () => {
    const existingV1 = mockCreatedSnapshot(homeTeamId, homeCaptainId, 1);
    vi.spyOn(repo, "findMatchById").mockResolvedValueOnce(matchFixture);
    vi.spyOn(repo, "findLatestLineupSnapshot").mockResolvedValue(existingV1);
    vi.spyOn(teamsService, "validateMatchLineup").mockResolvedValueOnce(validPlayerCardMap);

    const supersedeSpy = vi.spyOn(repo, "supersedeLineupSnapshot").mockResolvedValueOnce(undefined);
    const createSpy = vi.spyOn(repo, "createLineupSnapshot").mockResolvedValueOnce(
      mockCreatedSnapshot(homeTeamId, homeCaptainId, 2),
    );

    const replaced = await matchesService.replaceMatchLineup(
      homeCaptainId,
      matchId,
      homeTeamId,
      {
        formationCode: "1-2-1",
        slots: valid5Slots,
        reason: "Tactical adjustment by captain",
      },
      undefined,
      beforeStart,
    );

    expect(supersedeSpy).toHaveBeenCalledWith(
      existingV1.id,
      {
        replacedById: homeCaptainId,
        replacementReason: "Tactical adjustment by captain",
      },
      expect.anything(),
    );
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        matchId,
        teamId: homeTeamId,
        version: 2,
        isCurrent: true,
      }),
      expect.anything(),
    );
    expect(replaced.version).toBe(2);
  });

  it("rejects replacement when no existing lineup snapshot exists with 404", async () => {
    vi.spyOn(repo, "findMatchById").mockResolvedValueOnce(matchFixture);
    vi.spyOn(repo, "findLatestLineupSnapshot").mockResolvedValueOnce(null);

    await expect(
      matchesService.replaceMatchLineup(
        homeCaptainId,
        matchId,
        homeTeamId,
        { formationCode: "1-2-1", slots: valid5Slots },
        undefined,
        beforeStart,
      ),
    ).rejects.toThrow(expect.objectContaining({ status: 404 }));
  });

  // 7. Deadline: after start returns 409
  it("rejects initial submission after match start with 409", async () => {
    vi.spyOn(repo, "findMatchById").mockResolvedValueOnce(matchFixture);

    await expect(
      matchesService.submitMatchLineup(
        homeCaptainId,
        matchId,
        homeTeamId,
        { formationCode: "1-2-1", slots: valid5Slots },
        undefined,
        afterStart,
      ),
    ).rejects.toThrow(expect.objectContaining({ status: 409 }));
  });

  it("rejects replacement after match start with 409", async () => {
    vi.spyOn(repo, "findMatchById").mockResolvedValueOnce(matchFixture);

    await expect(
      matchesService.replaceMatchLineup(
        homeCaptainId,
        matchId,
        homeTeamId,
        { formationCode: "1-2-1", slots: valid5Slots },
        undefined,
        afterStart,
      ),
    ).rejects.toThrow(expect.objectContaining({ status: 409 }));
  });
});

describe("getMatchLineupsView (M09-T03 unit)", () => {
  const matchId = "match-456";
  const homeTeamId = "team-home";
  const awayTeamId = "team-away";
  const homeCaptainId = "cap-home";
  const awayCaptainId = "cap-away";
  const pitchOwnerId = "owner-1";
  const adminId = "admin-1";
  const outsiderId = "user-outsider";

  const matchFixture = {
    id: matchId,
    bookingId: "booking-456",
    homeTeamId,
    awayTeamId,
    homeCaptainId,
    awayCaptainId,
    pitchOwnerId,
    startAt: new Date("2026-11-20T18:00:00.000Z"),
    endAt: new Date("2026-11-20T19:30:00.000Z"),
    format: "FIVE_A_SIDE" as const,
    status: "SCHEDULED" as const,
    createdAt: new Date("2026-10-10T12:00:00.000Z"),
    updatedAt: new Date("2026-10-10T12:00:00.000Z"),
    scoreRequestedAt: null,
    participants: [
      { id: "p-1", matchId, teamId: homeTeamId, captainId: homeCaptainId, role: "HOME" as const, createdAt: new Date() },
      { id: "p-2", matchId, teamId: awayTeamId, captainId: awayCaptainId, role: "AWAY" as const, createdAt: new Date() },
    ],
    pitchOwner: { id: pitchOwnerId, displayName: "Arena Owner" },
    homeTeam: { id: homeTeamId, name: "Home Team", elo: 1200, logoUrl: null },
    awayTeam: { id: awayTeamId, name: "Away Team", elo: 1200, logoUrl: null },
    pitch: { id: "pitch-1", name: "Baraki Pitch", city: "Algiers", surface: "TURF" },
    booking: { priceAmountMinor: 450000, currency: "DZD", paymentStatus: "UNPAID" },
  };

  const snapshotHomeV1 = {
    id: "snap-h-1",
    matchId,
    teamId: homeTeamId,
    formationCode: "1-2-1",
    submittedById: homeCaptainId,
    submittedAt: new Date("2026-10-10T12:00:00.000Z"),
    version: 1,
    isCurrent: false,
    replacedAt: new Date("2026-10-10T13:00:00.000Z"),
    replacedById: homeCaptainId,
    replacementReason: "Tactical change",
    players: [],
  };

  const snapshotHomeV2 = {
    id: "snap-h-2",
    matchId,
    teamId: homeTeamId,
    formationCode: "1-2-1",
    submittedById: homeCaptainId,
    submittedAt: new Date("2026-10-10T13:00:00.000Z"),
    version: 2,
    isCurrent: true,
    replacedAt: null,
    replacedById: null,
    replacementReason: null,
    players: [],
  };

  const snapshotAwayV1 = {
    id: "snap-a-1",
    matchId,
    teamId: awayTeamId,
    formationCode: "1-2-1",
    submittedById: awayCaptainId,
    submittedAt: new Date("2026-10-10T12:30:00.000Z"),
    version: 1,
    isCurrent: true,
    replacedAt: null,
    replacedById: null,
    replacementReason: null,
    players: [],
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("throws 404 when match is not found", async () => {
    vi.spyOn(repo, "findMatchDetailById").mockResolvedValueOnce(null);
    await expect(
      matchesService.getMatchLineupsView(homeCaptainId, [], matchId),
    ).rejects.toThrow(expect.objectContaining({ status: 404 }));
  });

  it("throws 403 when user is not authorized to view the match", async () => {
    vi.spyOn(repo, "findMatchDetailById").mockResolvedValueOnce(matchFixture as any);
    vi.spyOn(prisma.teamMembership, "findMany").mockResolvedValueOnce([]);
    vi.spyOn(ratingsService, "getRatedTeamId").mockResolvedValueOnce(null);

    await expect(
      matchesService.getMatchLineupsView(outsiderId, [], matchId),
    ).rejects.toThrow(expect.objectContaining({ status: 403 }));
  });

  it("returns latest snapshot and version history only to owning team captain, while other team history is hidden", async () => {
    vi.spyOn(repo, "findMatchDetailById").mockResolvedValueOnce(matchFixture as any);
    vi.spyOn(repo, "findLatestLineupSnapshot")
      .mockResolvedValueOnce(snapshotHomeV2 as any)
      .mockResolvedValueOnce(snapshotAwayV1 as any);
    vi.spyOn(repo, "findLineupSnapshotsByMatchAndTeam")
      .mockResolvedValueOnce([snapshotHomeV2, snapshotHomeV1] as any);

    const result = await matchesService.getMatchLineupsView(homeCaptainId, [], matchId);

    expect(result.homeTeam.current?.version).toBe(2);
    expect(result.homeTeam.history).toHaveLength(2);
    expect(result.awayTeam.current?.version).toBe(1);
    expect(result.awayTeam.history).toBeUndefined();
  });

  it("returns version history for both teams to admin", async () => {
    vi.spyOn(repo, "findMatchDetailById").mockResolvedValueOnce(matchFixture as any);
    vi.spyOn(repo, "findLatestLineupSnapshot")
      .mockResolvedValueOnce(snapshotHomeV2 as any)
      .mockResolvedValueOnce(snapshotAwayV1 as any);
    vi.spyOn(repo, "findLineupSnapshotsByMatchAndTeam")
      .mockResolvedValueOnce([snapshotHomeV2, snapshotHomeV1] as any)
      .mockResolvedValueOnce([snapshotAwayV1] as any);

    const result = await matchesService.getMatchLineupsView(adminId, ["ADMIN"], matchId);

    expect(result.homeTeam.history).toHaveLength(2);
    expect(result.awayTeam.history).toHaveLength(1);
  });
});

describe("findMatchesForViewer single query list projection (M09-T05 unit)", () => {
  it("spies on repo.findMatchesForViewer and asserts exactly one call for a multi-row list response", async () => {
    const mockMatchesWithDetail = [
      {
        id: "match-row-1",
        bookingId: "b-1",
        homeTeamId: "team-1",
        awayTeamId: "team-2",
        homeCaptainId: "cap-1",
        awayCaptainId: "cap-2",
        pitchOwnerId: "owner-1",
        startAt: new Date("2026-11-20T18:00:00.000Z"),
        endAt: new Date("2026-11-20T19:30:00.000Z"),
        format: "FIVE_A_SIDE" as const,
        status: "SCHEDULED" as const,
        createdAt: new Date(),
        updatedAt: new Date(),
        scoreRequestedAt: null,
        homeTeam: { id: "team-1", name: "Team 1", logoUrl: null, rating: { rating: 1200 } },
        awayTeam: { id: "team-2", name: "Team 2", logoUrl: null, rating: { rating: 1150 } },
        homeCaptain: { id: "cap-1", displayName: "Captain One" },
        awayCaptain: { id: "cap-2", displayName: "Captain Two" },
        pitchOwner: { id: "owner-1", displayName: "Owner" },
        booking: {
          priceAmountMinor: 400000,
          currency: "DZD",
          paymentStatus: "UNPAID",
          pitchId: "pitch-1",
          pitch: {
            id: "pitch-1",
            name: "Pitch 1",
            address: "Address 1",
            city: "Algiers",
            surface: "TURF",
            size: "FIVE_A_SIDE",
          },
        },
        participants: [
          { id: "part-1", matchId: "match-row-1", teamId: "team-1", captainId: "cap-1", role: "HOME" as const, createdAt: new Date() },
          { id: "part-2", matchId: "match-row-1", teamId: "team-2", captainId: "cap-2", role: "AWAY" as const, createdAt: new Date() },
        ],
      },
      {
        id: "match-row-2",
        bookingId: "b-2",
        homeTeamId: "team-1",
        awayTeamId: "team-3",
        homeCaptainId: "cap-1",
        awayCaptainId: "cap-3",
        pitchOwnerId: "owner-1",
        startAt: new Date("2026-11-22T18:00:00.000Z"),
        endAt: new Date("2026-11-22T19:30:00.000Z"),
        format: "FIVE_A_SIDE" as const,
        status: "SCHEDULED" as const,
        createdAt: new Date(),
        updatedAt: new Date(),
        scoreRequestedAt: null,
        homeTeam: { id: "team-1", name: "Team 1", logoUrl: null, rating: { rating: 1200 } },
        awayTeam: { id: "team-3", name: "Team 3", logoUrl: null, rating: { rating: 1300 } },
        homeCaptain: { id: "cap-1", displayName: "Captain One" },
        awayCaptain: { id: "cap-3", displayName: "Captain Three" },
        pitchOwner: { id: "owner-1", displayName: "Owner" },
        booking: {
          priceAmountMinor: 450000,
          currency: "DZD",
          paymentStatus: "CONFIRMED",
          pitchId: "pitch-1",
          pitch: {
            id: "pitch-1",
            name: "Pitch 1",
            address: "Address 1",
            city: "Algiers",
            surface: "TURF",
            size: "FIVE_A_SIDE",
          },
        },
        participants: [
          { id: "part-3", matchId: "match-row-2", teamId: "team-1", captainId: "cap-1", role: "HOME" as const, createdAt: new Date() },
          { id: "part-4", matchId: "match-row-2", teamId: "team-3", captainId: "cap-3", role: "AWAY" as const, createdAt: new Date() },
        ],
      },
    ];

    vi.spyOn(prisma.teamMembership, "findMany").mockResolvedValueOnce([
      { teamId: "team-1", userId: "cap-1", role: "CAPTAIN", status: "ACTIVE" } as any,
    ]);
    const findMatchesSpy = vi
      .spyOn(repo, "findMatchesForViewer")
      .mockResolvedValueOnce(mockMatchesWithDetail as any);
    vi.spyOn(repo, "countMatchesForViewer").mockResolvedValueOnce(
      mockMatchesWithDetail.length,
    );

    const playersSpy = vi.spyOn(teamsService, "getTeamPlayers").mockResolvedValueOnce(new Map());

    const result = await matchesService.getMyMatches("cap-1", { state: "upcoming", page: 1, pageSize: 10 });

    expect(findMatchesSpy).toHaveBeenCalledTimes(1);
    expect(playersSpy).toHaveBeenCalledTimes(1);
    expect(result.items).toHaveLength(2);
    expect(result.items[0]?.id).toBe("match-row-1");
    expect(result.items[0]?.pitch.name).toBe("Pitch 1");
    expect(result.items[0]?.homeTeam.name).toBe("Team 1");
    expect(result.items[0]?.priceAmountMinor).toBe(400000);
    expect(result.items[1]?.id).toBe("match-row-2");
    expect(result.items[1]?.awayTeam.name).toBe("Team 3");
    expect(result.items[1]?.priceAmountMinor).toBe(450000);
  });
});

describe("hasFutureConfirmedMatch (M09-T05 unit)", () => {
  it("returns true when repo.hasFutureConfirmedMatch returns true", async () => {
    vi.spyOn(repo, "hasFutureConfirmedMatch").mockResolvedValueOnce(true);
    const res = await matchesService.hasFutureConfirmedMatch("team-1");
    expect(res).toBe(true);
  });

  it("returns false when repo.hasFutureConfirmedMatch returns false", async () => {
    vi.spyOn(repo, "hasFutureConfirmedMatch").mockResolvedValueOnce(false);
    const res = await matchesService.hasFutureConfirmedMatch("team-1");
    expect(res).toBe(false);
  });
});

describe("toMatchDetail score actions", () => {
  const homeCaptainId = "00000000-0000-4000-8000-000000000001";
  const awayCaptainId = "00000000-0000-4000-8000-000000000002";
  const ownerId = "00000000-0000-4000-8000-000000000003";

  function detailAt(
    now: string,
    overrides: Partial<{
      status: string;
      consensusWindow: { status: string; closesAt: Date } | null;
    }> = {},
  ) {
    const team = (id: string, name: string) => ({
      id,
      name,
      logoUrl: null,
      rating: { rating: 1000 },
    });
    const match = {
      id: "00000000-0000-4000-8000-000000000010",
      bookingId: "00000000-0000-4000-8000-000000000011",
      homeTeamId: "00000000-0000-4000-8000-000000000020",
      awayTeamId: "00000000-0000-4000-8000-000000000021",
      homeCaptainId,
      awayCaptainId,
      pitchOwnerId: ownerId,
      startAt: new Date("2026-12-12T18:00:00Z"),
      endAt: new Date("2026-12-12T19:00:00Z"),
      format: "FIVE_A_SIDE",
      status: "SCHEDULED",
      createdAt: new Date("2026-12-01T10:00:00Z"),
      updatedAt: new Date("2026-12-01T10:00:00Z"),
      homeTeam: team("00000000-0000-4000-8000-000000000020", "Atlas Hydra FC"),
      awayTeam: team("00000000-0000-4000-8000-000000000021", "Casbah United"),
      homeCaptain: { id: homeCaptainId, displayName: "Yacine" },
      awayCaptain: { id: awayCaptainId, displayName: "Mehdi" },
      pitchOwner: { id: ownerId, displayName: "Owner" },
      booking: {
        tournamentMatchId: null,
        format: "FIVE_A_SIDE",
        priceAmountMinor: 400000,
        currency: "DZD",
        paymentStatus: "UNPAID",
        pitchId: "00000000-0000-4000-8000-000000000030",
        pitch: {
          id: "00000000-0000-4000-8000-000000000030",
          name: "Hydra Arena",
          address: "12 Rue Djamel Cherif, Hydra",
          city: "Algiers",
          surface: "ARTIFICIAL_TURF",
          lat: 36.74,
          lng: 3.03,
        },
      },
      participants: [],
      consensusWindow: null,
      ...overrides,
    } as unknown as repo.MatchWithDetail;
    return matchesService.toMatchDetail(match, homeCaptainId, ["PLAYER"], "HOME_CAPTAIN", new Date(now));
  }

  it("opens the score at the scheduled end, not at kick-off", () => {
    expect(detailAt("2026-12-12T18:30:00Z").viewerActions.canSubmitResult).toBe(false);
    expect(detailAt("2026-12-12T19:00:00Z").viewerActions.canSubmitResult).toBe(true);
  });

  it("sends the score deadline", () => {
    expect(detailAt("2026-12-12T19:00:00Z").viewerActions.resultDeadline).toBe(
      "2026-12-14T19:00:00.000Z",
    );
  });

  it("closes the score with the consensus window", () => {
    const closed = detailAt("2026-12-13T19:00:00Z", {
      status: "CONSENSUS_PENDING",
      consensusWindow: { status: "OPEN", closesAt: new Date("2026-12-13T18:00:00Z") },
    });
    expect(closed.viewerActions.canSubmitResult).toBe(false);
  });

  it("sends no score deadline once the match is verified", () => {
    expect(
      detailAt("2026-12-13T19:00:00Z", { status: "VERIFIED" }).viewerActions.resultDeadline,
    ).toBeNull();
  });
});
