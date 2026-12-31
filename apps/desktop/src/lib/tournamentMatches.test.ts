import { describe, expect, it } from "vitest";
import type { Tournament, TournamentMatch } from "@footconnect/shared";
import {
  checkScoreForm,
  hasMatchesLeft,
  hostedMatches,
  knockoutRounds,
  matchName,
  matchNote,
  matchStatus,
  matchTitle,
  missingScoreCopy,
  ordinaryBookings,
  scoreLabel,
  sourceLabel,
  winningSide,
} from "./tournamentMatches";

const team = (name: string) => ({ id: name, name, logoUrl: null });
const match = (number: number, patch: Partial<TournamentMatch> = {}): TournamentMatch => ({
  id: `m${number}`,
  number,
  stage: "GROUP",
  group: "A",
  home: "A1",
  away: "A2",
  pitchId: "p1",
  startAt: "2027-02-08T20:00:00.000Z",
  endAt: "2027-02-08T21:00:00.000Z",
  homeTeam: null,
  awayTeam: null,
  bookingId: null,
  matchId: null,
  hasTime: true,
  canMove: true,
  score: null,
  missingScore: null,
  ...patch,
});
const known = { homeTeam: team("Atlas Hydra"), awayTeam: team("Casbah Stars") };
const knockout = { group: null } as const;
const groups = [match(1), match(2, { group: "B" }), match(3, { home: "A3", away: "A4" })];
const semiFinals = [match(13, { ...knockout, stage: "SEMI_FINAL", home: "A1", away: "B2" }), match(14, { ...knockout, stage: "SEMI_FINAL", home: "B1", away: "A2" })];
const final = match(15, { ...knockout, stage: "FINAL", home: "W13", away: "W14" });
const all = [...groups, ...semiFinals, final];
const score = (homeScore: number, awayScore: number, patch: Partial<NonNullable<TournamentMatch["score"]>> = {}) => ({ homeScore, awayScore, shootout: null, walkover: false, ...patch });

describe("what a tournament match is called", () => {
  it("is its round, or its group and number, until both Teams are known", () => {
    expect(matchName(semiFinals[0]!, all)).toBe("Semi-final 1");
    expect(matchName(semiFinals[1]!, all)).toBe("Semi-final 2");
    expect(matchName(final, all)).toBe("Final");
    expect(matchName(groups[2]!, all)).toBe("Group A, match 3");
    expect(matchTitle({ ...semiFinals[1]!, homeTeam: known.homeTeam }, all)).toBe("Semi-final 2");
    expect(matchTitle({ ...semiFinals[1]!, ...known }, all)).toBe("Atlas Hydra v Casbah Stars");
  });
});

describe("where a Team comes from", () => {
  it("names the group's place or the match before", () => {
    expect(sourceLabel("A1", all)).toBe("First of group A");
    expect(sourceLabel("B2", all)).toBe("Second of group B");
    expect(sourceLabel("W13", all)).toBe("Winner of semi-final 1");
  });
});

describe("its score in words", () => {
  it("adds the penalties, and names a Walkover", () => {
    expect(scoreLabel(score(2, 1))).toBe("2–1");
    expect(scoreLabel(score(2, 2, { shootout: { homeScore: 4, awayScore: 3 } }))).toBe("2–2, 4–3 on penalties");
    expect(scoreLabel(score(0, 3, { walkover: true }))).toBe("0–3, Walkover");
    expect(scoreLabel(score(0, 0, { walkover: true }))).toBe("Both Teams lose, Walkover");
  });

  it("says which side won, also on penalties", () => {
    expect(winningSide(score(2, 1))).toBe("home");
    expect(winningSide(score(1, 1, { shootout: { homeScore: 3, awayScore: 4 } }))).toBe("away");
    expect(winningSide(score(1, 1))).toBeNull();
    expect(winningSide(null)).toBeNull();
  });
});

