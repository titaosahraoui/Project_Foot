import { describe, expect, it } from "vitest";
import type { HostedTournament, Tournament, TournamentEntry, TournamentMatch, TournamentProposal, ViewerActionQueueItem, ViewerActionQueueResponse } from "@footconnect/shared";
import { actionCopy, drawCopy, dueLabel, summarizeNeedsAction as summarize, type OwnerActionItem, type TournamentToAnswer } from "./needsAction";

const item = (id: string, type: ViewerActionQueueItem["type"]): ViewerActionQueueItem => ({
  id,
  bookingId: "00000000-0000-4000-8000-000000000001",
  type,
  title: id,
  canAct: true,
  createdAt: "2026-08-23T12:00:00.000Z",
});
const queue = (items: ViewerActionQueueItem[]): ViewerActionQueueResponse => ({
  items,
  ownerReportsPending: [],
  captainReviewsPending: [],
});

const NOW = new Date("2026-12-10T17:40:00Z");
const summarizeNeedsAction = (q: ViewerActionQueueResponse | undefined, tournaments: TournamentToAnswer[] = [], now = NOW) =>
  summarize({ queue: q, tournaments, proposals: [] }, now);

describe("summarizeNeedsAction", () => {
  it("keeps only the owner's three action types, in queue order", () => {
    const summary = summarizeNeedsAction(
      queue([
        item("a", "OWNER_REPORT"),
        item("b", "CAPTAIN_REVIEW"),
        item("c", "OWNER_CONFIRMATION"),
        item("d", "ADMIN_DISPUTE"),
        item("e", "OWNER_SCORE"),
      ]),
    );
    expect(summary.items.map((i) => i.id)).toEqual(["a", "c", "e"]);
    expect(summary.total).toBe(3);
  });
  it("counts each type for the header", () => {
    const summary = summarizeNeedsAction(
      queue([item("a", "OWNER_CONFIRMATION"), item("b", "OWNER_CONFIRMATION"), item("c", "OWNER_SCORE")]),
    );
    expect(summary.counts).toEqual({ confirmations: 2, reports: 0, scores: 1 });
  });
  it("lists every item, however many", () => {
    const many = Array.from({ length: 8 }, (_, n) => item(`i${n}`, "OWNER_REPORT"));
    const summary = summarizeNeedsAction(queue(many));
    expect(summary.items).toHaveLength(8);
    expect(summary.total).toBe(8);
  });
  it("is empty without a queue", () => {
    expect(summarizeNeedsAction(undefined)).toEqual({ items: [], total: 0, counts: { confirmations: 0, reports: 0, scores: 0 } });
  });
});

describe("needs-your-action copy", () => {
  const now = new Date("2026-12-10T17:40:00Z"); // 18:40

  it("says when an action is due, in the owner's words", () => {
    expect(dueLabel("2026-12-10T17:41:00Z", now)).toEqual({ text: "Due in 1 minute", urgent: true });
    expect(dueLabel("2026-12-10T18:00:00Z", now)).toEqual({ text: "Due in 20 minutes", urgent: true });
    expect(dueLabel("2026-12-10T20:00:00Z", now)).toEqual({ text: "Due today at 21:00", urgent: false });
    expect(dueLabel("2026-12-11T17:00:00Z", now)).toEqual({ text: "Due tomorrow at 18:00", urgent: false });
    expect(dueLabel("2026-12-13T17:00:00Z", now)).toEqual({ text: "Due Sunday 13 December at 18:00", urgent: false });
    expect(dueLabel("2026-12-10T17:00:00Z", now)).toEqual({ text: "Overdue since 18:00", urgent: true });
  });

  it("says less than a minute, and names the day of an overdue action from another day", () => {
    expect(dueLabel("2026-12-10T17:40:30Z", now)).toEqual({ text: "Due in less than a minute", urgent: true });
    expect(dueLabel("2026-12-09T17:00:00Z", now)).toEqual({ text: "Overdue since Wednesday 9 December", urgent: true });
    expect(dueLabel("2026-12-10T18:40:00Z", now)).toEqual({ text: "Due today at 19:40", urgent: false });
  });

  it("gives each action one verb and names the match", () => {
    const item = {
      id: "1",
      bookingId: "b3",
      type: "OWNER_CONFIRMATION",
      title: "Booking request",
      challengerTeamName: "El Biar Sporting",
      opponentTeamName: "Bab El Oued FC",
      pitchName: "Hydra Arena",
    } as OwnerActionItem;
    expect(actionCopy(item)).toEqual({ verb: "Answer the request", detail: "El Biar Sporting v Bab El Oued FC, Hydra Arena" });
    expect(actionCopy({ ...item, type: "OWNER_REPORT" }).verb).toBe("Report the outcome");
    expect(actionCopy({ ...item, type: "OWNER_SCORE" }).verb).toBe("Submit your score");
    expect(actionCopy({ ...item, challengerTeamName: undefined }).detail).toBe("Booking request");
    expect(actionCopy({ ...item, pitchName: undefined }).detail).toBe("El Biar Sporting v Bab El Oued FC");
  });

  it("lists the earliest deadline first", () => {
    const q = {
      items: [
        { id: "a", bookingId: "b1", type: "OWNER_REPORT", title: "A", deadline: "2026-12-11T17:00:00Z" },
        { id: "b", bookingId: "b2", type: "OWNER_CONFIRMATION", title: "B", deadline: "2026-12-10T18:00:00Z" },
        { id: "c", bookingId: "b3", type: "OWNER_SCORE", title: "C" },
      ],
    } as ViewerActionQueueResponse;
    expect(summarizeNeedsAction(q).items.map((i) => i.id)).toEqual(["b", "a", "c"]);
  });
});

