import type { MobilePlatform, PushGroup, PushSettings } from "@footconnect/shared";
import type { Permission } from "./my-location";

/**
 * Push notifications (Spec 21): when the app offers them, and what the Player reads. No React and no
 * expo-notifications: the phone is passed in (`push-phone.ts` picks the real one).
 */

/** What the app needs from the phone. Only `ask` can show the system prompt. */
export interface PushPhone {
  permission(): Promise<Permission>;
  /** Only from a tap on "Turn on notifications". */
  ask(): Promise<Permission>;
  /** The phone's address at Expo's push service. Only once allowed. */
  address(): Promise<string>;
  /** Expo gave the phone another address. */
  onNewAddress(listener: () => void): () => void;
  /** Makes the address useless, for a sign-out the API didn't hear about. */
  stop(): Promise<void>;
  setBadge(count: number): Promise<void>;
  /** A push arrived while the app is open. */
  onArrived(listener: () => void): () => void;
  /** The Player tapped a push, also the one that started the app. Each tap comes once, with the push's data. */
  onOpened(listener: (data: unknown) => void): () => void;
}

/** `soon` isn't switched on yet; `refused` is for good, so only the phone's settings can change it. */
export type PushState = "soon" | "checking" | "unreachable" | "off" | "on" | "refused";

export function pushState({
  hasPhone,
  platform,
  settings,
  unreachable,
  permission,
}: {
  /** This build can receive pushes. Expo Go can't. */
  hasPhone: boolean;
  platform: MobilePlatform;
  settings: PushSettings | undefined;
  /** The API didn't say. */
  unreachable: boolean;
  permission: Permission | undefined;
}): PushState {
  if (!hasPhone) return "soon";
  if (!settings) return unreachable ? "unreachable" : "checking";
  if (!settings.available[platform]) return "soon";
  if (!permission) return "checking";
  if (permission.granted) return "on";
  return permission.canAskAgain ? "off" : "refused";
}

/** What a Player answered to the offer so far. */
export interface OfferRecord {
  notNow: number;
  lastNotNowAt: number;
}

export const NEVER_OFFERED: OfferRecord = { notNow: 0, lastNotNowAt: 0 };

const OFFER_PAUSE_MS = 14 * 24 * 60 * 60 * 1000;
const MAX_NOT_NOW = 2;

export function addNotNow({ notNow }: OfferRecord, now: number): OfferRecord {
  return { notNow: notNow + 1, lastNotNowAt: now };
}

/** Whether the offer may come up by itself at the next quiet moment. */
export function mayOffer({
  state,
  waitStarted,
  record,
  now,
}: {
  state: PushState;
  /** The Player did something they now wait for an answer to (`noteWaitStarted`). */
  waitStarted: boolean;
  /** Undefined until it has been read. */
  record: OfferRecord | undefined;
  now: number;
}): boolean {
  if (state !== "off" || !waitStarted || !record) return false;
  if (record.notNow >= MAX_NOT_NOW) return false;
  return record.notNow === 0 || now - record.lastNotNowAt >= OFFER_PAUSE_MS;
}

export interface PushView {
  word: string;
  detail: string;
  /** What the button does: ask the phone, or open its settings. */
  action: "turnOn" | "settings" | null;
}

const VIEWS: Record<Exclude<PushState, "checking" | "unreachable">, PushView> = {
  on: {
    word: "On",
    detail: "Your phone tells you when something needs you. From 23:00 to 08:00 it stays silent.",
    action: null,
  },
  off: {
    word: "Off",
    detail: "Turn them on to know when a Captain accepts, a Pitch is booked, or a deadline is close.",
    action: "turnOn",
  },
  refused: {
    word: "Not allowed",
    detail: "Your phone won't let us ask again. Allow notifications in its settings.",
    action: "settings",
  },
  soon: {
    word: "Coming soon",
    detail: "Your phone can't tell you yet. Until then, everything is in the Inbox, behind the bell on Home.",
    action: null,
  },
};

/** What Profile → Notifications says and offers. */
export function pushView(state: keyof typeof VIEWS): PushView {
  return VIEWS[state];
}

/** The switches, in the order Profile shows them. */
export const PUSH_GROUPS: readonly { group: PushGroup; title: string; detail: string }[] = [
  {
    group: "challengesAndBookings",
    title: "Challenges and Bookings",
    detail: "Challenges, their answers, your Bookings, tournaments to enter or that you host, and deadlines to answer or book",
  },
  {
    group: "matchDay",
    title: "Match day",
    detail: "Match reminders, tournament draws and moved matches, scores to submit, and results or Booking outcomes to review",
  },
  { group: "results", title: "Results", detail: "Your Team's Elo, your Promotions, and settled disputes" },
  { group: "teams", title: "Your Teams", detail: "Invitations to a Team, and Players who join yours" },
];
