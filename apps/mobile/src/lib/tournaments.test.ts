import type { PlayerEntry, PlayerTournament, TournamentMatch, TournamentStanding } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import {
  collectsWords,
  datesWords,
  entryFeeWords,
  entryStatus,
  knockoutRounds,
  listedTerms,
  matchesByDay,
  matchView,
  phaseOf,
  possibleDates,
  standingView,
  summaryStatus,
  teamsThatCanAsk,
  tournamentPhase,
  withdrawWords,
} from "./tournaments";

const team = (id: string, name = `Team ${id}`) => ({ id, name, logoUrl: null });
const [atlas, kouba] = [team("atlas", "Atlas Hydra"), team("kouba", "Kouba Stars")];

function match(number: number, startAt: string, rest: Partial<TournamentMatch> = {}): TournamentMatch {
  return {
    number,
    stage: "GROUP",
    group: "A",
    home: "A1",
    away: "A2",
    pitchId: "pitch",
    startAt,
    endAt: new Date(Date.parse(startAt) + 3_600_000).toISOString(),
    id: `m${number}`,
    homeTeam: null,
    awayTeam: null,
    bookingId: null,
    matchId: null,
    hasTime: true,
    canMove: true,
    score: null,
    missingScore: null,
    ...rest,
  };
}

/** Mon 8 Feb to Fri 12 Feb, in the evening in Algiers (UTC+1). */
const matches = [
  match(1, "2027-02-08T20:00:00.000Z"),
  match(2, "2027-02-08T23:00:00.000Z", { group: "B", home: "B1", away: "B2" }),
  match(3, "2027-02-09T20:00:00.000Z"),
  match(13, "2027-02-11T20:00:00.000Z", { stage: "SEMI_FINAL", group: null, home: "A1", away: "B2" }),
  match(14, "2027-02-11T21:00:00.000Z", { stage: "SEMI_FINAL", group: null, home: "B1", away: "A2" }),
  match(15, "2027-02-12T20:00:00.000Z", { stage: "FINAL", group: null, home: "W13", away: "W14" }),
];

const tournament = {
  status: "OPEN",
  city: "ALGIERS",
  closesAt: "2027-02-06T19:00:00.000Z",
  cancelledAt: null,
  matches,
  entries: [],
} as unknown as PlayerTournament;
const before = new Date("2027-02-01T12:00:00Z");

describe("where a tournament stands", () => {
  const terms = { closesAt: tournament.closesAt, endAt: matches.at(-1)!.endAt };
  it("is open until entries close, then waits for the draw", () => {
    expect(tournamentPhase({ status: "OPEN", ...terms }, before)).toBe("open");
    expect(tournamentPhase({ status: "OPEN", ...terms }, new Date(terms.closesAt))).toBe("draw");
  });
  it("is over once its last match has ended", () => {
    expect(tournamentPhase({ status: "DRAWN", ...terms }, before)).toBe("drawn");
    expect(tournamentPhase({ status: "DRAWN", ...terms }, new Date(terms.endAt))).toBe("finished");
    expect(tournamentPhase({ status: "CANCELLED", ...terms }, before)).toBe("cancelled");
    expect(phaseOf({ ...tournament, status: "DRAWN" }, new Date("2027-02-13T00:00:00Z"))).toBe("finished");
  });
});

describe("the facts", () => {
  it("counts a match after midnight with the evening before", () => {
    expect(datesWords({ startAt: matches[0]!.startAt, endAt: "2027-02-13T00:00:00.000Z" })).toBe("Mon 8 Feb to Fri 12 Feb");
    expect(datesWords({ startAt: matches[0]!.startAt, endAt: matches[0]!.endAt })).toBe("Mon 8 Feb");
  });
  it("writes an Entry Fee, or Free", () => {
    expect(entryFeeWords(400_000)).toBe("4,000 DZD");
    expect(entryFeeWords(0)).toBe("Free");
  });
  it("says who collects the Entry Fee and gives the prize", () => {
    const hosted = { hostId: "p1", pitchOwnerId: "o1", host: { displayName: "Yacine Brahimi" }, entryFeeAmountMinor: 400_000 };
    expect(collectsWords(hosted)).toBe("Yacine Brahimi, a Player, collects the Entry Fee and gives the prize. FootConnect doesn't.");
    expect(collectsWords({ ...hosted, entryFeeAmountMinor: 0 })).toBe("Yacine Brahimi, a Player, gives the prize. FootConnect doesn't.");
    expect(collectsWords({ ...hosted, hostId: "o1", host: { displayName: "Karim Mansouri" } })).toBe(
      "Karim Mansouri, the Pitch Owner, collects the Entry Fee and gives the prize. FootConnect doesn't.",
    );
  });
  it("sums a tournament up in a list, with who gets the Entry Fee and whether it's yours", () => {
    const listed = { hostId: "p1", host: { displayName: "Yacine Brahimi" }, city: "ALGIERS", format: "FIVE_A_SIDE", entryFeeAmountMinor: 400_000, accepted: 5, places: 8 } as const;
    expect(listedTerms(listed, "someone")).toEqual(["Algiers", "5v5", "Entry Fee 4,000 DZD to Yacine Brahimi", "5 of 8 Teams"]);
    expect(listedTerms({ ...listed, entryFeeAmountMinor: 0 }, "p1")).toEqual(["You're the Host", "Algiers", "5v5", "Free entry", "5 of 8 Teams"]);
  });
});