describe("tournaments in needs-your-action", () => {
  const tournament = {
    id: "t1",
    hostId: "o1",
    pitchOwnerId: "o1",
    name: "Hydra Ramadan Cup",
    places: 8,
    accepted: 6,
    status: "OPEN",
    closesAt: "2026-12-10T19:00:00.000Z",
    endAt: "2026-12-20T20:00:00.000Z",
  } as HostedTournament;
  const entry = (id: string, state: TournamentEntry["state"]) => ({ id, state, askedAt: "2026-12-09T10:00:00.000Z" }) as TournamentEntry;
  const entries = [entry("waits", "ASKED"), entry("in", "ACCEPTED"), entry("out", "DECLINED")];

  it("lists each Team that waits until entries close, among the rest by deadline", () => {
    const q = queue([
      { ...item("soon", "OWNER_CONFIRMATION"), deadline: "2026-12-10T18:00:00Z" },
      { ...item("late", "OWNER_REPORT"), deadline: "2026-12-11T18:00:00Z" },
    ]);
    const summary = summarizeNeedsAction(q, [{ tournament, entries, detail: null }]);
    expect(summary.items.map((i) => i.id)).toEqual(["soon", "waits", "late"]);
    expect(summary.items[1]).toMatchObject({ type: "TOURNAMENT_ENTRY", deadline: tournament.closesAt });
  });

  it("asks for the draw in place of the Teams once entries have closed, and for nothing after it", () => {
    const closed = new Date(tournament.closesAt);
    const summary = summarizeNeedsAction(undefined, [{ tournament, entries, detail: null }], closed);
    expect(summary.items).toMatchObject([{ id: "t1", type: "TOURNAMENT_DRAW", deadline: "2026-12-11T07:00:00.000Z" }]);
    expect(summarizeNeedsAction(undefined, [{ tournament: { ...tournament, status: "DRAWN" }, entries, detail: null }], closed).total).toBe(0);
  });

  it("lists each score to enter once its match has ended, until the Pitch Owner can't any more", () => {
    const match = (id: string, patch: Partial<TournamentMatch>) =>
      ({ id, endAt: "2026-12-10T17:00:00.000Z", missingScore: { from: "PITCH_OWNER", by: "2026-12-11T05:00:00.000Z" }, ...patch }) as TournamentMatch;
    const detail = {
      id: "t1",
      matches: [
        match("ended", {}),
        match("playing", { endAt: "2026-12-10T18:00:00.000Z" }),
        match("scored", { missingScore: null }),
        match("asked", { missingScore: { from: "CAPTAINS", by: "2026-12-10T19:00:00.000Z" } }),
        match("disputed", { missingScore: { from: "ADMIN", by: null } }),
      ],
    } as Tournament;
    // Also once it's cancelled: a match played before that keeps its score.
    for (const status of ["DRAWN", "CANCELLED"] as const) {
      const summary = summarizeNeedsAction(undefined, [{ tournament: { ...tournament, status }, entries: [], detail }]);
      expect(summary.items).toMatchObject([
        { id: "asked", type: "TOURNAMENT_SCORE", deadline: "2026-12-10T19:00:00.000Z" },
        { id: "ended", type: "TOURNAMENT_SCORE", deadline: "2026-12-11T05:00:00.000Z" },
      ]);
    }
  });

  it("leaves the Teams and the draw to a Player who hosts", () => {
    const byPlayer = { tournament: { ...tournament, hostId: "p1" }, entries, detail: null };
    expect(summarizeNeedsAction(undefined, [byPlayer]).total).toBe(0);
    expect(summarizeNeedsAction(undefined, [byPlayer], new Date(tournament.closesAt)).total).toBe(0);
  });

  it("lists the proposals to answer, but not the offers that wait for a Host", () => {
    const proposal = (id: string, status: TournamentProposal["status"]) => ({ id, status, respondBy: "2026-12-12T10:00:00.000Z" }) as TournamentProposal;
    const data = { queue: undefined, tournaments: [], proposals: [proposal("p1", "PROPOSED"), proposal("p2", "OFFERED")] };
    expect(summarize(data, NOW).items).toMatchObject([{ id: "p1", type: "TOURNAMENT_PROPOSAL", deadline: "2026-12-12T10:00:00.000Z" }]);
  });

  it("says when there are too few Teams for a draw", () => {
    expect(drawCopy(tournament)).toEqual({ verb: "Make the draw", detail: "Hydra Ramadan Cup, 6 of 8 Teams" });
    expect(drawCopy({ ...tournament, accepted: 5 }).verb).toBe("Too few Teams for the draw");
  });
});
