import type { BookingDetailDto, MatchChallengeSummary } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import { presentBookingArea } from "./booking-flow";
import { bookStepFor, bookingSectionWords, bookingViewerFor, otherTeamName, challengeHeading, challengeSide, challengeStatus, whoBooks } from "./challenge-words";

const now = new Date("2026-12-11T20:00:00Z");
const organizerId = "0b8e4f2a-3c1d-4e5f-8a9b-1c2d3e4f5a6b";
const atlas = { id: "11111111-1111-4111-8111-111111111111", name: "Atlas Hydra FC", logoUrl: null, elo: 1011 };
const kouba = { id: "22222222-2222-4222-8222-222222222222", name: "Kouba Stars", logoUrl: null, elo: 990 };
const elBiar = { id: "33333333-3333-4333-8333-333333333333", name: "El Biar Sporting", logoUrl: null, elo: 1020 };

function challenge(from: typeof atlas, to: typeof atlas, extra: Partial<MatchChallengeSummary> = {}): MatchChallengeSummary {
  return {
    id: "44444444-4444-4444-8444-444444444444",
    challengerTeamId: from.id,
    opponentTeamId: to.id,
    challengerTeam: from,
    opponentTeam: to,
    challengerAvailabilityId: "55555555-5555-4555-8555-555555555555",
    opponentAvailabilityId: "66666666-6666-4666-8666-666666666666",
    organizerUserId: organizerId,
    format: "FIVE_A_SIDE",
    startAt: "2026-12-17T18:00:00Z",
    endAt: "2026-12-17T19:00:00Z",
    approximateArea: { lat: 36.75, lng: 3.06 },
    radiusKm: 15,
    responseDeadline: "2026-12-14T19:27:00Z",
    bookingDeadline: null,
    status: "PENDING",
    message: null,
    respondedAt: null,
    cancelledAt: null,
    createdAt: "2026-12-11T10:00:00Z",
    updatedAt: "2026-12-11T10:00:00Z",
    availableActions: [],
    ...extra,
  };
}

const fromKouba = challenge(kouba, atlas);
const toElBiar = challenge(atlas, elBiar);
const accepted = { ...toElBiar, status: "ACCEPTED" as const, bookingDeadline: "2026-12-14T19:27:00Z" };

const booking = {
  status: "PENDING_OWNER_CONFIRMATION",
  startAt: "2026-12-17T18:00:00Z",
  endAt: "2026-12-17T19:00:00Z",
  priceAmountMinor: 600000,
  currency: "DZD",
  paymentStatus: "UNPAID",
  ownerResponseDeadline: "2026-12-12T08:00:00Z",
  cancellationReason: null,
  pitch: { name: "Hydra Arena", address: "12 Rue Hydra" },
} as unknown as BookingDetailDto;
const bookingDeadline = "2026-12-14T19:27:00Z";
const view = (b: BookingDetailDto | null, viewer: "organizer" | "member" = "organizer", deadline = bookingDeadline) =>
  presentBookingArea({ booking: b, viewer, bookingDeadline: deadline, now });
const waitingView = view(booking);
const declinedView = view({ ...booking, status: "DECLINED" } as BookingDetailDto);