describe("the dates a Team could play", () => {
  it("lists every evening with its stage and kick-offs", () => {
    expect(possibleDates(matches).map(({ date, stages, kickOffs }) => [date, stages, kickOffs])).toEqual([
      ["Mon 8 Feb", "Group matches", "Kick-off from 21:00 to 00:00"],
      ["Tue 9 Feb", "Group matches", "Kick-off at 21:00"],
      ["Thu 11 Feb", "Semi-finals", "Kick-off from 21:00 to 22:00"],
      ["Fri 12 Feb", "Final", "Kick-off at 21:00"],
    ]);
  });
  it("names both stages of an evening that has two", () => {
    const moved = [matches[0]!, { ...matches[3]!, startAt: matches[0]!.startAt }];
    expect(possibleDates(moved)[0]!.stages).toBe("Group matches and semi-finals");
  });
  it("puts the Team's own matches on their evening, also after midnight", () => {
    const own = [
      { id: "x", opponentName: "Bab Ezzouar SC", startAt: "2027-02-08T19:00:00.000Z", endAt: "2027-02-08T20:00:00.000Z" },
      { id: "y", opponentName: "Ben Aknoun Tigers", startAt: "2027-02-12T00:30:00.000Z", endAt: "2027-02-12T01:30:00.000Z" },
    ];
    expect(possibleDates(matches, own).map(({ clashes }) => clashes)).toEqual([
      ["Bab Ezzouar SC, 20:00–21:00"],
      [],
      ["Ben Aknoun Tigers, 01:30–02:30"],
      [],
    ]);
  });
  it("also puts one under the evening whose first match it overlaps", () => {
    const early = [{ ...matches[0]!, startAt: "2027-02-09T05:00:00.000Z", endAt: "2027-02-09T06:00:00.000Z" }];
    const own = { id: "z", opponentName: "Bab Ezzouar SC", startAt: "2027-02-09T04:30:00.000Z", endAt: "2027-02-09T05:30:00.000Z" };
    expect(possibleDates(early, [own])[0]).toMatchObject({ date: "Tue 9 Feb", clashes: ["Bab Ezzouar SC, 05:30–06:30"] });
    expect(possibleDates(early, [{ ...own, endAt: "2027-02-09T05:00:00.000Z" }])[0]!.clashes).toEqual([]);
  });
});