describe("its state on Today and Schedule", () => {
  const booked = match(1, { ...known, bookingId: "b1", missingScore: { from: "PITCH_OWNER", by: "2027-02-09T09:00:00.000Z" } });
  const labelAt = (iso: string, patch: Partial<TournamentMatch> = {}) => matchStatus({ ...booked, ...patch }, new Date(iso)).label;

  it("always says Tournament, from before its Teams are known until its score", () => {
    expect(matchStatus(final, new Date("2027-02-01T10:00:00Z"))).toEqual({ label: "Tournament", tone: "tournament" });
    expect(labelAt("2027-02-08T19:59:59Z")).toBe("Tournament");
    expect(labelAt("2027-02-08T20:00:00Z")).toBe("Tournament, playing now");
    expect(labelAt("2027-02-08T21:00:00Z")).toBe("Tournament, score missing");
    expect(labelAt("2027-02-10T21:00:00Z", { missingScore: { from: "ADMIN", by: null } })).toBe("Tournament, an Admin decides the score");
    expect(labelAt("2027-02-08T21:30:00Z", { score: score(2, 1), missingScore: null })).toBe("Tournament, 2–1");
  });

  it("doesn't play a match whose Teams aren't known", () => {
    expect(matchStatus(final, new Date("2027-02-08T20:30:00Z")).label).toBe("Tournament");
  });
});

describe("what the owner should know about a match", () => {
  const booked = match(1, { ...known, bookingId: "b1", missingScore: { from: "PITCH_OWNER", by: "2027-02-09T09:00:00.000Z" } });
  const before = new Date("2027-02-08T18:00:00Z");
  const after = new Date("2027-02-08T21:00:00Z");
  const drawn = { status: "DRAWN" as const, matches: all };

  it("is who plays it while its Teams aren't known, and then when its score can go in", () => {
    expect(matchNote(final, drawn, before)).toBe("Its Teams aren't known yet: winner of semi-final 1 v winner of semi-final 2.");
    // The winner of the first semi-final is known, and the second is still to be played.
    expect(matchNote({ ...final, homeTeam: known.homeTeam }, drawn, before)).toBe("Its Teams aren't known yet: Atlas Hydra v winner of semi-final 2.");
    expect(matchNote(groups[0]!, { status: "OPEN", matches: all }, before)).toBe("The draw decides which Teams play it.");
    expect(matchNote(booked, drawn, before)).toBe("You can enter the score once the match has ended, at 22:00.");
    // The form is there by then, and says it itself.
    expect(matchNote(booked, drawn, after)).toBeNull();
    expect(matchNote({ ...booked, missingScore: { from: "ADMIN", by: null } }, drawn, after)).toBe("The Captains didn't agree on it in time, so an Admin decides.");
  });

  it("is how a wrong score is put right, which nobody disputes when the match wasn't played", () => {
    const withdrawn = { ...booked, bookingId: null, missingScore: null, hasTime: false, canMove: false, score: score(3, 0, { walkover: true }) };
    expect(matchNote({ ...booked, missingScore: null, score: score(2, 1) }, drawn, after)).toBe("You can't change it. For 24 hours after you enter a score, each Captain can dispute it, and an Admin then decides.");
    expect(matchNote(withdrawn, drawn, after)).toBe("This match isn't played, because a Team left the tournament or didn't come to the match before.");
  });

  it("is that it lost its time, or was cancelled", () => {
    const lost = { ...final, hasTime: false };
    expect(matchNote(lost, drawn, before)).toBe("This match has no time on the Pitch. If both Teams can come, move it to give it one.");
    expect(matchNote({ ...lost, canMove: false }, { status: "CANCELLED", matches: all }, before)).toBe("The tournament is cancelled, so this match isn't played.");
  });
});

