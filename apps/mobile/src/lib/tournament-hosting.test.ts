import type { Tournament, TournamentEntry, TournamentProposal } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import {
  cancelLines,
  checkEntryTerms,
  checkTournamentEdit,
  checkProposal,
  checkReason,
  closingDayChoices,
  drawWords,
  editableTerms,
  entrantWords,
  entryTermsDefaults,
  entryTermsOf,
  eveningsNote,
  feeActions,
  feeWords,
  firstDayChoices,
  HOSTING_REFUSAL,
  hostBoard,
  hostedRow,
  hostEntries,
  hostingCities,
  lastDayChoices,
  latestClosing,
  offerDays,
  offerPrice,
  pitchesToHost,
  proposalCountdown,
  proposalDefaults,
  proposalStatus,
  proposedDaysWords,
  priceWords,
  removeLines,
  tournamentOpenedRoutes,
  withFirstDay,
  type ProposalValues,
} from "./tournament-hosting";

const HOUR_MS = 3_600_000;
/** Mon 1 Feb 2027, 13:00 in Algiers. */
const now = new Date("2027-02-01T12:00:00Z");
const [TEAM, PITCH] = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"];

describe("the proposal form", () => {
  const values: ProposalValues = {
    ...proposalDefaults(now),
    teamId: TEAM,
    pitchId: PITCH,
    name: " Kouba Winter Cup ",
    message: " ",
  };
  const problemsOf = (rest: Partial<ProposalValues>) => {
    const check = checkProposal({ ...values, ...rest }, now);
    return check.ok ? [] : check.problems;
  };

  it("can be sent with only a name and a Pitch added", () => {
    expect(checkProposal(values, now)).toEqual({
      ok: true,
      input: {
        teamId: TEAM,
        pitchId: PITCH,
        name: "Kouba Winter Cup",
        format: "FIVE_A_SIDE",
        places: 8,
        firstDay: "2027-02-15",
        lastDay: "2027-02-28",
        weekdays: [1, 2, 3, 4, 5, 6, 0],
      },
    });
    expect(checkProposal({ ...values, message: " After 18:00, please. " }, now)).toMatchObject({ input: { message: "After 18:00, please." } });
  });

  it("says what to fix, field by field", () => {
    expect(problemsOf({ name: "KC", pitchId: "" })).toEqual([
      { field: "name", message: "Use 3 to 80 characters." },
      { field: "pitchId", message: "Choose a Pitch." },
    ]);
    expect(problemsOf({ firstDay: "2027-02-07" })).toEqual([{ field: "firstDay", message: "Choose a day at least 7 days away." }]);
    expect(problemsOf({ lastDay: "2027-02-14" })).toEqual([{ field: "lastDay", message: "The last day can't be before the first." }]);
    expect(problemsOf({ weekdays: [] })).toEqual([{ field: "weekdays", message: "Choose the evenings that suit you." }]);
    expect(problemsOf({ message: "a".repeat(281) })).toEqual([{ field: "message", message: "Use 280 characters or fewer." }]);
  });

  it("needs as many evenings as the Teams play, and counts them", () => {
    expect(problemsOf({ weekdays: [5, 6] })).toEqual([{ field: "weekdays", message: "8 Teams need at least 5 evenings, and there are 4." }]);
    expect(problemsOf({ places: 16, lastDay: "2027-02-19" })).toEqual([
      { field: "weekdays", message: "16 Teams need at least 6 evenings, and there are 5." },
    ]);
    expect(eveningsNote(values)).toBe("8 Teams need at least 5. These days have 14.");
    expect(eveningsNote({ ...values, places: 16, weekdays: [5] })).toBe("16 Teams need at least 6. These days have 2.");
  });

  it("offers a first day from 7 days away, and a last day within 62", () => {
    const first = firstDayChoices(now);
    expect(first[0]).toEqual({ value: "2027-02-08", label: "Mon 8 Feb" });
    const last = lastDayChoices("2027-02-08");
    expect([last[0]!.value, last.at(-1)!.value, last.length]).toEqual(["2027-02-08", "2027-04-10", 62]);
  });

  it("moves the last day along with the first", () => {
    expect(withFirstDay({ firstDay: "2027-02-15", lastDay: "2027-02-28" }, "2027-03-01")).toEqual({ firstDay: "2027-03-01", lastDay: "2027-03-14" });
  });
});

