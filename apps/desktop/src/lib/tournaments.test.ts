import { describe, expect, it } from "vitest";
import type { HostedTournament, TournamentEntry } from "@footconnect/shared";
import {
  canDraw,
  countEntries,
  drawDeadline,
  earliestKickOff,
  entryCounts,
  latestClosing,
  matchesByDay,
  matchesDropped,
  matchTeams,
  ownerActions,
  parseTournamentSearch,
  entryFeeCopy,
  hostCopy,
  refundCopy,
  sortEntries,
  splitTournaments,
  tournamentPhase,
} from "./tournaments";

const tournament: HostedTournament = {
  id: "t1",
  hostId: "o1",
  pitchOwnerId: "o1",
  host: { displayName: "Hydra Sports" },
  price: null,
  name: "Hydra Ramadan Cup",
  format: "FIVE_A_SIDE",
  durationMinutes: 60,
  places: 8,
  entryFeeAmountMinor: 500_000,
  closesAt: "2027-02-06T19:00:00.000Z",
  status: "OPEN",
  startAt: "2027-02-08T20:00:00.000Z",
  endAt: "2027-02-12T21:00:00.000Z",
  waiting: 3,
  accepted: 6,
  paid: 4,
  scoresToEnter: 0,
};
const entry = (id: string, patch: Partial<TournamentEntry>) =>
  ({ id, state: "ASKED", paymentStatus: "UNPAID", askedAt: "2027-02-01T10:00:00.000Z", group: null, place: null, ...patch }) as TournamentEntry;

describe("where a tournament stands", () => {
  const at = (iso: string, patch: Partial<HostedTournament> = {}) => tournamentPhase({ ...tournament, ...patch }, new Date(iso));

  it("closes for entries to the second, and is over after its last match", () => {
    expect(at("2027-02-06T18:59:59Z")).toBe("open");
    expect(at("2027-02-06T19:00:00Z")).toBe("draw");
    expect(at("2027-02-12T20:59:00Z", { status: "DRAWN" })).toBe("drawn");
    expect(at("2027-02-12T21:00:00Z", { status: "DRAWN" })).toBe("finished");
    expect(at("2027-02-01T00:00:00Z", { status: "CANCELLED" })).toBe("cancelled");
  });

  it("lists what is still to follow first, and the latest of the past first", () => {
    const list = [
      { ...tournament, id: "later", startAt: "2027-03-01T20:00:00.000Z", endAt: "2027-03-05T20:00:00.000Z" },
      { ...tournament, id: "old", status: "DRAWN" as const, startAt: "2026-10-01T20:00:00.000Z", endAt: "2026-10-05T20:00:00.000Z" },
      { ...tournament, id: "cancelled", status: "CANCELLED" as const },
      { ...tournament, id: "next" },
    ];
    const { current, past } = splitTournaments(list, new Date("2027-01-10T00:00:00Z"));
    expect(current.map((t) => t.id)).toEqual(["next", "later"]);
    expect(past.map((t) => t.id)).toEqual(["cancelled", "old"]);
  });
});

describe("closing entries and the draw", () => {
  it("keeps 48 hours before the first match and gives the Host 12 for the draw", () => {
    expect(latestClosing(tournament.startAt)).toBe("2027-02-06T20:00:00.000Z");
    expect(earliestKickOff(tournament.closesAt)).toBe("2027-02-08T19:00:00.000Z");
    expect(drawDeadline(tournament.closesAt)).toBe("2027-02-07T07:00:00.000Z");
  });

  it("needs 6 of 8 Teams or 12 of 16, and drops the three matches of each empty place", () => {
    expect(canDraw({ places: 8, accepted: 5 })).toBe(false);
    expect(canDraw({ places: 8, accepted: 6 })).toBe(true);
    expect(canDraw({ places: 16, accepted: 11 })).toBe(false);
    expect(matchesDropped({ places: 8, accepted: 6 })).toBe(6);
    expect(matchesDropped({ places: 8, accepted: 8 })).toBe(0);
  });
});

