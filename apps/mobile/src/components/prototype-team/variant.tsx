/**
 * PROTOTYPE (Spec 16 map, "The Team tab: your Lineup as player cards, tried on your iPhone").
 * Throwaway: lives only on the prototype/team-lineup branch. Never merge.
 *
 * Three ways to draw the Team tab's Lineup in the Stadium direction, plus today's Team list for
 * comparison, switchable from a pink pill on the Team tab. A second toggle shows the player card's
 * big-number slot both ways: the position (until individual Elo ships) or a sample Elo.
 * The shell (tab bar, backdrop) stays on Stadium. Choices live in memory only.
 */
import * as React from "react";

export const TEAM_VARIANTS = [
  { key: "A", name: "Pitch of cards" },
  { key: "B", name: "Lineup reveal" },
  { key: "C", name: "Squad carousel" },
  { key: "0", name: "Today's app" },
] as const;

export type TeamVariantKey = (typeof TEAM_VARIANTS)[number]["key"];
export type SlotMode = "position" | "elo";

type Ctx = {
  variant: TeamVariantKey;
  setVariant: (v: TeamVariantKey) => void;
  slot: SlotMode;
  setSlot: (s: SlotMode) => void;
};

const TeamVariantContext = React.createContext<Ctx>({
  variant: "A",
  setVariant: () => undefined,
  slot: "position",
  setSlot: () => undefined,
});

export function TeamVariantProvider({ children }: { children: React.ReactNode }) {
  const [variant, setVariant] = React.useState<TeamVariantKey>("A");
  const [slot, setSlot] = React.useState<SlotMode>("position");
  const value = React.useMemo(() => ({ variant, setVariant, slot, setSlot }), [variant, slot]);
  return <TeamVariantContext.Provider value={value}>{children}</TeamVariantContext.Provider>;
}

export function useTeamVariant() {
  return React.useContext(TeamVariantContext);
}