describe("the Pitches to choose from", () => {
  const hydra = { id: "h", name: "Hydra Arena A", lat: 36.7441, lng: 3.0418 };
  const kouba = { id: "k", name: "Kouba Five", lat: 36.7274, lng: 3.0869 };
  const seafront = { id: "s", name: "Seafront", lat: 35.7089, lng: -0.6396 };
  const nowhere = { id: "n", name: "Far away", lat: 30, lng: 0 };

  it("are those of the Team's city first, then of the Captain's other cities, by name", () => {
    expect(hostingCities("ALGIERS", ["ORAN", "ALGIERS"])).toEqual(["ALGIERS", "ORAN"]);
    expect(pitchesToHost([seafront, kouba, nowhere, hydra], ["ALGIERS", "ORAN"])).toEqual([
      { city: "ALGIERS", pitches: [hydra, kouba] },
      { city: "ORAN", pitches: [seafront] },
    ]);
    expect(pitchesToHost([seafront], ["ALGIERS"])).toEqual([]);
  });
});

describe("who can host", () => {
  it("says why a Player can't yet", () => {
    expect(HOSTING_REFUSAL).toEqual({
      NOT_A_CAPTAIN: "Only the Captain of a Team can host a tournament.",
      NO_VERIFIED_RESULT: "To host a tournament, your Team needs a Verified Result first.",
      ALREADY_HOSTING: "You can host one tournament at a time.",
    });
  });
});

describe("the proposal's page", () => {
  const status = (value: TournamentProposal["status"], declineReason: string | null = null) => proposalStatus({ status: value, declineReason });

  it("says who has to answer, or how it ended", () => {
    expect(status("PROPOSED")).toMatchObject({ word: "Waiting for the Pitch Owner", kind: "waiting" });
    expect(status("OFFERED")).toEqual({ word: "You have an offer", kind: "score-due", detail: "Its times are held for you until you answer." });
    expect(status("DECLINED", "The Pitch is closed in February")).toEqual({
      word: "Declined",
      kind: "closed",
      detail: "“The Pitch is closed in February”",
    });
    expect(status("REFUSED")).toEqual({ word: "Over", kind: "closed", detail: "You refused the offer or took the proposal back." });
    expect(status("EXPIRED")).toEqual({ word: "Expired", kind: "closed", detail: "There was no answer in time." });
  });

  it("counts down to whoever has to answer", () => {
    const left = (value: TournamentProposal["status"], respondBy: string | null) => proposalCountdown({ status: value, respondBy }, now);
    expect(left("PROPOSED", "2027-02-03T15:00:00.000Z")).toEqual({
      remainingMs: 51 * HOUR_MS,
      totalMs: 72 * HOUR_MS,
      label: "The Pitch Owner has 2 d 3 h left to answer · Wed 3 Feb, 16:00",
    });
    expect(left("OFFERED", "2027-02-02T12:00:00.000Z")).toEqual({
      remainingMs: 24 * HOUR_MS,
      totalMs: 48 * HOUR_MS,
      label: "You have 1 d 0 h left to answer · Tomorrow, 13:00",
    });
    expect(left("OFFERED", "2027-02-01T12:00:00.000Z")).toMatchObject({ remainingMs: 0, label: "The time to answer is over" });
    expect(left("DECLINED", null)).toBeNull();
  });

  it("sums up the days the Host asked for", () => {
    const days = { firstDay: "2027-02-15", lastDay: "2027-02-28" };
    expect(proposedDaysWords({ ...days, weekdays: [0, 1, 2, 3, 4, 5, 6] })).toEqual({ dates: "Mon 15 Feb to Sun 28 Feb", evenings: "Any evening" });
    expect(proposedDaysWords({ ...days, weekdays: [0, 5, 6] }).evenings).toBe("Friday, Saturday and Sunday");
  });

  it("divides the Price by the places, in whole dinars that cover it", () => {
    expect(offerPrice({ priceAmountMinor: 7_500_000 }, 8)).toEqual({ total: "75,000 DZD", share: "9,375 DZD for each of 8 places" });
    expect(offerPrice({ priceAmountMinor: 10_000_000 }, 16).share).toBe("6,250 DZD for each of 16 places");
    expect(offerPrice({ priceAmountMinor: 1_000_100 }, 8).share).toBe("1,251 DZD for each of 8 places");
    expect(offerPrice({ priceAmountMinor: 0 }, 8)).toEqual({ total: "Free", share: null });
  });

  it("lists every match by evening, with its Pitch when there are several", () => {
    const planned = (number: number, startAt: string, rest: object) => ({
      number, stage: "GROUP", group: "A", home: "A1", away: "A2", pitchId: "h", startAt, endAt: new Date(Date.parse(startAt) + 3_600_000).toISOString(), ...rest,
    });
    const offer = {
      matches: [
        planned(13, "2027-02-12T19:00:00.000Z", { stage: "SEMI_FINAL", group: null }),
        planned(14, "2027-02-12T20:00:00.000Z", { stage: "SEMI_FINAL", group: null }),
        planned(2, "2027-02-08T23:30:00.000Z", { group: "B", pitchId: "k" }),
        planned(1, "2027-02-08T20:00:00.000Z", {}),
      ],
      pitches: [{ id: "h", name: "Hydra Arena A", address: "" }, { id: "k", name: "Kouba Five", address: "" }],
    } as unknown as NonNullable<TournamentProposal["offer"]>;
    expect(offerDays(offer)).toEqual([
      {
        date: "Mon 8 Feb",
        matches: [
          { number: 1, time: "21:00–22:00", what: "Group A · Hydra Arena A" },
          { number: 2, time: "00:30–01:30", what: "Group B · Kouba Five · Tue 9 Feb, after midnight" },
        ],
      },
      {
        date: "Fri 12 Feb",
        matches: [
          { number: 13, time: "20:00–21:00", what: "Semi-final 1 · Hydra Arena A" },
          { number: 14, time: "21:00–22:00", what: "Semi-final 2 · Hydra Arena A" },
        ],
      },
    ]);
    expect(offerDays({ ...offer, pitches: offer.pitches.slice(0, 1) })[0]!.matches[0]!.what).toBe("Group A");
  });
});

