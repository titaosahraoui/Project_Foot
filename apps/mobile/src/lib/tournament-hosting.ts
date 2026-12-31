import {
  BOOKING_MESSAGE_MAX_LENGTH,
  cityAt,
  priceAmountMinorSchema,
  proposedTournamentDays,
  proposeTournamentSchema,
  TOURNAMENT_DRAW_HOURS,
  TOURNAMENT_ENTRIES_CLOSE_HOURS,
  TOURNAMENT_MAX_DAYS,
  TOURNAMENT_MIN_DAYS,
  TOURNAMENT_MIN_TEAMS,
  TOURNAMENT_OFFER_HOURS,
  TOURNAMENT_PROPOSAL_HOURS,
  TOURNAMENT_PROPOSAL_NOTICE_DAYS,
  type City,
  type ConfirmTournamentOfferInput,
  type Coordinates,
  type ProposeTournamentInput,
  type Tournament,
  type TournamentEntry,
  type TournamentHosting,
  type TournamentPlaces,
  type TournamentProposal,
  type UpdateTournamentInput,
} from "@footconnect/shared";
import { algiersToUtcIso, getAlgiersNow, utcToAlgiersComponents } from "./algiers-time";
import { deadlineCountdown } from "./countdown";
import { divisionLabel } from "./division-words";
import type { FieldProblem, FormCheck } from "./form-problems";
import type { Choice } from "./matchmaking-forms";
import { formatDzd } from "./money";
import { reliabilityWords } from "./team-words";
import { formatClock, formatDate, formatDue, formatWhen } from "./time-words";
import { eveningOf, matchesByDay, phaseOf, stageName, tournamentDates, type StatusWords } from "./tournaments";

/** What a Player who hosts a tournament does and reads (Spec 27): the proposal, the offer and the Host's part of its page. */

/** Why a Player can't host a tournament now. */
export const HOSTING_REFUSAL: Record<NonNullable<TournamentHosting["refusal"]>, string> = {
  NOT_A_CAPTAIN: "Only the Captain of a Team can host a tournament.",
  NO_VERIFIED_RESULT: "To host a tournament, your Team needs a Verified Result first.",
  ALREADY_HOSTING: "You can host one tournament at a time.",
};

// ---------------------------------------------------------------------------
// The proposal form
// ---------------------------------------------------------------------------

export interface ProposalValues extends Omit<ProposeTournamentInput, "message"> {
  /** Empty until one is chosen. */
  pitchId: string;
  message: string;
}

type Days = Pick<ProposalValues, "firstDay" | "lastDay">;

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** "A, B and C". */
const listOf = (names: readonly string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? ""));
const addHours = (iso: string, hours: number): string => new Date(Date.parse(iso) + hours * HOUR_MS).toISOString();
const addDays = (day: string, days: number): string => new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);
const daysBetween = ({ firstDay, lastDay }: Days): number => (Date.parse(lastDay) - Date.parse(firstDay)) / DAY_MS;
const dayChoice = (day: string): Choice => ({ value: day, label: formatDate(algiersToUtcIso(day, "12:00")) });
const daysFrom = (day: string, count: number): Choice[] => Array.from({ length: count }, (_, i) => dayChoice(addDays(day, i)));

const earliestFirstDay = (now: Date) => addDays(getAlgiersNow(now).dateStr, TOURNAMENT_PROPOSAL_NOTICE_DAYS);

/** The days of the week as the form shows them, from Monday. The value is the shared one, from 0 for Sunday. */
export const EVENINGS: readonly { day: number; label: string; name: string }[] = [
  { day: 1, label: "Mon", name: "Monday" },
  { day: 2, label: "Tue", name: "Tuesday" },
  { day: 3, label: "Wed", name: "Wednesday" },
  { day: 4, label: "Thu", name: "Thursday" },
  { day: 5, label: "Fri", name: "Friday" },
  { day: 6, label: "Sat", name: "Saturday" },
  { day: 0, label: "Sun", name: "Sunday" },
];

