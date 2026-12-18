import type { BookingDetailDto, MatchChallengeSummary, ViewerActionQueueItem } from "@footconnect/shared";
import type { BookingAreaView, BookingViewer } from "./booking-flow";
import type { StatusKind } from "./status-words";
import { formatWhen } from "./time-words";

/** Which side of a challenge the viewer's Teams are on. */
export type ChallengeSide = "received" | "sent";

/** A status as the challenge screens show it: the badge's kind and word, and the longer line beside it. */
export interface StatusWords {
  kind: StatusKind;
  label: string;
  line: string;
}

export function challengeSide(c: MatchChallengeSummary, myTeamIds: ReadonlySet<string>): ChallengeSide {
  return myTeamIds.has(c.opponentTeamId) && !myTeamIds.has(c.challengerTeamId) ? "received" : "sent";
}

/** The Organizer's next step on an accepted challenge and its deadline, from the action queue. */
export interface BookStep {
  verb: string;
  deadline: string;
}

/** The Team on the other side of the challenge from the viewer. */
export function otherTeamName(c: MatchChallengeSummary, side: ChallengeSide): string {
  return side === "received" ? c.challengerTeam.name : c.opponentTeam.name;
}

/** Who the viewer is to the challenge's Booking: the Organizer, the other Team's Captain, or a Player. */
export function bookingViewerFor(
  c: MatchChallengeSummary,
  viewerUserId: string | undefined,
  captainTeamIds: ReadonlySet<string>,
): BookingViewer {
  if (viewerUserId !== undefined && viewerUserId === c.organizerUserId) return "organizer";
  return captainTeamIds.has(c.opponentTeamId) ? "opposing-captain" : "member";
}

/** "Challenge from Kouba Stars" or "Challenge to El Biar Sporting". */
export function challengeHeading(c: MatchChallengeSummary, side: ChallengeSide): string {
  return side === "received" ? `Challenge from ${otherTeamName(c, side)}` : `Challenge to ${otherTeamName(c, side)}`;
}

/**
 * The challenge's status in words. An accepted challenge says "Book a Pitch by …" only when the
 * action queue asks for it (`book`), since the challenge alone doesn't say whether it has a Booking.
 */
export function challengeStatus(
  c: MatchChallengeSummary,
  side: ChallengeSide,
  now: Date,
  book?: BookStep,
): StatusWords {
  const other = otherTeamName(c, side);
  switch (c.status) {
    case "PENDING": {
      if (Date.parse(c.responseDeadline) <= now.getTime()) {
        return { kind: "closed", label: "Expired", line: "No answer before the deadline." };
      }
      const by = formatWhen(c.responseDeadline, now);
      return side === "received"
        ? { kind: "waiting", label: `Answer by ${by}`, line: `Waiting for your answer · Answer by ${by}` }
        : { kind: "waiting", label: "Waiting for an answer", line: `Waiting for ${other} to answer · By ${by}` };
    }
    case "ACCEPTED": {
      const label = book ? `Accepted · ${book.verb} by ${formatWhen(book.deadline, now)}` : "Accepted";
      return { kind: "confirmed", label, line: label };
    }
    case "DECLINED":
      return {
        kind: "closed",
        label: "Declined",
        line: side === "received" ? "You declined the challenge." : `${other} declined the challenge.`,
      };
    case "CANCELLED":
      return {
        kind: "closed",
        label: "Cancelled",
        line: side === "sent" ? "You cancelled the challenge." : `${other} cancelled the challenge.`,
      };
    case "EXPIRED":
      return { kind: "closed", label: "Expired", line: "No answer before the deadline." };
  }
}

/** "You book the Pitch by …", or the Organizer's Team, for an accepted challenge. */
export function whoBooks(c: MatchChallengeSummary, viewerUserId: string, now: Date): string {
  const who = c.organizerUserId === viewerUserId ? "You book" : `${c.challengerTeam.name} books`;
  return c.bookingDeadline ? `${who} the Pitch by ${formatWhen(c.bookingDeadline, now)}` : `${who} the Pitch`;
}