/** Mon 8 Feb 2027, 21:00 in Algiers, so entries close by Sat 6 Feb, 21:00. */
const firstKickOff = "2027-02-08T20:00:00.000Z";

describe("opening entries", () => {
  const values = { ...entryTermsDefaults(firstKickOff), entryFee: "4 000", prize: " A trophy ", note: " " };
  const problemsOf = (rest: Partial<typeof values>) => {
    const check = checkEntryTerms({ ...values, ...rest }, firstKickOff, now);
    return check.ok ? [] : check.problems;
  };

  it("lets entries close as late as they can, 48 hours before the first match", () => {
    expect(latestClosing(firstKickOff)).toBe("2027-02-06T20:00:00.000Z");
    expect(checkEntryTerms(values, firstKickOff, now)).toEqual({
      ok: true,
      input: { entryFeeAmountMinor: 400_000, prize: "A trophy", closesAt: "2027-02-06T20:00:00.000Z" },
    });
    expect(checkEntryTerms({ ...values, note: " Bring two shirts. " }, firstKickOff, now)).toMatchObject({ input: { note: "Bring two shirts." } });
  });

  it("says what to fix, field by field", () => {
    for (const entryFee of ["", "4,5", "-10", "free", "99999999999"]) {
      expect(problemsOf({ entryFee })).toEqual([{ field: "entryFee", message: "Enter the Entry Fee in whole dinars. It can be 0." }]);
    }
    expect(problemsOf({ entryFee: "0" })).toEqual([]);
    expect(problemsOf({ prize: " " })).toEqual([{ field: "prize", message: "Say what the winner gets." }]);
    expect(problemsOf({ prize: "a".repeat(281) })).toEqual([{ field: "prize", message: "Use 280 characters or fewer." }]);
    expect(problemsOf({ note: "a".repeat(281) })).toEqual([{ field: "note", message: "Use 280 characters or fewer." }]);
    expect(problemsOf({ closesTime: "21:30" })).toEqual([{ field: "closesAt", message: "Choose Sat 6 Feb, 21:00 or earlier." }]);
    expect(problemsOf({ closesDay: "2027-02-01", closesTime: "13:00" })).toEqual([{ field: "closesAt", message: "Choose a time that hasn't passed." }]);
  });

  it("offers every day until the last one entries can close on", () => {
    expect(closingDayChoices(values, firstKickOff, now).map(({ label }) => label)).toEqual([
      "Mon 1 Feb", "Tue 2 Feb", "Wed 3 Feb", "Thu 4 Feb", "Fri 5 Feb", "Sat 6 Feb",
    ]);
    // Entries that closed on Sunday keep their day until the Host chooses another.
    expect(closingDayChoices({ closesDay: "2027-01-31" }, firstKickOff, now)[0]!.label).toBe("Sun 31 Jan");
  });
});

