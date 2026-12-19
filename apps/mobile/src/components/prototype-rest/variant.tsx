/**
 * PROTOTYPE (Spec 16 map, "The Booking flow and the remaining screens in the Stadium direction,
 * tried on your iPhone"). Throwaway: lives only on the prototype/booking-rest branch. Never merge.
 *
 * The Booking flow, Notifications, Profile, the Leaderboard and sign-in each have two Stadium
 * compositions plus today's screen ("0"), switchable from a pink pill on that screen. Each screen
 * keeps its own choice. Choices live in memory only.
 */
import * as React from "react";

export const REST_SCREENS = {
  booking: [
    { key: "A", name: "Step by step" },
    { key: "B", name: "One page" },
    { key: "0", name: "Today's app" },
  ],
  notifications: [
    { key: "A", name: "Inbox" },
    { key: "B", name: "By kind" },
    { key: "0", name: "Today's app" },
  ],
  profile: [
    { key: "A", name: "Player card" },
    { key: "B", name: "Locker room" },
    { key: "0", name: "Today's app" },
  ],
  leaderboard: [
    { key: "A", name: "Podium and table" },
    { key: "B", name: "Ladder around you" },
    { key: "0", name: "Today's app" },
  ],
  auth: [
    { key: "A", name: "Floodlit" },
    { key: "B", name: "Kick-off tunnel" },
    { key: "0", name: "Today's app" },
  ],
} as const;

export type RestScreenKey = keyof typeof REST_SCREENS;
export type RestVariantKey = "A" | "B" | "0";

type Ctx = {
  variants: Record<RestScreenKey, RestVariantKey>;
  setVariant: (screen: RestScreenKey, v: RestVariantKey) => void;
};

const START: Ctx["variants"] = { booking: "A", notifications: "A", profile: "A", leaderboard: "A", auth: "A" };

const RestVariantContext = React.createContext<Ctx>({ variants: START, setVariant: () => undefined });

export function RestVariantProvider({ children }: { children: React.ReactNode }) {
  const [variants, setVariants] = React.useState<Ctx["variants"]>(START);
  const value = React.useMemo<Ctx>(
    () => ({ variants, setVariant: (screen, v) => setVariants((cur) => ({ ...cur, [screen]: v })) }),
    [variants],
  );
  return <RestVariantContext.Provider value={value}>{children}</RestVariantContext.Provider>;
}

export function useRestVariant(screen: RestScreenKey) {
  const { variants, setVariant } = React.useContext(RestVariantContext);
  return { variant: variants[screen], setVariant: (v: RestVariantKey) => setVariant(screen, v) };
}