describe("challenge words", () => {
  it("knows which side of the challenge the viewer is on", () => {
    expect(challengeSide(fromKouba, new Set([atlas.id]))).toBe("received");
    expect(challengeSide(toElBiar, new Set([atlas.id]))).toBe("sent");
  });

  it("asks for an answer on a pending received challenge", () => {
    expect(challengeStatus(fromKouba, "received", now)).toEqual({
      kind: "waiting",
      label: "Answer by Mon 14 Dec, 20:27",
      line: "Waiting for your answer · Answer by Mon 14 Dec, 20:27",
    });
  });

  it("says who the sender waits for", () => {
    expect(challengeStatus(toElBiar, "sent", now).line).toBe("Waiting for El Biar Sporting to answer · By Mon 14 Dec, 20:27");
  });

  it("says Accepted, and Book a Pitch only when the queue asks for it", () => {
    expect(challengeStatus(accepted, "sent", now).label).toBe("Accepted");
    expect(challengeStatus(accepted, "sent", now, { verb: "Book a Pitch", deadline: "2026-12-14T19:27:00Z" }).label).toBe(
      "Accepted · Book a Pitch by Mon 14 Dec, 20:27",
    );
  });

  it("shows declined, cancelled and expired challenges as closed", () => {
    expect(challengeStatus({ ...toElBiar, status: "DECLINED" }, "sent", now)).toMatchObject({ kind: "closed", label: "Declined" });
    expect(challengeStatus({ ...toElBiar, status: "CANCELLED" }, "sent", now)).toMatchObject({ kind: "closed", label: "Cancelled" });
    expect(challengeStatus({ ...toElBiar, status: "EXPIRED" }, "sent", now)).toMatchObject({ kind: "closed", label: "Expired" });
  });

  it("stops asking for an answer once the response deadline has passed", () => {
    expect(challengeStatus(fromKouba, "received", new Date("2026-12-14T19:27:00Z"))).toMatchObject({
      kind: "closed",
      label: "Expired",
    });
  });

  it("names the other Team in the heading", () => {
    expect(challengeHeading(fromKouba, "received")).toBe("Challenge from Kouba Stars");
    expect(challengeHeading(toElBiar, "sent")).toBe("Challenge to El Biar Sporting");
  });

  it("says who books and by when", () => {
    expect(whoBooks(accepted, organizerId, now)).toBe("You book the Pitch by Mon 14 Dec, 20:27");
    expect(whoBooks(accepted, "someone-else", now)).toBe("Atlas Hydra FC books the Pitch by Mon 14 Dec, 20:27");
  });

  it("words a Booking waiting for the Pitch Owner, with both deadlines", () => {
    expect(bookingSectionWords(waitingView, { booking, bookingDeadline, now })).toEqual({
      kind: "waiting",
      label: "Waiting for the Pitch Owner",
      line: "The Pitch Owner of Hydra Arena answers by Tomorrow, 09:00. If they decline or don't answer, you can book again until Mon 14 Dec, 20:27.",
    });
  });

  it("offers Book again in words after a decline", () => {
    expect(bookingSectionWords(declinedView, { booking, bookingDeadline, now })).toEqual({
      kind: "closed",
      label: "Declined",
      line: "The Pitch Owner declined. You can book again until Mon 14 Dec, 20:27.",
    });
  });

  it("tells the other Captain the Organizer books again", () => {
    const declined = { ...booking, status: "DECLINED" } as BookingDetailDto;
    expect(bookingSectionWords(view(declined, "member"), { booking: declined, bookingDeadline, now }).line).toBe(
      "The Pitch Owner declined. The Organizer can book again until Mon 14 Dec, 20:27.",
    );
  });

  it("words a confirmed Booking, no Booking yet, and a passed booking deadline", () => {
    const confirmed = { ...booking, status: "CONFIRMED" } as BookingDetailDto;
    expect(bookingSectionWords(view(confirmed), { booking: confirmed, bookingDeadline, now })).toMatchObject({
      kind: "confirmed",
      label: "Confirmed",
    });
    expect(bookingSectionWords(view(null), { booking: null, bookingDeadline, now })).toEqual({
      kind: "waiting",
      label: "No Pitch booked yet",
      line: "Book a Pitch by Mon 14 Dec, 20:27.",
    });
    const passed = "2026-12-11T19:00:00Z";
    expect(bookingSectionWords(view(null, "organizer", passed), { booking: null, bookingDeadline: passed, now })).toEqual({
      kind: "closed",
      label: "Deadline passed",
      line: "No Pitch was booked by Today, 20:00.",
    });
  });
});

describe("bookStepFor", () => {
  const item = (type: "CAPTAIN_BOOK" | "CAPTAIN_BOOK_AGAIN" | "CAPTAIN_ANSWER", challengeId: string, deadline?: string) => ({
    id: `${type}:${challengeId}`,
    type,
    challengeId,
    title: "",
    deadline,
    canAct: true,
    createdAt: "2026-12-10T10:00:00Z",
  });

  it("finds the Book a Pitch or Book again step for this challenge", () => {
    const items = [item("CAPTAIN_ANSWER", "c1", "2026-12-12T10:00:00Z"), item("CAPTAIN_BOOK", "c2", "2026-12-14T19:27:00Z")];
    expect(bookStepFor(items, "c2")).toEqual({ verb: "Book a Pitch", deadline: "2026-12-14T19:27:00Z" });
    expect(bookStepFor([item("CAPTAIN_BOOK_AGAIN", "c2", "2026-12-14T19:27:00Z")], "c2")?.verb).toBe("Book again");
  });

  it("has nothing to add for an answer, another challenge, or a step without a deadline", () => {
    expect(bookStepFor([item("CAPTAIN_ANSWER", "c2", "2026-12-12T10:00:00Z")], "c2")).toBeUndefined();
    expect(bookStepFor([item("CAPTAIN_BOOK", "c1", "2026-12-12T10:00:00Z")], "c2")).toBeUndefined();
    expect(bookStepFor([item("CAPTAIN_BOOK", "c2")], "c2")).toBeUndefined();
    expect(bookStepFor(undefined, "c2")).toBeUndefined();
  });
});

describe("otherTeamName and bookingViewerFor", () => {
  it("names the Team on the other side", () => {
    expect(otherTeamName(fromKouba, "received")).toBe("Kouba Stars");
    expect(otherTeamName(toElBiar, "sent")).toBe("El Biar Sporting");
  });

  it("says whether the viewer books, captains the other Team, or only plays", () => {
    expect(bookingViewerFor(accepted, organizerId, new Set())).toBe("organizer");
    expect(bookingViewerFor(accepted, "someone-else", new Set([accepted.opponentTeamId]))).toBe("opposing-captain");
    expect(bookingViewerFor(accepted, "someone-else", new Set([accepted.challengerTeamId]))).toBe("member");
    expect(bookingViewerFor(accepted, "someone-else", new Set())).toBe("member");
  });
});