const entry = (id: string, rest: Partial<TournamentEntry> = {}): TournamentEntry =>
  ({ id, state: "ASKED", paymentStatus: "UNPAID", askedAt: `2027-01-2${id}T10:00:00.000Z`, team: { id: `t${id}`, name: `Team ${id}` }, ...rest }) as TournamentEntry;
const accepted = (count: number, from = 1) => Array.from({ length: count }, (_, i) => entry(String(from + i), { state: "ACCEPTED" }));

const hosted = {
  name: "Kouba Winter Cup",
  status: "OPEN",
  hostId: "host",
  pitchOwnerId: "owner",
  places: 8,
  entryFeeAmountMinor: 400_000,
  prize: "A trophy",
  note: null,
  createdAt: "2027-01-20T10:00:00.000Z",
  closesAt: "2027-02-05T20:00:00.000Z",
  matches: [{ startAt: firstKickOff, endAt: "2027-02-08T21:00:00.000Z" }],
} as unknown as Tournament;

describe("changing a tournament", () => {
  const values = entryTermsOf(hosted);
  const all = { fee: true, closing: true };

  it("sends only what changed", () => {
    expect(checkTournamentEdit(values, hosted, all, now)).toEqual({ ok: true, input: {} });
    expect(checkTournamentEdit({ ...values, name: "Kouba Cup", entryFee: "3000", note: "Bring two shirts." }, hosted, all, now)).toEqual({
      ok: true,
      input: { name: "Kouba Cup", entryFeeAmountMinor: 300_000, note: "Bring two shirts." },
    });
    expect(checkTournamentEdit({ ...values, closesDay: "2027-02-06" }, hosted, all, now)).toEqual({
      ok: true,
      input: { closesAt: "2027-02-06T20:00:00.000Z" },
    });
    expect(checkTournamentEdit({ ...values, note: "" }, { ...hosted, note: "Bring two shirts." }, all, now)).toEqual({ ok: true, input: { note: null } });
  });

  it("leaves out what can't change any more, and a closing date that has passed", () => {
    const changed = { ...values, name: "KC", entryFee: "", prize: "", closesDay: "2027-02-20" };
    expect(checkTournamentEdit(changed, hosted, { fee: false, closing: false }, now)).toEqual({
      ok: false,
      problems: [{ field: "name", message: "Use 3 to 80 characters." }],
    });
    const closed = { ...hosted, closesAt: "2027-01-31T20:00:00.000Z" };
    expect(checkTournamentEdit({ ...entryTermsOf(closed), prize: "A cup" }, closed, all, now)).toEqual({ ok: true, input: { prize: "A cup" } });
  });

  it("keeps the Entry Fee and the prize once a Team counts on them, and the closing date once the draw is made or near", () => {
    expect(editableTerms(hosted, [entry("1")], now)).toEqual(all);
    expect(editableTerms(hosted, accepted(1), now)).toEqual({ fee: false, closing: true });
    expect(editableTerms(hosted, [entry("1", { state: "WITHDRAWN", paymentStatus: "PAID_AT_VENUE" })], now)).toEqual({ fee: false, closing: true });
    expect(editableTerms({ ...hosted, status: "DRAWN" }, [], now)).toEqual({ fee: true, closing: false });
    expect(editableTerms(hosted, [], new Date("2027-02-06T20:00:00Z"))).toEqual({ fee: true, closing: false });
  });
});