describe("a match", () => {
  const drawn = { ...tournament, status: "DRAWN" } as PlayerTournament;
  const group = match(1, "2027-02-08T20:00:00.000Z", { homeTeam: atlas, awayTeam: kouba, matchId: "real" });

  it("says who plays, when and at what stage", () => {
    const view = matchView(group, drawn, [], before);
    expect(view).toMatchObject({ when: "21:00", stage: "Group A", status: null, mine: null });
    expect(view.sides.map(({ name, goals }) => [name, goals])).toEqual([["Atlas Hydra", null], ["Kouba Stars", null]]);
    expect(view.label).toBe("Group A, Mon 8 Feb, 21:00, Atlas Hydra versus Kouba Stars");
  });
  it("marks the viewer's own Team, whose match opens", () => {
    const view = matchView(group, drawn, ["kouba"], before);
    expect(view.mine).toBe("kouba");
    expect(view.label).toContain("your match");
  });
  it("warns that a kick-off after midnight is on the next day", () => {
    expect(matchView(matches[1]!, drawn, [], before)).toMatchObject({ when: "00:00", night: "Tue 9 Feb, after midnight" });
  });
  it("names the places of a knockout match until its Teams are known", () => {
    const semi = matchView(matches[4]!, drawn, [], before);
    expect(semi.stage).toBe("Semi-final 2");
    expect(semi.sides.map((s) => s.name)).toEqual(["First of group B", "Second of group A"]);
    expect(matchView(matches[5]!, drawn, [], before).sides.map((s) => s.name)).toEqual([
      "Winner of semi-final 1",
      "Winner of semi-final 2",
    ]);
  });
  it("shows a score, with a Shootout or a Walkover in words", () => {
    const scored = (score: Partial<NonNullable<TournamentMatch["score"]>>) =>
      matchView({ ...group, score: { homeScore: 2, awayScore: 2, shootout: null, walkover: false, ...score } }, drawn, [], before);
    expect(scored({}).label).toBe("Group A, Mon 8 Feb, 21:00, Atlas Hydra 2, Kouba Stars 2");
    expect(scored({ shootout: { homeScore: 4, awayScore: 3 } }).status).toBe("Atlas Hydra won 4–3 on penalties");
    expect(scored({ shootout: { homeScore: 3, awayScore: 4 } }).status).toBe("Kouba Stars won 4–3 on penalties");
    expect(scored({ homeScore: 3, awayScore: 0, walkover: true }).status).toBe("Walkover");
    expect(scored({ homeScore: 0, awayScore: 0, walkover: true }).status).toBe("Walkover: both Teams lose 0–3");
  });
  it("says when a score is missing, and when the match was cancelled with the tournament", () => {
    const after = new Date("2027-02-09T00:00:00Z");
    expect(matchView(group, drawn, [], after).status).toBe("Waiting for the score");
    const cancelled = { ...drawn, status: "CANCELLED", cancelledAt: "2027-02-08T10:00:00.000Z" } as PlayerTournament;
    expect(matchView(group, cancelled, [], after).status).toBe("Cancelled");
  });
  it("is listed by evening, and by round in the knockout", () => {
    expect(matchesByDay(matches).map((d) => [d.date, d.matches.map((m) => m.number)])).toEqual([
      ["Mon 8 Feb", [1, 2]],
      ["Tue 9 Feb", [3]],
      ["Thu 11 Feb", [13, 14]],
      ["Fri 12 Feb", [15]],
    ]);
    expect(knockoutRounds(matches).map((r) => [r.title, r.matches.map((m) => m.number)])).toEqual([
      ["Semi-finals", [13, 14]],
      ["Final", [15]],
    ]);
  });
});

describe("a row of a group's table", () => {
  const standing: TournamentStanding = {
    team: atlas, played: 3, won: 2, drawn: 0, lost: 1, goalsFor: 7, goalsAgainst: 4, points: 6, byLot: false,
  };
  it("reads as one sentence", () => {
    const view = standingView(standing, 0, { isViewer: true, hasLeft: false });
    expect(view.lines).toEqual(["3 played · 2-0-1", "7–4 goals (+3)"]);
    expect(view.label).toBe("1, Atlas Hydra, your Team, 6 points, 3 played, 2 wins, 0 draws, 1 loss, 7 goals for, 4 against");
  });
  it("says what separated it, and that a Team has left", () => {
    const view = standingView({ ...standing, points: 1, goalsFor: 1, goalsAgainst: 4, byLot: true }, 2, { isViewer: false, hasLeft: true });
    expect(view.lines.slice(1)).toEqual(["1–4 goals (−3)", "Place decided by lot", "Left the tournament"]);
    expect(view.label).toMatch(/^3, Atlas Hydra, 1 point, .*, 1 goal for, 4 against, Place decided by lot, Left the tournament$/);
  });
});