/** Two weeks from now, for two weeks, on any evening: enough for either number of Teams. */
export function proposalDefaults(now: Date): Omit<ProposalValues, "teamId" | "pitchId"> {
  const firstDay = addDays(getAlgiersNow(now).dateStr, 14);
  return {
    name: "",
    format: "FIVE_A_SIDE",
    places: 8,
    firstDay,
    lastDay: addDays(firstDay, 13),
    weekdays: EVENINGS.map(({ day }) => day),
    message: "",
  };
}

/** Three months of days to start on. */
export const firstDayChoices = (now: Date): Choice[] => daysFrom(earliestFirstDay(now), 90);
export const lastDayChoices = (firstDay: string): Choice[] => daysFrom(firstDay, TOURNAMENT_MAX_DAYS);

/** Another first day keeps the tournament as long as it was. */
export const withFirstDay = (days: Days, firstDay: string): Days => ({ firstDay, lastDay: addDays(firstDay, daysBetween(days)) });

/** How many evenings the Teams need, and how many there are, so the form never surprises. */
export const eveningsNote = (v: Pick<ProposalValues, "places" | "firstDay" | "lastDay" | "weekdays">): string =>
  `${v.places} Teams need at least ${TOURNAMENT_MIN_DAYS[v.places]}. These days have ${proposedTournamentDays(v).length}.`;

const TEXT_TOO_LONG = `Use ${BOOKING_MESSAGE_MAX_LENGTH} characters or fewer.`;
const checkName = (name: string) => (name.length < 3 || name.length > 80 ? "Use 3 to 80 characters." : null);

export function checkProposal(v: ProposalValues, now: Date): FormCheck<ProposeTournamentInput> {
  const problems: FieldProblem[] = [];
  const add = (field: keyof ProposalValues, message: string) => problems.push({ field, message });
  const [name, message] = [v.name.trim(), v.message.trim()];

  const nameProblem = checkName(name);
  if (nameProblem) add("name", nameProblem);
  if (!v.pitchId) add("pitchId", "Choose a Pitch.");
  if (v.firstDay < earliestFirstDay(now)) add("firstDay", `Choose a day at least ${TOURNAMENT_PROPOSAL_NOTICE_DAYS} days away.`);
  if (v.lastDay < v.firstDay) add("lastDay", "The last day can't be before the first.");
  else if (daysBetween(v) >= TOURNAMENT_MAX_DAYS) add("lastDay", `Choose at most ${TOURNAMENT_MAX_DAYS} days.`);
  else if (v.weekdays.length === 0) add("weekdays", "Choose the evenings that suit you.");
  else {
    const [count, needed] = [proposedTournamentDays(v).length, TOURNAMENT_MIN_DAYS[v.places]];
    if (count < needed) add("weekdays", `${v.places} Teams need at least ${needed} evenings, and there are ${count}.`);
  }
  if (message.length > BOOKING_MESSAGE_MAX_LENGTH) add("message", TEXT_TOO_LONG);
  if (problems.length > 0) return { ok: false, problems };

  const { message: _message, ...rest } = v;
  return { ok: true, input: proposeTournamentSchema.parse({ ...rest, name, ...(message ? { message } : {}) }) };
}

/** Where a Captain looks for a Pitch: their Team's city, where the Teams have to be from, then the others they play in. */
export const hostingCities = (teamCity: City, playerCities: readonly City[] = []): City[] => [...new Set([teamCity, ...playerCities])];

/** The Pitches of each city, by name. A Pitch's own `city` is part of its address, so its position decides. */
export const pitchesToHost = <P extends Coordinates & { name: string }>(pitches: readonly P[], cities: readonly City[]): { city: City; pitches: P[] }[] =>
  cities
    .map((city) => ({ city, pitches: pitches.filter((pitch) => cityAt(pitch) === city).sort((a, b) => a.name.localeCompare(b.name)) }))
    .filter((group) => group.pitches.length > 0);