describe("the Host's part of the page", () => {
  const board = (teams: number, at: string, rest: Partial<Tournament> = {}) => hostBoard({ ...hosted, ...rest }, accepted(teams), new Date(at));

  it("counts down to the end of entries, then to the draw", () => {
    expect(board(3, "2027-02-01T12:00:00Z")).toEqual({
      title: "Entries are open",
      detail: "Accept at least 6 Teams for the draw. 3 are in.",
      countdown: { remainingMs: 104 * HOUR_MS, totalMs: 394 * HOUR_MS, label: "Entries close in 4 d 8 h · Fri 5 Feb, 21:00" },
      canDraw: false,
    });
    expect(board(6, "2027-02-01T12:00:00Z")?.detail).toBe("6 Teams are in, enough for the draw. You make it once entries close.");
    expect(board(6, hosted.closesAt)).toEqual({
      title: "Make the draw",
      detail: "6 Teams are in. If you don't make it in time, FootConnect does.",
      countdown: { remainingMs: 12 * HOUR_MS, totalMs: 12 * HOUR_MS, label: "12 h 0 min left · Tomorrow, 09:00" },
      canDraw: true,
    });
  });

  it("says what saves a tournament with too few Teams, while something can", () => {
    expect(board(1, hosted.closesAt)).toEqual({
      title: "Too few Teams for the draw",
      detail: "It needs 6, and 1 is in. Change when entries close to accept more, or FootConnect cancels the tournament.",
      countdown: { remainingMs: 12 * HOUR_MS, totalMs: 12 * HOUR_MS, label: "12 h 0 min left · Tomorrow, 09:00" },
      canDraw: false,
    });
    const latest = latestClosing(firstKickOff);
    expect(board(5, latest, { closesAt: latest })?.detail).toBe(
      "It needs 6, and 5 are in. The first match is less than 48 hours away, so entries can't open again, and FootConnect cancels the tournament.",
    );
  });

  it("has nothing to decide once the draw is made", () => {
    expect(board(6, "2027-02-06T00:00:00Z", { status: "DRAWN" })).toBeNull();
    expect(board(6, "2027-02-06T00:00:00Z", { status: "CANCELLED" })).toBeNull();
  });

  it("lists the Teams that wait by when they asked, those that are in, and those with something to pay back", () => {
    const [late, early] = [entry("5"), entry("3")];
    const left = entry("4", { state: "REMOVED", paymentStatus: "PAID_AT_VENUE" });
    const gone = entry("6", { state: "WITHDRAWN" });
    const [isIn] = accepted(1);
    expect(hostEntries([late, left, gone, isIn!, early])).toEqual({ waiting: [early, late], accepted: [isIn], paidAndOut: [left] });
    const paidAndIn = entry("7", { state: "ACCEPTED", paymentStatus: "PAID_AT_VENUE" });
    expect(hostEntries([paidAndIn]).paidAndOut).toEqual([]);
    expect(hostEntries([paidAndIn], "CANCELLED").paidAndOut).toEqual([paidAndIn]);
  });
});

describe("the tournament a Player hosts, in Play", () => {
  const row = (current: Parameters<typeof hostedRow>[0]) => hostedRow(current, now);
  const base = { id: "t", name: "Kouba Winter Cup" };

  it("says what it waits for, and which page it opens", () => {
    expect(row({ ...base, status: "PROPOSED", respondBy: "2027-02-04T12:00:00.000Z" })).toEqual({
      word: "Waiting for the Pitch Owner",
      kind: "waiting",
      detail: "By Thu 4 Feb, 13:00",
      page: "TournamentProposal",
    });
    expect(row({ ...base, status: "OFFERED", respondBy: "2027-02-02T12:00:00.000Z" })).toEqual({
      word: "You have an offer",
      kind: "score-due",
      detail: "Due in 24 h · Tomorrow, 13:00",
      page: "TournamentProposal",
    });
    expect(row({ ...base, status: "OPEN", respondBy: null })).toMatchObject({ word: "You're the Host", page: "Tournament" });
  });
});

describe("the Price on the tournament's page", () => {
  it("says whether the Host still owes it", () => {
    const price = (paymentStatus: "UNPAID" | "PAID_AT_VENUE" | "WAIVED", amountMinor = 7_500_000) => priceWords({ amountMinor, paymentStatus });
    expect(price("UNPAID")).toBe("75,000 DZD, not paid yet");
    expect(price("PAID_AT_VENUE")).toBe("75,000 DZD, paid");
    expect(price("WAIVED")).toBe("Waived by the Pitch Owner");
    expect(price("UNPAID", 0)).toBe("Free");
  });
});