describe("the Entry of the viewer's Team", () => {
  const entry = (rest: Partial<PlayerEntry>): PlayerEntry => ({
    id: "e", teamId: "atlas", state: "ACCEPTED", paymentStatus: "UNPAID", removalReason: null, canWithdraw: true, ...rest,
  });
  const host = { displayName: "Yacine Brahimi" };
  const fee = { entryFeeAmountMinor: 400_000, host };

  it("says where it stands, and what the Entry Fee needs", () => {
    expect(entryStatus(entry({ state: "ASKED" }), fee)).toMatchObject({ word: "Waiting for the Host", kind: "waiting" });
    expect(entryStatus(entry({}), fee)).toMatchObject({ word: "Accepted", kind: "confirmed", detail: "Entry Fee: 4,000 DZD to pay to Yacine Brahimi" });
    expect(entryStatus(entry({ paymentStatus: "PAID_AT_VENUE" }), fee).detail).toBe("Entry Fee: paid");
    expect(entryStatus(entry({ paymentStatus: "WAIVED" }), fee).detail).toBe("Entry Fee: waived by the Host");
    expect(entryStatus(entry({}), { entryFeeAmountMinor: 0, host }).detail).toBeNull();
  });
  it("says why it isn't in any more", () => {
    expect(entryStatus(entry({ state: "DECLINED" }), fee)).toMatchObject({ word: "Declined", kind: "closed" });
    expect(entryStatus(entry({ state: "WITHDRAWN" }), fee).word).toBe("Withdrawn");
    expect(entryStatus(entry({ state: "REMOVED", removalReason: "No Lineup" }), fee)).toMatchObject({
      word: "Removed by the Host",
      detail: "“No Lineup”",
    });
  });
  it("shows in the list, until the tournament is over", () => {
    const listed = { status: "OPEN" as const, closesAt: tournament.closesAt, endAt: matches.at(-1)!.endAt };
    expect(summaryStatus({ ...listed, entries: [] }, before).word).toBe("Open for entries");
    expect(summaryStatus({ ...listed, entries: [{ teamId: "atlas", state: "ASKED" }] }, before).word).toBe("Waiting for the Host");
    expect(summaryStatus({ ...listed, entries: [{ teamId: "b", state: "DECLINED" }, { teamId: "atlas", state: "ACCEPTED" }] }, before).word).toBe("Accepted");
    expect(summaryStatus({ ...listed, entries: [{ teamId: "atlas", state: "DECLINED" }] }, before).word).toBe("Declined");
    expect(summaryStatus({ ...listed, entries: [{ teamId: "atlas", state: "WITHDRAWN" }] }, before).word).toBe("Open for entries");
    expect(summaryStatus({ ...listed, status: "DRAWN", entries: [{ teamId: "atlas", state: "ACCEPTED" }] }, before).word).toBe("Draw made");
    expect(summaryStatus({ ...listed, status: "DRAWN", entries: [{ teamId: "atlas", state: "ACCEPTED" }] }, new Date("2027-03-01")).word).toBe("Finished");
  });

  it("can be asked for by a Captain, for an active Team of the City that isn't in", () => {
    const captained = [
      { id: "atlas", status: "ACTIVE", city: "ALGIERS" },
      { id: "oran", status: "ACTIVE", city: "ORAN" },
      { id: "old", status: "ARCHIVED", city: "ALGIERS" },
    ] as const;
    const ids = (t: PlayerTournament, now = before) => teamsThatCanAsk(t, captained, now).map(({ id }) => id);
    expect(ids(tournament)).toEqual(["atlas"]);
    expect(ids({ ...tournament, entries: [entry({ state: "WITHDRAWN" })] })).toEqual(["atlas"]);
    for (const state of ["ASKED", "ACCEPTED", "DECLINED", "REMOVED"] as const) {
      expect(ids({ ...tournament, entries: [entry({ state })] })).toEqual([]);
    }
    expect(ids(tournament, new Date(tournament.closesAt))).toEqual([]);
    expect(ids({ ...tournament, status: "DRAWN" })).toEqual([]);
  });

  it("says what withdrawing costs", () => {
    const words = (phase: "open" | "draw" | "drawn", rest: Partial<PlayerEntry> = {}) =>
      withdrawWords({ phase, entry: entry(rest), teamName: "Atlas Hydra" });
    expect(words("open")).toBe("It costs nothing before the draw. You can ask again while entries are open.");
    expect(words("draw")).toBe("It costs nothing before the draw, but entries have closed: Atlas Hydra can't ask again.");
    expect(words("drawn")).toBe(
      "The draw has been made. Every match Atlas Hydra has left becomes a 3–0 Walkover for its opponent, and withdrawing counts as one late cancellation, which lowers its reliability.",
    );
    expect(words("drawn", { paymentStatus: "PAID_AT_VENUE" })).toMatch(/The Entry Fee is marked as paid\. A refund is between you and the Host\.$/);
  });
});