// ---------------------------------------------------------------------------
// The proposal's page, and the offer on it
// ---------------------------------------------------------------------------

/** Who has to answer a proposal, or how it ended. A confirmed one is a tournament, with a page of its own. */
export function proposalStatus({ status, declineReason }: Pick<TournamentProposal, "status" | "declineReason">): StatusWords & { detail: string } {
  switch (status) {
    case "PROPOSED":
      return {
        word: "Waiting for the Pitch Owner",
        kind: "waiting",
        detail: "They answer with a time for every match and one Price, or decline. Until then you can take it back.",
      };
    case "OFFERED":
      return { word: "You have an offer", kind: "score-due", detail: "Its times are held for you until you answer." };
    case "DECLINED":
      return { word: "Declined", kind: "closed", detail: `“${declineReason}”` };
    case "REFUSED":
      return { word: "Over", kind: "closed", detail: "You refused the offer or took the proposal back." };
    case "EXPIRED":
      return { word: "Expired", kind: "closed", detail: "There was no answer in time." };
    case "CONFIRMED":
      return { word: "Open for entries", kind: "confirmed", detail: "You took the offer." };
  }
}

/** "Mon 15 Feb to Sun 28 Feb", and "Friday and Saturday". */
export function proposedDaysWords({ firstDay, lastDay, weekdays }: Pick<TournamentProposal, "firstDay" | "lastDay" | "weekdays">): {
  dates: string;
  evenings: string;
} {
  const chosen = EVENINGS.filter(({ day }) => weekdays.includes(day)).map(({ name }) => name);
  return {
    dates: `${dayChoice(firstDay).label} to ${dayChoice(lastDay).label}`,
    evenings: chosen.length === EVENINGS.length ? "Any evening" : listOf(chosen),
  };
}

/** What a `CountdownBar` shows. */
export interface Countdown {
  remainingMs: number;
  totalMs: number;
  label: string;
}

function countdown({ from, at, now, words }: { from: string; at: string; now: Date; words: (left: string | null) => string }): Countdown {
  const { remainingMs, totalMs, left } = deadlineCountdown({ fromIso: from, deadlineIso: at, now });
  return { remainingMs, totalMs, label: left ? `${words(left)} · ${formatWhen(at, now)}` : words(null) };
}

/** The time left to answer a proposal, or null once nobody has to. */
export function proposalCountdown({ status, respondBy }: Pick<TournamentProposal, "status" | "respondBy">, now: Date): Countdown | null {
  if (!respondBy) return null;
  const isOffer = status === "OFFERED";
  return countdown({
    from: addHours(respondBy, -(isOffer ? TOURNAMENT_OFFER_HOURS : TOURNAMENT_PROPOSAL_HOURS)),
    at: respondBy,
    now,
    words: (left) => (left ? `${isOffer ? "You have" : "The Pitch Owner has"} ${left} left to answer` : "The time to answer is over"),
  });
}

/** The Price, and what each Team would pay to cover it, rounded up to a whole dinar. */
export function offerPrice({ priceAmountMinor }: { priceAmountMinor: number }, places: TournamentPlaces): { total: string; share: string | null } {
  if (priceAmountMinor === 0) return { total: "Free", share: null };
  const share = Math.ceil(priceAmountMinor / places / 100) * 100;
  return { total: formatDzd(priceAmountMinor), share: `${formatDzd(share)} for each of ${places} places` };
}

/** Every match of an offer, by evening. The Pitch is named when it uses several. */
export function offerDays({ matches, pitches }: Pick<NonNullable<TournamentProposal["offer"]>, "matches" | "pitches">): {
  date: string;
  matches: { number: number; time: string; what: string }[];
}[] {
  return matchesByDay(matches).map(({ date, matches: ofDay }) => ({
    date,
    matches: ofDay.map((match) => {
      const day = formatDate(match.startAt);
      const pitch = pitches.length > 1 ? pitches.find(({ id }) => id === match.pitchId)?.name : undefined;
      return {
        number: match.number,
        time: `${formatClock(match.startAt)}–${formatClock(match.endAt)}`,
        what: [stageName(match, matches), pitch, day !== eveningOf(match.startAt) && `${day}, after midnight`].filter(Boolean).join(" · "),
      };
    }),
  }));
}

