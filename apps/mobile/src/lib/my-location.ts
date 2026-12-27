import { CITIES, toApproximateArea, type City, type Coordinates } from "@footconnect/shared";

/**
 * "Use my location" (Spec 19): what happens after a tap, and what the Player reads. No React and no
 * expo-location: the phone is passed in (`phone-location.ts` is the real one).
 */

/** What the app asks of the phone. Only `ask` can show the system prompt. */
export interface Phone {
  servicesOn(): Promise<boolean>;
  ask(): Promise<Permission>;
  permission(): Promise<Permission>;
  position(): Promise<Coordinates>;
}

export interface Permission {
  granted: boolean;
  canAskAgain: boolean;
}

export type LocationProblem = "refused" | "refusedForGood" | "servicesOff" | "notFound";
export type LocationStatus = "idle" | "finding" | LocationProblem;

/** How long to look for a position. The phone sets no limit of its own. */
export const FIND_TIMEOUT_MS = 15_000;

async function positionInTime(phone: Phone): Promise<Coordinates> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLate = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("No position in time")), FIND_TIMEOUT_MS);
  });
  try {
    return await Promise.race([phone.position(), tooLate]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * One tap on "Use my location". It asks at most once, and rounds the position to about 1 km before
 * it leaves the phone. It never throws.
 */
export async function findMyLocation(phone: Phone): Promise<{ found: Coordinates } | { problem: LocationProblem }> {
  try {
    if (!(await phone.servicesOn())) return { problem: "servicesOff" };
    const permission = await phone.ask();
    if (!permission.granted) return { problem: permission.canAskAgain ? "refused" : "refusedForGood" };
    return { found: toApproximateArea(await positionInTime(phone)) };
  } catch {
    return { problem: "notFound" };
  }
}

/** The state after the Player comes back to the app, maybe from the phone's settings. It never asks. */
export async function afterReturning(status: LocationStatus, phone: Phone): Promise<LocationStatus> {
  try {
    if (status === "servicesOff") return (await phone.servicesOn()) ? "idle" : status;
    if (status === "refusedForGood") {
      const { granted, canAskAgain } = await phone.permission();
      return granted || canAskAgain ? "idle" : status;
    }
  } catch {
    // The phone couldn't say, so nothing has changed.
  }
  return status;
}

export interface LocationView {
  title: string;
  detail: string;
  /** What the button does: "settings" opens the phone's settings, the others look for the Player. */
  action: "use" | "update" | "retry" | "settings";
  busy: boolean;
  canRemove: boolean;
}

function listed(cities: readonly City[]): string {
  const names = cities.map((city) => CITIES[city].name);
  const last = names.pop() ?? "";
  return names.length > 0 ? `${names.join(", ")} and ${last}` : last;
}

const PROBLEMS: Record<LocationProblem, Pick<LocationView, "title" | "detail" | "action">> = {
  refused: {
    title: "Location not allowed",
    detail: "You can carry on without it, or tap Use my location to be asked again.",
    action: "use",
  },
  refusedForGood: {
    title: "Location not allowed",
    detail: "Your phone won't let us ask again. Allow location in its settings, or carry on without it.",
    action: "settings",
  },
  servicesOff: {
    title: "Location Services are off",
    detail: "Turn them on in your phone's settings and try again, or carry on without them.",
    action: "retry",
  },
  notFound: {
    title: "Couldn't find you",
    detail: "Try again, or carry on without it.",
    action: "retry",
  },
};

/** What the location part says and offers. */
export function locationView({
  status,
  on,
  unsaved,
  away,
  cities,
}: {
  status: LocationStatus;
  /** There is a location: saved, or found and waiting for Save. */
  on: boolean;
  /** It was found or removed since the last Save. */
  unsaved: boolean;
  /** The Player is outside every city they chose (`isAwayFromCities`). */
  away: boolean;
  cities: readonly City[];
}): LocationView {
  if (status === "finding") {
    return {
      title: "Finding your location…",
      detail: "This can take a few seconds.",
      action: on ? "update" : "use",
      busy: true,
      canRemove: on,
    };
  }
  if (status !== "idle") {
    const problem = PROBLEMS[status];
    return {
      ...problem,
      detail: on ? `${problem.detail} The location you already have stays.` : problem.detail,
      busy: false,
      canRemove: on,
    };
  }
  if (!on) {
    return {
      title: unsaved ? "Location removed" : "Find closer matches",
      detail: unsaved
        ? "Save to finish. Searches will start from the city centre."
        : "Optional. Searches start near you instead of the city centre. We save your area to about 1 km. Other Teams see your city and a distance in whole kilometres.",
      action: "use",
      busy: false,
      canRemove: false,
    };
  }
  const where = away
    ? `You're outside ${listed(cities)}, so searches start from the city centre.`
    : "Searches start near you. We save your area to about 1 km. Other Teams see your city and a distance in whole kilometres.";
  return {
    title: unsaved ? "Location found" : "Location on",
    detail: unsaved ? `Save to keep it. ${where}` : where,
    action: "update",
    busy: false,
    canRemove: true,
  };
}