describe("the matches on the Pitches", () => {
  const tournament = (id: string, matches: TournamentMatch[]) => ({ id, name: id, matches }) as Tournament;
  const day = { from: "2027-02-07T23:00:00.000Z", to: "2027-02-08T22:59:59.999Z" };

  it("are those that have their time on one of these days, in order", () => {
    const list = hostedMatches(
      [
        tournament("cup", [
          match(1, { startAt: "2027-02-08T21:00:00.000Z", endAt: "2027-02-08T22:00:00.000Z" }),
          match(2, { id: "lost", hasTime: false }),
          match(3, { id: "next day", startAt: "2027-02-08T23:00:00.000Z", endAt: "2027-02-09T00:00:00.000Z" }),
          match(4, { id: "from last night", startAt: "2027-02-07T22:30:00.000Z", endAt: "2027-02-07T23:30:00.000Z" }),
        ]),
        tournament("trophy", [{ ...final, id: "earlier", pitchId: "p2" }]),
      ],
      day,
    );
    expect(list.map((m) => m.id)).toEqual(["from last night", "earlier", "m1"]);
    expect(list[1]).toMatchObject({ pitchId: "p2", title: "Final", tournament: { id: "trophy" } });
  });

  it("take the place of their Bookings, which have no Challenge", () => {
    expect(ordinaryBookings([{ id: "b1", challengeId: "c1" }, { id: "b2", challengeId: null }]).map((b) => b.id)).toEqual(["b1"]);
  });
});

describe("entering a score", () => {
  const semiFinal = semiFinals[0]!;
  const level = { homeScore: 1, awayScore: 1 };

  it("asks for the penalties only when a knockout match ended level", () => {
    expect(checkScoreForm(groups[0]!, { ...level, shootout: { homeScore: 4, awayScore: 3 } })).toEqual({ needsShootout: false, input: level, problem: null });
    expect(checkScoreForm(semiFinal, { homeScore: 2, awayScore: 1, shootout: { homeScore: 0, awayScore: 0 } })).toEqual({ needsShootout: false, input: { homeScore: 2, awayScore: 1 }, problem: null });
    expect(checkScoreForm(semiFinal, { ...level, shootout: { homeScore: 4, awayScore: 3 } })).toEqual({ needsShootout: true, input: { ...level, shootout: { homeScore: 4, awayScore: 3 } }, problem: null });
    expect(checkScoreForm(semiFinal, { ...level, shootout: { homeScore: 4, awayScore: 4 } })).toEqual({ needsShootout: true, input: null, problem: "One Team wins the penalties. Enter different numbers." });
  });

  it("says who gives a score that is missing, and until when", () => {
    expect(missingScoreCopy({ from: "PITCH_OWNER", by: "2027-02-09T09:00:00.000Z" })).toBe("Enter it by Tue, Feb 9, 10:00. After that, FootConnect asks both Captains.");
    expect(missingScoreCopy({ from: "CAPTAINS", by: "2027-02-09T21:00:00.000Z" })).toBe("Both Captains are asked for it until Tue, Feb 9, 22:00. You can still enter it until they agree.");
    expect(missingScoreCopy({ from: "ADMIN", by: null })).toBe("The Captains didn't agree on it in time, so an Admin decides.");
  });
});

describe("the knockout", () => {
  it("is shown round by round", () => {
    expect(knockoutRounds(all).map(({ name, matches }) => [name, matches.map((m) => m.number)])).toEqual([
      ["Semi-finals", [13, 14]],
      ["Final", [15]],
    ]);
  });
});

describe("removing a Team", () => {
  const played = { ...known, score: score(1, 0) };
  const now = new Date("2027-02-08T20:30:00Z");

  it("is possible while it has a match to play, or its group isn't over", () => {
    expect(hasMatchesLeft([match(1, known)], "Atlas Hydra", now)).toBe(true);
    expect(hasMatchesLeft([match(1, played), match(3)], "Casbah Stars", now)).toBe(true);
    // Out in the group, while the winner goes on to its semi-final.
    const over = [match(1, played), { ...semiFinals[0]!, homeTeam: known.homeTeam }];
    expect(hasMatchesLeft(over, "Casbah Stars", now)).toBe(false);
    expect(hasMatchesLeft(over, "Atlas Hydra", now)).toBe(true);
  });

  it("is over once its final has kicked off", () => {
    const booked = { ...final, ...known, bookingId: "b15" };
    expect(hasMatchesLeft([match(1, played), booked], "Atlas Hydra", new Date("2027-02-08T19:59:59Z"))).toBe(true);
    expect(hasMatchesLeft([match(1, played), booked], "Atlas Hydra", now)).toBe(false);
  });
});