/** The tournament a Player hosts, in Play: what it waits for, and the page it opens. */
export function hostedRow(
  { status, respondBy }: Pick<NonNullable<TournamentHosting["current"]>, "status" | "respondBy">,
  now: Date,
): StatusWords & { detail: string; page: "TournamentProposal" | "Tournament" } {
  if (status === "PROPOSED" || status === "OFFERED") {
    const { word, kind } = proposalStatus({ status, declineReason: null });
    return { word, kind, detail: respondBy ? formatDue(respondBy, now).text : "", page: "TournamentProposal" };
  }
  const detail = status === "OPEN" ? "Answer the Teams and make the draw on its page." : "Follow it on its page.";
  return { word: "You're the Host", kind: "confirmed", detail, page: "Tournament" };
}

// ---------------------------------------------------------------------------
// The Entry Fee, the prize and the closing date: to open entries, and to change them later
// ---------------------------------------------------------------------------

export interface EntryTermsValues {
  /** As typed, in whole dinars. */
  entryFee: string;
  prize: string;
  /** In Algiers: YYYY-MM-DD and HH:mm. */
  closesDay: string;
  closesTime: string;
  note: string;
}

/** The latest that entries can close before this first kick-off. */
export const latestClosing = (firstKickOff: string): string => addHours(firstKickOff, -TOURNAMENT_ENTRIES_CLOSE_HOURS);

function closesAtValues(closesAt: string): Pick<EntryTermsValues, "closesDay" | "closesTime"> {
  const { dateStr, timeStr } = utcToAlgiersComponents(closesAt);
  return { closesDay: dateStr, closesTime: timeStr };
}

/** Entries stay open as long as they can, so more Teams have time to ask. */
export const entryTermsDefaults = (firstKickOff: string): EntryTermsValues => ({
  entryFee: "",
  prize: "",
  note: "",
  ...closesAtValues(latestClosing(firstKickOff)),
});

/** Every day from now, or from the day already chosen, to the last one entries can close on. */
export function closingDayChoices({ closesDay }: Pick<EntryTermsValues, "closesDay">, firstKickOff: string, now: Date): Choice[] {
  const today = getAlgiersNow(now).dateStr;
  const firstDay = closesDay < today ? closesDay : today;
  const { closesDay: lastDay } = closesAtValues(latestClosing(firstKickOff));
  return daysFrom(firstDay, daysBetween({ firstDay, lastDay }) + 1);
}

function entryFeeOf(typed: string): number | null {
  const digits = typed.replace(/\s+/g, "");
  const amount = priceAmountMinorSchema.safeParse(/^\d+$/.test(digits) ? Number(digits) * 100 : null);
  return amount.success ? amount.data : null;
}

function closingProblem(closesAt: string, firstKickOff: string, now: Date): string | null {
  const latest = latestClosing(firstKickOff);
  if (closesAt <= now.toISOString()) return "Choose a time that hasn't passed.";
  return closesAt > latest ? `Choose ${formatDate(latest)}, ${formatClock(latest)} or earlier.` : null;
}

function readTerms(v: EntryTermsValues, firstKickOff: string, now: Date) {
  const problems: FieldProblem[] = [];
  const add = (field: string, message: string | null) => message && problems.push({ field, message });
  const [entryFeeAmountMinor, prize, note] = [entryFeeOf(v.entryFee), v.prize.trim(), v.note.trim()];
  const closesAt = algiersToUtcIso(v.closesDay, v.closesTime);
  add("entryFee", entryFeeAmountMinor === null ? "Enter the Entry Fee in whole dinars. It can be 0." : null);
  add("prize", prize ? (prize.length > BOOKING_MESSAGE_MAX_LENGTH ? TEXT_TOO_LONG : null) : "Say what the winner gets.");
  add("closesAt", closingProblem(closesAt, firstKickOff, now));
  add("note", note.length > BOOKING_MESSAGE_MAX_LENGTH ? TEXT_TOO_LONG : null);
  return { problems, entryFeeAmountMinor: entryFeeAmountMinor ?? 0, prize, closesAt, note };
}