describe("the Teams a Host answers", () => {
  it("says what helps to decide", () => {
    const reliability = { percentage: 92, label: "RELIABLE", completed: 11, lateCancellations: 1, noShows: 0 } as unknown as TournamentEntry["team"]["reliability"];
    const team = { division: 4, strength: 1240, reliability } as unknown as TournamentEntry["team"];
    expect(entrantWords(team)).toEqual(["Gold Division", "Strength 1240", "92% reliable"]);
    expect(entrantWords({ ...team, division: null })[0]).toBe("Unranked");
  });

  it("says where each Entry Fee stands, and how it can be marked", () => {
    const [unpaid, paid, waived] = (["UNPAID", "PAID_AT_VENUE", "WAIVED"] as const).map((paymentStatus) => entry("1", { state: "ACCEPTED", paymentStatus }));
    expect([unpaid, paid, waived].map((e) => feeWords(e!, 400_000))).toEqual(["4,000 DZD, not paid yet", "4,000 DZD, paid", "Entry Fee waived"]);
    expect(feeActions(unpaid!, "OPEN")).toEqual([
      { label: "Mark as paid", paymentStatus: "PAID_AT_VENUE" },
      { label: "Waive", paymentStatus: "WAIVED" },
    ]);
    expect(feeActions(paid!, "DRAWN")).toEqual([{ label: "Mark as not paid", paymentStatus: "UNPAID" }]);
    expect(feeActions(waived!, "OPEN")).toEqual([{ label: "Mark as not paid", paymentStatus: "UNPAID" }]);
    // Once it's cancelled there is nothing left to collect, only to give back.
    expect(feeActions(unpaid!, "CANCELLED")).toEqual([]);
    expect(feeActions(paid!, "CANCELLED")).toHaveLength(1);
  });
});

describe("what a Host reads before something that can't be undone", () => {
  const paid = entry("1", { state: "ACCEPTED", paymentStatus: "PAID_AT_VENUE" });

  it("the draw: who is in, who is declined and which matches go", () => {
    expect(drawWords(hosted, [...accepted(7), entry("8")])).toBe(
      "FootConnect puts the strongest Teams in different groups, and the rest at random. Nobody can change or repeat it. 7 Teams are in. 1 Team still waiting is declined. 1 place is empty, so 3 matches are dropped.",
    );
    expect(drawWords(hosted, accepted(8))).toBe(
      "FootConnect puts the strongest Teams in different groups, and the rest at random. Nobody can change or repeat it. 8 Teams are in.",
    );
  });

  it("cancelling: who to pay back, and the Price", () => {
    const t = { ...hosted, price: { amountMinor: 7_500_000, paymentStatus: "UNPAID" } } as Tournament;
    expect(cancelLines(t, [paid, entry("2", { state: "REMOVED", paymentStatus: "PAID_AT_VENUE" }), entry("3")])).toEqual([
      "Its times are free again, and no Team's reliability changes.",
      "Team 1 and Team 2 paid you the Entry Fee. Give it back to them: FootConnect doesn't.",
      "You still owe the Pitch Owner the Price of 75,000 DZD, unless they waive it.",
    ]);
    expect(cancelLines({ ...t, price: { amountMinor: 7_500_000, paymentStatus: "PAID_AT_VENUE" } }, [])[1]).toBe(
      "The Price of 75,000 DZD is marked as paid. Getting it back is between you and the Pitch Owner.",
    );
    expect(cancelLines({ ...t, price: { amountMinor: 7_500_000, paymentStatus: "WAIVED" } }, [])).toHaveLength(1);
  });

  it("asks for a reason, for the Teams to read", () => {
    expect(checkReason(" Too few Teams ")).toEqual({ ok: true, input: { reason: "Too few Teams" } });
    expect(checkReason(" ")).toEqual({ ok: false, problems: [{ field: "reason", message: "Give a reason." }] });
    expect(checkReason("a".repeat(281))).toEqual({ ok: false, problems: [{ field: "reason", message: "Use 280 characters or fewer." }] });
  });

  it("removing a Team: its place, and its Entry Fee", () => {
    expect(removeLines(hosted, paid, now)).toEqual([
      "Its place is free for another Team. Team 1 can't ask to enter again, and its reliability doesn't change.",
      "It paid you the Entry Fee. Give it back: FootConnect doesn't.",
    ]);
    expect(removeLines(hosted, accepted(1)[0]!, new Date(hosted.closesAt))).toEqual([
      "Its place stays empty while entries are closed. Team 1 can't ask to enter again, and its reliability doesn't change.",
    ]);
  });
});

describe("the pages after entries open", () => {
  const [play, proposal, form] = [{ name: "PlayHome" }, { name: "TournamentProposal", params: { proposalId: "t" } }, { name: "OpenEntries", params: { proposalId: "t" } }];
  it("end on the tournament, without the proposal it was", () => {
    const tournament = { name: "Tournament", params: { tournamentId: "t" } };
    expect(tournamentOpenedRoutes([play!, proposal!, form!], "t")).toEqual([play, tournament]);
    expect(tournamentOpenedRoutes([{ name: "HomeMain" }, { name: "Notifications" }, proposal!, form!], "t")).toEqual([{ name: "HomeMain" }, { name: "Notifications" }, tournament]);
  });
});
