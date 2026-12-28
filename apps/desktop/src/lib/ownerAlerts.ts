import type { BookingDetailDto, NotificationDto, ViewerActionQueueItem } from "@footconnect/shared";
import { formatAlgiersKickOff, formatAlgiersTime } from "./formatTime";

/** What an alert says. */
export interface OwnerAlert {
  title: string;
  body: string;
}

/** The API calls, passed in so the rules are tested without one. */
export interface OwnerAlertPorts {
  /** The owner's newest notifications. */
  getNotifications(): Promise<NotificationDto[]>;
  getBooking(bookingId: string): Promise<BookingDetailDto>;
  now?: () => Date;
}

/** What is new since the last reading. */
export interface OwnerNews {
  /** All of it as one alert, or null when nothing is new. */
  alert: OwnerAlert | null;
  /** Requests still waiting with their deadline close. */
  reminders: ViewerActionQueueItem[];
  /** One line for each confirmed Booking a Team cancelled. */
  cancellations: string[];
}

const READ_LIMIT_MS = 10_000;

/** The answer, or null when it fails or is slow: a new request must not wait for the rest. */
function orNull<T>(answer: Promise<T>): Promise<T | null> {
  return Promise.race([
    answer.catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), READ_LIMIT_MS)),
  ]);
}

/**
 * What a Pitch Owner is told about while they use another app. New requests come from the action
 * queue; reminders and cancellations from their notifications. Create one per sign-in: its first
 * reading raises nothing, because all of it was already there.
 */
export function createOwnerAlerts({ getNotifications, getBooking, now = () => new Date() }: OwnerAlertPorts) {
  let waitingBefore: Set<string> | null = null;
  let seen: Set<string> | null = null;

  /** The notifications no earlier reading held. A failed reading leaves them for the next one. */
  async function newNotifications(): Promise<NotificationDto[]> {
    const all = await orNull(getNotifications());
    if (!all) return [];
    const before = seen;
    seen = new Set([...(before ?? []), ...all.map((item) => item.id)]);
    return before ? all.filter((item) => !before.has(item.id)) : [];
  }

  /** "Atlas Hydra FC vs Casbah United · Pitch A, Tue 20:00" */
  function bookingLine({ challengerTeam, opponentTeam, pitch, startAt }: BookingDetailDto): string {
    return `${challengerTeam?.name} vs ${opponentTeam?.name} · ${pitch?.name}, ${formatAlgiersKickOff(startAt, now())}`;
  }

  /** The queue has no kick-off time, so the Booking is read. Without it, the alert leaves the time out. */
  async function requestLine(item: ViewerActionQueueItem): Promise<string> {
    const booking = item.bookingId ? await orNull(getBooking(item.bookingId)) : null;
    return booking ? bookingLine(booking) : shortLine(item);
  }

  /**
   * Null for a request withdrawn before it was confirmed, which sends the same notification. Only
   * the Booking tells them apart, so when it can't be read the next reading tries again.
   */
  async function cancellationLine(item: NotificationDto): Promise<string | null> {
    const booking = await orNull(getBooking(item.resourceId!));
    if (!booking) seen?.delete(item.id);
    return booking?.confirmedAt ? bookingLine(booking) : null;
  }

  async function alertFor(
    arrivals: ViewerActionQueueItem[],
    reminders: ViewerActionQueueItem[],
    cancellations: string[],
  ): Promise<OwnerAlert | null> {
    const total = arrivals.length + reminders.length + cancellations.length;
    if (total === 0) return null;
    if (total === 1) {
      if (arrivals[0]) return { title: "New Booking request", body: await requestLine(arrivals[0]) };
      if (reminders[0]) return { ...reminderWords(reminders), body: await requestLine(reminders[0]) };
      return cancellationWords(cancellations);
    }
    if (arrivals.length === total) {
      return { title: `${total} new Booking requests`, body: "Answer each one before its deadline." };
    }
    if (reminders.length === total) return reminderWords(reminders);
    if (cancellations.length === total) return cancellationWords(cancellations);
    const parts = [
      arrivals.length && `${arrivals.length} new ${arrivals.length === 1 ? "request" : "requests"}`,
      reminders.length && `${reminders.length} to answer soon`,
      cancellations.length && `${cancellations.length} cancelled`,
    ];
    return { title: `${total} Booking updates`, body: parts.filter(Boolean).join(" · ") };
  }

  return {
    /** Takes every Booking request waiting in the action queue, each time the queue is read. */
    async read(waiting: ViewerActionQueueItem[]): Promise<OwnerNews> {
      const before = waitingBefore;
      waitingBefore = new Set(waiting.map((item) => item.id));
      const arrivals = before ? waiting.filter((item) => !before.has(item.id)) : [];

      const notifications = await newNotifications();
      const reminded = new Set(
        notifications.filter((item) => item.type === "BOOKING_REQUEST_REMINDER").map((item) => item.resourceId),
      );
      // The notification stays after the owner answers, so only a request still waiting counts.
      const reminders = waiting.filter((item) => reminded.has(item.bookingId) && !arrivals.includes(item));
      const cancelled = notifications.filter((item) => item.type === "BOOKING_CANCELLED" && item.resourceId);
      const cancellations = (await Promise.all(cancelled.map(cancellationLine))).filter((line) => line !== null);
      return { alert: await alertFor(arrivals, reminders, cancellations), reminders, cancellations };
    },
  };
}

const shortLine = (item: ViewerActionQueueItem) => [item.description, item.pitchName].filter(Boolean).join(" · ");

/** One request says until when it can be answered, several are counted. */
export function reminderWords(reminders: ViewerActionQueueItem[]): OwnerAlert {
  const [first] = reminders;
  if (first?.deadline && reminders.length === 1) {
    return { title: `Answer a Booking request by ${formatAlgiersTime(first.deadline)}`, body: shortLine(first) };
  }
  return { title: `${reminders.length} Booking requests need an answer`, body: "Their deadlines are close." };
}

/** The title, and one line per Booking. */
export function cancellationWords(lines: string[]): OwnerAlert {
  return { title: lines.length === 1 ? "Booking cancelled" : `${lines.length} Bookings cancelled`, body: lines.join("\n") };
}
