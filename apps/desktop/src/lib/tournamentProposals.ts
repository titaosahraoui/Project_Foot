import {
  cityAt,
  priceAmountMinorSchema,
  TOURNAMENT_ENTRIES_CLOSE_HOURS,
  TOURNAMENT_OFFER_HOURS,
  type City,
  type MatchFormat,
  type OfferTournamentInput,
  type Pitch,
  type PitchDetail,
  type TournamentProposal,
  type TournamentSchedule,
} from "@footconnect/shared";
import { getFormatBadge } from "./formatPitch";
import { formatAlgiersDate, formatAlgiersDateTime, utcIsoToAlgiersLocal } from "./formatTime";
import { closesAtOf, newTournamentForm, type NewTournamentForm } from "./newTournament";
import { parsePriceDzd } from "./pitchForm";
import { matchName } from "./tournamentMatches";
import { earliestKickOff } from "./tournaments";
import { WEEKDAYS } from "./weeklyBookings";

const HOUR_MS = 3_600_000;
const HALF_HOUR_MS = HOUR_MS / 2;

/** "5v5, 8 Teams". */
export const proposalTerms = ({ format, places }: Pick<TournamentProposal, "format" | "places">): string => `${getFormatBadge(format)}, ${places} Teams`;

/** "Mon, Feb 8 to Sun, Feb 21, on Friday and Saturday". */
export function proposalDays({ firstDay, lastDay, weekdays }: Pick<TournamentProposal, "firstDay" | "lastDay" | "weekdays">): string {
  const date = (day: string) => formatAlgiersDate(`${day}T12:00:00+01:00`);
  const names = [...weekdays].sort((a, b) => a - b).map((day) => WEEKDAYS[day]!);
  const evenings = names.length === 7 ? "any evening" : `on ${new Intl.ListFormat("en-GB").format(names)}`;
  return `${date(firstDay)} to ${date(lastDay)}, ${evenings}`;
}

/** Those the Pitch Owner has to answer. The others have an offer, and wait for the Host. */
export const proposalsToAnswer = (proposals: readonly TournamentProposal[] | undefined): TournamentProposal[] =>
  (proposals ?? []).filter(({ status }) => status === "PROPOSED");

/** Why an offer can't be made any more: it's sent, or the proposal is over. */
export function answeredCopy({ status, respondBy, host, name }: Pick<TournamentProposal, "status" | "respondBy" | "host" | "name">): { title: string; detail: string } {
  switch (status) {
    case "OFFERED":
      return {
        title: "Your offer is sent",
        detail: `${host.displayName} can answer until ${formatAlgiersDateTime(respondBy!)}. To change the offer, withdraw it first.`,
      };
    case "CONFIRMED":
      return { title: "The tournament is open", detail: `${host.displayName} took your offer for ${name}.` };
    case "DECLINED":
      return { title: "You declined this proposal", detail: `${host.displayName} got your reason.` };
    case "EXPIRED":
      return { title: "This proposal is over", detail: "Nobody answered in time." };
    default:
      return { title: "This proposal is over", detail: `${host.displayName} refused your offer or took the proposal back.` };
  }
}

/** Those a Host can be offered: in their City, by position, as the API reads it. A Pitch's own `city` is part of its address. */
export const pitchesInCity = <P extends Pick<Pitch, "lat" | "lng">>(pitches: readonly P[], city: City): P[] => pitches.filter((pitch) => cityAt(pitch) === city);

/**
 * The Host chooses the closing date later, so an offer goes by the earliest one: when their time to answer
 * is over, for an offer sent at this moment. Matches start on the half-hour, so it is on one too.
 */
export const earliestClosing = (sentAt: Date): string =>
  new Date(Math.ceil((sentAt.getTime() + TOURNAMENT_OFFER_HOURS * HOUR_MS) / HALF_HOUR_MS) * HALF_HOUR_MS).toISOString();