/** What the Host adds to the offer to open entries. */
export function checkEntryTerms(
  v: EntryTermsValues,
  firstKickOff: string,
  now: Date,
): FormCheck<Omit<ConfirmTournamentOfferInput, "respondBy">> {
  const { problems, note, ...terms } = readTerms(v, firstKickOff, now);
  return problems.length > 0 ? { ok: false, problems } : { ok: true, input: { ...terms, ...(note ? { note } : {}) } };
}

export interface TournamentEditValues extends EntryTermsValues {
  name: string;
}

export const entryTermsOf = (t: Pick<Tournament, "name" | "entryFeeAmountMinor" | "prize" | "closesAt" | "note">): TournamentEditValues => ({
  name: t.name,
  entryFee: String(t.entryFeeAmountMinor / 100),
  prize: t.prize,
  note: t.note ?? "",
  ...closesAtValues(t.closesAt),
});

/** Which terms the Host can still change, beside the name and the note. */
export interface EditableTerms {
  /** The Entry Fee and the prize, until a Team has been accepted or has paid. */
  fee: boolean;
  /** Until the draw, and while entries could still be open 48 hours before the first match. */
  closing: boolean;
}

export const editableTerms = (t: Pick<Tournament, "status" | "matches">, entries: readonly TournamentEntry[], now: Date): EditableTerms => ({
  fee: !entries.some((e) => e.state === "ACCEPTED" || e.state === "REMOVED" || e.paymentStatus === "PAID_AT_VENUE"),
  closing: t.status === "OPEN" && latestClosing(tournamentDates(t.matches).startAt) > now.toISOString(),
});

/** Only what changed: the rest stays as it is, also a closing date that has passed. */
export function checkTournamentEdit(
  v: TournamentEditValues,
  t: Pick<Tournament, "name" | "entryFeeAmountMinor" | "prize" | "closesAt" | "note" | "matches">,
  can: EditableTerms,
  now: Date,
): FormCheck<UpdateTournamentInput> {
  const { problems: read, ...terms } = readTerms(v, tournamentDates(t.matches).startAt, now);
  const name = v.name.trim();
  const nameProblem = checkName(name);
  const hasNewClosing = can.closing && Date.parse(terms.closesAt) !== Date.parse(t.closesAt);
  const isShown: Record<string, boolean> = { entryFee: can.fee, prize: can.fee, closesAt: hasNewClosing, note: true };
  const problems = [...(nameProblem ? [{ field: "name", message: nameProblem }] : []), ...read.filter(({ field }) => isShown[field])];
  if (problems.length > 0) return { ok: false, problems };
  return {
    ok: true,
    input: {
      ...(name !== t.name ? { name } : {}),
      ...(can.fee && terms.entryFeeAmountMinor !== t.entryFeeAmountMinor ? { entryFeeAmountMinor: terms.entryFeeAmountMinor } : {}),
      ...(can.fee && terms.prize !== t.prize ? { prize: terms.prize } : {}),
      ...(hasNewClosing ? { closesAt: terms.closesAt } : {}),
      ...(terms.note !== (t.note ?? "") ? { note: terms.note || null } : {}),
    },
  };
}

// ---------------------------------------------------------------------------
// The Host's part of the tournament's page
// ---------------------------------------------------------------------------

export interface HostEntries {
  /** By when they asked. */
  waiting: TournamentEntry[];
  accepted: TournamentEntry[];
  /** They paid and don't play in it any more, so the Host owes them the Entry Fee back. */
  paidAndOut: TournamentEntry[];
}

