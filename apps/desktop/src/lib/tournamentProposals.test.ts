import { describe, expect, it } from "vitest";
import type { GameOption, PitchDetail, TournamentProposal, TournamentSchedule } from "@footconnect/shared";
import { checkScheduleOptions } from "./newTournament";
import { answeredCopy, checkOffer, earliestClosing, heldMatches, offerCloses, offerForm, offerStartNote, offerTotal, pitchesInCity, proposalDays, proposalsToAnswer } from "./tournamentProposals";

const NOW = new Date("2027-02-01T10:10:00Z"); // 11:10 in Algiers
const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";

const option = (format: GameOption["format"], durationMinutes: number, dzd: number, isActive = true) =>
  ({ format, durationMinutes, price: { amountMinor: dzd * 100, currency: "DZD" }, isActive }) as GameOption;
const pitch = (id: string, name: string, gameOptions: GameOption[]) => ({ id, name, gameOptions }) as PitchDetail;
const pitchA = pitch(A, "Hydra A", [
  option("FIVE_A_SIDE", 30, 2000, false),
  option("FIVE_A_SIDE", 90, 5500),
  option("FIVE_A_SIDE", 60, 4000),
  option("SEVEN_A_SIDE", 30, 6000),
]);
const pitchB = pitch(B, "Hydra B", [option("FIVE_A_SIDE", 60, 3000)]);

const proposal = {
  id: "t1",
  name: "Hydra Cup",
  format: "FIVE_A_SIDE",
  places: 8,
  firstDay: "2027-02-08",
  lastDay: "2027-02-21",
  weekdays: [4, 5, 6],
  status: "PROPOSED",
  respondBy: "2027-02-04T10:00:00.000Z",
  pitch: { id: A, name: "Hydra A", address: "Hydra" },
  offer: null,
} as unknown as TournamentProposal;

const match = (number: number, pitchId: string, startAt = "2027-02-11T18:00:00.000Z") =>
  ({ number, stage: "GROUP", group: "A", home: "A1", away: "A2", pitchId, startAt, endAt: new Date(Date.parse(startAt) + 3_600_000).toISOString() }) as TournamentSchedule["matches"][number];

describe("a proposal in words", () => {
  it("names the days and the evenings that suit the Host", () => {
    expect(proposalDays(proposal)).toBe("Mon, Feb 8 to Sun, Feb 21, on Thursday, Friday and Saturday");
    expect(proposalDays({ ...proposal, weekdays: [5] })).toBe("Mon, Feb 8 to Sun, Feb 21, on Friday");
    expect(proposalDays({ ...proposal, weekdays: [6, 0, 1, 2, 3, 4, 5] })).toBe("Mon, Feb 8 to Sun, Feb 21, any evening");
  });

  it("says why there is no offer to make any more", () => {
    const answered = (status: TournamentProposal["status"]) => answeredCopy({ ...proposal, host: { displayName: "Yacine Brahimi" }, status });
    expect(answered("OFFERED")).toEqual({
      title: "Your offer is sent",
      detail: "Yacine Brahimi can answer until Thu, Feb 4, 11:00. To change the offer, withdraw it first.",
    });
    expect(answered("CONFIRMED").detail).toBe("Yacine Brahimi took your offer for Hydra Cup.");
    expect(answered("EXPIRED").detail).toBe("Nobody answered in time.");
    expect(answered("REFUSED").detail).toBe("Yacine Brahimi refused your offer or took the proposal back.");
  });

  it("counts only those that wait for the Pitch Owner", () => {
    expect(proposalsToAnswer(undefined)).toEqual([]);
    expect(proposalsToAnswer([{ ...proposal, id: "offered", status: "OFFERED" }, proposal]).map((p) => p.id)).toEqual(["t1"]);
  });
});

