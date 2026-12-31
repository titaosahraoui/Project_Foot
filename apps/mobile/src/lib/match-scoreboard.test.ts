import { describe, expect, it } from "vitest";
import type { MatchDetail, MatchResultViewerState } from "@footconnect/shared";
import type { MatchPageView } from "./match-page";
import { matchDock, matchHero, scoreReadBack } from "./match-scoreboard";

const teams = { home: "Atlas Hydra FC", away: "Casbah United" };

describe("scoreReadBack", () => {
  it("names the home winner with the winner's goals first", () => {
    expect(scoreReadBack({ ...teams, homeScore: 3, awayScore: 1 })).toBe("Atlas Hydra FC win 3–1");
  });

  it("names the away winner with the winner's goals first", () => {
    expect(scoreReadBack({ ...teams, homeScore: 0, awayScore: 2 })).toBe("Casbah United win 2–0");
  });

  it("reads a draw with both Teams", () => {
    expect(scoreReadBack({ ...teams, homeScore: 2, awayScore: 2 })).toBe(
      "Atlas Hydra FC and Casbah United draw 2–2",
    );
  });
});

const view = (state: MatchPageView["state"], primary?: MatchPageView["primary"]): MatchPageView => ({
  state,
  status: { kind: "confirmed", label: "Confirmed" },
  line: "",
  ...(primary ? { primary } : {}),
});

describe("matchDock", () => {
  it("docks Set lineup in lime before kick-off when the Captain can set it", () => {
    expect(matchDock(view("upcoming", { label: "Set lineup", action: "lineup" }), { canOpenChallenge: false })).toEqual({
      lime: "lineup",
      outline: null,
    });
  });

  it("docks Directions before kick-off when there is nothing to do", () => {
    expect(matchDock(view("upcoming"), { canOpenChallenge: false })).toEqual({ lime: null, outline: "directions" });
  });

  it("docks nothing while the match is played", () => {
    expect(matchDock(view("playing"), { canOpenChallenge: false })).toEqual({ lime: null, outline: null });
  });

  it("docks Submit the score in lime while the score is due", () => {
    expect(
      matchDock(view("score-due", { label: "Submit the score", action: "score" }), { canOpenChallenge: false }),
    ).toEqual({ lime: "score", outline: null });
  });

  it("docks Dispute as an outline button, never lime", () => {
    expect(matchDock(view("majority", { label: "Dispute", action: "dispute" }), { canOpenChallenge: false })).toEqual({
      lime: null,
      outline: "dispute",
    });
  });

  it("docks nothing when the others agreed but the viewer can no longer dispute", () => {
    expect(matchDock(view("majority"), { canOpenChallenge: false })).toEqual({ lime: null, outline: null });
  });

  it("docks Open the challenge on a cancelled match once its challenge is known", () => {
    const cancelled = view("cancelled", { label: "Open the challenge", action: "challenge" });
    expect(matchDock(cancelled, { canOpenChallenge: true })).toEqual({ lime: null, outline: "challenge" });
    expect(matchDock(cancelled, { canOpenChallenge: false })).toEqual({ lime: null, outline: null });
  });

  it.each(["waiting", "verified", "disputed", "no-show"] as const)("docks nothing when %s", (state) => {
    expect(matchDock(view(state), { canOpenChallenge: true })).toEqual({ lime: null, outline: null });
  });
});

/** Atlas Hydra FC (home) v Casbah United, 18:00–19:00 UTC on 12 December, booked on 1 December. */
function match(overrides: Partial<MatchDetail> = {}, actions: Partial<MatchDetail["viewerActions"]> = {}): MatchDetail {
  return {
    id: "m1",
    status: "SCHEDULED",
    startAt: "2026-12-12T18:00:00.000Z",
    endAt: "2026-12-12T19:00:00.000Z",
    createdAt: "2026-12-01T10:00:00.000Z",
    homeTeamId: "a1",
    awayTeamId: "a2",
    homeTeam: { id: "a1", name: "Atlas Hydra FC", logoUrl: null, elo: 1011 },
    awayTeam: { id: "a2", name: "Casbah United", logoUrl: null, elo: 1004 },
    ...overrides,
    viewerActions: { role: "HOME_CAPTAIN", canSubmitLineup: false, lineupDeadline: null, ...actions },
  } as MatchDetail;
}

function verified(home: number, away: number): MatchResultViewerState {
  return { result: { homeScore: home, awayScore: away, verifiedAt: "2026-12-13T10:00:00.000Z" } } as MatchResultViewerState;
}

const at = (iso: string) => new Date(iso);