describe("the matches", () => {
  it("names the Teams once they are known, and the places they come from until then", () => {
    const final = { stage: "FINAL", group: null, home: "W13", away: "W14" } as const;
    expect(matchTeams({ stage: "GROUP", group: "A", home: "A1", away: "A2" })).toBe("A1 v A2");
    expect(matchTeams(final)).toBe("Winner of 13 v Winner of 14");
    expect(matchTeams({ ...final, homeTeam: { id: "a", name: "Atlas Hydra", logoUrl: null }, awayTeam: null })).toBe("Atlas Hydra v Winner of 14");
  });

  it("puts a match after midnight with the evening before, until 06:00", () => {
    const days = matchesByDay([
      { number: 3, startAt: "2027-02-09T05:00:00.000Z" }, // 06:00 on the 9th
      { number: 2, startAt: "2027-02-08T23:30:00.000Z" }, // 00:30 on the 9th
      { number: 1, startAt: "2027-02-08T20:00:00.000Z" },
    ]);
    expect(days.map(({ day, matches }) => [day, matches.map((m) => m.number)])).toEqual([
      ["2027-02-08", [1, 2]],
      ["2027-02-09", [3]],
    ]);
  });
});

describe("the Teams", () => {
  it("sorts them by what the Host has to do, and accepted Teams by the draw", () => {
    const lists = sortEntries([
      entry("second", { askedAt: "2027-02-02T10:00:00.000Z" }),
      entry("first", {}),
      entry("b1", { state: "ACCEPTED", group: "B", place: 1 }),
      entry("a2", { state: "ACCEPTED", group: "A", place: 2, askedAt: "2027-02-03T10:00:00.000Z" }),
      entry("no", { state: "DECLINED" }),
      entry("left", { state: "WITHDRAWN" }),
    ]);
    expect(lists.waiting.map((e) => e.id)).toEqual(["first", "second"]);
    expect(lists.accepted.map((e) => e.id)).toEqual(["a2", "b1"]);
    expect(lists.out.map((e) => e.id)).toEqual(["no", "left"]);
  });

  it("counts a fee paid by a Team that has withdrawn since", () => {
    const counts = countEntries([entry("a", { paymentStatus: "PAID_AT_VENUE" }), entry("b", { state: "WITHDRAWN", paymentStatus: "PAID_AT_VENUE" }), entry("c", { state: "ACCEPTED", paymentStatus: "WAIVED" })]);
    expect(counts).toEqual({ waiting: 1, accepted: 1, paid: 2 });
    expect(entryCounts(tournament)).toBe("6 accepted, 3 waiting, 4 paid");
    expect(entryCounts({ ...tournament, entryFeeAmountMinor: 0 })).toBe("6 accepted, 3 waiting");
  });
});

it("keeps only a tab the page has", () => {
  expect(parseTournamentSearch({ tab: "schedule" })).toEqual({ tab: "schedule" });
  expect(parseTournamentSearch({ tab: "knockout" })).toEqual({ tab: "knockout" });
  expect("tab" in parseTournamentSearch({ tab: "prizes" })).toBe(true);
  expect(parseTournamentSearch({ tab: "prizes" }).tab).toBeUndefined();
});

describe("a Player's tournament", () => {
  const byPlayer = { ...tournament, hostId: "p1", host: { displayName: "Yacine Brahimi" }, price: { amountMinor: 6_000_000, paymentStatus: "UNPAID" as const } };

  it("leaves the Teams and the draw to its Host, and the scores to the Pitch Owner", () => {
    expect([...ownerActions(byPlayer)].sort()).toEqual(["cancel", "markPrice", "moveMatches"]);
    expect([...ownerActions({ ...byPlayer, status: "DRAWN" })].sort()).toEqual(["cancel", "enterScores", "markPrice", "moveMatches", "removeTeams"]);
    expect(ownerActions(tournament).has("draw")).toBe(true);
  });

  it("says who collects the Entry Fee", () => {
    expect(entryFeeCopy(byPlayer)).toBe("5,000 DZD for each Team, paid to Yacine Brahimi");
    expect(entryFeeCopy(tournament)).toBe("5,000 DZD for each Team, paid at the venue");
    expect(entryFeeCopy({ ...byPlayer, entryFeeAmountMinor: 0 })).toBe("Free");
  });

  it("says what is up to a Player who hosts, and who makes a refund", () => {
    expect(hostCopy(byPlayer)).toBe("Yacine Brahimi, a Player. They collect the Entry Fee and give the prize.");
    expect(hostCopy({ ...byPlayer, entryFeeAmountMinor: 0 })).toBe("Yacine Brahimi, a Player. They give the prize.");
    expect(refundCopy(byPlayer)).toBe("Refunds are up to Yacine Brahimi, outside FootConnect.");
    expect(refundCopy(tournament)).toBe("Refunds happen outside FootConnect.");
  });
});