describe("the offer's schedule", () => {
  it("can use the Pitches in the Host's City, wherever their address says they are", () => {
    const hydra = { city: "Algiers", lat: 36.7441, lng: 3.0418 };
    const hussein = { city: "Hussein Dey", lat: 36.7394, lng: 3.0956 };
    const seafront = { city: "Oran", lat: 35.7089, lng: -0.6396 };
    expect(pitchesInCity([hydra, seafront, hussein], "ALGIERS")).toEqual([hydra, hussein]);
    expect(pitchesInCity([hydra, seafront, hussein], "ORAN")).toEqual([seafront]);
  });

  it("starts from what the Host asked for, with the shortest Game Option of their Pitch", () => {
    expect(offerForm(proposal, [pitchB, pitchA], NOW)).toMatchObject({
      name: "Hydra Cup",
      format: "FIVE_A_SIDE",
      places: 8,
      durationMinutes: 60,
      pitchIds: [A],
      firstDay: "2027-02-08",
      lastDay: "2027-02-21",
      weekdays: [4, 5, 6],
    });
  });

  it("takes entries to close once the Host's 48 hours are over, with time left to send the offer", () => {
    const check = checkScheduleOptions(offerForm(proposal, [pitchA], NOW));
    // 48 hours and 1 more, on the next half-hour.
    expect(check).toMatchObject({ ok: true, input: { closesAt: "2027-02-03T11:30:00.000Z" } });
  });

  it("keeps that time ahead while the owner works on the offer, and still takes a match at the API's own limit", () => {
    const later = new Date(NOW.getTime() + 2 * 3_600_000);
    expect(offerCloses(later)).toEqual({ closesDay: "2027-02-03", closesTime: "14:30" });
    // 48 hours to the minute, on the next half-hour: matches start on one.
    expect(earliestClosing(later)).toBe("2027-02-03T12:30:00.000Z");
  });

  it("says from when a match can start, and why", () => {
    expect(offerStartNote(offerForm(proposal, [pitchA], NOW))).toBe(
      "FootConnect proposes no match before Fri, Feb 5, 12:30: the Host has 48 hours to answer, and entries close 48 hours before the first match.",
    );
  });

  it("has an hour's match when the Pitch has no Game Option left in the Format", () => {
    expect(offerForm(proposal, [pitch(A, "Hydra A", [])], NOW).durationMinutes).toBe(60);
  });
});

describe("the offer's Price", () => {
  it("starts as the total of the Game Options, each match at its own Pitch", () => {
    const matches = [match(1, A), match(2, A), match(3, B)];
    expect(offerTotal(matches, [pitchA, pitchB], { format: "FIVE_A_SIDE", durationMinutes: 60 })).toEqual({ amountMinor: 1_100_000, without: [] });
    // Nothing to start from: the owner has to set it.
    expect(offerTotal(matches, [pitchA, pitchB], { format: "FIVE_A_SIDE", durationMinutes: 90 })).toEqual({ amountMinor: null, without: ["Hydra B"] });
  });

  it("is in whole dinars, and can be 0", () => {
    expect(checkOffer({ price: "110 000", durationMinutes: 60 })).toEqual({ durationMinutes: 60, priceAmountMinor: 11_000_000 });
    expect(checkOffer({ price: "0", durationMinutes: 60 })).toEqual({ durationMinutes: 60, priceAmountMinor: 0 });
    for (const price of ["", "free", "99999999999"]) expect(checkOffer({ price, durationMinutes: 60 })).toBeNull();
  });
});

describe("the times an offer holds", () => {
  const range = { from: "2027-02-07T23:00:00.000Z", to: "2027-02-14T23:00:00.000Z" };
  const offered = {
    ...proposal,
    status: "OFFERED",
    offer: { durationMinutes: 60, priceAmountMinor: 0, currency: "DZD", pitches: [], matches: [match(1, A), match(2, B, "2027-02-10T18:00:00.000Z"), match(3, A, "2027-02-18T18:00:00.000Z")] },
  } as unknown as TournamentProposal;

  it("are those in the range, in order, each with a name", () => {
    expect(heldMatches([proposal, offered], range)).toMatchObject([
      { id: "t1:2", pitchId: B, title: "Group A, match 2" },
      { id: "t1:1", pitchId: A, title: "Group A, match 1", startAt: "2027-02-11T18:00:00.000Z", endAt: "2027-02-11T19:00:00.000Z" },
    ]);
  });
});