export function hostEntries(entries: readonly TournamentEntry[], status?: Tournament["status"]): HostEntries {
  const inOrder = [...entries].sort((a, b) => a.askedAt.localeCompare(b.askedAt));
  return {
    waiting: inOrder.filter((e) => e.state === "ASKED"),
    accepted: inOrder.filter((e) => e.state === "ACCEPTED"),
    paidAndOut: inOrder.filter(
      (e) => e.paymentStatus === "PAID_AT_VENUE" && (status === "CANCELLED" || !["ASKED", "ACCEPTED"].includes(e.state)),
    ),
  };
}

const countOf = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const isOrAre = (count: number) => (count === 1 ? "is" : "are");

/** What the Host has to do before the draw, and by when. Nothing is left to decide after it. */
export function hostBoard(
  t: Pick<Tournament, "status" | "places" | "createdAt" | "closesAt" | "matches">,
  entries: readonly TournamentEntry[],
  now: Date,
): { title: string; detail: string; countdown: Countdown; canDraw: boolean } | null {
  const phase = phaseOf(t, now);
  const count = hostEntries(entries).accepted.length;
  const needed = TOURNAMENT_MIN_TEAMS[t.places];
  const isEnough = count >= needed;
  const teamsIn = `${countOf(count, "Team")} ${isOrAre(count)} in`;
  if (phase === "open") {
    return {
      title: "Entries are open",
      detail: isEnough
        ? `${teamsIn}, enough for the draw. You make it once entries close.`
        : `Accept at least ${needed} Teams for the draw. ${count} ${isOrAre(count)} in.`,
      countdown: countdown({ from: t.createdAt, at: t.closesAt, now, words: (left) => `Entries close in ${left}` }),
      canDraw: false,
    };
  }
  if (phase !== "draw") return null;
  const toDraw = countdown({
    from: t.closesAt,
    at: addHours(t.closesAt, TOURNAMENT_DRAW_HOURS),
    now,
    words: (left) => (left ? `${left} left` : "The time is up"),
  });
  if (isEnough) {
    return {
      title: "Make the draw",
      detail: `${teamsIn}. If you don't make it in time, FootConnect does.`,
      countdown: toDraw,
      canDraw: true,
    };
  }
  return {
    title: "Too few Teams for the draw",
    detail: `It needs ${needed}, and ${count} ${isOrAre(count)} in. ${
      editableTerms(t, entries, now).closing
        ? "Change when entries close to accept more, or FootConnect cancels the tournament."
        : `The first match is less than ${TOURNAMENT_ENTRIES_CLOSE_HOURS} hours away, so entries can't open again, and FootConnect cancels the tournament.`
    }`,
    countdown: toDraw,
    canDraw: false,
  };
}

/** What the Host pays the Pitch Owner, and whether they have. */
export function priceWords({ amountMinor, paymentStatus }: NonNullable<Tournament["price"]>): string {
  if (amountMinor === 0) return "Free";
  if (paymentStatus === "WAIVED") return "Waived by the Pitch Owner";
  return `${formatDzd(amountMinor)}, ${paymentStatus === "PAID_AT_VENUE" ? "paid" : "not paid yet"}`;
}

/** What helps the Host decide about a Team. */
export const entrantWords = ({ division, strength, reliability }: TournamentEntry["team"]): string[] => [
  division ? divisionLabel(division) : "Unranked",
  `Strength ${strength}`,
  reliabilityWords(reliability).headline,
];

/** Where a Team's Entry Fee stands, for the Host who collects it. */
export function feeWords({ paymentStatus }: Pick<TournamentEntry, "paymentStatus">, entryFeeAmountMinor: number): string {
  if (paymentStatus === "WAIVED") return "Entry Fee waived";
  return `${formatDzd(entryFeeAmountMinor)}, ${paymentStatus === "PAID_AT_VENUE" ? "paid" : "not paid yet"}`;
}

/** How the Host can mark an Entry Fee now. Every mark can be undone. */
export function feeActions(
  { paymentStatus }: Pick<TournamentEntry, "paymentStatus">,
  status: Tournament["status"],
): { label: string; paymentStatus: TournamentEntry["paymentStatus"] }[] {
  if (status === "CANCELLED" && paymentStatus !== "PAID_AT_VENUE") return [];
  if (paymentStatus !== "UNPAID") return [{ label: "Mark as not paid", paymentStatus: "UNPAID" }];
  return [
    { label: "Mark as paid", paymentStatus: "PAID_AT_VENUE" },
    { label: "Waive", paymentStatus: "WAIVED" },
  ];
}

/** What the draw decides for good. An empty place drops the 3 group matches of its Team. */
export function drawWords({ places }: Pick<Tournament, "places">, entries: readonly TournamentEntry[]): string {
  const { waiting, accepted } = hostEntries(entries);
  const empty = places - accepted.length;
  return [
    "FootConnect puts the strongest Teams in different groups, and the rest at random. Nobody can change or repeat it.",
    `${countOf(accepted.length, "Team")} ${isOrAre(accepted.length)} in.`,
    waiting.length > 0 && `${countOf(waiting.length, "Team")} still waiting ${isOrAre(waiting.length)} declined.`,
    empty > 0 && `${countOf(empty, "place")} ${isOrAre(empty)} empty, so ${empty * 3} matches are dropped.`,
  ]
    .filter(Boolean)
    .join(" ");
}

export function cancelLines({ price }: Pick<Tournament, "price">, entries: readonly TournamentEntry[]): string[] {
  const paid = entries.filter((e) => e.paymentStatus === "PAID_AT_VENUE").map((e) => e.team.name);
  const amount = price && formatDzd(price.amountMinor);
  return [
    "Its times are free again, and no Team's reliability changes.",
    ...(paid.length > 0 ? [`${listOf(paid)} paid you the Entry Fee. Give it back to them: FootConnect doesn't.`] : []),
    ...(price?.paymentStatus === "UNPAID" && price.amountMinor > 0 ? [`You still owe the Pitch Owner the Price of ${amount}, unless they waive it.`] : []),
    ...(price?.paymentStatus === "PAID_AT_VENUE" && price.amountMinor > 0
      ? [`The Price of ${amount} is marked as paid. Getting it back is between you and the Pitch Owner.`]
      : []),
  ];
}