/** The sentence about booking again after a Booking ends, for the Organizer or for the other Captain. */
function againSentence(view: BookingAreaView, bookingDeadline: string | null | undefined, now: Date): string {
  if (!bookingDeadline || Date.parse(bookingDeadline) <= now.getTime()) return "";
  const until = formatWhen(bookingDeadline, now);
  const organizer = view.actions.book || view.actions.bookAgain;
  return organizer ? ` You can book again until ${until}.` : ` The Organizer can book again until ${until}.`;
}

/** The Booking section's status on the challenge page, from `presentBookingArea`'s view. */
export function bookingSectionWords(
  view: BookingAreaView,
  ctx: { booking?: BookingDetailDto | null; bookingDeadline?: string | null; now: Date },
): StatusWords {
  const { booking, bookingDeadline, now } = ctx;
  const pitch = view.details?.pitchName ?? "the Pitch";
  switch (view.status) {
    case "book":
      return {
        kind: "waiting",
        label: "No Pitch booked yet",
        line: bookingDeadline
          ? `${view.actions.book ? "Book a Pitch" : "The Organizer books a Pitch"} by ${formatWhen(bookingDeadline, now)}.`
          : view.actions.book
            ? "Book a Pitch."
            : "The Organizer books a Pitch.",
      };
    case "waiting-for-owner": {
      const answers = booking ? ` answers by ${formatWhen(booking.ownerResponseDeadline, now)}` : " answers soon";
      const until = bookingDeadline ? ` until ${formatWhen(bookingDeadline, now)}` : "";
      const who = view.actions.cancel ? "you can" : "the Organizer can";
      return {
        kind: "waiting",
        label: "Waiting for the Pitch Owner",
        line: `The Pitch Owner of ${pitch}${answers}. If they decline or don't answer, ${who} book again${until}.`,
      };
    }
    case "confirmed":
      return { kind: "confirmed", label: "Confirmed", line: `The Pitch Owner of ${pitch} confirmed the Booking.` };
    case "declined":
      return {
        kind: "closed",
        label: "Declined",
        line: `The Pitch Owner declined.${againSentence(view, bookingDeadline, now)}`,
      };
    case "expired":
      return {
        kind: "closed",
        label: "Expired",
        line: `The Pitch Owner didn't answer in time.${againSentence(view, bookingDeadline, now)}`,
      };
    case "cancelled-by-owner":
      return {
        kind: "closed",
        label: "Cancelled by the Pitch Owner",
        line: `The Pitch Owner cancelled the Booking${view.reason ? `: ${view.reason}` : ""}.${againSentence(view, bookingDeadline, now)}`,
      };
    case "cancelled-by-team":
      return {
        kind: "closed",
        label: "Cancelled",
        line: `The Booking was cancelled.${againSentence(view, bookingDeadline, now)}`,
      };
    case "deadline-passed":
      return {
        kind: "closed",
        label: "Deadline passed",
        line: bookingDeadline ? `No Pitch was booked by ${formatWhen(bookingDeadline, now)}.` : "No Pitch was booked in time.",
      };
  }
}

/** The Organizer's booking step for one challenge, from the action queue: what `challengeStatus` adds to Accepted. */
export function bookStepFor(
  items: readonly ViewerActionQueueItem[] | undefined,
  challengeId: string,
): BookStep | undefined {
  const step = items?.find(
    (i) => i.challengeId === challengeId && (i.type === "CAPTAIN_BOOK" || i.type === "CAPTAIN_BOOK_AGAIN"),
  );
  if (!step?.deadline) return undefined;
  return { verb: step.type === "CAPTAIN_BOOK" ? "Book a Pitch" : "Book again", deadline: step.deadline };
}