describe("matchHero", () => {
  it("tags the viewer's crest You and the other Home or Away", () => {
    const hero = matchHero({ match: match(), view: view("upcoming"), result: null, viewerSide: "away", viewerIsCaptain: false, now: at("2026-12-11T16:00:00Z") });
    expect(hero.tags).toEqual({ home: "Home", away: "You" });
  });

  it("tags Home and Away for a viewer on neither side", () => {
    const hero = matchHero({ match: match(), view: view("upcoming"), result: null, viewerSide: null, viewerIsCaptain: false, now: at("2026-12-11T16:00:00Z") });
    expect(hero.tags).toEqual({ home: "Home", away: "Away" });
  });

  it("shows the kick-off clock with the time to go before kick-off", () => {
    const hero = matchHero({ match: match(), view: view("upcoming"), result: null, viewerSide: "home", viewerIsCaptain: true, now: at("2026-12-11T16:00:00Z") });
    expect(hero.centre).toMatchObject({ kind: "clock", clock: "19:00", day: "Tomorrow", until: "in 1d 2h", untilSpoken: "in 1 day 2 hours" });
  });

  it("counts the last hours in hours and minutes, then minutes", () => {
    const soon = matchHero({ match: match(), view: view("upcoming"), result: null, viewerSide: "home", viewerIsCaptain: true, now: at("2026-12-12T14:50:00Z") });
    expect(soon.centre).toMatchObject({ until: "in 3h 10m", untilSpoken: "in 3 hours 10 minutes" });
    const minutes = matchHero({ match: match(), view: view("upcoming"), result: null, viewerSide: "home", viewerIsCaptain: true, now: at("2026-12-12T17:35:00Z") });
    expect(minutes.centre).toMatchObject({ until: "in 25m", untilSpoken: "in 25 minutes" });
  });

  it("shows LIVE while the match is played", () => {
    const hero = matchHero({ match: match(), view: view("playing"), result: null, viewerSide: "home", viewerIsCaptain: true, now: at("2026-12-12T18:30:00Z") });
    expect(hero.centre).toEqual({ kind: "live" });
  });

  it.each(["score-due", "waiting", "majority", "disputed"] as const)("shows dashes while the score is %s", (state) => {
    const hero = matchHero({ match: match(), view: view(state), result: null, viewerSide: "home", viewerIsCaptain: true, now: at("2026-12-12T20:00:00Z") });
    expect(hero.centre).toEqual({ kind: "dashes" });
  });

  it("shows the agreed score with Full time once verified", () => {
    const hero = matchHero({ match: match({ status: "VERIFIED" }), view: view("verified"), result: verified(3, 1), viewerSide: "home", viewerIsCaptain: true, now: at("2026-12-14T10:00:00Z") });
    expect(hero.centre).toEqual({ kind: "score", home: 3, away: 1, shootout: null });
  });

  it("shows dashes on a verified match whose result hasn't loaded", () => {
    const hero = matchHero({ match: match({ status: "VERIFIED" }), view: view("verified"), result: null, viewerSide: "home", viewerIsCaptain: true, now: at("2026-12-14T10:00:00Z") });
    expect(hero.centre).toEqual({ kind: "dashes" });
  });

  it("shows the kick-off clock without a countdown on a cancelled match", () => {
    const hero = matchHero({ match: match({ status: "CANCELLED" }), view: view("cancelled"), result: null, viewerSide: "home", viewerIsCaptain: true, now: at("2026-12-11T16:00:00Z") });
    expect(hero.centre).toMatchObject({ kind: "clock", clock: "19:00", until: null });
  });

  it("drains Lineup locks in from the Booking to the lineup deadline, telling the Captain what it counts", () => {
    const hero = matchHero({
      match: match({}, { lineupDeadline: "2026-12-12T17:00:00.000Z" }),
      view: view("upcoming"),
      result: null,
      viewerSide: "home",
      viewerIsCaptain: true,
      now: at("2026-12-12T11:50:00Z"),
    });
    expect(hero.countdown).toMatchObject({
      remainingMs: 310 * 60_000,
      totalMs: Date.parse("2026-12-12T17:00:00Z") - Date.parse("2026-12-01T10:00:00Z"),
      label: "Lineup locks in 5 h 10 min",
      line: "Your Lineup is what counts your Players' Appearances.",
    });
  });

  it("gives a Player the countdown without the Captain's line", () => {
    const hero = matchHero({
      match: match({}, { role: "HOME_PLAYER", lineupDeadline: "2026-12-12T17:00:00.000Z" }),
      view: view("upcoming"),
      result: null,
      viewerSide: "home",
      viewerIsCaptain: false,
      now: at("2026-12-12T11:50:00Z"),
    });
    expect(hero.countdown).toMatchObject({ label: "Lineup locks in 5 h 10 min", line: null });
  });

  it("drops Lineup locks in once the deadline has passed, and without a deadline", () => {
    const passed = matchHero({ match: match({}, { lineupDeadline: "2026-12-12T17:00:00.000Z" }), view: view("upcoming"), result: null, viewerSide: "home", viewerIsCaptain: true, now: at("2026-12-12T17:10:00Z") });
    expect(passed.countdown).toBeNull();
    const none = matchHero({ match: match(), view: view("upcoming"), result: null, viewerSide: "home", viewerIsCaptain: true, now: at("2026-12-12T11:50:00Z") });
    expect(none.countdown).toBeNull();
  });

  describe("in a tournament", () => {
    const tournament = { id: "t1", name: "Hydra Cup", stage: "SEMI_FINAL", group: null } as const;
    const entered = {
      consensusWindow: { status: "OPEN", proposedHomeScore: 2, proposedAwayScore: 2, opensAt: "2026-12-12T20:00:00Z", closesAt: "2026-12-13T20:00:00Z" },
      shootout: { homeScore: 3, awayScore: 4 },
    } as MatchResultViewerState;
    const hero = (state: MatchPageView, result: MatchResultViewerState | null, m = match({ tournament })) =>
      matchHero({ match: m, view: state, result, viewerSide: "home", viewerIsCaptain: true, now: at("2026-12-13T10:00:00Z") });

    it.each(["majority", "waiting", "disputed"] as const)("shows the Pitch Owner's score before it's verified, while %s", (state) => {
      expect(hero(view(state), entered).centre).toEqual({ kind: "score", home: 2, away: 2, shootout: { homeScore: 3, awayScore: 4 } });
      expect(hero(view(state), { ...entered, shootout: null }).centre).toMatchObject({ shootout: null });
    });

    it("shows dashes until the Pitch Owner enters it", () => {
      expect(hero(view("waiting"), {} as MatchResultViewerState).centre).toEqual({ kind: "dashes" });
    });

    it("drains the time left to dispute it, for whoever can", () => {
      const canDispute = view("majority", { label: "Dispute", action: "dispute" });
      expect(hero(canDispute, entered).countdown).toEqual({
        remainingMs: 10 * 3_600_000,
        totalMs: 24 * 3_600_000,
        label: "Dispute within 10 h 0 min",
        line: null,
      });
      expect(hero(view("waiting"), entered).countdown).toBeNull();
    });

    it("keeps an ordinary match's agreed score hidden behind dashes", () => {
      expect(hero(view("majority", { label: "Dispute", action: "dispute" }), entered, match())).toMatchObject({ centre: { kind: "dashes" }, countdown: null });
    });
  });

  it("gives a verified win with the Team's Elo from before to after and the change with its sign", () => {
    const hero = matchHero({
      match: match({
        status: "VERIFIED",
        homeTeam: { id: "a1", name: "Atlas Hydra FC", logoUrl: null, elo: 1023, ratingBefore: 1011, ratingAfter: 1023, ratingChange: 12 },
        awayTeam: { id: "a2", name: "Casbah United", logoUrl: null, elo: 992, ratingBefore: 1004, ratingAfter: 992, ratingChange: -12 },
      }),
      view: view("verified"),
      result: verified(3, 1),
      viewerSide: "home",
      viewerIsCaptain: true,
      now: at("2026-12-14T10:00:00Z"),
    });
    expect(hero.result).toEqual({ outcome: "WIN", elo: { before: 1011, after: 1023, change: "+12 Elo" }, player: null });
  });

  it("gives the away side's loss with a minus sign", () => {
    const hero = matchHero({
      match: match({
        status: "VERIFIED",
        awayTeam: { id: "a2", name: "Casbah United", logoUrl: null, elo: 992, ratingBefore: 1004, ratingAfter: 992, ratingChange: -12 },
      }),
      view: view("verified"),
      result: verified(3, 1),
      viewerSide: "away",
      viewerIsCaptain: true,
      now: at("2026-12-14T10:00:00Z"),
    });
    expect(hero.result).toEqual({ outcome: "LOSS", elo: { before: 1004, after: 992, change: "−12 Elo" }, player: null });
  });

  it("gives a draw without Elo when the match carries no rating change", () => {
    const hero = matchHero({ match: match({ status: "VERIFIED" }), view: view("verified"), result: verified(2, 2), viewerSide: "home", viewerIsCaptain: false, now: at("2026-12-14T10:00:00Z") });
    expect(hero.result).toEqual({ outcome: "DRAW", elo: null, player: null });
  });

  it("adds what the match did to the viewer's own Elo", () => {
    const hero = (viewerPlayerRating: MatchDetail["viewerPlayerRating"]) =>
      matchHero({
        match: match({ status: "VERIFIED", viewerPlayerRating }),
        view: view("verified"),
        result: verified(3, 1),
        viewerSide: "home",
        viewerIsCaptain: false,
        now: at("2026-12-14T10:00:00Z"),
      });
    expect(hero({ matchNumber: 9, change: 14, after: 1040 }).result?.player).toBe("You +14");
    expect(hero({ matchNumber: 2, change: null, after: null }).result?.player).toBe("Placement 2 of 4");
    expect(hero(null).result?.player).toBeNull();
  });

  it("gives no result card before verification or to a viewer on neither side", () => {
    expect(matchHero({ match: match(), view: view("waiting"), result: null, viewerSide: "home", viewerIsCaptain: true, now: at("2026-12-12T20:00:00Z") }).result).toBeNull();
    expect(matchHero({ match: match({ status: "VERIFIED" }), view: view("verified"), result: verified(3, 1), viewerSide: null, viewerIsCaptain: false, now: at("2026-12-14T10:00:00Z") }).result).toBeNull();
  });
});