export function removeLines(t: Pick<Tournament, "status" | "closesAt" | "matches">, { team, paymentStatus }: TournamentEntry, now: Date): string[] {
  const place = phaseOf(t, now) === "open" ? "Its place is free for another Team." : "Its place stays empty while entries are closed.";
  return [
    `${place} ${team.name} can't ask to enter again, and its reliability doesn't change.`,
    ...(paymentStatus === "PAID_AT_VENUE" ? ["It paid you the Entry Fee. Give it back: FootConnect doesn't."] : []),
  ];
}

/** Why a tournament is cancelled, or a Team removed. */
export function checkReason(typed: string): FormCheck<{ reason: string }> {
  const reason = typed.trim();
  const message = reason ? (reason.length > BOOKING_MESSAGE_MAX_LENGTH ? TEXT_TOO_LONG : null) : "Give a reason.";
  return message ? { ok: false, problems: [{ field: "reason", message }] } : { ok: true, input: { reason } };
}

const PROPOSAL_ROUTES: ReadonlySet<string> = new Set(["TournamentProposal", "OpenEntries"]);

/** The stack after entries open: the proposal's pages leave it, and it ends on the tournament they became. */
export function tournamentOpenedRoutes<R extends { name: string }>(
  routes: readonly R[],
  tournamentId: string,
): (R | { name: "Tournament"; params: { tournamentId: string } })[] {
  return [...routes.filter(({ name }) => !PROPOSAL_ROUTES.has(name)), { name: "Tournament", params: { tournamentId } }];
}