/** The one that times are proposed for: it leaves the owner an hour to send the offer. */
export function offerCloses(now: Date): Pick<NewTournamentForm, "closesDay" | "closesTime"> {
  const { dateStr, timeStr } = utcIsoToAlgiersLocal(earliestClosing(new Date(now.getTime() + HOUR_MS)));
  return { closesDay: dateStr, closesTime: timeStr };
}

/** The schedule step, filled in from the proposal. */
export function offerForm({ name, format, places, pitch, firstDay, lastDay, weekdays }: TournamentProposal, pitches: readonly PitchDetail[], now: Date): NewTournamentForm {
  const form = newTournamentForm(now);
  const lengths = optionsFor(pitches.find(({ id }) => id === pitch.id), format).map((option) => option.durationMinutes);
  return {
    ...form,
    name,
    format,
    places,
    durationMinutes: lengths.length > 0 ? Math.min(...lengths) : form.durationMinutes,
    ...offerCloses(now),
    pitchIds: [pitch.id],
    firstDay,
    lastDay,
    weekdays,
  };
}

/** From when times are proposed, and why. */
export function offerStartNote(form: Pick<NewTournamentForm, "closesDay" | "closesTime">): string {
  const earliest = earliestKickOff(closesAtOf(form)!);
  return `FootConnect proposes no match before ${formatAlgiersDateTime(earliest)}: the Host has ${TOURNAMENT_OFFER_HOURS} hours to answer, and entries close ${TOURNAMENT_ENTRIES_CLOSE_HOURS} hours before the first match.`;
}

const optionsFor = (pitch: PitchDetail | undefined, format: MatchFormat) => (pitch?.gameOptions ?? []).filter((option) => option.isActive && option.format === format);

/** What the matches cost one by one, or null with the Pitches that have no Game Option for them. */
export interface OfferTotal {
  amountMinor: number | null;
  without: string[];
}

export function offerTotal(
  matches: readonly { pitchId: string }[],
  pitches: readonly PitchDetail[],
  { format, durationMinutes }: Pick<NewTournamentForm, "format" | "durationMinutes">,
): OfferTotal {
  let amountMinor = 0;
  const without = new Set<string>();
  for (const { pitchId } of matches) {
    const pitch = pitches.find(({ id }) => id === pitchId);
    const option = optionsFor(pitch, format).find((one) => one.durationMinutes === durationMinutes);
    if (option) amountMinor += option.price.amountMinor;
    else without.add(pitch?.name ?? "A Pitch");
  }
  return without.size > 0 ? { amountMinor: null, without: [...without] } : { amountMinor, without: [] };
}

export type OfferTerms = Pick<OfferTournamentInput, "durationMinutes" | "priceAmountMinor">;

/** What the offer says beside its times, or null while the Price isn't an amount in whole dinars. */
export function checkOffer({ price, durationMinutes }: { price: string; durationMinutes: number }): OfferTerms | null {
  const amount = priceAmountMinorSchema.safeParse((parsePriceDzd(price) ?? -1) * 100);
  return amount.success ? { durationMinutes, priceAmountMinor: amount.data } : null;
}

type PlannedMatch = Omit<TournamentSchedule["matches"][number], "clashes" | "warnings">;

/** A time that an offer holds on a Pitch until its Host has answered, as Schedule shows it. */
export interface HeldMatch extends Pick<PlannedMatch, "pitchId" | "startAt" | "endAt"> {
  id: string;
  title: string;
  proposal: TournamentProposal;
}

/** The times that offers hold on the Pitches in from..to, in order. */
export function heldMatches(proposals: readonly TournamentProposal[], { from, to }: { from: string; to: string }): HeldMatch[] {
  return proposals
    .flatMap((proposal) => {
      const matches = proposal.offer?.matches ?? [];
      return matches
        .filter((match) => match.startAt < to && match.endAt > from)
        .map((match) => ({
          id: `${proposal.id}:${match.number}`,
          pitchId: match.pitchId,
          startAt: match.startAt,
          endAt: match.endAt,
          title: matchName(match, matches),
          proposal,
        }));
    })
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
}
